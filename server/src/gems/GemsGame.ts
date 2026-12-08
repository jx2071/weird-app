import {
  GEMS, GEM_CARDS, GOLD_TOKENS, HAND_LIMIT, PATRONS, RESERVE_LIMIT, ROW, TOKENS, TOKENS_PER_GEM,
  canTake, meets, noGems, noTokens, payment, shuffle, tokenCount,
  type Gem, type GemCard, type GemsAction, type GemsLast, type Gems, type Patron, type Tier, type Tokens,
} from '@xiangqi/shared';
import { RoomError } from '../rooms/Room.ts';

export interface GemsSeat {
  id: string;
  seat: number;
  tokens: Tokens;
  bonuses: Gems;
  cards: GemCard[];
  reserved: GemCard[];
  /** Ids of reserved cards drawn blind from a deck: only these stay hidden from the other players. */
  blind: string[];
  patrons: Patron[];
}

const points = (p: GemsSeat) => p.cards.reduce((n, c) => n + c.points, 0) + p.patrons.reduce((n, x) => n + x.points, 0);

/**
 * One game of Gems, apart from the people playing it. Players take turns in seat order, starting from `first`.
 * A turn is one action, then giving back tokens over the limit, then a patron's visit if one is due.
 */
export class GemsGame {
  readonly players: GemsSeat[];
  bank: Tokens;
  decks: GemCard[][];
  board: (GemCard | null)[][];
  patrons: Patron[];
  /** Index into `players` of whoever is to act. */
  current = 0;
  turnNumber = 0;
  step: 'act' | 'discard' | 'patron' = 'act';
  patronChoices: Patron[] = [];
  finalRound = false;
  last: GemsLast | null = null;
  result: { winners: number[] } | null = null;
  /** The turn being played, built up until it ends. */
  private pending: GemsLast | null = null;
  /** Index of the first player: a round ends when the turn comes back to them. */
  private readonly first: number;

  constructor(seats: { id: string; seat: number }[], private target: number, random: (below: number) => number, first = 0) {
    const ordered = [...seats].sort((a, b) => a.seat - b.seat);
    this.players = ordered.map(s => ({ id: s.id, seat: s.seat, tokens: noTokens(), bonuses: noGems(), cards: [], reserved: [], blind: [], patrons: [] }));
    this.current = this.first = first % this.players.length;
    this.bank = { ...noTokens(), gold: GOLD_TOKENS };
    for (const g of GEMS) this.bank[g] = TOKENS_PER_GEM;
    this.decks = ([1, 2, 3] as const).map(t => shuffle(GEM_CARDS.filter(c => c.tier === t), random));
    this.board = this.decks.map(deck => Array.from({ length: ROW }, () => deck.pop() ?? null));
    this.patrons = shuffle([...PATRONS], random).slice(0, this.players.length + 1);
  }

  get over() { return this.result !== null; }
  get toAct() { return this.players[this.current]!; }
  points(p: GemsSeat) { return points(p); }

  act(seat: number, action: GemsAction) {
    if (this.over || this.toAct.seat !== seat) throw new RoomError('It is not your turn');
    const p = this.toAct;
    if (action.type === 'discard') return this.discard(p, action.tokens);
    if (action.type === 'patron') return this.choosePatron(p, action.id);
    if (this.step !== 'act') throw new RoomError('That is not allowed now');
    switch (action.type) {
      case 'take': return this.take(p, action.gems);
      case 'reserve': return this.reserve(p, this.findOnBoard(action.card), 'table');
      case 'reserveTop': return this.reserveTop(p, action.tier);
      case 'buy': return this.buy(p, action.card);
      case 'pass':
        if (!this.stuck(p)) throw new RoomError('That is not allowed now');
        this.pending = this.begin(p, 'pass');
        return this.finish();
    }
  }

  /** Nothing is possible for this player: no take, no reserve and no card they can pay for. */
  stuck(p: GemsSeat) {
    const takeable = GEMS.some(g => this.bank[g] > 0);
    const reservable = p.reserved.length < RESERVE_LIMIT && (this.board.some(r => r.some(Boolean)) || this.decks.some(d => d.length));
    const buyable = [...this.board.flat(), ...p.reserved].some(c => c && payment(c, p.tokens, p.bonuses));
    return !takeable && !reservable && !buyable;
  }

  /** An absent player's turn: whatever is pending is settled for them, or they pass. */
  skip() {
    if (this.over) return;
    const p = this.toAct;
    if (this.step === 'discard') {
      // Give back the most plentiful gems, gold last.
      const back = noTokens();
      let extra = tokenCount(p.tokens) - HAND_LIMIT;
      while (extra-- > 0) {
        const g = [...GEMS].sort((a, b) => (p.tokens[b] - back[b]) - (p.tokens[a] - back[a]))[0]!;
        if (p.tokens[g] - back[g] > 0) back[g]++; else back.gold++;
      }
      return this.discard(p, back);
    }
    if (this.step === 'patron') return this.choosePatron(p, this.patronChoices[0]!.id);
    this.pending = this.begin(p, 'pass');
    this.finish();
  }

