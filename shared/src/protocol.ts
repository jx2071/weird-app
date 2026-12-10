import type { Message } from './messages.ts';
import type { ChatMessage } from './chat.ts';
import type { ChessBoard, PromoteTo } from './chess.ts';
import type { Board, Side } from './types.ts';
import type { GomokuBoard } from './gomoku.ts';
import type { PokerAction, TableSettings, TableView } from './poker.ts';
import type { GemsAction, GemsSettings, GemsView } from './gems.ts';
import type { FlightAction, FlightSettings, FlightView } from './flight.ts';
import type { BotLevel } from './gemsBot.ts';
import type { MahjongAction, MahjongSettings, MahjongView } from './mahjong.ts';

export type GameId = 'xiangqi' | 'chess' | 'gomoku';
export const GAMES: readonly GameId[] = ['xiangqi', 'chess', 'gomoku'];
/** A move. Squares are numbered by each game's board; `promote` is chess only. In 五子棋 `from` and `to` are the point the stone goes on. */
export interface Move { from: number; to: number; promote?: PromoteTo }

/** `listed` puts the room on the public list of open rooms; off, it is private and only its code lets people in. */
export interface RoomRules { allowUndo: boolean; allowSpectators: boolean; timer: boolean; secondsPerTurn: number; listed: boolean }
export const DEFAULT_RULES: RoomRules = { allowUndo: true, allowSpectators: true, timer: false, secondsPerTurn: 60, listed: true };
export const MIN_SECONDS = 10;
export const MAX_SECONDS = 600;
export const DEFAULT_NAME = 'Momo';
export const MAX_NAME = 20;

export type Phase = 'waiting' | 'playing' | 'finished';
/** In Chinese chess a stalemate loses; in chess it draws, as do material, fifty and repetition. 五子棋 ends with five in a row, or a full board (a draw). */
export type EndReason = 'checkmate' | 'stalemate' | 'resign' | 'timeout' | 'left' | 'material' | 'fifty' | 'repetition' | 'five' | 'full';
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
/** In 五子棋 the 'red' seat plays Black and moves first. */
export interface GomokuView extends RoomBase { game: 'gomoku'; board: GomokuBoard }
export type RoomView = XiangqiView | ChessView | GomokuView;

/** Every kind of place on the site: the two-player board rooms, and the poker and gems tables. */
export type PlaceKind = GameId | 'holdem' | 'gems' | 'mahjong' | 'flight';
/** One open room as the status page lists it. */
export interface RoomSummary {
  kind: PlaceKind;
  code: string;
  phase: Phase;
  /** People in seats, and how many seats there are. */
  players: number;
  seats: number;
  watching: number;
  host: string;
  /** Private rooms are only listed for an admin. */
  listed: boolean;
  /** No clock on turns: a board room with its timer off, or a casual poker table. Gems is always casual. */
  casual: boolean;
}
export type RoomsReply = { admin: boolean; rooms: RoomSummary[] };
export type AdminReply = { ok: true; token: string } | { ok: false; error: Message };
export type DoneReply = { ok: true } | { ok: false; error: Message };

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
  /** Say something in the room or table you are in. Everyone there gets it as `chat:message`. */
  'chat:send': (text: string) => void;
  /** The room's recent messages, oldest first. */
  'chat:history': (reply: (messages: ChatMessage[]) => void) => void;
  /** The host removes someone who has been away, by their key. */
  'room:remove': (key: number) => void;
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
  /** The host removes someone who has been away, by their key. */
  'table:remove': (key: number) => void;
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

  /** Gems tables. Seats are fixed while a game is played; the host starts each game. */
  'gems:create': (who: Identity & { settings?: GemsSettings }, reply: (r: JoinReply) => void) => void;
  'gems:join': (who: Identity & { code: string }, reply: (r: JoinReply) => void) => void;
  'gems:leave': () => void;
  'gems:sit': (seat: number) => void;
  'gems:stand': () => void;
  'gems:settings': (settings: GemsSettings) => void;
  /** The host removes someone who has been away, by their key. */
  'gems:remove': (key: number) => void;
  'gems:rename': (name: string) => void;
  'gems:start': () => void;
  /** The host puts a computer player in an empty seat. */
  'gems:addBot': (seat: number) => void;
  /** The host sets a computer player's level, by its key. */
  'gems:botLevel': (key: number, level: BotLevel) => void;
  'gems:act': (action: GemsAction) => void;

  /** 飛行棋 tables, run like the gems tables. */
  'fly:create': (who: Identity & { settings?: FlightSettings }, reply: (r: JoinReply) => void) => void;
  'fly:join': (who: Identity & { code: string }, reply: (r: JoinReply) => void) => void;
  'fly:leave': () => void;
  'fly:sit': (seat: number) => void;
  'fly:stand': () => void;
  'fly:settings': (settings: FlightSettings) => void;
  /** The host removes someone, by their key. */
  'fly:remove': (key: number) => void;
  'fly:rename': (name: string) => void;
  'fly:start': () => void;
  /** The host seats a computer player in an empty seat. */
  'fly:addBot': (seat: number) => void;
  'fly:botLevel': (key: number, level: BotLevel) => void;
  'fly:act': (action: FlightAction) => void;

  /** Mahjong tables: four seats, fixed during a match. */
  'mj:create': (who: Identity & { settings?: MahjongSettings }, reply: (r: JoinReply) => void) => void;
  'mj:join': (who: Identity & { code: string }, reply: (r: JoinReply) => void) => void;
  'mj:leave': () => void;
  'mj:sit': (seat: number) => void;
  'mj:stand': () => void;
  'mj:settings': (settings: MahjongSettings) => void;
  /** The host removes someone who has been away, by their key. */
  'mj:remove': (key: number) => void;
  'mj:rename': (name: string) => void;
  'mj:start': () => void;
  'mj:act': (action: MahjongAction) => void;
  /** As a watcher, ask the player in this seat to see their hand. */
  'mj:peek': (seat: number) => void;
  /** As a player, answer a watcher (by key) who asked to see your hand, or take back a yes with allow false. */
  'mj:peekAnswer': (answer: { key: number; allow: boolean }) => void;

  /** The status page: open rooms. An admin token, when valid, also lists private rooms. */
  'rooms:list': (who: { token?: string }, reply: (r: RoomsReply) => void) => void;
  'admin:login': (login: { account: string; password: string }, reply: (r: AdminReply) => void) => void;
  /** An admin closes a room: everyone in it is sent away. */
  'admin:close': (req: { token: string; code: string }, reply: (r: DoneReply) => void) => void;
}

export interface ServerEvents {
  'room:state': (room: RoomView) => void;
  'room:error': (message: Message) => void;
  /** You are no longer connected to this room, and why. */
  'room:removed': (message: Message) => void;
  'table:state': (table: TableView) => void;
  'gems:state': (table: GemsView) => void;
  'fly:state': (table: FlightView) => void;
  'mj:state': (table: MahjongView) => void;
  'chat:message': (message: ChatMessage) => void;
}
