// A computer player for Gems. It decides from the same view of the game a person in its seat gets. Every legal
// move is scored by what it gains now plus how promising the position after it is: how close good cards, patrons and
// the points target are. Easy plays loosely and short-term, Normal plays to a plan and stops a winning move,
// Hard also blocks big gains and looks a second turn ahead.
import {
  GEMS, HAND_LIMIT, RESERVE_LIMIT, TOKENS, canTake, meets, noTokens, payment, tokenCount,
  type Gem, type GemCard, type Gems, type GemsAction, type GemsPlay, type GemsPlayer, type Patron, type Tier, type Tokens,
} from './gems.ts';

export type BotLevel = 'easy' | 'normal' | 'hard';
export const BOT_LEVELS: readonly BotLevel[] = ['easy', 'normal', 'hard'];

/**
 * How each level plays: random noise added to every score, how often it simply picks among its top few moves,
 * whether it plans for patrons and lasting bonuses, what it blocks (nothing, a card that would win, or any big gain),
 * and whether it looks a second turn ahead.
 */
const STYLE: Record<BotLevel, { noise: number; wander: number; plan: boolean; block: 'never' | 'wins' | 'all'; ahead: boolean }> = {
  easy: { noise: 3, wander: 0.4, plan: false, block: 'never', ahead: false },
  normal: { noise: 0.4, wander: 0, plan: true, block: 'wins', ahead: false },
  hard: { noise: 0.1, wander: 0, plan: true, block: 'all', ahead: true },
};

/** The parts of a player the bot reasons about. */
interface Side { tokens: Tokens; bonuses: Gems; points: number; reserved: GemCard[] }
/** A position from the bot's point of view: its own side, the face-up cards and the bank. */
interface Position { me: Side; board: GemCard[]; bank: Tokens }
interface Option { action: GemsAction; score: number; after: Position }

/** Gems still to be found for a card after bonuses and tokens, less the gold that can cover them. */
function shortfall(card: GemCard, s: Side) {
  let short = 0;
  for (const g of GEMS) short += Math.max(0, card.cost[g] - s.bonuses[g] - s.tokens[g]);
  return Math.max(0, short - s.tokens.gold);
}

/** Roughly how many turns of taking gems before a card can be bought. Fractional, so every gem closer counts. */
const turnsAway = (card: GemCard, s: Side) => shortfall(card, s) / 3;

/** Cards of a gem a patron still asks of this player. */
const patronGap = (p: Patron, bonuses: Gems) => GEMS.reduce((n, g) => n + Math.max(0, p.needs[g] - bonuses[g]), 0);

const copySide = (s: Side): Side => ({ tokens: { ...s.tokens }, bonuses: { ...s.bonuses }, points: s.points, reserved: [...s.reserved] });

/** Every way of picking `size` of the items, in order. */
function choose<T>(items: readonly T[], size: number): T[][] {
  if (size === 0) return [[]];
  return items.flatMap((first, i) => choose(items.slice(i + 1), size - 1).map(rest => [first, ...rest]));
}

class Thinker {
  private readonly style: (typeof STYLE)[BotLevel];
  private readonly start: Position;
  private readonly others: GemsPlayer[];
  private readonly progress: number;

  constructor(private play: GemsPlay, seat: number, private target: number, level: BotLevel, private random: () => number) {
    this.style = STYLE[level];
    const mine = play.players.find(p => p.seat === seat)!;
    this.start = {
      me: { tokens: { ...mine.tokens }, bonuses: { ...mine.bonuses }, points: mine.points, reserved: [...mine.reserved] },
      board: play.board.flat().filter((c): c is GemCard => !!c),
      bank: { ...play.bank },
    };
    this.others = play.players.filter(p => p.seat !== seat);
    // How far into the game the leader is: points matter more, and bonuses less, as the end nears.
    this.progress = Math.min(1, Math.max(...play.players.map(p => p.points)) / target);
  }

