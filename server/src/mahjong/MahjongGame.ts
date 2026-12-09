import {
  SEATS, TILE_COUNT, WALL_STACKS, bestHand, isHonor, kindOf, multiply, planWall, shuffle,
  type ClaimKind, type Kind, type MahjongAction, type Meld, type MjLast, type MultKey, type Score, type WallPlan, type MeldType, KONG_ONLY_LEFT, setsCanWin } from '@xiangqi/shared';
import { RoomError } from '../rooms/Room.ts';

interface Hand {
  id: string;
  seat: number;
  /** Tiles in hand, not counting the one just drawn. */
  tiles: number[];
  drawn: number | null;
  melds: Meld[];
  discards: number[];
}

export interface MjOutcome {
  winner: number | null;
  hand: number[] | null;
  melds: Meld[];
  winTile: number | null;
  score: Score | null;
  deltas: number[];
  /** 搶槓: the seat whose kong was robbed, who pays for everyone. */
  robbedFrom: number | null;
}

/** Fixed dice and tile order, for tests. `slots` gives the tile at each wall slot. */
export interface Rig { dice?: [number, number]; slots?: number[] }

const DUEL_AFTER = 3;
const next = (seat: number) => (seat + 1) % SEATS;

/**
 * One hand of Jiaxing mahjong: roll, deal, then draw and discard round the table until someone wins on their own draw
 * or the wall runs out. Discards can be claimed for melds (never to win). Three claims off the same player start a duel.
 */
export class MahjongHand {
  readonly players: Hand[];
  step: 'roll' | 'act' | 'claim' | 'duel' | 'done' = 'roll';
  turn: number;
  dice: [number, number] | null = null;
  plan: WallPlan | null = null;
  /** The tile at each wall slot. */
  private slots: number[];
  /** Slots not yet drawn, and the kong replacements still to come. */
  live: number[] = [];
  kong: number[] = [];
  private reserved: number[] = [];
  private reservedUsed = false;
  private underWildUsed = false;
  private taken = new Set<number>();
  wild: Kind = -1;
  /** Where the tile just drawn came from, and whether it was the last one in the wall. */
  private source: 'live' | 'kong' | null = null;
  private lastTile = false;
  /** A discard others may claim; or, with `rob`, a tile being added to a pung that others may rob to win (搶槓). */
  claim: { tile: number; from: number; deciding: Set<number>; picks: Map<number, { claim: ClaimKind; tiles: number[] }>; rob: boolean } | null = null;
  /** How many times each seat has claimed off each other seat. */
  private claims = Array.from({ length: SEATS }, () => Array<number>(SEATS).fill(0));
  duel: { members: number[]; asking: number[]; out: number[]; then: 'act' | 'kongDraw' } | null = null;
  last: MjLast | null = null;
  /** The latest discard while it still lies on the table, shown big in the middle. Cleared when it is claimed. */
  latest: { tile: number; seat: number } | null = null;
  private n = 0;
  result: MjOutcome | null = null;
  /** The match has added this hand's points to the scores. */
  counted = false;

  constructor(ids: string[], readonly dealer: number, readonly roundWind: number, private random: (below: number) => number, private rig: Rig = {}) {
    this.players = ids.map((id, seat) => ({ id, seat, tiles: [], drawn: null, melds: [], discards: [] }));
    this.turn = dealer;
    this.slots = rig.slots ?? shuffle(Array.from({ length: TILE_COUNT }, (_, i) => i), random);
  }

  get over() { return this.step === 'done'; }
  seatWind(seat: number) { return (seat - this.dealer + SEATS) % SEATS; }
  isWild(tile: number) { return kindOf(tile) === this.wild; }
  get wildTile() { return this.plan ? this.slots[this.plan.wildStack * 2]! : null; }
  /** Duelists and those who joined them. */
  inDuel(seat: number) { return !!this.duel && this.duel.members.includes(seat); }
  /** Staying out of a duel: these draw and discard by themselves. */
  isOut(seat: number) { return !!this.duel && this.duel.out.includes(seat); }

