import type { TablePerson } from './poker.ts';

/**
 * 飛行棋: up to four colours with four planes each race clockwise round a loop of 52 squares and up their own home
 * column to the centre.
 *
 * Colours by corner: 0 yellow top left, 1 blue top right, 2 green bottom right, 3 red bottom left. The loop is numbered
 * clockwise from yellow's home-column square, the middle of the left edge, and square n is painted n % 4, so the colours
 * run yellow, blue, green, red all the way round. Each colour's home column leaves the loop at 13 × its number.
 */
export const FLIGHT_COLOURS = ['yellow', 'blue', 'green', 'red'] as const;
export type FlightColour = typeof FLIGHT_COLOURS[number];

export const LOOP = 52;
/** Home column squares between the loop and the centre. */
export const HOME_COLUMN = 5;

/**
 * Where a plane is along its own route. In the hangar it waits for a 6; on the take-off spot it is ready to go; steps 1
 * to 50 are the loop, from the square right beside the take-off spot to the square where its home column starts;
 * 51 to 55 are the home column; 56 is home.
 */
export const HANGAR = -1;
export const PAD = 0;
export const LAST_LOOP_STEP = 50;
export const HOME = LAST_LOOP_STEP + HOME_COLUMN + 1;

/** The loop square where a colour turns into its home column, the last it passes on the loop. */
export const turnOf = (colour: number) => 13 * colour;
/** The first loop square a colour's planes reach after take-off: the corner square right beside the take-off spot. */
export const startOf = (colour: number) => (13 * colour + 3) % LOOP;
/** The loop square a plane of this colour is on at this step (1 to 50). */
export const loopSquare = (colour: number, step: number) => (13 * colour + 2 + step) % LOOP;
/** Which colour a loop square is painted. */
export const squareColour = (square: number) => square % 4;
/** How many squares on a plane jumps when it lands on its own colour. */
export const JUMP = 4;

/**
 * The flying routes, from each inner corner to the next one clockwise, 12 squares on. A plane landing on the start of
 * one of its own colour flies straight across, over the third square of another colour's home column, and knocks out
 * any plane of that colour waiting there.
 */
export const FLIGHTS: readonly { from: number; to: number; over: number }[] = [0, 1, 2, 3].map(q => ({
  from: 7 + 13 * q,
  to: (19 + 13 * q) % LOOP,
  over: (q + 1) % 4,
}));
/** Which home column square a flying route crosses. */
export const FLIGHT_CROSSES = 3;

// ── Settings, moves and what the table sends ─────────────────────────────────────────────────────────────────────

export interface FlightSettings {
  /** How many players: two play opposite corners. */
  seats: number;
  /** Shown on the public list of open rooms. Off makes the table private: only its code lets people in. */
  listed: boolean;
}
export const FLIGHT_SEATS = [2, 3, 4] as const;
export const DEFAULT_FLIGHT: FlightSettings = { seats: 4, listed: true };
export const PLANES = 4;
/** The roll that launches a plane, and earns another roll. */
export const SIX = 6;
/** The third six in a row still moves, but earns no more rolls. */
export const SIX_LIMIT = 3;
/**
 * Fuel: while a colour has no plane out (every plane in its hangar or home), each 1 it rolls adds a can of fuel, and
 * with two cans a 1 takes a plane off, as a 6 would, but with no roll again. The cans empty once a plane is out.
 */
export const FUEL_ROLL = 1;
export const FUEL_NEEDED = 2;
/** Whether a colour has a plane on the board, off its hangar and not yet home. */
export const planesOut = (planes: readonly number[]) => planes.some(p => p !== HANGAR && p !== HOME);
/** Landing on a stack this tall captures it, but the plane that lands goes back to its hangar too. */
export const SACRIFICE_STACK = 3;

/** The colour a seat plays: with two players they sit in opposite corners. */
export const colourOfSeat = (seat: number, seats: number) => (seats === 2 ? seat * 2 : seat);

/** Every colour's planes by place along its route, indexed by colour; null for a colour nobody plays. */
export type Fleet = readonly (readonly number[] | null)[];

