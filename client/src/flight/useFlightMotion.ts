import { useEffect, useRef, useState } from 'react';
import { FLIGHT_STOP_MS, HANGAR, HOME, sacrificed, type FlightPlay, type Stop } from '@xiangqi/shared';
import { ARRIVE } from './geometry.ts';

/** A stop as drawn: the run into the centre and the taxi back to the hangar bay are stops of their own. */
export interface ShownStop { pos: number; how: Stop['how'] | 'arrive' | 'park' }

export const STOP_MS: Record<ShownStop['how'], number> = {
  launch: FLIGHT_STOP_MS.launch, step: FLIGHT_STOP_MS.step, jump: FLIGHT_STOP_MS.jump, fly: FLIGHT_STOP_MS.fly,
  home: FLIGHT_STOP_MS.arrive, arrive: FLIGHT_STOP_MS.arrive, park: FLIGHT_STOP_MS.park,
};

/**
 * A move's stops as they are drawn. Home is a hangar bay, so a plane that overshoots runs to the centre and turns
 * back, and a plane landing home touches down at the centre and then taxis to its bay.
 */
export function shownStops(path: readonly Stop[]): ShownStop[] {
  return path.flatMap((stop, i): ShownStop[] => stop.how !== 'home' ? [stop]
    : i === path.length - 1 ? [{ pos: ARRIVE, how: 'arrive' }, { pos: HOME, how: 'park' }] : [{ pos: ARRIVE, how: 'arrive' }]);
}

/** More rolls than this arriving at once (a tab coming back, a page opening mid-game) are shown at once. */
const CATCH_UP = 6;

export interface Moving { colour: number; plane: number; how: ShownStop['how']; from: number; seq: number }
/**
 * Planes being knocked out: a strike on each when captured, or one explosion that takes the whole stack and the plane
 * that landed on it. `after` is the moment they are back in their hangars.
 */
export interface Blast { seq: number; big: boolean; planes: { colour: number; n: number; pos: number }[]; after: boolean }
export interface Shown {
  /** Each colour's planes where they are drawn now; empty for colours nobody plays. */
  fleet: number[][];
  /** The plane in the air, the kind of stop it is making, where it set off from, and a count that changes every stop. */
  moving: Moving | null;
  /** Whether a roll is still playing out. */
  busy: boolean;
  blast?: Blast | null;
}

const truth = (play: FlightPlay | null): number[][] => {
  const fleet: number[][] = [[], [], [], []];
  for (const p of play?.players ?? []) fleet[p.colour] = [...p.planes];
  return fleet;
};

/**
 * Where to draw the planes: the server's places, except that a roll that just came in is played out stop by stop,
 * and the planes it knocks out leave once the mover lands. A new roll waits for the one before to finish.
 */
export function useFlightMotion(play: FlightPlay | null): Shown {
  const [shown, setShown] = useState<Shown>(() => ({ fleet: truth(play), moving: null, busy: false }));
  const seen = useRef(play?.log.length ?? 0);
  const queue = useRef<{ fleet: number[][]; play: FlightPlay | null }>({ fleet: truth(play), play });
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const busy = useRef(false);
  const seq = useRef(0);

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  useEffect(() => {
    if (!play) { seen.current = 0; setShown({ fleet: truth(null), moving: null, busy: false }); return; }
    queue.current.play = play;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    // A new game, or too much to replay: show where everything is.
    if (play.log.length < seen.current || play.log.length - seen.current > CATCH_UP || still) {
      if (timer.current) clearTimeout(timer.current);
      busy.current = false;
      seen.current = play.log.length;
      queue.current.fleet = truth(play);
      setShown({ fleet: truth(play), moving: null, busy: false });
      return;
    }
    if (busy.current) return;

    const next = () => {
      const latest = queue.current.play!;
      if (seen.current >= latest.log.length) {
        busy.current = false;
        queue.current.fleet = truth(latest);
        setShown({ fleet: truth(latest), moving: null, busy: false });
        return;
      }
      busy.current = true;
      const r = latest.log[seen.current++]!;
      const fleet = queue.current.fleet.map(f => [...f]);
      const steps: (() => number)[] = [];
      if (r.plane !== null) {
        const plane = r.plane;
        let from = r.from;
        for (const stop of shownStops(r.path)) {
          const start = from;
          steps.push(() => {
            fleet[r.colour]![plane] = stop.pos;
            setShown({ fleet: fleet.map(f => [...f]), moving: { colour: r.colour, plane, how: stop.how, from: start, seq: ++seq.current }, busy: true });
            return STOP_MS[stop.how];
          });
          from = stop.pos;
        }
      }
      const sentBack = r.captured;
      if (sentBack.length) {
        const big = sacrificed(r);
        let blast: Blast;
        steps.push(() => {
          blast = { seq: ++seq.current, big, after: false,
            planes: sentBack.map(c => ({ colour: c.colour, n: c.plane, pos: fleet[c.colour]?.[c.plane] ?? HANGAR })) };
          setShown({ fleet: fleet.map(f => [...f]), moving: null, busy: true, blast });
          return big ? FLIGHT_STOP_MS.boom : FLIGHT_STOP_MS.hit;
        });
        steps.push(() => {
          for (const c of sentBack) if (fleet[c.colour]?.[c.plane] !== undefined) fleet[c.colour]![c.plane] = HANGAR;
          setShown({ fleet: fleet.map(f => [...f]), moving: null, busy: true, blast: { ...blast, after: true } });
          return FLIGHT_STOP_MS.sentBack;
        });
      }
      const run = (i: number) => {
        if (i >= steps.length) {
          queue.current.fleet = fleet;
          timer.current = setTimeout(next, 0);
          return;
        }
        timer.current = setTimeout(() => run(i + 1), steps[i]!());
      };
      run(0);
    };
    next();
  }, [play]);

  return shown;
}
