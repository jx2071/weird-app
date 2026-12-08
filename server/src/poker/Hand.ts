import {
  MAX_RUNS, compareHands, evaluate,
  type Card, type PokerAction, type RunResult, type SeatAction, type Street, type YourMove,
} from '@xiangqi/shared';
import { RoomError } from '../rooms/Room.ts';

export interface HandPlayer {
  id: string;
  seat: number;
  stack: number;
  /** Put in during this betting round. */
  bet: number;
  /** Put in during earlier betting rounds. */
  committed: number;
  cards: Card[];
  folded: boolean;
  allIn: boolean;
  /** Has acted since the last full raise. A player who has may only call or fold an all-in that is short of a full raise. */
  acted: boolean;
  last: SeatAction | null;
}

export interface Pot { amount: number; seats: number[] }
export interface HandResult {
  /** Everyone else folded, so no cards were shown. */
  uncontested: boolean;
  runs: RunResult[];
  /** Chips each seat takes from the middle. */
  awards: Map<number, number>;
}

export interface Dealt { id: string; seat: number; stack: number }
export interface HandSetup {
  players: Dealt[];
  button: number;
  bigBlind: number;
  /** Seats that will straddle when they are next after the big blind. */
  straddlers: number[];
  multiRun: boolean;
  deck: Card[];
}

/**
 * One hand of no-limit Texas Hold'em, from the blinds to the chips being paid out.
 * The table drives it: it calls `act` for whoever is to act, and reads the state to tell everyone.
 */
export class Hand {
  readonly players: HandPlayer[];
  board: Card[] = [];
  street: Street = 'preflop';
  /** Index into `players` of who acts next, or -1. */
  toAct = -1;
  currentBet = 0;
  /** The size of the last full raise, which the next raise must at least match. */
  lastRaise: number;
  readonly button: number;
  readonly smallBlind: number | null;
  readonly bigBlindSeat: number;
  readonly straddle: number | null = null;
  /** Index of the player choosing how many runs, while street is 'runChoice'. */
  runChooser = -1;
  result: HandResult | null = null;
  private deck: Card[];
  private multiRun: boolean;
  /** The big blind's size: the smallest bet after the flop. */
  private bb: number;

  constructor({ players, button, bigBlind, straddlers, multiRun, deck }: HandSetup) {
    this.deck = [...deck];
    this.multiRun = multiRun;
    this.bb = bigBlind;
    this.lastRaise = bigBlind;
    this.players = [...players].sort((a, b) => a.seat - b.seat).map(p => ({
      id: p.id, seat: p.seat, stack: p.stack, bet: 0, committed: 0, cards: [], folded: false, allIn: false, acted: false, last: null,
    }));
    const n = this.players.length;
    if (n < 2) throw new Error('A hand needs two players');
    const b = this.players.findIndex(p => p.seat === button);
    if (b < 0) throw new Error('The button must be on a player');
    this.button = button;
    // Heads-up, the button is the small blind and acts first before the flop.
    const sb = n === 2 ? b : (b + 1) % n;
    const bb = (sb + 1) % n;
    this.smallBlind = this.players[sb]!.seat;
    this.bigBlindSeat = this.players[bb]!.seat;
    this.post(sb, bigBlind / 2, 'sb');
    this.post(bb, bigBlind, 'bb');
    let last = bb;
    const st = (bb + 1) % n;
    if (n >= 3 && st !== b && straddlers.includes(this.players[st]!.seat)) {
      this.post(st, bigBlind * 2, 'straddle');
      this.straddle = this.players[st]!.seat;
      last = st;
    }
    // A short blind still leaves the full big blind to call, and a straddle is a raise.
    this.currentBet = Math.max(bigBlind, ...this.players.map(p => p.bet));
    this.lastRaise = this.currentBet;
    for (let round = 0; round < 2; round++) for (let i = 1; i <= n; i++) this.players[(b + i) % n]!.cards.push(this.draw());
    this.toAct = last;
    this.next();
  }

  private draw(): Card {
    const card = this.deck.shift();
    if (!card) throw new Error('The deck ran out');
    return card;
  }

  private put(p: HandPlayer, amount: number) {
    const chips = Math.min(amount, p.stack);
    p.stack -= chips;
    p.bet += chips;
    if (p.stack === 0) p.allIn = true;
  }

  private post(i: number, amount: number, label: SeatAction) {
    const p = this.players[i]!;
    this.put(p, amount);
    p.last = p.allIn ? 'allIn' : label;
  }

