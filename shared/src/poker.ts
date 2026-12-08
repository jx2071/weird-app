// Texas Hold'em tables. A table is not a two-sided room: it has up to nine seats around it.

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
}

export const SEAT_COUNTS = [2, 3, 4, 5, 6, 7, 8, 9] as const;
export const STACKS = [500, 1000, 2000, 5000, 10000] as const;
export const BIG_BLINDS = [10, 20, 50, 100, 200] as const;
export const DEFAULT_TABLE: TableSettings = { seats: 6, stack: 1000, bigBlind: 20, rebuy: true, multiRun: true, straddle: true };

/** Someone at the table. `key` is a public number; secret player IDs are never shared. */
export interface TablePerson { key: number; name: string; connected: boolean; isHost: boolean }
/** A taken seat, with the chips in front of it. */
export interface TableSeat extends TablePerson { stack: number }

/** What one person is told about the table. */
export interface TableView {
  game: 'holdem';
  code: string;
  phase: 'waiting';
  settings: TableSettings;
  /** One entry per seat, clockwise from seat 0. Null is an empty seat. */
  seats: (TableSeat | null)[];
  watchers: TablePerson[];
  yourKey: number;
  youAreHost: boolean;
  /** Your seat number, or null when you are watching. */
  yourSeat: number | null;
}
