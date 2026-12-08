import type { Message } from './messages.ts';
import type { ChessBoard, PromoteTo } from './chess.ts';
import type { Board, Side } from './types.ts';
import type { PokerAction, TableSettings, TableView } from './poker.ts';

export type GameId = 'xiangqi' | 'chess';
export const GAMES: readonly GameId[] = ['xiangqi', 'chess'];
/** A move in either game. Squares are numbered by each game's board; `promote` is chess only. */
export interface Move { from: number; to: number; promote?: PromoteTo }

export interface RoomRules { allowUndo: boolean; allowSpectators: boolean; timer: boolean; secondsPerTurn: number }
export const DEFAULT_RULES: RoomRules = { allowUndo: true, allowSpectators: true, timer: false, secondsPerTurn: 60 };
export const MIN_SECONDS = 10;
export const MAX_SECONDS = 600;
export const DEFAULT_NAME = 'Momo';
export const MAX_NAME = 20;

export type Phase = 'waiting' | 'playing' | 'finished';
/** In Chinese chess a stalemate loses; in chess it draws, as do the last three. */
export type EndReason = 'checkmate' | 'stalemate' | 'resign' | 'timeout' | 'left' | 'material' | 'fifty' | 'repetition';
/** Someone in the room. `key` is a public number; secret player IDs are never shared. */
export interface PersonView { key: number; name: string; side: Side | null; connected: boolean; isHost: boolean }

/** What one player or spectator is told about the room. */
export interface RoomBase {
  code: string;
  phase: Phase;
  rules: RoomRules;
  /** Your side, or null when you are watching. */
  you: Side | null;
  yourKey: number;
  youAreHost: boolean;
  players: PersonView[];
  spectators: PersonView[];
  turn: Side;
  lastMove: Move | null;
  /** Moves played so far. Goes down after an undo. */
  moveCount: number;
  inCheck: boolean;
  /** No winner is a draw. */
  result: { winner: Side | null; reason: EndReason } | null;
  /** Milliseconds left this turn, or null when no clock is running. */
  turnMsLeft: number | null;
  canUndo: boolean;
  undoRequestedBy: Side | null;
  rematchVotes: Side[];
}
export interface XiangqiView extends RoomBase { game: 'xiangqi'; board: Board }
/** In chess the 'red' seat plays White. */
export interface ChessView extends RoomBase { game: 'chess'; board: ChessBoard; castling: string; ep: number | null }
export type RoomView = XiangqiView | ChessView;

export interface Identity { playerId: string; name: string }
export type JoinReply = { ok: true; code: string } | { ok: false; error: Message };

export interface ClientEvents {
  'room:create': (who: Identity & { game?: GameId }, reply: (r: JoinReply) => void) => void;
  'room:join': (who: Identity & { code: string }, reply: (r: JoinReply) => void) => void;
  'room:leave': () => void;
  /** A spectator takes an empty seat. */
  'room:sit': () => void;
  /** The host seats someone, or sends them to watch (null). Swaps with whoever is there. */
  'room:place': (move: { key: number; to: Side | null }) => void;
  'room:rules': (rules: RoomRules) => void;
  'player:rename': (name: string) => void;
  'game:start': () => void;
  'game:move': (move: Move) => void;
  'game:resign': () => void;
  'game:rematch': () => void;
  'undo:request': () => void;
  'undo:respond': (allow: boolean) => void;

  /** Poker tables, alongside two-player rooms. A socket is in one room or one table at a time. */
  'table:create': (who: Identity & { settings?: TableSettings }, reply: (r: JoinReply) => void) => void;
  'table:join': (who: Identity & { code: string }, reply: (r: JoinReply) => void) => void;
  'table:leave': () => void;
  /** Take seat number `seat`, or move to it from another seat. */
  'table:sit': (seat: number) => void;
  /** Get up and watch. */
  'table:stand': () => void;
  'table:settings': (settings: TableSettings) => void;
  'table:rename': (name: string) => void;
  /** The host deals the first hand. Later hands follow by themselves. */
  'table:start': () => void;
  'table:act': (action: PokerAction) => void;
  /** How many times to run the board, by the player ahead after everyone is all-in. */
  'table:runs': (times: number) => void;
  'table:straddle': (on: boolean) => void;
  'table:rebuy': () => void;
  /** At a casual table, put in your blind for the next hand. */
  'table:blind': () => void;
}

export interface ServerEvents {
  'room:state': (room: RoomView) => void;
  'room:error': (message: Message) => void;
  /** You are no longer connected to this room, and why. */
  'room:removed': (message: Message) => void;
  'table:state': (table: TableView) => void;
}