  /** What a gem bonus is worth: early on it makes later cards cheaper, and patrons want some gems. */
  private bonusWorth(g: Gem, at: Position) {
    // Without a plan, a bonus is worth a little and the same throughout.
    if (!this.style.plan) return 0.5;
    const s = at.me;
    const early = 1.3 * (1 - this.progress) + 0.2;
    const demand = [...at.board, ...s.reserved].filter(c => c.cost[g] > s.bonuses[g]).length / 6;
    let pull = 0;
    for (const p of this.play.patrons) if (p.needs[g] > s.bonuses[g]) pull += p.points / (1 + patronGap(p, s.bonuses)) * 0.8;
    return early * (1 + demand) + pull;
  }

  /** How much a card is worth owning: its points, weighted more late in the game, and its bonus. */
  private cardWorth(card: GemCard, at: Position) {
    return card.points * (1 + this.progress) + this.bonusWorth(card.gem, at);
  }

  /** How promising a position is: the best few cards within reach, each worth less the further away it is. */
  private outlook(at: Position) {
    const aims = [...at.board, ...at.me.reserved]
      .map(c => this.cardWorth(c, at) / (1 + turnsAway(c, at.me)) ** 1.4)
      .sort((a, b) => b - a);
    let total = 0;
    aims.slice(0, 3).forEach((v, i) => { total += v * [1, 0.5, 0.25][i]!; });
    // Tokens past the limit go straight back: worth nothing, and a little worse than nothing.
    return total - Math.max(0, tokenCount(at.me.tokens) - HAND_LIMIT) * 0.8;
  }

  /** Points a patron would bring if this many bonuses are reached. */
  private patronPoints(bonuses: Gems) {
    return this.play.patrons.filter(p => meets(p.needs, bonuses)).reduce((best, p) => Math.max(best, p.points), 0);
  }

  /** How much a card would help an opponent who can buy it now: a win always counts; Hard also stops big gains. */
  private threat(card: GemCard) {
    if (this.style.block === 'never') return 0;
    let worst = 0;
    for (const o of this.others) {
      if (!payment(card, o.tokens, o.bonuses)) continue;
      const bonuses = { ...o.bonuses, [card.gem]: o.bonuses[card.gem] + 1 };
      const gain = card.points + this.patronPoints(bonuses);
      if (o.points + gain >= this.target) worst = Math.max(worst, 20);
      // Small gains are not worth a turn to stop; a patron or a big card is.
      else if (this.style.block === 'all' && gain >= 3) worst = Math.max(worst, gain * 0.5);
    }
    return worst;
  }

  private buy(at: Position, card: GemCard, fromReserve: boolean, deep: boolean): Option {
    const pay = payment(card, at.me.tokens, at.me.bonuses)!;
    const me = copySide(at.me);
    for (const t of TOKENS) me.tokens[t] -= pay[t];
    me.bonuses[card.gem]++;
    if (fromReserve) me.reserved = me.reserved.filter(c => c !== card);
    const bank = { ...at.bank };
    for (const t of TOKENS) bank[t] += pay[t];
    const gained = card.points + this.patronPoints(me.bonuses);
    me.points += gained;
    const after: Position = { me, bank, board: fromReserve ? at.board : at.board.filter(c => c !== card) };
    let score = gained * (1.5 + this.progress) + this.bonusWorth(card.gem, at) + this.outlook(after);
    if (me.points >= this.target && !deep) score += 100;
    // Spending gold is a small loss: it could have covered something else.
    score -= pay.gold * 0.3;
    if (!fromReserve && !deep) score += this.threat(card);
    return { action: { type: 'buy', card: card.id }, score, after };
  }

  private take(at: Position, gems: Gem[]): Option {
    const me = copySide(at.me);
    const bank = { ...at.bank };
    for (const g of gems) { me.tokens[g]++; bank[g]--; }
    const after: Position = { me, bank, board: at.board };
    return { action: { type: 'take', gems }, score: this.outlook(after), after };
  }

  private reserve(at: Position, card: GemCard | null, tier: Tier, deep: boolean): Option {
    const me = copySide(at.me);
    const bank = { ...at.bank };
    if (bank.gold > 0) { bank.gold--; me.tokens.gold++; }
    if (card) me.reserved.push(card);
    const after: Position = { me, bank, board: card ? at.board.filter(c => c !== card) : at.board };
    // A slot is worth keeping: reserving is a step back unless the card is good, the gold is needed, or it blocks.
    let score = this.outlook(after) - 1.2 - (at.me.reserved.length === RESERVE_LIMIT - 1 ? 1 : 0);
    if (card && !deep) score += this.threat(card);
    // A blind card is a gamble: only its gold is sure.
    else score -= 0.6;
    return { action: card ? { type: 'reserve', card: card.id } : { type: 'reserveTop', tier }, score, after };
  }

