import type { Move } from './protocol.ts';
import { colOf, other, rowOf, type Board, type Side } from './types.ts';

const ORTHO = [[0, -1], [0, 1], [-1, 0], [1, 0]] as const;
const DIAG = [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const;

const onBoard = (c: number, r: number) => c >= 0 && c < 9 && r >= 0 && r < 10;
const inPalace = (side: Side, c: number, r: number) => c >= 3 && c <= 5 && (side === 'red' ? r >= 7 && r <= 9 : r >= 0 && r <= 2);
const ownHalf = (side: Side, r: number) => (side === 'red' ? r >= 5 : r <= 4);

/** Moves that follow how the piece travels, ignoring whether they leave its general in danger. */
function reach(board: Board, from: number): number[] {
  const piece = board[from];
  if (!piece) return [];
  const { side, type } = piece;
  const c = colOf(from), r = rowOf(from);
  const out: number[] = [];
  const get = (x: number, y: number) => board[y * 9 + x] ?? null;
  const add = (x: number, y: number) => {
    if (onBoard(x, y) && get(x, y)?.side !== side) out.push(y * 9 + x);
  };

  switch (type) {
    case 'general':
      for (const [dx, dy] of ORTHO) if (inPalace(side, c + dx, r + dy)) add(c + dx, r + dy);
      break;
    case 'advisor':
      for (const [dx, dy] of DIAG) if (inPalace(side, c + dx, r + dy)) add(c + dx, r + dy);
      break;
    case 'elephant':
      for (const [dx, dy] of DIAG) {
        const x = c + dx * 2, y = r + dy * 2;
        if (onBoard(x, y) && ownHalf(side, y) && !get(c + dx, r + dy)) add(x, y);
      }
      break;
    case 'horse':
      for (const [dx, dy] of ORTHO) {
        if (!onBoard(c + dx, r + dy) || get(c + dx, r + dy)) continue; // blocked leg
        for (const s of [-1, 1]) add(c + dx * 2 + dy * s, r + dy * 2 + dx * s);
      }
      break;
    case 'chariot':
    case 'cannon':
      for (const [dx, dy] of ORTHO) {
        let screened = false;
        for (let x = c + dx, y = r + dy; onBoard(x, y); x += dx, y += dy) {
          const hit = get(x, y);
          if (!hit) {
            if (!screened) out.push(y * 9 + x);
          } else if (type === 'chariot' || screened) {
            add(x, y);
            break;
          } else {
            screened = true;
          }
        }
      }
      break;
    case 'soldier':
      add(c, r + (side === 'red' ? -1 : 1));
      if (!ownHalf(side, r)) { add(c - 1, r); add(c + 1, r); }
      break;
  }
  return out;
}

export function findGeneral(board: Board, side: Side): number {
  return board.findIndex(p => p?.side === side && p.type === 'general');
}

export function isInCheck(board: Board, side: Side): boolean {
  const general = findGeneral(board, side);
  if (general < 0) return true;
  // Generals may not face each other on an open column.
  const step = side === 'red' ? -9 : 9;
  for (let i = general + step; i >= 0 && i < 90; i += step) {
    const p = board[i];
    if (p) {
      if (p.type === 'general') return true;
      break;
    }
  }
  return board.some((p, i) => p?.side === other(side) && reach(board, i).includes(general));
}

export function applyMove(board: Board, { from, to }: Move): Board {
  const next = [...board];
  next[to] = next[from] ?? null;
  next[from] = null;
  return next;
}

export function legalMoves(board: Board, from: number): number[] {
  const piece = board[from];
  if (!piece) return [];
  return reach(board, from).filter(to => !isInCheck(applyMove(board, { from, to }), piece.side));
}

/** In Chinese chess a side with no legal move loses, whether or not it is in check. */
export function hasLegalMove(board: Board, side: Side): boolean {
  return board.some((p, i) => p?.side === side && legalMoves(board, i).length > 0);
}