  /** Tiles left in each stack. The wild's stack keeps its face-up tile to the end. */
  wallCounts() {
    const counts = Array<number>(WALL_STACKS).fill(0);
    if (!this.plan) return counts.fill(2);
    for (let slot = 0; slot < TILE_COUNT; slot++) if (!this.taken.has(slot)) counts[slot >> 1]!++;
    return counts;
  }

  /** Kong replacements still to come. */
  kongLeft() {
    if (!this.plan) return 0;
    return this.kong.length + this.reserved.length + (!this.reservedUsed && this.live.length >= 2 ? 2 : 0) + (this.underWildUsed ? 0 : 1);
  }

  /** Whoever the hand is waiting for. */
  waitingOn(): number[] {
    switch (this.step) {
      case 'roll': return [this.dealer];
      case 'act': return [this.turn];
      case 'claim': return [...this.claim!.deciding];
      case 'duel': return [...this.duel!.asking];
      default: return [];
    }
  }

  act(seat: number, action: MahjongAction) {
    if (this.over) throw new RoomError('That is not allowed now');
    switch (action.type) {
      case 'roll': return this.roll(seat);
      case 'discard': return this.discard(seat, action.tile);
      case 'win': return this.win(seat);
      case 'kong': return this.selfKong(seat, action.kind);
      case 'claim': return this.pick(seat, action.claim, action.tiles ?? []);
      case 'rob': return this.rob(seat);
      case 'pass': return this.pass(seat);
      case 'duel': return this.answerDuel(seat, action.join);
    }
  }

  private mark(kind: MjLast['kind'], seat: number, tile: number | null, more: Partial<MjLast> = {}) {
    this.last = { n: ++this.n, kind, seat, tile, ...more };
  }

  /* Rolling and dealing. */

  private roll(seat: number) {
    if (this.step !== 'roll' || seat !== this.dealer) throw new RoomError('That is not allowed now');
    const die = () => this.random(6) + 1;
    this.dice = this.rig.dice ?? [die(), die()];
    this.plan = planWall(this.dice);
    this.live = [...this.plan.live];
    this.kong = [...this.plan.kong];
    this.wild = kindOf(this.wildTile!);
    // Four at a time round the table three times, then one each, starting with the dealer.
    for (let round = 0; round < 4; round++) {
      for (let k = 0; k < SEATS; k++) {
        const p = this.players[(this.dealer + k) % SEATS]!;
        for (let t = 0; t < (round < 3 ? 4 : 1); t++) p.tiles.push(this.take(this.live.shift()!));
      }
    }
    this.drawFrom(this.dealer, 'live');
    this.mark('roll', seat, null);
  }

  private take(slot: number) {
    this.taken.add(slot);
    return this.slots[slot]!;
  }

  /** The next kong replacement: beside the wild, then the stack just past it on the far side, then the tile under it. */
  private kongSlot(peek = false): number | null {
    if (this.kong.length) return peek ? this.kong[0]! : this.kong.shift()!;
    if (!this.reservedUsed && this.live.length >= 2) {
      if (peek) return this.live.at(-2)!;
      this.reserved = this.live.splice(-2);
      this.reservedUsed = true;
    }
    if (this.reserved.length) return peek ? this.reserved[0]! : this.reserved.shift()!;
    if (!this.underWildUsed && this.plan) {
      if (!peek) this.underWildUsed = true;
      return this.plan.wildStack * 2 + 1;
    }
    return null;
  }

  /** Draws for `seat`. A normal draw from an empty wall ends the hand with no winner. */
  private drawFrom(seat: number, from: 'live' | 'kong') {
    const slot = from === 'live' ? this.live.shift() : this.kongSlot();
    if (slot === undefined || slot === null) return this.exhaust();
    const p = this.players[seat]!;
    p.drawn = this.take(slot);
    this.source = from;
    this.lastTile = from === 'live' && this.live.length === 0;
    this.turn = seat;
    this.step = 'act';
    this.mark('draw', seat, null, { kongDraw: from === 'kong' });
  }

