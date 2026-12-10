import { FLIGHTS, HANGAR, HOME, HOME_COLUMN, LAST_LOOP_STEP, PAD, loopSquare, startOf } from '@xiangqi/shared';

/**
 * The board in cell units, 17 each way: x across, y down. A corner holds a 4 × 4 hangar. Round the cross runs the loop:
 * squares one cell wide and two deep along each outer edge, a split triangle at each outer corner (half loop, half a
 * take-off spot), and a rounded square at each inner corner, split into two loop squares where the flying routes meet.
 */
export type Pt = readonly [number, number];
export const CELLS = 17;
const MID = CELLS / 2;

/** A quarter turn clockwise about the centre. */
const turn = ([x, y]: Pt): Pt => [CELLS - y, x];
export const turnN = (p: Pt, n: number): Pt => (((n % 4) + 4) % 4 === 0 ? p : turnN(turn(p), n - 1));

const box = (x: number, y: number, w: number, h: number): Pt[] => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
/** The arc of an inner corner's rounding, centre (5, 5), radius 1, from `a` to `b` degrees. */
const arc = (a: number, b: number): Pt[] =>
  Array.from({ length: 7 }, (_, i) => { const t = (a + (b - a) * i / 6) * Math.PI / 180; return [5 + Math.cos(t), 5 + Math.sin(t)] as Pt; });

export interface Square { shape: Pt[]; centre: Pt }
const sq = (shape: Pt[], centre?: Pt): Square => ({
  shape,
  centre: centre ?? [shape.reduce((s, p) => s + p[0], 0) / shape.length, shape.reduce((s, p) => s + p[1], 0) / shape.length],
});

/**
 * Yellow's quarter of the loop, squares 0 to 12: up the left edge from its home column, the corner triangle, along the
 * left arm's top, the inner corner's two halves, up the top arm's left side, its corner triangle, and the top edge.
 */
const QUARTER: Square[] = [
  sq(box(0, 8, 2, 1)),
  sq(box(0, 7, 2, 1)),
  sq(box(0, 6, 2, 1)),
  sq([[2, 4], [2, 6], [0, 6]]),
  sq(box(2, 4, 1, 2)),
  sq(box(3, 4, 1, 2)),
  sq([[4, 4], ...arc(45, 90), [4, 6]], [4.62, 5.38]),
  sq([[4, 4], [6, 4], ...arc(0, 45)], [5.38, 4.62]),
  sq(box(4, 3, 2, 1)),
  sq(box(4, 2, 2, 1)),
  sq([[4, 2], [6, 2], [6, 0]]),
  sq(box(6, 0, 1, 2)),
  sq(box(7, 0, 1, 2)),
];
const turnSq = (s: Square, n: number): Square => ({ shape: s.shape.map(p => turnN(p, n)), centre: turnN(s.centre, n) });

/** Every loop square, by number. */
export const LOOP_SQUARES: Square[] = [0, 1, 2, 3].flatMap(q => QUARTER.map(s => turnSq(s, q)));
/** A colour's home column squares, from the loop inward. */
export const homeSquares = (colour: number): Square[] =>
  Array.from({ length: HOME_COLUMN }, (_, i) => turnSq(sq(box(2 + i, 8, 1, 1)), colour));
/** The centre of the board, and the radius of the tower at the centre that the home columns lead into. */
export const CENTRE: Pt = [MID, MID];
export const TOWER_R = 1.5;
/** A colour's wedge of the tower, facing its home column. Yellow's faces left. */
export const towerWedge = (colour: number): Pt[] => [
  CENTRE,
  ...Array.from({ length: 13 }, (_, i): Pt => {
    const t = (135 + 90 * i / 12) * Math.PI / 180;
    return [MID + TOWER_R * Math.cos(t), MID + TOWER_R * Math.sin(t)];
  }),
].map(p => turnN(p, colour));
/** The take-off spot: the outer half of the corner triangle beside a colour's hangar. */
export const padOf = (colour: number): Square => turnSq(sq([[0, 4], [2, 4], [0, 6]]), colour);
/** A colour's hangar and its four parking spots. */
export const hangarOf = (colour: number) => ({
  shape: box(0, 0, 4, 4).map(p => turnN(p, colour)),
  spots: ([[1.05, 1.05], [2.95, 1.05], [1.05, 2.95], [2.95, 2.95]] as Pt[]).map(p => turnN(p, colour)),
});

/**
 * Where a plane of this colour stands at a place along its route; `n` picks its hangar spot. A plane that has landed
 * goes back to its own spot in the hangar, its mission done.
 */
/** A place only drawn, never played: the end of a home column at the tower, where a plane arriving home touches down. */
export const ARRIVE = HOME + 1;

export function pointOf(colour: number, pos: number, n = 0): Pt {
  if (pos === HANGAR) return hangarOf(colour).spots[n % 4]!;
  if (pos === ARRIVE) return turnN([CENTRE[0] - 0.95, CENTRE[1]], colour);
  if (pos === PAD) return padOf(colour).centre;
  if (pos <= LAST_LOOP_STEP) return LOOP_SQUARES[loopSquare(colour, pos)]!.centre;
  if (pos < HOME) return homeSquares(colour)[pos - LAST_LOOP_STEP - 1]!.centre;
  return hangarOf(colour).spots[n % 4]!;
}

/** Which way a plane faces, in degrees clockwise from straight up: toward where it goes next. */
export function headingOf(colour: number, pos: number, n = 0): number {
  const here = pointOf(colour, pos, n);
  const next = pos === HANGAR ? padOf(colour).centre
    : pos === PAD ? LOOP_SQUARES[startOf(colour)]!.centre
      : pos >= HOME - 1 ? CENTRE : pointOf(colour, pos + 1);
  return angle(here, next);
}
export const angle = (a: Pt, b: Pt) => Math.round(Math.atan2(b[0] - a[0], a[1] - b[1]) * 180 / Math.PI);

/** The flying routes' ends, as points. */
export const FLIGHT_LINES = FLIGHTS.map(f => ({ ...f, a: LOOP_SQUARES[f.from]!.centre, b: LOOP_SQUARES[f.to]!.centre }));
