import type { Board, Piece, PieceType, Side } from './types.ts';

const BACK: PieceType[] = ['chariot', 'horse', 'elephant', 'advisor', 'general', 'advisor', 'elephant', 'horse', 'chariot'];

export function startingBoard(): Board {
  const board: (Piece | null)[] = Array(90).fill(null);
  const put = (side: Side, type: PieceType, col: number, row: number) => {
    board[row * 9 + col] = { id: `${side}-${type}-${col}`, side, type };
  };
  for (const side of ['black', 'red'] as const) {
    const row = (r: number) => (side === 'black' ? r : 9 - r);
    BACK.forEach((type, col) => put(side, type, col, row(0)));
    for (const col of [1, 7]) put(side, 'cannon', col, row(2));
    for (const col of [0, 2, 4, 6, 8]) put(side, 'soldier', col, row(3));
  }
  return board;
}