  private exhaust() {
    this.step = 'done';
    this.claim = null;
    this.result = { winner: null, hand: null, melds: [], winTile: null, score: null, deltas: Array(SEATS).fill(0), robbedFrom: null };
  }

  /* Your turn. */

  private ownTurn(seat: number) {
    if (this.step !== 'act' || this.turn !== seat) throw new RoomError('It is not your turn');
    return this.players[seat]!;
  }

  private discard(seat: number, tile: number) {
    const p = this.ownTurn(seat);
    if (p.drawn === tile) p.drawn = null;
    else {
      const at = p.tiles.indexOf(tile);
      if (at < 0) throw new RoomError('That is not allowed now');
      p.tiles.splice(at, 1);
    }
    if (p.drawn !== null) { p.tiles.push(p.drawn); p.drawn = null; }
    p.discards.push(tile);
    this.latest = { tile, seat };
    this.source = null;
    this.mark('discard', seat, tile);
    this.openClaims(seat, tile);
  }

  /** Who could claim this discard. Nobody claims a wild, and those sitting out a duel never claim. */
  claimOptions(seat: number, tile: number, from: number) {
    const none = { pung: false, kong: false, chows: [] as number[][] };
    if (seat === from || this.isWild(tile) || this.isOut(seat)) return none;
    const k = kindOf(tile);
    const same = this.players[seat]!.tiles.filter(t => kindOf(t) === k);
    const chows: number[][] = [];
    // In the last few tiles of the wall only a kong may be called.
    const kongOnly = this.live.length <= KONG_ONLY_LEFT;
    // Nobody is offered a set that would leave their hand unable to win.
    const fits = (type: MeldType, kind: Kind) => this.setsFit(seat, type, kind);
    if (!kongOnly && seat === next(from) && !isHonor(k)) {
      const r = k % 9;
      const has = (d: number) => {
        const want = k + d;
        if (r + d < 0 || r + d > 8 || want === this.wild) return undefined;
        return this.players[seat]!.tiles.find(t => kindOf(t) === want);
      };
      for (const [a, b] of [[-2, -1], [-1, 1], [1, 2]] as const) {
        const x = has(a), y = has(b);
        if (x !== undefined && y !== undefined && fits('chow', k + a)) chows.push([x, y]);
      }
    }
    return { pung: !kongOnly && same.length >= 2 && fits('pung', k), kong: same.length >= 3 && fits('kong', k) && this.kongSlot(true) !== null, chows };
  }

  /** Whether a player's sets, with one more of this type and kind, could still make a winning hand. */
  private setsFit(seat: number, type: MeldType, kind: Kind) {
    const sets = this.players[seat]!.melds.map(m => ({ type: m.type, kind: kindOf(m.tiles[0]!) }));
    return setsCanWin([...sets, { type, kind }]);
  }

  private openClaims(from: number, tile: number) {
    const deciding = new Set<number>();
    for (let s = 0; s < SEATS; s++) {
      const o = this.claimOptions(s, tile, from);
      if (o.pung || o.kong || o.chows.length) deciding.add(s);
    }
    if (!deciding.size) return this.drawFrom(next(from), 'live');
    this.claim = { tile, from, deciding, picks: new Map(), rob: false };
    this.step = 'claim';
  }

  private pick(seat: number, claim: ClaimKind, tiles: number[]) {
    const c = this.claim;
    if (this.step !== 'claim' || !c || c.rob || !c.deciding.has(seat)) throw new RoomError('That is not allowed now');
    const o = this.claimOptions(seat, c.tile, c.from);
    const ok = claim === 'pung' ? o.pung : claim === 'kong' ? o.kong
      : o.chows.some(pair => tiles.length === 2 && pair.every(t => tiles.includes(t)));
    if (!ok) throw new RoomError('That is not allowed now');
    c.deciding.delete(seat);
    c.picks.set(seat, { claim, tiles: claim === 'chow' ? [...tiles] : [] });
    this.settleClaims();
  }