/** One stop a moving plane makes, in order, for the motion. */
export interface Stop {
  pos: number;
  how: 'launch' | 'step' | 'jump' | 'fly' | 'home';
}
/** A plane sent back to its hangar. A plane sacrificing itself on a tall stack is listed in its own colour. */
export interface Captured { colour: number; plane: number }
export interface Outcome { fleet: number[][]; path: Stop[]; captured: Captured[] }

/** Whether a plane at this place may move with this roll. */
/** `fuelled`: the colour has the fuel for a 1 to take a plane off. */
export const canMove = (pos: number, roll: number, fuelled = false) => (pos === HANGAR ? roll === SIX || fuelled && roll === FUEL_ROLL : pos < HOME);

const onLoop = (pos: number) => pos >= 1 && pos <= LAST_LOOP_STEP;
/** The home column square a flying route crosses, as a place along its owner's route. */
export const CROSSED_STEP = LAST_LOOP_STEP + FLIGHT_CROSSES;

/**
 * Moves one plane and works out everything that follows. A plane in the hangar goes to its take-off spot. Otherwise it
 * steps forward; past home it bounces back by what is left. Landing on the loop knocks every other colour's plane on
 * that square back to its hangar; a stack of three or more goes back, but so does the plane that landed, and the move
 * ends there. Then, once each: landing on its own colour jumps it 4 on, and landing on the start of its own flying
 * route flies it 12 on, which also knocks out any plane waiting on the home column square it crosses. Every square it
 * stops on knocks out what is there.
 */
export function movePlane(fleet: Fleet, colour: number, plane: number, roll: number, fuelled = false): Outcome {
  const next = fleet.map(f => (f ? [...f] : []));
  const mine = next[colour]!;
  const from = mine[plane]!;
  const path: Stop[] = [];
  const captured: Captured[] = [];
  if (!canMove(from, roll, fuelled)) throw new Error('That plane cannot move');
  if (from === HANGAR) {
    mine[plane] = PAD;
    return { fleet: next, path: [{ pos: PAD, how: 'launch' }], captured };
  }

  let pos = from, dir = 1;
  for (let k = 0; k < roll; k++) {
    if (pos === HOME) dir = -1;
    pos += dir;
    path.push({ pos, how: pos === HOME ? 'home' : 'step' });
  }

  /** Sends home every other colour's plane on this loop square. Says whether the stack was tall enough to take the mover too. */
  const strike = (step: number) => {
    const square = loopSquare(colour, step);
    let hit = 0;
    next.forEach((planes, c) => {
      if (c === colour || !fleet[c]) return;
      planes.forEach((p, i) => {
        if (onLoop(p) && loopSquare(c, p) === square) { planes[i] = HANGAR; captured.push({ colour: c, plane: i }); hit++; }
      });
    });
    if (hit < SACRIFICE_STACK) return false;
    captured.push({ colour, plane });
    return true;
  };
  const lost = () => { mine[plane] = HANGAR; return { fleet: next, path, captured }; };

  if (onLoop(pos)) {
    if (strike(pos)) return lost();
    let jumped = false, flown = false;
    for (;;) {
      if (squareColour(loopSquare(colour, pos)) !== colour) break;
      const flight = FLIGHTS.find(f => f.from === loopSquare(colour, pos));
      if (flight && !flown && pos + 12 <= LAST_LOOP_STEP) {
        flown = true;
        pos += 12;
        path.push({ pos, how: 'fly' });
        // The plane passes over the crossed colour's home column: anything waiting on that square is knocked out.
        const crossed = next[flight.over];
        if (fleet[flight.over] && crossed) crossed.forEach((p, i) => {
          if (p === CROSSED_STEP) { crossed[i] = HANGAR; captured.push({ colour: flight.over, plane: i }); }
        });
        if (strike(pos)) return lost();
      } else if (!flight && !jumped && pos + JUMP <= LAST_LOOP_STEP) {
        jumped = true;
        pos += JUMP;
        path.push({ pos, how: 'jump' });
        if (strike(pos)) return lost();
      } else break;
    }
  }
  mine[plane] = pos;
  return { fleet: next, path, captured };
}

