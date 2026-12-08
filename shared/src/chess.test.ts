import { describe, expect, it } from 'vitest';
import {
  chessApply, chessHasMove, chessInCheck, chessIsLegal, chessMoves, chessOutcome, chessStart, insufficientMaterial, isPromotion, PROMOTIONS,
  type ChessPiece, type ChessPosition, type ChessType,
} from './index.ts';

const TYPES: Record<string, ChessType> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
const at = (name: string) => (8 - Number(name[1])) * 8 + 'abcdefgh'.indexOf(name[0]!);

/** Reads a position written in FEN, the usual way to write one down. */
function fen(text: string): ChessPosition {
  const [rows, turn, castling, ep, halfmove] = text.split(' ');
  const board: (ChessPiece | null)[] = [];
  for (const ch of rows!.replaceAll('/', '')) {
    if (/\d/.test(ch)) board.push(...Array(Number(ch)).fill(null));
    else board.push({ id: String(board.length), side: ch === ch.toUpperCase() ? 'red' : 'black', type: TYPES[ch.toLowerCase()]! });
  }
  return { board, turn: turn === 'w' ? 'red' : 'black', castling: castling === '-' ? '' : castling!, ep: ep === '-' ? null : at(ep!), halfmove: Number(halfmove ?? 0) };
}

/** Counts every line of play to a depth, the standard check on a move generator. */
function perft(pos: ChessPosition, depth: number): number {
  let n = 0;
  pos.board.forEach((p, from) => {
    if (p?.side !== pos.turn) return;
    for (const to of chessMoves(pos, from)) {
      const choices = isPromotion(pos.board, from, to) ? PROMOTIONS : [undefined];
      for (const promote of choices) n += depth === 1 ? 1 : perft(chessApply(pos, { from, to, promote }), depth - 1);
    }
  });
  return n;
}

describe('chess rules', () => {
  it('matches the published move counts', () => {
    expect([1, 2, 3].map(d => perft(chessStart(), d))).toEqual([20, 400, 8902]);
    // Castling, en passant, promotion and pins all at once.
    const kiwipete = fen('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1');
    expect([1, 2, 3].map(d => perft(kiwipete, d))).toEqual([48, 2039, 97862]);
    expect([1, 2, 3, 4].map(d => perft(fen('8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1'), d))).toEqual([14, 191, 2812, 43238]);
    expect([1, 2, 3].map(d => perft(fen('r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1'), d))).toEqual([6, 264, 9467]);
    expect([1, 2, 3].map(d => perft(fen('rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8'), d))).toEqual([44, 1486, 62379]);
  }, 120_000);

  it('castles with the rook and then forgets the right', () => {
    let pos = fen('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
    expect(chessMoves(pos, at('e1'))).toEqual(expect.arrayContaining([at('g1'), at('c1')]));
    pos = chessApply(pos, { from: at('e1'), to: at('g1') });
    expect(pos.board[at('f1')]?.type).toBe('rook');
    expect(pos.board[at('h1')]).toBeNull();
    expect(pos.castling).toBe('kq');
  });

  it('will not castle out of, through or into check', () => {
    expect(chessMoves(fen('4k3/8/8/8/8/8/8/R3K2r w Q - 0 1'), at('e1'))).not.toContain(at('c1'));
    expect(chessMoves(fen('4k3/8/8/8/8/8/5r2/4K2R w K - 0 1'), at('e1'))).not.toContain(at('g1'));
    expect(chessMoves(fen('4k3/8/8/8/8/8/6r1/4K2R w K - 0 1'), at('e1'))).not.toContain(at('g1'));
  });

  it('takes en passant only straight after the double step', () => {
    let pos = fen('4k3/3p4/8/4P3/8/8/8/4K3 b - - 0 1');
    pos = chessApply(pos, { from: at('d7'), to: at('d5') });
    expect(pos.ep).toBe(at('d6'));
    const taken = chessApply(pos, { from: at('e5'), to: at('d6') });
    expect(taken.board[at('d5')]).toBeNull();
    const later = chessApply(chessApply(pos, { from: at('e1'), to: at('e2') }), { from: at('e8'), to: at('e7') });
    expect(chessMoves(later, at('e5'))).not.toContain(at('d6'));
  });

  it('promotes to the chosen piece, a queen by default, and only on the last rank', () => {
    const pos = fen('4k3/P7/8/8/8/8/8/4K3 w - - 0 1');
    expect(chessApply(pos, { from: at('a7'), to: at('a8'), promote: 'knight' }).board[at('a8')]?.type).toBe('knight');
    expect(chessApply(pos, { from: at('a7'), to: at('a8') }).board[at('a8')]?.type).toBe('queen');
    expect(chessIsLegal(chessStart(), { from: at('e2'), to: at('e4'), promote: 'queen' })).toBe(false);
  });

  it('ends in checkmate, stalemate, bare kings, fifty moves and repetition', () => {
    const mate = fen('R5k1/5ppp/8/8/8/8/8/6K1 b - - 0 1');
    expect(chessInCheck(mate)).toBe(true);
    expect(chessOutcome(mate, [])).toEqual({ winner: 'red', reason: 'checkmate' });
    const stale = fen('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1');
    expect(chessHasMove(stale)).toBe(false);
    expect(chessOutcome(stale, [])).toEqual({ winner: null, reason: 'stalemate' });
    expect(insufficientMaterial(fen('4k3/8/8/8/8/8/8/2B1KB2 w - - 0 1').board)).toBe(false);
    expect(insufficientMaterial(fen('4k3/8/8/8/8/8/8/3NK3 w - - 0 1').board)).toBe(true);
    expect(chessOutcome(fen('4k3/8/8/8/8/8/8/R3K3 w - - 100 80'), [])).toEqual({ winner: null, reason: 'fifty' });

    const knights = [['g1', 'f3'], ['g8', 'f6'], ['f3', 'g1'], ['f6', 'g8']];
    let pos = chessStart();
    const seen: ChessPosition[] = [];
    for (let i = 0; i < 8; i++) {
      seen.push(pos);
      const [from, to] = knights[i % 4]!;
      pos = chessApply(pos, { from: at(from!), to: at(to!) });
      expect(chessOutcome(pos, seen)).toEqual(i === 7 ? { winner: null, reason: 'repetition' } : null);
    }
  });
});
