// Texas Hold'em tables. A table is not a two-sided room: it has up to nine seats around it.
import type { Card, HandCategory } from './cards.ts';

/** What the host sets before dealing. The small blind is always half the big blind. */
export interface TableSettings {
  seats: number;
  stack: number;
  bigBlind: number;
  /** Players may buy back in for the starting chips. */
  rebuy: boolean;
  /** When everyone left is all-in, the player ahead at that moment chooses how many times to run the rest of the board. */
  multiRun: boolean;
  /** The player after the big blind may post double the big blind before the deal. */
  straddle: boolean;
  /** A casual game: no clock on anyone's turn. */
  casual: boolean;
  /** Shown on the public list of open rooms. Off makes the table private: only its code lets people in. */
  listed: boolean;
}

export const SEAT_COUNTS = [2, 3, 4, 5, 6, 7, 8, 9] as const;
export const STACKS = [100, 200, 500, 1000, 2000, 5000, 10000] as const;
export const BIG_BLINDS = [2, 4, 10, 20, 50, 100, 200] as const;
/** The most times the board can be run after everyone is all-in. */
export const MAX_RUNS = 3;
export const DEFAULT_TABLE: TableSettings = { seats: 8, stack: 200, bigBlind: 2, rebuy: true, multiRun: true, straddle: true, casual: false, listed: true };

/** Someone at the table. `key` is a public number; secret player IDs are never shared. */
export interface TablePerson { key: number; name: string; connected: boolean; isHost: boolean; /** A computer player, and how well it plays. */ bot?: 'easy' | 'normal' | 'hard' }
/** What a player did last in this betting round, shown by their seat. */
export type SeatAction = 'sb' | 'bb' | 'straddle' | 'fold' | 'check' | 'call' | 'bet' | 'raise' | 'allIn';

/** A taken seat, with the chips in front of it and its part in the current hand. */
export interface TableSeat extends TablePerson {
  stack: number;
  /** Dealt into the current hand. */
  inHand: boolean;
  folded: boolean;
  allIn: boolean;
  /** Chips put in during this betting round, in front of the seat. */
  bet: number;
  /** Your own cards (folded or not), or anyone's at a showdown. Null entries are cards face down. Null when not in the hand, or folded and not yours. */
  cards: (Card | null)[] | null;
  last: SeatAction | null;
  /** Chips won in the hand just finished. */
  won: number | null;
  /** Seated with no chips, or not connected: left out of the next deal. */
  sittingOut: boolean;
}

export type Street = 'preflop' | 'flop' | 'turn' | 'river' | 'runChoice' | 'done';

/** One run of the board and who won on it, with each shown hand's name. */
export interface RunResult { board: Card[]; winners: number[]; hands: { seat: number; category: HandCategory }[] }

export interface HandView {
  number: number;
  street: Street;
  /** Seat numbers. */
  button: number;
  smallBlind: number | null;
  bigBlind: number;
  straddle: number | null;
  /** The board, or several boards once it has been run more than once. */
  boards: Card[][];
  /** Chips in the middle from finished betting rounds. */
  pot: number;
  toAct: number | null;
  /** Milliseconds left for the seat to act (or to choose runs). */
  msLeft: number | null;
  /** Who is choosing how many times to run the board, after everyone is all-in. */
  runChooser: number | null;
  /** How the hand ended. Null while it is being played. */
  result: { uncontested: boolean; runs: RunResult[] } | null;
}

/** What you may do, when it is your turn. */
export interface YourMove { toCall: number; canCheck: boolean; canRaise: boolean; minRaiseTo: number; maxRaiseTo: number; pot: number }

export type PokerAction = { type: 'fold' } | { type: 'check' } | { type: 'call' } | { type: 'raise'; to: number };

/** One line of the scoreboard: everyone who has bought in at this table, including those who left. */
export interface ScoreRow {
  name: string;
  /** Chips now, at the table or kept while away. */
  chips: number;
  /** Every buy-in added up: the first one and any buying back in. */
  bought: number;
  /** Still at the table. */
  here: boolean;
  you: boolean;
}

/** A player in the last finished hand, shown when they held their cards to the end, or when it is you. */
export interface LastHandPlayer {
  seat: number;
  name: string;
  /** Null when the cards were not shown: folded, or won without a showdown. */
  cards: Card[] | null;
  folded: boolean;
  /** Chips collected from the pot. */
  won: number;
  you: boolean;
}

/** The last hand that finished, to look back on. */
export interface LastHand {
  number: number;
  boards: Card[][];
  uncontested: boolean;
  runs: RunResult[];
  players: LastHandPlayer[];
}

/** What one person is told about the table. */
export interface TableView {
  game: 'holdem';
  code: string;
  /** Waiting until the host starts; after that hands are dealt one after another. */
  phase: 'waiting' | 'playing';
  /** Playing, but fewer than two people can be dealt in. */
  paused: boolean;
  settings: TableSettings;
  /** One entry per seat, clockwise from seat 0. Null is an empty seat. */
  seats: (TableSeat | null)[];
  watchers: TablePerson[];
  hand: HandView | null;
  yourKey: number;
  youAreHost: boolean;
  /** Your seat number, or null when you are watching. */
  yourSeat: number | null;
  /** Your chips while you are standing, kept for when you sit again. Null before your first buy-in. */
  yourStack: number | null;
  you: YourMove | null;
  /** You will straddle when you are next after the big blind. */
  yourStraddle: boolean;
  /** You asked to stand up and will once this hand ends. */
  yourStandPending: boolean;
  /** Milliseconds until the next hand is dealt, while one is coming. */
  nextDealMs: number | null;
  canRebuy: boolean;
  scores: ScoreRow[];
  lastHand: LastHand | null;
  /** At a casual table between hands: the next hand's blind seats, and which have put their blind in. */
  blinds: { small: number; big: number; ready: number[] } | null;
}

/** A seat's place in the hand, from the button round the table. */
export type Position = 'D' | 'SB' | 'BB' | 'UTG' | 'UTG+1' | 'MP' | 'LJ' | 'HJ' | 'CO';
/** The seats between the big blind and the button, named by how many there are (up to nine players). */
const MIDDLE: Record<number, Position[]> = {
  0: [], 1: ['UTG'], 2: ['UTG', 'CO'], 3: ['UTG', 'HJ', 'CO'], 4: ['UTG', 'MP', 'HJ', 'CO'],
  5: ['UTG', 'UTG+1', 'MP', 'HJ', 'CO'], 6: ['UTG', 'UTG+1', 'MP', 'LJ', 'HJ', 'CO'],
};

/**
 * Every dealt-in seat's positions, by seat number. Play goes up the seat numbers from the button.
 * Heads-up the button is also the small blind, so that seat gets both.
 */
export function seatPositions(dealt: readonly number[], button: number): Map<number, Position[]> {
  const order = [...dealt].sort((a, b) => a - b);
  const b = order.indexOf(button);
  const out = new Map<number, Position[]>();
  if (b < 0 || order.length < 2) return out;
  const from = (k: number) => order[(b + k) % order.length]!;
  if (order.length === 2) {
    out.set(from(0), ['D', 'SB']);
    out.set(from(1), ['BB']);
    return out;
  }
  out.set(from(0), ['D']);
  out.set(from(1), ['SB']);
  out.set(from(2), ['BB']);
  (MIDDLE[order.length - 3] ?? []).forEach((p, k) => out.set(from(3 + k), [p]));
  return out;
}