  private pass(seat: number) {
    const c = this.claim;
    if (this.step !== 'claim' || !c || !c.deciding.has(seat)) throw new RoomError('That is not allowed now');
    c.deciding.delete(seat);
    this.settleClaims();
  }

  /** Time is up for claiming: whoever has not decided passes. */
  expireClaims() {
    if (this.step !== 'claim' || !this.claim) return;
    this.claim.deciding.clear();
    this.settleClaims();
  }

  /** A pung or kong wins straight away; a chow waits until nobody else could still pung. */
  private settleClaims() {
    const c = this.claim!;
    // Nobody robbed the kong: it goes ahead.
    if (c.rob) {
      if (c.deciding.size) return;
      this.claim = null;
      return this.addToPung(c.from, c.tile);
    }
    const picks = [...c.picks.entries()];
    const strong = picks.find(([, p]) => p.claim !== 'chow');
    if (!strong && c.deciding.size) return;
    const chosen = strong ?? picks[0];
    this.claim = null;
    if (!chosen) return this.drawFrom(next(c.from), 'live');
    const [seat, p] = chosen;
    this.takeClaim(seat, c.from, c.tile, p.claim, p.tiles);
  }

  private takeClaim(seat: number, from: number, tile: number, claim: ClaimKind, chowTiles: number[]) {
    const p = this.players[seat]!;
    const giver = this.players[from]!;
    giver.discards.pop();
    this.latest = null;
    const k = kindOf(tile);
    const own = claim === 'chow' ? chowTiles : p.tiles.filter(t => kindOf(t) === k).slice(0, claim === 'kong' ? 3 : 2);
    p.tiles = p.tiles.filter(t => !own.includes(t));
    const tiles = [...own, tile].sort((a, b) => kindOf(a) - kindOf(b) || a - b);
    p.melds.push({ type: claim, tiles, from, claimed: tile, concealed: false });
    this.claims[seat]![from]!++;
    this.turn = seat;
    this.step = 'act';
    this.mark('claim', seat, tile, { claim, from });
    const then = claim === 'kong' ? 'kongDraw' : 'act';
    if (!this.duel && this.claims[seat]![from]! >= DUEL_AFTER) {
      const members = [seat, from];
      this.duel = { members, asking: [0, 1, 2, 3].filter(s => !members.includes(s)), out: [], then };
      this.step = 'duel';
      return;
    }
    if (then === 'kongDraw') this.drawFrom(seat, 'kong');
  }

  private answerDuel(seat: number, join: boolean) {
    const d = this.duel;
    if (this.step !== 'duel' || !d || !d.asking.includes(seat)) throw new RoomError('That is not allowed now');
    d.asking = d.asking.filter(s => s !== seat);
    (join ? d.members : d.out).push(seat);
    if (d.asking.length) return;
    this.step = 'act';
    if (d.then === 'kongDraw') this.drawFrom(this.turn, 'kong');
  }

  /** Kongs you could declare now: four of a kind in hand, or the fourth tile for a pung you laid down. */
  kongChoices(seat: number): Kind[] {
    const p = this.players[seat]!;
    if (this.step !== 'act' || this.turn !== seat || p.drawn === null || this.isOut(seat) || this.kongSlot(true) === null) return [];
    const all = [...p.tiles, p.drawn];
    const kinds = new Set<Kind>();
    for (const t of all) {
      const k = kindOf(t);
      if (k === this.wild) continue;
      if (all.filter(x => kindOf(x) === k).length === 4 && this.setsFit(seat, 'kong', k)) kinds.add(k);
      if (p.melds.some(m => m.type === 'pung' && kindOf(m.tiles[0]!) === k)) kinds.add(k);
    }
    return [...kinds];
  }