  private get live() { return this.players.filter(p => !p.folded); }
  private needsToAct = (p: HandPlayer) => !p.folded && !p.allIn && (!p.acted || p.bet < this.currentBet);
  /** Everything in the middle and in front of the seats. */
  get total() { return this.players.reduce((sum, p) => sum + p.committed + p.bet, 0); }
  /** Chips in the middle from finished rounds. */
  get pot() { return this.players.reduce((sum, p) => sum + p.committed, 0); }
  get over() { return this.street === 'done'; }
  seatToAct() { return this.toAct >= 0 ? this.players[this.toAct]!.seat : null; }
  chooserSeat() { return this.street === 'runChoice' ? this.players[this.runChooser]!.seat : null; }
  player(seat: number) { return this.players.find(p => p.seat === seat); }

  /** What the player at `seat` may do, if it is their turn. */
  options(seat: number): YourMove | null {
    if (this.seatToAct() !== seat) return null;
    const p = this.players[this.toAct]!;
    const toCall = Math.min(this.currentBet - p.bet, p.stack);
    const most = p.bet + p.stack;
    return {
      toCall,
      canCheck: toCall === 0,
      canRaise: !p.acted && p.stack > this.currentBet - p.bet,
      minRaiseTo: Math.min(this.currentBet + this.lastRaise, most),
      maxRaiseTo: most,
      pot: this.total,
    };
  }

  act(seat: number, action: PokerAction) {
    const can = this.options(seat);
    if (!can) throw new RoomError('It is not your turn');
    const p = this.players[this.toAct]!;
    switch (action.type) {
      case 'fold':
        p.folded = true;
        p.last = 'fold';
        break;
      case 'check':
        if (!can.canCheck) throw new RoomError('That is not allowed now');
        p.last = 'check';
        break;
      case 'call':
        if (can.canCheck) throw new RoomError('That is not allowed now');
        this.put(p, can.toCall);
        p.last = p.allIn ? 'allIn' : 'call';
        break;
      case 'raise': {
        const to = action.to;
        if (!can.canRaise || !Number.isInteger(to) || to > can.maxRaiseTo || to <= this.currentBet) throw new RoomError('That is not allowed now');
        if (to < can.minRaiseTo && to !== can.maxRaiseTo) throw new RoomError('Raise to at least the minimum');
        const opened = this.currentBet === 0;
        this.put(p, to - p.bet);
        if (to - this.currentBet >= this.lastRaise) {
          // A full raise: everyone else may act again, and may raise again.
          this.lastRaise = to - this.currentBet;
          for (const other of this.players) if (other !== p) other.acted = false;
        }
        this.currentBet = to;
        p.last = p.allIn ? 'allIn' : opened ? 'bet' : 'raise';
        break;
      }
    }
    p.acted = true;
    this.next();
  }

  /** Someone who stands up or leaves gives up their hand, in turn or not. */
  fold(seat: number) {
    const p = this.player(seat);
    if (!p || p.folded || this.over) return;
    if (this.seatToAct() === seat) return this.act(seat, { type: 'fold' });
    p.folded = true;
    p.last = 'fold';
    if (this.live.length === 1) this.finish();
    else if (this.street === 'runChoice' && this.players[this.runChooser] === p) this.runChooser = this.leader();
  }

  /** Time ran out: check if that is free, otherwise fold. For the run choice, run it once. */
  timeout() {
    if (this.street === 'runChoice') return this.chooseRuns(this.chooserSeat()!, 1);
    const seat = this.seatToAct();
    if (seat === null) return;
    this.act(seat, { type: this.options(seat)!.canCheck ? 'check' : 'fold' });
  }

  /** The next player to act this round, or the end of the round. */
  private next() {
    if (this.live.length === 1) return this.finish();
    const n = this.players.length;
    for (let i = 1; i <= n; i++) {
      const j = (this.toAct + i) % n;
      if (this.needsToAct(this.players[j]!)) { this.toAct = j; return; }
    }
    this.endRound();
  }

  private endRound() {
    for (const p of this.players) {
      p.committed += p.bet;
      p.bet = 0;
      p.acted = false;
      if (!p.folded && !p.allIn) p.last = null;
    }
    this.currentBet = 0;
    this.lastRaise = this.bb;
    this.toAct = -1;
    if (this.street === 'river') return this.showdown([this.board]);
    const able = this.live.filter(p => !p.allIn);
    if (able.length <= 1) {
      // Nobody can bet any more: the rest of the board is dealt out.
      if (this.multiRun && this.board.length < 5) {
        this.street = 'runChoice';
        this.runChooser = this.leader();
        return;
      }
      return this.showdown([this.runOut()]);
    }
    this.street = this.street === 'preflop' ? 'flop' : this.street === 'flop' ? 'turn' : 'river';
    this.board.push(...Array.from({ length: this.street === 'flop' ? 3 : 1 }, () => this.draw()));
    const b = this.players.findIndex(p => p.seat === this.button);
    this.toAct = b;
    this.next();
  }