  /**
   * Every legal action from a position, scored. `deep` is a turn imagined ahead: there, blocks and the bonus for
   * winning are left out, since the board will have changed and a planned win can be blocked.
   */
  private options(at: Position, deep = false): Option[] {
    const out: Option[] = [];
    for (const card of at.board) if (payment(card, at.me.tokens, at.me.bonuses)) out.push(this.buy(at, card, false, deep));
    for (const card of at.me.reserved) if (payment(card, at.me.tokens, at.me.bonuses)) out.push(this.buy(at, card, true, deep));
    const open = GEMS.filter(g => at.bank[g] > 0);
    for (const set of choose(open, Math.min(3, open.length))) if (canTake(set, at.bank)) out.push(this.take(at, set));
    for (const g of GEMS) if (canTake([g, g], at.bank)) out.push(this.take(at, [g, g]));
    if (at.me.reserved.length < RESERVE_LIMIT) {
      for (const card of at.board) out.push(this.reserve(at, card, card.tier, deep));
      if (!deep) this.play.decks.forEach((n, i) => { if (n > 0) out.push(this.reserve(at, null, (i + 1) as Tier, deep)); });
    }
    return out;
  }

  /** The move for an ordinary turn. */
  act(): GemsAction {
    const { noise, wander, ahead } = this.style;
    let scored = this.options(this.start);
    if (!scored.length) return { type: 'pass' };
    // Looking ahead: every move also counts the best card it would let this player buy next turn.
    if (ahead) {
      scored = scored.map(o => {
        if (o.score >= 90) return o;
        const buys = this.options(o.after, true).filter(n => n.action.type === 'buy').map(n => n.score - this.outlook(o.after));
        return { ...o, score: o.score + 0.3 * Math.max(0, ...buys) };
      });
    }
    scored = scored.map(o => ({ ...o, score: o.score + this.random() * noise })).sort((a, b) => b.score - a.score);
    // A move that wins is never passed over, whatever the level.
    if (wander > 0 && this.random() < wander && scored[0]!.score < 90) return scored[Math.floor(this.random() * Math.min(4, scored.length))]!.action;
    return scored[0]!.action;
  }

  /** Over the token limit: give back, one at a time, whichever token the position misses least. */
  discard(): GemsAction {
    const at: Position = { ...this.start, me: copySide(this.start.me) };
    const back = noTokens();
    while (tokenCount(at.me.tokens) > HAND_LIMIT) {
      let best: Gem | 'gold' = 'gold', bestScore = -Infinity;
      for (const t of TOKENS) {
        if (at.me.tokens[t] < 1) continue;
        at.me.tokens[t]--;
        const score = this.outlook(at) - (t === 'gold' ? 0.5 : 0);
        at.me.tokens[t]++;
        if (score > bestScore) { bestScore = score; best = t; }
      }
      at.me.tokens[best]--;
      back[best]++;
    }
    return { type: 'discard', tokens: back };
  }

  /** Several patrons would visit. Hard takes the one an opponent is closest to, so they cannot have it. */
  patron(): GemsAction {
    const choices = this.play.patrons.filter(p => this.play.patronChoices.includes(p.id));
    const closest = (p: Patron) => Math.min(...this.others.map(o => patronGap(p, o.bonuses)), 99);
    const pick = this.style.block === 'all' ? [...choices].sort((a, b) => closest(a) - closest(b))[0] : choices[0];
    return { type: 'patron', id: (pick ?? choices[0])!.id };
  }
}

/** The bot's action for its seat, from the game as that seat sees it. */
export function gemsBotAction(play: GemsPlay, seat: number, target: number, level: BotLevel, random: () => number = Math.random): GemsAction {
  const thinker = new Thinker(play, seat, target, level, random);
  if (play.step === 'discard') return thinker.discard();
  if (play.step === 'patron') return thinker.patron();
  return thinker.act();
}
