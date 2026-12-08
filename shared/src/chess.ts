import { other, type Side } from './types.ts';

/**
 * Chess. Seats are shared with Chinese chess, so the 'red' seat plays White and moves first.
 * 64 squares, row by row. Index = row * 8 + column. Row 0 is Black's back rank (rank 8), row 7 is White's (rank 1).
 */
export type ChessType = 'king' | 'queen' | 'rook' | 'bishop' | 'knight' | 'pawn';
export type PromoteTo = 'queen' | 'rook' | 'bishop' | 'knight';
export const PROMOTIONS: readonly PromoteTo[] = ['queen', 'rook', 'bishop', 'knight'];
export interface ChessPiece { id: string; side: Side; type: ChessType }
export type ChessBoard = readonly (ChessPiece | null)[];
export interface ChessMove { from: number; to: number; promote?: PromoteTo }

export interface ChessPosition {
  board: ChessBoard;
  turn: Side;
  /** Castling still allowed, from 'KQkq': K and Q for White, k and q for Black. */
  castling: string;
  /** The square a pawn skipped over on the last move, where it can be taken en passant. */
  ep: number | null;
  /** Moves since the last capture or pawn move, for the fifty-move rule. */
  halfmove: number;
}

export const chessCol = (i: number) => i % 8;
export const chessRow = (i: number) => Math.floor(i / 8);
const sq = (c: number, r: number) => r * 8 + c;
const onBoard = (c: number, r: number) => c >= 0 && c < 8 && r >= 0 && r < 8;
/** Which way a side's pawns go, in rows. */
const ahead = (side: Side) => (side === 'red' ? -1 : 1);
const homeRow = (side: Side) => (side === 'red' ? 7 : 0);

const BACK: ChessType[] = ['rook', 'knight', 'bishop', 'queen', 'king', 'bishop', 'knight', 'rook'];

export function chessStart(): ChessPosition {
  const board: (ChessPiece | null)[] = Array(64).fill(null);
  for (const side of ['red', 'black'] as const) {
    const back = homeRow(side), pawns = back + ahead(side);
    BACK.forEach((type, c) => { board[sq(c, back)] = { id: `${side}-${type}-${c}`, side, type }; });
    for (let c = 0; c < 8; c++) board[sq(c, pawns)] = { id: `${side}-pawn-${c}`, side, type: 'pawn' };
  }
  return { board, turn: 'red', castling: 'KQkq', ep: null, halfmove: 0 };
}