  /** The player with the best hand right now, who chooses how many times to run the board. */
  private leader() {
    let best = -1;
    for (const [i, p] of this.players.entries()) {
      if (p.folded) continue;
      if (best < 0 || compareHands(evaluate([...p.cards, ...this.board]), evaluate([...this.players[best]!.cards, ...this.board])) > 0) best = i;
    }
    return best;
  }

  chooseRuns(seat: number, times: number) {
    if (this.street !== 'runChoice' || this.chooserSeat() !== seat) throw new RoomError('That is not allowed now');
    if (!Number.isInteger(times) || times < 1 || times > MAX_RUNS) throw new RoomError('Bad request');
    this.showdown(Array.from({ length: times }, () => this.runOut()));
  }

  /** The board dealt out to five cards from the deck, for one run. */
  private runOut(): Card[] {
    return [...this.board, ...Array.from({ length: 5 - this.board.length }, () => this.draw())];
  }

  /** Main and side pots: each holds what everyone put in up to one all-in level, for those still in at that level. */
  pots(): Pot[] {
    const levels = [...new Set(this.players.filter(p => !p.folded).map(p => p.committed))].sort((a, b) => a - b);
    const pots: Pot[] = [];
    let below = 0;
    for (const level of levels) {
      const amount = this.players.reduce((sum, p) => sum + Math.max(0, Math.min(p.committed, level) - below), 0);
      const seats = this.players.filter(p => !p.folded && p.committed >= level).map(p => p.seat);
      const last = pots.at(-1);
      if (last && last.seats.length === seats.length) last.amount += amount;
      else pots.push({ amount, seats });
      below = level;
    }
    // Chips put in by folded players above the highest live level go to the last pot.
    const rest = this.players.reduce((sum, p) => sum + Math.max(0, p.committed - below), 0);
    if (rest && pots.length) pots.at(-1)!.amount += rest;
    return pots;
  }

  /** Splits `amount` among `seats`; odd chips go first to the seat closest to the left of the button. */
  private split(amount: number, seats: number[], awards: Map<number, number>) {
    const order = [...seats].sort((a, b) => this.fromButton(a) - this.fromButton(b));
    const share = Math.floor(amount / order.length);
    let odd = amount - share * order.length;
    for (const seat of order) {
      awards.set(seat, (awards.get(seat) ?? 0) + share + (odd > 0 ? 1 : 0));
      odd--;
    }
  }
  private fromButton(seat: number) {
    const n = this.players.length;
    const b = this.players.findIndex(p => p.seat === this.button);
    return (this.players.findIndex(p => p.seat === seat) - b - 1 + n) % n;
  }

  private showdown(boards: Card[][]) {
    for (const p of this.players) { p.committed += p.bet; p.bet = 0; }
    const awards = new Map<number, number>();
    const pots = this.pots();
    const live = this.players.filter(p => !p.folded);
    const valued = boards.map(board => new Map(live.map(p => [p.seat, evaluate([...p.cards, ...board])])));
    const runs: RunResult[] = boards.map((board, r) => ({
      board, winners: [], hands: live.map(p => ({ seat: p.seat, category: valued[r]!.get(p.seat)!.category })),
    }));
    for (const pot of pots) {
      // Each run plays for an equal part of every pot; the first run takes what does not divide.
      const part = Math.floor(pot.amount / runs.length);
      runs.forEach((run, r) => {
        const values = valued[r]!;
        const best = pot.seats.reduce((a, b) => (compareHands(values.get(b)!, values.get(a)!) > 0 ? b : a));
        const winners = pot.seats.filter(s => compareHands(values.get(s)!, values.get(best)!) === 0);
        this.split(r === 0 ? pot.amount - part * (runs.length - 1) : part, winners, awards);
        for (const w of winners) if (!run.winners.includes(w)) run.winners.push(w);
      });
    }
    this.board = boards[0]!;
    this.settle({ uncontested: false, runs, awards });
  }

  /** Everyone else folded: the last player takes everything without showing. */
  private finish() {
    for (const p of this.players) { p.committed += p.bet; p.bet = 0; }
    const winner = this.live[0]!;
    this.settle({ uncontested: true, runs: [{ board: this.board, winners: [winner.seat], hands: [] }], awards: new Map([[winner.seat, this.pot]]) });
  }

  private settle(result: HandResult) {
    for (const [seat, chips] of result.awards) this.player(seat)!.stack += chips;
    this.result = result;
    this.street = 'done';
    this.toAct = -1;
    this.runChooser = -1;
  }
}
