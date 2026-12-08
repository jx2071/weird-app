import { applyMove, startingBoard, type Move } from '@xiangqi/shared';
import { Board2D } from './Board2D.tsx';

// A real opening, the central cannon: 炮二平五 馬8進7 馬二進三 車9平8 車一平二 卒7進1 兵七進一.
const LINE: Move[] = [[70, 67], [7, 24], [88, 69], [8, 7], [89, 88], [33, 42], [56, 47]].map(([from, to]) => ({ from: from!, to: to! }));
const BOARD = LINE.reduce(applyMove, startingBoard());
const NONE = new Set<number>();

/** The board a few moves into a game, to show what the site is. It is a picture: nothing on it responds. */
export function BoardPreview() {
  return (
    <div className="preview" aria-hidden="true" inert>
      <Board2D board={BOARD} viewAs="red" selected={null} targets={[]} lastMove={LINE.at(-1)!} checkAt={null} active={NONE} hints={false} onTap={() => {}} />
    </div>
  );
}