const KNIGHT = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]] as const;
const KING = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]] as const;
const ROOK = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
const BISHOP = [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const;

/** Whether any piece of `by` attacks square `at`. */
export function attacked(board: ChessBoard, at: number, by: Side): boolean {
  const c = chessCol(at), r = chessRow(at);
  const is = (x: number, y: number, ...types: ChessType[]) => {
    if (!onBoard(x, y)) return false;
    const p = board[sq(x, y)];
    return p?.side === by && types.includes(p.type);
  };
  // A pawn attacks diagonally forward, so look one row back from its point of view.
  const pr = r - ahead(by);
  if (is(c - 1, pr, 'pawn') || is(c + 1, pr, 'pawn')) return true;
  if (KNIGHT.some(([dx, dy]) => is(c + dx, r + dy, 'knight'))) return true;
  if (KING.some(([dx, dy]) => is(c + dx, r + dy, 'king'))) return true;
  const slide = (dirs: readonly (readonly [number, number])[], types: ChessType[]) => dirs.some(([dx, dy]) => {
    for (let x = c + dx, y = r + dy; onBoard(x, y); x += dx, y += dy) {
      const p = board[sq(x, y)];
      if (p) return p.side === by && types.includes(p.type);
    }
    return false;
  });
  return slide(ROOK, ['rook', 'queen']) || slide(BISHOP, ['bishop', 'queen']);
}

export const findKing = (board: ChessBoard, side: Side) => board.findIndex(p => p?.side === side && p.type === 'king');
export const chessInCheck = (pos: ChessPosition) => attacked(pos.board, findKing(pos.board, pos.turn), other(pos.turn));

/** Squares the piece can reach by how it moves, ignoring whether that leaves its own king attacked. */
function reach(pos: ChessPosition, from: number): number[] {
  const { board } = pos;
  const piece = board[from];
  if (!piece) return [];
  const { side, type } = piece;
  const c = chessCol(from), r = chessRow(from);
  const out: number[] = [];
  const add = (x: number, y: number) => { if (onBoard(x, y) && board[sq(x, y)]?.side !== side) out.push(sq(x, y)); };
  const slide = (dirs: readonly (readonly [number, number])[]) => {
    for (const [dx, dy] of dirs) {
      for (let x = c + dx, y = r + dy; onBoard(x, y); x += dx, y += dy) {
        const hit = board[sq(x, y)];
        if (hit?.side !== side) out.push(sq(x, y));
        if (hit) break;
      }
    }
  };
  switch (type) {
    case 'pawn': {
      const d = ahead(side), y = r + d;
      if (onBoard(c, y) && !board[sq(c, y)]) {
        out.push(sq(c, y));
        if (r === homeRow(side) + d && !board[sq(c, y + d)]) out.push(sq(c, y + d));
      }
      for (const x of [c - 1, c + 1]) {
        if (!onBoard(x, y)) continue;
        const target = board[sq(x, y)];
        if ((target && target.side !== side) || sq(x, y) === pos.ep) out.push(sq(x, y));
      }
      break;
    }
    case 'knight': for (const [dx, dy] of KNIGHT) add(c + dx, r + dy); break;
    case 'bishop': slide(BISHOP); break;
    case 'rook': slide(ROOK); break;
    case 'queen': slide(ROOK); slide(BISHOP); break;
    case 'king': {
      for (const [dx, dy] of KING) add(c + dx, r + dy);
      // Castling: rights kept, squares between empty, and the king never passes through or lands on an attacked square.
      const row = homeRow(side), enemy = other(side);
      if (from !== sq(4, row) || attacked(board, from, enemy)) break;
      const [kingSide, queenSide] = side === 'red' ? ['K', 'Q'] : ['k', 'q'];
      const empty = (...cols: number[]) => cols.every(x => !board[sq(x, row)]);
      const safe = (...cols: number[]) => cols.every(x => !attacked(board, sq(x, row), enemy));
      if (pos.castling.includes(kingSide!) && empty(5, 6) && safe(5, 6)) out.push(sq(6, row));
      if (pos.castling.includes(queenSide!) && empty(1, 2, 3) && safe(3, 2)) out.push(sq(2, row));
      break;
    }
  }
  return out;
}

/** True when the pawn on `from` would reach the last rank by moving to `to`. */
export function isPromotion(board: ChessBoard, from: number, to: number): boolean {
  const p = board[from];
  return p?.type === 'pawn' && chessRow(to) === homeRow(other(p.side));
}

/** The position after a move. Assumes the move is legal; a promotion without a choice becomes a queen. */
export function chessApply(pos: ChessPosition, { from, to, promote }: ChessMove): ChessPosition {
  const board = [...pos.board];
  const piece = board[from]!;
  const { side } = piece;
  const captured = board[to];
  board[to] = piece;
  board[from] = null;

  if (piece.type === 'pawn') {
    if (to === pos.ep) board[to - ahead(side) * 8] = null; // en passant takes the pawn beside
    if (isPromotion(pos.board, from, to)) board[to] = { ...piece, type: promote ?? 'queen' };
  }
  if (piece.type === 'king' && Math.abs(to - from) === 2) {
    const row = chessRow(from), kingSide = to > from;
    const rookFrom = sq(kingSide ? 7 : 0, row), rookTo = sq(kingSide ? 5 : 3, row);
    board[rookTo] = board[rookFrom] ?? null;
    board[rookFrom] = null;
  }

  // A king or rook that moves, or a rook taken on its corner, ends that castling.
  const corner: Record<number, string> = { [sq(7, 7)]: 'K', [sq(0, 7)]: 'Q', [sq(7, 0)]: 'k', [sq(0, 0)]: 'q' };
  let castling = pos.castling;
  if (piece.type === 'king') castling = castling.replace(side === 'red' ? /[KQ]/g : /[kq]/g, '');
  for (const s of [from, to]) if (corner[s]) castling = castling.replace(corner[s]!, '');

  const double = piece.type === 'pawn' && Math.abs(to - from) === 16;
  return {
    board, turn: other(side), castling,
    ep: double ? (from + to) / 2 : null,
    halfmove: piece.type === 'pawn' || captured ? 0 : pos.halfmove + 1,
  };
}

/** Squares the piece on `from` can legally move to. A promotion counts once here; pick the piece when moving. */
export function chessMoves(pos: ChessPosition, from: number): number[] {
  const piece = pos.board[from];
  if (!piece || piece.side !== pos.turn) return [];
  return reach(pos, from).filter(to => {
    const next = chessApply(pos, { from, to });
    return !attacked(next.board, findKing(next.board, piece.side), other(piece.side));
  });
}

export function chessIsLegal(pos: ChessPosition, move: ChessMove): boolean {
  if (!chessMoves(pos, move.from).includes(move.to)) return false;
  return move.promote === undefined || isPromotion(pos.board, move.from, move.to);
}

export const chessHasMove = (pos: ChessPosition) => pos.board.some((p, i) => p?.side === pos.turn && chessMoves(pos, i).length > 0);

/** Neither side can ever mate: kings alone, or with a single bishop or knight, or bishops all on one colour. */
export function insufficientMaterial(board: ChessBoard): boolean {
  const rest = board.flatMap((p, i) => (p && p.type !== 'king' ? [{ ...p, i }] : []));
  if (rest.some(p => p.type !== 'bishop' && p.type !== 'knight')) return false;
  if (rest.length <= 1) return true;
  return rest.every(p => p.type === 'bishop') && new Set(rest.map(p => (chessCol(p.i) + chessRow(p.i)) % 2)).size === 1;
}

const LETTER: Record<ChessType, string> = { pawn: 'Pp', knight: 'Nn', bishop: 'Bb', rook: 'Rr', queen: 'Qq', king: 'Kk' };

/** Identifies a position for repetition: pieces, side to move, castling, and an en passant capture only if one is possible. */
export function positionKey(pos: ChessPosition): string {
  const ep = pos.ep !== null && pos.board.some((p, i) => p?.type === 'pawn' && p.side === pos.turn && chessMoves(pos, i).includes(pos.ep!)) ? pos.ep : '-';
  return pos.board.map(p => (p ? LETTER[p.type][p.side === 'red' ? 0 : 1] : '.')).join('')
    + pos.turn + pos.castling + ep;
}

export type ChessEnd = { winner: Side | null; reason: 'checkmate' | 'stalemate' | 'material' | 'fifty' | 'repetition' };

/** How the game stands after reaching `pos`, given the positions before it. Null while it goes on. */
export function chessOutcome(pos: ChessPosition, earlier: readonly ChessPosition[]): ChessEnd | null {
  if (!chessHasMove(pos)) return chessInCheck(pos) ? { winner: other(pos.turn), reason: 'checkmate' } : { winner: null, reason: 'stalemate' };
  if (insufficientMaterial(pos.board)) return { winner: null, reason: 'material' };
  if (pos.halfmove >= 100) return { winner: null, reason: 'fifty' };
  const key = positionKey(pos);
  // Only positions since the last capture or pawn move can repeat.
  const seen = (pos.halfmove === 0 ? [] : earlier.slice(-pos.halfmove)).filter(p => positionKey(p) === key).length;
  if (seen >= 2) return { winner: null, reason: 'repetition' };
  return null;
}
