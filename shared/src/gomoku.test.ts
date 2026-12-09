import { describe, expect, it } from 'vitest';
import { GOMOKU_POINTS, GOMOKU_SIZE, fiveThrough, gomokuOutcome, gomokuPlay, gomokuStart, type GomokuPosition } from './gomoku.ts';

const at = (r: number, c: number) => r * GOMOKU_SIZE + c;
/** Plays the points in turn, Black first. */
function play(points: number[]): GomokuPosition {
  let pos = gomokuStart();
  for (const p of points) {
    const next = gomokuPlay(pos, p);
    if (!next) throw new Error(`cannot play ${p}`);
    pos = next;
  }
  return pos;
}
/** Black on `black`, White answering on `white` each turn. */
const alternate = (black: number[], white: number[]) => black.flatMap((b, i) => (white[i] === undefined ? [b] : [b, white[i]!]));

describe('五子棋', () => {
  it('starts empty with Black to move, and takes turns', () => {
    const start = gomokuStart();
    expect(start.board.every(s => s === null)).toBe(true);
    expect(start.turn).toBe('red');
    const pos = play([at(7, 7)]);
    expect(pos.board[at(7, 7)]).toBe('red');
    expect(pos.turn).toBe('black');
    expect(pos.last).toBe(at(7, 7));
  });

  it('refuses a taken point or one off the board', () => {
    const pos = play([at(7, 7)]);
    expect(gomokuPlay(pos, at(7, 7))).toBeNull();
    expect(gomokuPlay(pos, -1)).toBeNull();
    expect(gomokuPlay(pos, GOMOKU_POINTS)).toBeNull();
  });

  it('wins with five in a row, across, down and on both diagonals', () => {
    const lines = [
      [0, 1, 2, 3, 4].map(i => at(7, 3 + i)),
      [0, 1, 2, 3, 4].map(i => at(3 + i, 7)),
      [0, 1, 2, 3, 4].map(i => at(3 + i, 3 + i)),
      [0, 1, 2, 3, 4].map(i => at(3 + i, 11 - i)),
    ];
    for (const line of lines) {
      const white = [at(0, 0), at(0, 2), at(0, 4), at(0, 6)];
      const pos = play(alternate(line, white));
      expect(gomokuOutcome(pos)).toEqual({ winner: 'red', reason: 'five' });
      expect(new Set(fiveThrough(pos.board, pos.last!))).toEqual(new Set(line));
    }
  });

  it('counts six or more, and a five completed in the middle', () => {
    // Black fills 7,3 7,4 7,6 7,7 7,8, then 7,5 joins them into six.
    const black = [at(7, 3), at(7, 4), at(7, 6), at(7, 7), at(7, 8), at(7, 5)];
    const pos = play(alternate(black, [at(0, 0), at(0, 2), at(0, 4), at(0, 6), at(0, 8)]));
    expect(gomokuOutcome(pos)).toEqual({ winner: 'red', reason: 'five' });
    expect(fiveThrough(pos.board, at(7, 5))).toHaveLength(6);
  });

  it('does not count four, or five broken by the edge or the other colour', () => {
    const four = play(alternate([0, 1, 2, 3].map(i => at(7, i)), [at(0, 0), at(0, 2), at(0, 4)]));
    expect(gomokuOutcome(four)).toBeNull();
    // White sits in the middle of Black's line.
    const broken = play(alternate([at(5, 0), at(5, 1), at(5, 3), at(5, 4), at(5, 5)], [at(5, 2), at(0, 0), at(0, 2), at(0, 4)]));
    expect(gomokuOutcome(broken)).toBeNull();
  });

  it('lets White win too', () => {
    const white = [0, 1, 2, 3, 4].map(i => at(10, 2 + i));
    const pos = play(alternate([at(0, 0), at(0, 2), at(0, 4), at(0, 6), at(2, 9)], white));
    expect(gomokuOutcome(pos)).toEqual({ winner: 'black', reason: 'five' });
  });

  it('draws on a full board with no five', () => {
    // Coloured by (column + 2 × row) mod 4: no colour runs past two in any direction.
    const board = Array.from({ length: GOMOKU_POINTS }, (_, p) => {
      const r = Math.floor(p / GOMOKU_SIZE), c = p % GOMOKU_SIZE;
      return (c + 2 * r) % 4 < 2 ? 'red' as const : 'black' as const;
    });
    for (let p = 0; p < GOMOKU_POINTS; p++) expect(fiveThrough(board, p)).toBeNull();
    expect(gomokuOutcome({ board, turn: 'red', last: GOMOKU_POINTS - 1 })).toEqual({ winner: null, reason: 'full' });
  });
});