  private selfKong(seat: number, kind: Kind) {
    const p = this.ownTurn(seat);
    if (!this.kongChoices(seat).includes(kind)) throw new RoomError('That is not allowed now');
    p.tiles.push(p.drawn!);
    p.drawn = null;
    const mine = p.tiles.filter(t => kindOf(t) === kind);
    const pung = p.melds.find(m => m.type === 'pung' && kindOf(m.tiles[0]!) === kind);
    if (pung) {
      const tile = mine[0]!;
      p.tiles = p.tiles.filter(t => t !== tile);
      // Anyone who would win on this tile may rob the kong (搶槓) before it is made.
      const robbers = [0, 1, 2, 3].filter(s => s !== seat && this.robScore(s, tile) !== null);
      if (robbers.length) {
        this.claim = { tile, from: seat, deciding: new Set(robbers), picks: new Map(), rob: true };
        this.step = 'claim';
        this.mark('kong', seat, tile);
        return;
      }
      return this.addToPung(seat, tile);
    }
    p.tiles = p.tiles.filter(t => !mine.includes(t));
    p.melds.push({ type: 'kong', tiles: mine, from: null, claimed: null, concealed: true });
    // A concealed kong (暗槓) is laid down for all to see; it just cannot be robbed.
    this.mark('kong', seat, mine[0]!);
    this.drawFrom(seat, 'kong');
  }

  /** The fourth tile goes onto the pung, and the kong draws its replacement. */
  private addToPung(seat: number, tile: number) {
    const p = this.players[seat]!;
    const pung = p.melds.find(m => m.type === 'pung' && kindOf(m.tiles[0]!) === kindOf(tile))!;
    pung.type = 'kong';
    pung.tiles.push(tile);
    if (this.last?.kind !== 'kong' || this.last.tile !== tile) this.mark('kong', seat, tile);
    this.turn = seat;
    this.step = 'act';
    this.drawFrom(seat, 'kong');
  }

  /** What robbing a kong of this tile (搶槓) would score this player, or null when it would not win. */
  robScore(seat: number, tile: number): Score | null {
    const p = this.players[seat]!;
    if (this.isOut(seat) || p.drawn !== null) return null;
    const read = bestHand({
      hand: [...p.tiles, tile].map(kindOf),
      melds: p.melds.map(m => ({ type: m.type, kind: kindOf(m.tiles[0]!) })),
      wild: this.wild, seatWind: this.seatWind(seat), roundWind: this.roundWind,
    });
    if (!read) return null;
    const mults: MultKey[] = this.inDuel(seat) ? ['duel'] : [];
    return { ...read, mults, total: multiply(read.base, mults) };
  }

  /** 搶槓: win on the tile being added to a pung. The player making the kong pays what everyone would have. */
  private rob(seat: number) {
    const c = this.claim;
    if (this.step !== 'claim' || !c || !c.rob || !c.deciding.has(seat)) throw new RoomError('That is not allowed now');
    const score = this.robScore(seat, c.tile);
    if (!score) throw new RoomError('That is not allowed now');
    const p = this.players[seat]!;
    const deltas = Array<number>(SEATS).fill(0);
    const owed = score.total * this.payers(seat).length;
    deltas[c.from]! -= owed;
    deltas[seat]! += owed;
    this.claim = null;
    this.mark('win', seat, c.tile, { from: c.from });
    this.step = 'done';
    this.result = { winner: seat, hand: [...p.tiles, c.tile], melds: p.melds, winTile: c.tile, score, deltas, robbedFrom: c.from };
  }

  /* Winning. */

  /** What declaring a win now would score, or null when it would not be a winning hand. */
  winScore(seat: number): Score | null {
    const p = this.players[seat]!;
    if (this.step !== 'act' || this.turn !== seat || p.drawn === null || this.isOut(seat)) return null;
    const read = bestHand({
      hand: [...p.tiles, p.drawn].map(kindOf),
      melds: p.melds.map(m => ({ type: m.type, kind: kindOf(m.tiles[0]!) })),
      wild: this.wild, seatWind: this.seatWind(seat), roundWind: this.roundWind,
    });
    if (!read) return null;
    const mults: MultKey[] = [];
    if (this.inDuel(seat)) mults.push('duel');
    if (this.source === 'kong') mults.push('gangkai');
    if (this.lastTile) mults.push('haidi');
    // 大吊車: every set laid down, a single real tile left, and the win drawn to it.
    if (p.melds.length === 4 && p.tiles.length === 1 && !this.isWild(p.tiles[0]!)) mults.push('diaoche');
    return { ...read, mults, total: multiply(read.base, mults) };
  }

