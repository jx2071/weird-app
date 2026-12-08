import { colOf, rowOf } from '@xiangqi/shared';

/** Files run A to I from Red's left; ranks run 1 to 10 from Red's side. */
export const FILES = 'ABCDEFGHI';
export const fileOf = (i: number) => FILES[colOf(i)]!;
export const rankOf = (i: number) => 10 - rowOf(i);
/** A point's name, such as E1 for Red's general. */
export const square = (i: number) => `${fileOf(i)}${rankOf(i)}`;
