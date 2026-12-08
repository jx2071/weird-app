import { describe, expect, it } from 'vitest';
import { applyMove, hasLegalMove, isInCheck, legalMoves, other, startingBoard, type Board, type Piece, type PieceType, type Side } from './index.ts';

const at = (c: number, r: number) => r * 9 + c;
function place(...items: [Side, PieceType, number, number][]): Board {
  const b: (Piece | null)[] = Array(90).fill(null);
  items.forEach(([side, type, c, r], i) => { b[at(c, r)] = { id: String(i), side, type }; });
  return b;
}
function count(board: Board, side: Side, depth: number): number {
  let n = 0;
  board.forEach((p, from) => {
    if (p?.side !== side) return;
    for (const to of legalMoves(board, from)) n += depth === 1 ? 1 : count(applyMove(board, { from, to }), other(side), depth - 1);
  });
  return n;
}
const sorted = (a: number[]) => [...a].sort((x, y) => x - y);

describe('rules', () => {
  it('matches the published move counts from the opening position', () => {
    expect(count(startingBoard(), 'red', 1)).toBe(44);
    expect(count(startingBoard(), 'red', 2)).toBe(1920);
    expect(count(startingBoard(), 'red', 3)).toBe(79666);
  }, 60000);

  it('blocks a horse by its leg and an elephant by its eye and the river', () => {
    const b = place(['red', 'general', 3, 9], ['black', 'general', 5, 0], ['red', 'horse', 4, 5], ['red', 'soldier', 4, 4], ['red', 'elephant', 2, 5], ['red', 'soldier', 3, 6]);
    expect(legalMoves(b, at(4, 5))).not.toContain(at(3, 3));
    expect(legalMoves(b, at(4, 5))).toContain(at(6, 4));
    expect(legalMoves(b, at(2, 5))).toEqual([at(0, 7)]);
  });

  it('lets a cannon capture only over exactly one piece', () => {
    const b = place(['red', 'general', 3, 9], ['black', 'general', 5, 0], ['red', 'cannon', 0, 9], ['red', 'soldier', 0, 6], ['black', 'chariot', 0, 3], ['black', 'horse', 0, 1]);
    const up = legalMoves(b, at(0, 9)).filter(i => i % 9 === 0);
    expect(sorted(up)).toEqual([at(0, 3), at(0, 7), at(0, 8)]);
  });

  it('lets soldiers move sideways only after the river, never back', () => {
    const b = place(['red', 'general', 3, 9], ['black', 'general', 5, 0], ['red', 'soldier', 2, 5], ['red', 'soldier', 7, 4]);
    expect(legalMoves(b, at(2, 5))).toEqual([at(2, 4)]);
    expect(sorted(legalMoves(b, at(7, 4)))).toEqual([at(7, 3), at(6, 4), at(8, 4)]);
  });

  it('forbids exposing the generals to each other', () => {
    const b = place(['red', 'general', 4, 9], ['black', 'general', 4, 0], ['red', 'chariot', 4, 5]);
    expect(legalMoves(b, at(4, 5)).every(i => i % 9 === 4)).toBe(true);
  });

  it('recognises checkmate and stalemate', () => {
    const mate = place(['red', 'general', 4, 9], ['black', 'general', 3, 0], ['red', 'chariot', 0, 0], ['red', 'chariot', 0, 1]);
    expect(isInCheck(mate, 'black')).toBe(true);
    expect(hasLegalMove(mate, 'black')).toBe(false);
    const stale = place(['red', 'general', 4, 9], ['black', 'general', 3, 0], ['red', 'chariot', 8, 1]);
    expect(isInCheck(stale, 'black')).toBe(false);
    expect(hasLegalMove(stale, 'black')).toBe(false);
  });
});