  /** In a duel only its members pay and are paid; otherwise all three others pay. */
  payers(winner: number) {
    const others = [0, 1, 2, 3].filter(s => s !== winner);
    return this.inDuel(winner) ? others.filter(s => this.inDuel(s)) : others;
  }

  private win(seat: number) {
    const p = this.ownTurn(seat);
    const score = this.winScore(seat);
    if (!score) throw new RoomError('That is not allowed now');
    const deltas = Array<number>(SEATS).fill(0);
    for (const s of this.payers(seat)) { deltas[s]! -= score.total; deltas[seat]! += score.total; }
    const winTile = p.drawn!;
    this.mark('win', seat, winTile);
    this.step = 'done';
    this.result = { winner: seat, hand: [...p.tiles, winTile], melds: p.melds, winTile, score, deltas, robbedFrom: null };
  }

  /* Playing for someone who is away, or sitting out a duel. */

  /** Does the plainest thing for whoever the hand is waiting on: roll, discard the tile drawn, pass, or stay out. */
  autoAct(seats = this.waitingOn()) {
    for (const seat of seats) {
      if (this.over) return;
      switch (this.step) {
        case 'roll': this.roll(seat); break;
        case 'act': {
          const p = this.players[seat]!;
          if (this.turn !== seat) break;
          this.discard(seat, p.drawn ?? p.tiles.at(-1)!);
          break;
        }
        case 'claim': if (this.claim?.deciding.has(seat)) this.pass(seat); break;
        case 'duel': if (this.duel?.asking.includes(seat)) this.answerDuel(seat, false); break;
      }
    }
  }
}

/** A match: hands one after another, the dealer staying on a win or a drawn hand and moving on otherwise. */
export class MahjongMatch {
  scores = Array<number>(SEATS).fill(0);
  dealer = 0;
  /** How many times the deal has moved on; every four is a round of the table. */
  private moves = 0;
  handsPlayed = 0;
  hand: MahjongHand;
  over = false;

  constructor(readonly ids: string[], private rounds: number, private random: (below: number) => number, private rig?: (n: number) => Rig) {
    this.hand = this.newHand();
  }

  get roundWind() { return Math.floor(this.moves / SEATS) % SEATS; }

  private newHand() {
    return new MahjongHand(this.ids, this.dealer, this.roundWind, this.random, this.rig?.(this.handsPlayed) ?? {});
  }

  act(seat: number, action: MahjongAction) {
    if (this.over) throw new RoomError('That is not allowed now');
    // The next dealer's roll starts the next hand.
    if (this.hand.over && action.type === 'roll') {
      this.hand = this.newHand();
    }
    this.hand.act(seat, action);
    this.afterPlay();
  }

  expireClaims() {
    this.hand.expireClaims();
    this.afterPlay();
  }

  autoAct(seats?: number[]) {
    if (this.over) return;
    if (this.hand.over) { this.hand = this.newHand(); }
    this.hand.autoAct(seats);
    this.afterPlay();
  }

  /** Once a hand ends: scores move, the deal passes on unless the dealer won or nobody did, and the match may end. */
  private afterPlay() {
    const h = this.hand;
    if (!h.over || h.result === null || h.counted) return;
    h.counted = true;
    this.handsPlayed++;
    h.result.deltas.forEach((d, s) => { this.scores[s]! += d; });
    if (h.result.winner !== null && h.result.winner !== h.dealer) {
      this.moves++;
      this.dealer = next(this.dealer);
      if (this.moves >= this.rounds * SEATS) this.over = true;
    }
  }

  /** Who the match is waiting on: the next dealer once a hand is over. */
  waitingOn() { return this.over ? [] : this.hand.over ? [this.dealer] : this.hand.waitingOn(); }
}
