import { other, type Side } from './types.ts';

/*
 * 五子棋 on a 15 by 15 board. Stones go on the points where lines cross. The first seat ('red') plays Black and moves
 * first; the other plays White. Five or more in a row wins, across, down or on a diagonal. A full board is a draw.
 */

export const GOMOKU_SIZE = 15;
export const GOMOKU_POINTS = GOMOKU_SIZE * GOMOKU_SIZE;
/** Points marked with a dot: 天元 in the middle and the four star points. */
export const GOMOKU_STARS: readonly number[] = [[3, 3], [3, 11], [7, 7], [11, 3], [11, 11]].map(([r, c]) => r! * GOMOKU_SIZE + c!);

/** Who placed the stone on each point, row by row; null when empty. */
export type GomokuBoard = readonly (Side | null)[];
export interface GomokuPosition { board: GomokuBoard; turn: Side; last: number | null }

export const gomokuStart = (): GomokuPosition => ({ board: Array<Side | null>(GOMOKU_POINTS).fill(null), turn: 'red', last: null });

/** The position after the side to move places a stone here, or null when the point is taken or off the board. */
export function gomokuPlay(pos: GomokuPosition, point: number): GomokuPosition | null {
  if (!Number.isInteger(point) || point < 0 || point >= GOMOKU_POINTS || pos.board[point] !== null) return null;
  const board = [...pos.board];
  board[point] = pos.turn;
  return { board, turn: other(pos.turn), last: point };
}

const DIRECTIONS = [[0, 1], [1, 0], [1, 1], [1, -1]] as const;

/** The longest run of one colour through this point, in order, when it is five or more; otherwise null. */
export function fiveThrough(board: GomokuBoard, point: number): number[] | null {
  const side = board[point];
  if (!side) return null;
  const r = Math.floor(point / GOMOKU_SIZE), c = point % GOMOKU_SIZE;
  const on = (rr: number, cc: number) => rr >= 0 && rr < GOMOKU_SIZE && cc >= 0 && cc < GOMOKU_SIZE && board[rr * GOMOKU_SIZE + cc] === side;
  let best: number[] | null = null;
  for (const [dr, dc] of DIRECTIONS) {
    let start = 0;
    while (on(r - (start + 1) * dr, c - (start + 1) * dc)) start++;
    let end = 0;
    while (on(r + (end + 1) * dr, c + (end + 1) * dc)) end++;
    if (start + end + 1 < 5) continue;
    const line = Array.from({ length: start + end + 1 }, (_, i) => (r + (i - start) * dr) * GOMOKU_SIZE + (c + (i - start) * dc));
    if (!best || line.length > best.length) best = line;
  }
  return best;
}

/** How the game stands after the last stone: its side wins with five, a full board draws, otherwise play goes on. */
export function gomokuOutcome(pos: GomokuPosition): { winner: Side | null; reason: 'five' | 'full' } | null {
  if (pos.last !== null && fiveThrough(pos.board, pos.last)) return { winner: pos.board[pos.last]!, reason: 'five' };
  if (pos.board.every(s => s !== null)) return { winner: null, reason: 'full' };
  return null;
}
