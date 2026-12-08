import { chessApply, chessStart, type Move } from '@xiangqi/shared';
import { ChessBoard2D } from './ChessBoard2D.tsx';

const sq = (name: string) => (8 - Number(name[1])) * 8 + 'abcdefgh'.indexOf(name[0]!);
// A real opening, the Italian Game: 1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 4.c3 Nf6.
const LINE: Move[] = ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'f8c5', 'c2c3', 'g8f6'].map(m => ({ from: sq(m.slice(0, 2)), to: sq(m.slice(2)) }));
const BOARD = LINE.reduce(chessApply, chessStart()).board;
const NONE = new Set<number>();

/** The board a few moves into a game. It is a picture: nothing on it responds. */
export function ChessPreview() {
  return (
    <div className="preview" aria-hidden="true" inert>
      <ChessBoard2D board={BOARD} viewAs="red" selected={null} targets={[]} lastMove={LINE.at(-1)!} checkAt={null} active={NONE} onTap={() => {}} />
    </div>
  );
}
