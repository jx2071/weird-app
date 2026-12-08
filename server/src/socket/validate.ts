import { BIG_BLINDS, DEFAULT_NAME, GAMES, SEAT_COUNTS, STACKS, type TableSettings, type PokerAction, MAX_NAME, MAX_SECONDS, MIN_SECONDS, PROMOTIONS, type GameId, type Identity, type Move, type RoomRules, type Side } from '@xiangqi/shared';
import { RoomError } from '../rooms/Room.ts';

// Anything can arrive over a socket, so every payload is checked here.
const record = (v: unknown): Record<string, unknown> => {
  if (typeof v !== 'object' || v === null) throw new RoomError('Bad request');
  return v as Record<string, unknown>;
};

export function cleanName(v: unknown): string {
  const name = typeof v === 'string' ? v.replace(/\p{C}/gu, '').trim() : '';
  return [...name].slice(0, MAX_NAME).join('') || DEFAULT_NAME;
}
export function cleanIdentity(v: unknown): Identity {
  const { playerId, name } = record(v);
  if (typeof playerId !== 'string' || !/^[0-9a-f]{32}$/.test(playerId)) throw new RoomError('Bad request');
  return { playerId, name: cleanName(name) };
}
export function cleanCode(v: unknown): string {
  const { code } = record(v);
  if (typeof code !== 'string' || !/^\d{6}$/.test(code)) throw new RoomError('Room codes are 6 digits');
  return code;
}
/** A move on a board of `squares` squares. The room then checks it against the game's rules. */
export function cleanMove(v: unknown, squares: number): Move {
  const { from, to, promote } = record(v);
  const square = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 0 && (n as number) < squares;
  if (!square(from) || !square(to)) throw new RoomError('Bad request');
  if (promote === undefined) return { from, to };
  if (!PROMOTIONS.includes(promote as never)) throw new RoomError('Bad request');
  return { from, to, promote: promote as Move['promote'] };
}
/** Which game a new room is for. Older pages do not say, and they only knew Chinese chess. */
export function cleanGame(v: unknown): GameId {
  const { game } = record(v);
  if (game === undefined) return 'xiangqi';
  if (!GAMES.includes(game as GameId)) throw new RoomError('Bad request');
  return game as GameId;
}
export function cleanPlace(v: unknown): { key: number; to: Side | null } {
  const { key, to } = record(v);
  if (!Number.isInteger(key) || (to !== 'red' && to !== 'black' && to !== null)) throw new RoomError('Bad request');
  return { key: key as number, to };
}
export function cleanRules(v: unknown): RoomRules {
  const { allowUndo, allowSpectators, timer, secondsPerTurn: s } = record(v);
  if (typeof allowUndo !== 'boolean' || typeof allowSpectators !== 'boolean' || typeof timer !== 'boolean') throw new RoomError('Bad request');
  if (!Number.isInteger(s) || (s as number) < MIN_SECONDS || (s as number) > MAX_SECONDS) throw new RoomError('Time per turn must be 10 to 600 seconds');
  return { allowUndo, allowSpectators, timer, secondsPerTurn: s as number };
}
/** A table's stakes, each one of the choices offered. Missing on create means the defaults. */
export function cleanTableSettings(v: unknown): TableSettings {
  const { seats, stack, bigBlind, rebuy, multiRun, straddle, casual } = record(v);
  const among = (list: readonly number[], n: unknown): n is number => list.includes(n as number);
  if (!among(SEAT_COUNTS, seats) || !among(STACKS, stack) || !among(BIG_BLINDS, bigBlind)) throw new RoomError('Bad request');
  if (typeof rebuy !== 'boolean' || typeof multiRun !== 'boolean' || typeof straddle !== 'boolean' || typeof casual !== 'boolean') throw new RoomError('Bad request');
  return { seats, stack, bigBlind, rebuy, multiRun, straddle, casual };
}
export function cleanSeat(v: unknown): number {
  if (!Number.isInteger(v)) throw new RoomError('Bad request');
  return v as number;
}
/** A poker move. The hand checks the amounts against the rules. */
export function cleanAction(v: unknown): PokerAction {
  const { type, to } = record(v);
  if (type === 'fold' || type === 'check' || type === 'call') return { type };
  if (type === 'raise' && Number.isInteger(to)) return { type, to: to as number };
  throw new RoomError('Bad request');
}
export function cleanCount(v: unknown): number {
  if (!Number.isInteger(v)) throw new RoomError('Bad request');
  return v as number;
}