  private begin(p: GemsSeat, kind: GemsLast['kind']): GemsLast {
    return { turn: this.turnNumber, seat: p.seat, kind, tokens: noTokens(), returned: noTokens(), card: null, from: null, patron: null };
  }

  private take(p: GemsSeat, gems: Gem[]) {
    if (!canTake(gems, this.bank)) throw new RoomError('That is not allowed now');
    this.pending = this.begin(p, 'take');
    for (const g of gems) { this.bank[g]--; p.tokens[g]++; this.pending.tokens[g]++; }
    this.afterAction(p);
  }

  private findOnBoard(id: string) {
    for (const row of this.board) for (const c of row) if (c?.id === id) return c;
    throw new RoomError('That is not allowed now');
  }

  /** Takes a card off the board and deals the gap from its deck. */
  private lift(card: GemCard) {
    const row = this.board[card.tier - 1]!;
    row[row.indexOf(card)] = this.decks[card.tier - 1]!.pop() ?? null;
  }

  private reserve(p: GemsSeat, card: GemCard, from: 'table' | 'deck') {
    if (p.reserved.length >= RESERVE_LIMIT) throw new RoomError('That is not allowed now');
    if (from === 'table') this.lift(card);
    p.reserved.push(card);
    if (from === 'deck') p.blind.push(card.id);
    this.pending = this.begin(p, 'reserve');
    this.pending.card = card;
    this.pending.from = from;
    if (this.bank.gold > 0) { this.bank.gold--; p.tokens.gold++; this.pending.tokens.gold++; }
    this.afterAction(p);
  }

  private reserveTop(p: GemsSeat, tier: Tier) {
    const deck = this.decks[tier - 1];
    if (!deck?.length || p.reserved.length >= RESERVE_LIMIT) throw new RoomError('That is not allowed now');
    this.reserve(p, deck.pop()!, 'deck');
  }

  private buy(p: GemsSeat, id: string) {
    const mine = p.reserved.find(c => c.id === id);
    const card = mine ?? this.findOnBoard(id);
    const pay = payment(card, p.tokens, p.bonuses);
    if (!pay) throw new RoomError('You cannot afford that card');
    for (const t of TOKENS) { p.tokens[t] -= pay[t]; this.bank[t] += pay[t]; }
    if (mine) { p.reserved = p.reserved.filter(c => c !== mine); p.blind = p.blind.filter(x => x !== mine.id); }
    else this.lift(card);
    p.cards.push(card);
    p.bonuses[card.gem]++;
    this.pending = this.begin(p, 'buy');
    this.pending.card = card;
    this.pending.from = mine ? 'reserve' : 'table';
    this.pending.tokens = pay;
    this.afterAction(p);
  }

  private afterAction(p: GemsSeat) {
    if (tokenCount(p.tokens) > HAND_LIMIT) this.step = 'discard';
    else this.visit(p);
  }

  private discard(p: GemsSeat, back: Tokens) {
    if (this.step !== 'discard') throw new RoomError('That is not allowed now');
    const extra = tokenCount(p.tokens) - HAND_LIMIT;
    if (TOKENS.some(t => !Number.isInteger(back[t]) || back[t] < 0 || back[t] > p.tokens[t]) || tokenCount(back) !== extra) {
      throw new RoomError('That is not allowed now');
    }
    for (const t of TOKENS) { p.tokens[t] -= back[t]; this.bank[t] += back[t]; }
    this.pending!.returned = back;
    this.visit(p);
  }

  /** The patrons this player's cards now satisfy: one visits, or they choose among several. */
  private visit(p: GemsSeat) {
    const due = this.patrons.filter(x => meets(x.needs, p.bonuses));
    if (due.length > 1) {
      this.step = 'patron';
      this.patronChoices = due;
      return;
    }
    if (due.length === 1) this.welcome(p, due[0]!);
    this.finish();
  }

  private choosePatron(p: GemsSeat, id: string) {
    const patron = this.step === 'patron' ? this.patronChoices.find(x => x.id === id) : undefined;
    if (!patron) throw new RoomError('That is not allowed now');
    this.welcome(p, patron);
    this.finish();
  }

  private welcome(p: GemsSeat, patron: Patron) {
    this.patrons = this.patrons.filter(x => x !== patron);
    p.patrons.push(patron);
    this.pending!.patron = patron;
  }

  /** Ends the turn. Once someone reaches the target, the round is finished so everyone has had as many turns. */
  private finish() {
    this.last = this.pending;
    this.pending = null;
    this.step = 'act';
    this.patronChoices = [];
    this.turnNumber++;
    if (this.players.some(p => points(p) >= this.target)) this.finalRound = true;
    const next = (this.current + 1) % this.players.length;
    if (this.finalRound && next === this.first) return this.end();
    this.current = next;
  }

  private end() {
    const best = Math.max(...this.players.map(points));
    const top = this.players.filter(p => points(p) === best);
    const fewest = Math.min(...top.map(p => p.cards.length));
    this.result = { winners: top.filter(p => p.cards.length === fewest).map(p => p.seat) };
  }
}
