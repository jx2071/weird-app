// A computer player for 飛行棋. Given the roll, it scores moving each plane it may move: knocking planes out, getting
// home, launching, distance gained, and how exposed the plane ends up to planes behind it. Easy mostly picks at random,
// Normal plays sensibly, Hard also weighs the danger it leaves and the danger it escapes.
import {
  HANGAR, HOME, LAST_LOOP_STEP, PAD, movePlane, movablePlanes,
  type Fleet,
} from './flight.ts';
import type { BotLevel } from './gemsBot.ts';

const STYLE: Record<BotLevel, { noise: number; random: number; danger: number }> = {
  easy: { noise: 6, random: 0.5, danger: 0 },
  normal: { noise: 1, random: 0, danger: 0.6 },
  hard: { noise: 0.2, random: 0, danger: 1 },
};

/** How many of the other colours' planes could land on this plane's square with their next roll. */
function threats(fleet: Fleet, colour: number, pos: number): number {
  if (pos < 1 || pos > LAST_LOOP_STEP) return 0;
  let n = 0;
  fleet.forEach((planes, c) => {
    if (!planes || c === colour) return;
    planes.forEach((p, i) => {
      if (p === HANGAR || p >= HOME || p > LAST_LOOP_STEP) return;
      for (let roll = 1; roll <= 6; roll++) {
        const out = movePlane(fleet, c, i, roll);
        if (out.captured.some(x => x.colour === colour && fleet[colour]![x.plane] === pos)) n += 1 / 6;
      }
    });
  });
  return n;
}

/** How far along its route a place counts for: home is worth most, a plane on its take-off spot a little. */
const progress = (pos: number) => (pos === HANGAR ? -6 : pos === PAD ? 0 : pos);

/** The plane a computer player moves, of those it may move with this roll. */
export function flightBotMove(fleet: Fleet, colour: number, roll: number, level: BotLevel, random: () => number = Math.random, fuelled = false): number {
  const movable = movablePlanes(fleet, colour, roll, fuelled);
  const style = STYLE[level];
  if (movable.length <= 1 || random() < style.random) return movable[Math.floor(random() * movable.length)] ?? movable[0]!;
  let best = movable[0]!, bestScore = -Infinity;
  for (const plane of movable) {
    const from = fleet[colour]![plane]!;
    const out = movePlane(fleet, colour, plane, roll, fuelled);
    const to = out.fleet[colour]![plane]!;
    let score = progress(to) - progress(from);
    for (const c of out.captured) {
      // Its own plane in the list is a sacrifice on a tall stack: the distance it had made is lost.
      if (c.colour === colour) score -= 10 + Math.max(0, progress(from)) / 2;
      else score += 25 + Math.max(0, progress(fleet[c.colour]![c.plane]!)) / 2;
    }
    if (to === HOME) score += 30;
    else if (to > LAST_LOOP_STEP && from <= LAST_LOOP_STEP) score += 12; // safe in its home column
    if (from === HANGAR) score += 14;
    if (style.danger) score -= style.danger * 28 * (threats(out.fleet, colour, to) - threats(fleet, colour, from));
    score += (random() - 0.5) * style.noise * 2;
    if (score > bestScore) { bestScore = score; best = plane; }
  }
  return best;
}