/** The planes of a colour that may move with this roll. Planes in the same place count once: moving any is the same. */
export function movablePlanes(fleet: Fleet, colour: number, roll: number, fuelled = false): number[] {
  const seen = new Set<number>();
  const out: number[] = [];
  fleet[colour]!.forEach((pos, i) => {
    if (!canMove(pos, roll, fuelled) || seen.has(pos)) return;
    seen.add(pos);
    out.push(i);
  });
  return out;
}

/**
 * How long the table shows each stop of a move, in ms: one square at a time, a hop for a jump, a slow cruise along a
 * flying route, a take-off, the run into the centre and the taxi back into the hangar bay once home. Planes sent back
 * to their hangar leave once the mover lands.
 */
export const FLIGHT_STOP_MS = { launch: 380, step: 240, jump: 440, fly: 1050, arrive: 280, park: 520, hit: 520, boom: 1000, sentBack: 420 } as const;

/** Whether the plane that moved went down with what it captured. */
export const sacrificed = (last: { captured: readonly Captured[]; colour?: number }) =>
  last.colour !== undefined && last.captured.some(c => c.colour === last.colour);

/** How long a roll takes to play out on screen, so a computer player waits for it before acting again. */
export function flightMotionMs(last: { path: readonly Stop[]; captured: readonly Captured[]; colour?: number }): number {
  let ms = 0;
  last.path.forEach((stop, i) => {
    if (stop.how === 'home') ms += i === last.path.length - 1 ? FLIGHT_STOP_MS.arrive + FLIGHT_STOP_MS.park : FLIGHT_STOP_MS.arrive;
    else ms += FLIGHT_STOP_MS[stop.how];
  });
  // A capture strikes before the planes go back; a stack of three or more blows up with the plane that landed on it.
  if (last.captured.length) ms += (sacrificed(last) ? FLIGHT_STOP_MS.boom : FLIGHT_STOP_MS.hit) + FLIGHT_STOP_MS.sentBack;
  return ms;
}

export type FlightAction = { type: 'roll' } | { type: 'move'; plane: number };

/** What happened on one roll, for the log and the motion. */
export interface FlightLast {
  /** Counts up with every roll. */
  turn: number;
  seat: number;
  colour: number;
  roll: number;
  /** The plane moved, or null when none could move. */
  plane: number | null;
  /** Where it started. */
  from: number;
  path: Stop[];
  captured: Captured[];
  /** The colour's fuel cans after this roll: 1 when a 1 filled the first, 2 when a 1 took a plane off on fuel. */
  fuel: number;
  /** The third six in a row: it moves, but the turn ends. */
  thirdSix: boolean;
}

export interface FlightPlayer extends TablePerson {
  seat: number;
  colour: number;
  /** Each plane's place along its route. */
  planes: number[];
  /** Fuel cans filled while no plane is out; two let a 1 take a plane off. */
  fuel: number;
}

export interface FlightPlay {
  players: FlightPlayer[];
  /** Whose turn it is, by seat. */
  turn: number;
  /** The player to act rolls, or, having rolled, picks a plane. */
  step: 'roll' | 'move';
  /** The roll waiting for a plane to move, while step is 'move'. */
  dice: number | null;
  /** Sixes rolled in a row this turn. */
  sixes: number;
  /** The planes the player to act may move. */
  movable: number[];
  last: FlightLast | null;
  /** Every roll of the game so far, oldest first. */
  log: FlightLast[];
  result: { winner: number } | null;
}

/** What one person is told about a 飛行棋 table. */
export interface FlightView {
  game: 'flight';
  code: string;
  phase: 'waiting' | 'playing' | 'finished';
  settings: FlightSettings;
  seats: (TablePerson | null)[];
  watchers: TablePerson[];
  yourKey: number;
  youAreHost: boolean;
  yourSeat: number | null;
  play: FlightPlay | null;
}
