import type { Board, Move, Side } from '@xiangqi/shared';

/** What the Chinese chess board gets. */
export interface BoardProps {
  board: Board;
  /** The side shown at the bottom. */
  viewAs: Side;
  selected: number | null;
  targets: readonly number[];
  lastMove: Move | null;
  /** Point of the general in check, if any. */
  checkAt: number | null;
  /** Points that respond to a tap right now. */
  active: ReadonlySet<number>;
  /** Show a small picture on each piece. */
  hints: boolean;
  onTap: (point: number) => void;
}
