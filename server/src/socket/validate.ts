import { FLIGHT_SEATS, PLANES, type FlightAction, type FlightSettings, BOT_LEVELS, type BotLevel, CLAIM_SECONDS, DEFAULT_MAHJONG, KIND_COUNT, type MahjongAction, type MahjongSettings, GEMS, GEM_SEATS, TARGETS, TIERS, TOKENS, type Gem, type GemsAction, type GemsSettings, type Tokens, BIG_BLINDS, DEFAULT_NAME, GAMES, SEAT_COUNTS, STACKS, type TableSettings, type PokerAction, MAX_CHAT, MAX_NAME, MAX_SECONDS, MIN_SECONDS, PROMOTIONS, type GameId, type Identity, type Move, type RoomRules, type Side } from '@xiangqi/shared';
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
/** A chat message: no control characters, spaces run together, 1 to MAX_CHAT characters. */
export function cleanChat(v: unknown): string {
  const text = typeof v === 'string' ? v.replace(/\p{C}/gu, ' ').replace(/\s+/g, ' ').trim() : '';
  if (!text) throw new RoomError('Bad request');
  return [...text].slice(0, MAX_CHAT).join('');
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
/** Public or private. A page from before the setting existed sends nothing, which means public. */
function cleanListed(v: unknown): boolean {
  if (v === undefined) return true;
  if (typeof v !== 'boolean') throw new RoomError('Bad request');
  return v;
}
export function cleanRules(v: unknown): RoomRules {
  const { allowUndo, allowSpectators, timer, secondsPerTurn: s, listed } = record(v);
  if (typeof allowUndo !== 'boolean' || typeof allowSpectators !== 'boolean' || typeof timer !== 'boolean') throw new RoomError('Bad request');
  if (!Number.isInteger(s) || (s as number) < MIN_SECONDS || (s as number) > MAX_SECONDS) throw new RoomError('Time per turn must be 10 to 600 seconds');
  return { allowUndo, allowSpectators, timer, secondsPerTurn: s as number, listed: cleanListed(listed) };
}
/** A table's stakes, each one of the choices offered. Missing on create means the defaults. */
export function cleanTableSettings(v: unknown): TableSettings {
  const { seats, stack, bigBlind, rebuy, multiRun, straddle, casual, listed } = record(v);
  const among = (list: readonly number[], n: unknown): n is number => list.includes(n as number);
  if (!among(SEAT_COUNTS, seats) || !among(STACKS, stack) || !among(BIG_BLINDS, bigBlind)) throw new RoomError('Bad request');
  if (typeof rebuy !== 'boolean' || typeof multiRun !== 'boolean' || typeof straddle !== 'boolean' || typeof casual !== 'boolean') throw new RoomError('Bad request');
  return { seats, stack, bigBlind, rebuy, multiRun, straddle, casual, listed: cleanListed(listed) };
}
export function cleanSeat(v: unknown): number {
  if (!Number.isInteger(v)) throw new RoomError('Bad request');
  return v as number;
}
/** Someone's key at a table: a small positive whole number. */
export function cleanKey(v: unknown): number {
  if (!Number.isInteger(v) || (v as number) < 1 || (v as number) > 1_000_000) throw new RoomError('Bad request');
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

export function cleanGemsSettings(v: unknown): GemsSettings {
  const { seats, target, listed } = record(v);
  const among = (list: readonly number[], n: unknown): n is number => list.includes(n as number);
  if (!among(GEM_SEATS, seats) || !among(TARGETS, target)) throw new RoomError('Bad request');
  return { seats, target, listed: cleanListed(listed) };
}
export function cleanFlightSettings(v: unknown): FlightSettings {
  const { seats, listed } = record(v);
  if (!FLIGHT_SEATS.includes(seats as never)) throw new RoomError('Bad request');
  return { seats: seats as number, listed: cleanListed(listed) };
}
/** A 飛行棋 move, by shape only: the game checks it against the rules. */
export function cleanFlightAction(v: unknown): FlightAction {
  const a = record(v);
  if (a.type === 'roll') return { type: 'roll' };
  if (a.type === 'move' && Number.isInteger(a.plane) && (a.plane as number) >= 0 && (a.plane as number) < PLANES) return { type: 'move', plane: a.plane as number };
  throw new RoomError('Bad request');
}
export function cleanMahjongSettings(v: unknown): MahjongSettings {
  const { rounds, claimSeconds = DEFAULT_MAHJONG.claimSeconds, listed } = record(v);
  if (rounds !== 1 && rounds !== 4) throw new RoomError('Bad request');
  if (!CLAIM_SECONDS.includes(claimSeconds as never)) throw new RoomError('Bad request');
  return { rounds, claimSeconds: claimSeconds as number, listed: cleanListed(listed) };
}
/** A mahjong move, by shape only: the hand checks it against the rules. */
export function cleanMahjongAction(v: unknown): MahjongAction {
  const a = record(v);
  const tile = (x: unknown) => { if (!Number.isInteger(x) || (x as number) < 0 || (x as number) >= KIND_COUNT * 4) throw new RoomError('Bad request'); return x as number; };
  switch (a.type) {
    case 'roll': case 'win': case 'pass': case 'rob': return { type: a.type };
    case 'discard': return { type: 'discard', tile: tile(a.tile) };
    case 'kong': {
      if (!Number.isInteger(a.kind) || (a.kind as number) < 0 || (a.kind as number) >= KIND_COUNT) throw new RoomError('Bad request');
      return { type: 'kong', kind: a.kind as number };
    }
    case 'claim': {
      if (a.claim !== 'pung' && a.claim !== 'kong' && a.claim !== 'chow') throw new RoomError('Bad request');
      if (a.claim !== 'chow') return { type: 'claim', claim: a.claim };
      if (!Array.isArray(a.tiles) || a.tiles.length !== 2) throw new RoomError('Bad request');
      return { type: 'claim', claim: 'chow', tiles: a.tiles.map(tile) };
    }
    case 'duel':
      if (typeof a.join !== 'boolean') throw new RoomError('Bad request');
      return { type: 'duel', join: a.join };
    default: throw new RoomError('Bad request');
  }
}
/** A gems move, by shape only: the game checks it against the rules. */
export function cleanGemsAction(v: unknown): GemsAction {
  const a = record(v);
  const id = (x: unknown) => { if (typeof x !== 'string' || x.length > 8) throw new RoomError('Bad request'); return x; };
  switch (a.type) {
    case 'take': {
      if (!Array.isArray(a.gems) || a.gems.length > 3 || !a.gems.every(g => GEMS.includes(g as Gem))) throw new RoomError('Bad request');
      return { type: 'take', gems: a.gems as Gem[] };
    }
    case 'reserve': return { type: 'reserve', card: id(a.card) };
    case 'buy': return { type: 'buy', card: id(a.card) };
    case 'patron': return { type: 'patron', id: id(a.id) };
    case 'reserveTop':
      if (!TIERS.includes(a.tier as never)) throw new RoomError('Bad request');
      return { type: 'reserveTop', tier: a.tier as 1 | 2 | 3 };
    case 'discard': {
      const t = record(a.tokens);
      const out = {} as Tokens;
      for (const k of TOKENS) {
        if (!Number.isInteger(t[k]) || (t[k] as number) < 0) throw new RoomError('Bad request');
        out[k] = t[k] as number;
      }
      return { type: 'discard', tokens: out };
    }
    case 'pass': return { type: 'pass' };
    default: throw new RoomError('Bad request');
  }
}

export function cleanBotLevel(v: unknown): BotLevel {
  if (!BOT_LEVELS.includes(v as BotLevel)) throw new RoomError('Bad request');
  return v as BotLevel;
}
