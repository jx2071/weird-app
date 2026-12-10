import { describe, expect, it } from 'vitest';
import {
  CROSSED_STEP, FLIGHTS, HANGAR, HOME, LAST_LOOP_STEP, PAD, colourOfSeat, loopSquare, movablePlanes, movePlane,
  squareColour, startOf, turnOf, type Fleet,
} from './flight.ts';
import { flightBotMove } from './flightBot.ts';

/** A fleet with yellow and green playing, the given planes placed and the rest in their hangars. */
const fleet = (yellow: number[] = [], green: number[] = [], blue: number[] | null = null): Fleet => {
  const fill = (p: number[]) => [...p, ...Array(4 - p.length).fill(HANGAR)];
  return [fill(yellow), blue && fill(blue), fill(green), null];
};

describe('飛行棋 board numbering', () => {
  it('starts each colour on its own square and ends its loop where its home column leaves', () => {
    for (const c of [0, 1, 2, 3]) {
      expect(loopSquare(c, 1)).toBe(startOf(c));
      expect(squareColour(startOf(c))).toBe((c + 3) % 4); // the corner square beside the take-off spot
      expect(loopSquare(c, LAST_LOOP_STEP)).toBe(turnOf(c));
      expect(squareColour(turnOf(c))).toBe(c);
    }
  });
  it('flies each route 12 squares to a square of the same colour', () => {
    for (const f of FLIGHTS) {
      expect((f.to - f.from + 52) % 52).toBe(12);
      expect(squareColour(f.to)).toBe(squareColour(f.from));
      expect(f.over).not.toBe(squareColour(f.from));
    }
  });
  it('seats two players in opposite corners', () => {
    expect([0, 1].map(s => colourOfSeat(s, 2))).toEqual([0, 2]);
    expect([0, 1, 2].map(s => colourOfSeat(s, 3))).toEqual([0, 1, 2]);
  });
});

describe('飛行棋 moves', () => {
  it('launches only on a six', () => {
    expect(movablePlanes(fleet(), 0, 5)).toEqual([]);
    expect(movablePlanes(fleet(), 0, 6)).toEqual([0]);
    expect(movePlane(fleet(), 0, 0, 6).fleet[0]![0]).toBe(PAD);
  });
  it('jumps four on landing on its own colour', () => {
    // Step 1 is the red corner beside the take-off spot; step 2 is yellow, so a 2 jumps on to step 6.
    const out = movePlane(fleet([PAD]), 0, 0, 2);
    expect(out.fleet[0]![0]).toBe(6);
    expect(out.path.map(s => s.how)).toEqual(['step', 'step', 'jump']);
  });
  it('flies 12 from the start of its route, then jumps once', () => {
    const out = movePlane(fleet([14]), 0, 0, 4);
    expect(out.path).toEqual([
      { pos: 15, how: 'step' }, { pos: 16, how: 'step' }, { pos: 17, how: 'step' }, { pos: 18, how: 'step' },
      { pos: 30, how: 'fly' }, { pos: 34, how: 'jump' },
    ]);
  });
  it('flies after a jump that lands on the start of its route', () => {
    const out = movePlane(fleet([13]), 0, 0, 1);
    expect(out.path.slice(1)).toEqual([{ pos: 18, how: 'jump' }, { pos: 30, how: 'fly' }]);
    expect(out.fleet[0]![0]).toBe(30);
  });
  it('knocks another colour off the square it lands on', () => {
    // Blue at step 41 moving 2 lands on square 6, where yellow sits at its step 4.
    const out = movePlane(fleet([4], [], [41]), 1, 0, 2);
    expect(loopSquare(1, 43)).toBe(loopSquare(0, 4));
    expect(out.captured).toEqual([{ colour: 0, plane: 0 }]);
    expect(out.fleet[0]![0]).toBe(HANGAR);
  });
  it('knocks out a plane on the home column square its flight crosses', () => {
    const route = FLIGHTS.find(f => squareColour(f.from) === 0)!;
    expect(route.over).toBe(2);
    const out = movePlane(fleet([14], [CROSSED_STEP, CROSSED_STEP + 1]), 0, 0, 4);
    expect(out.captured).toEqual([{ colour: 2, plane: 0 }]);
    expect(out.fleet[2]!.slice(0, 2)).toEqual([HANGAR, CROSSED_STEP + 1]);
  });
  it('captures a stack of two and lives, but goes down with a stack of three', () => {
    // Blue at step 41 rolling 2 lands on yellow's step 4.
    const two = movePlane(fleet([4, 4], [], [41]), 1, 0, 2);
    expect(two.captured).toEqual([{ colour: 0, plane: 0 }, { colour: 0, plane: 1 }]);
    expect(two.fleet[1]![0]).toBe(43);
    const three = movePlane(fleet([4, 4, 4], [], [41]), 1, 0, 2);
    expect(three.captured).toEqual([{ colour: 0, plane: 0 }, { colour: 0, plane: 1 }, { colour: 0, plane: 2 }, { colour: 1, plane: 0 }]);
    expect(three.fleet[0]!.slice(0, 3)).toEqual([HANGAR, HANGAR, HANGAR]);
    expect(three.fleet[1]![0]).toBe(HANGAR);
  });
  it('bounces back from home by what is left, and lands home only on the exact roll', () => {
    expect(movePlane(fleet([54]), 0, 0, 4).fleet[0]![0]).toBe(54);
    expect(movePlane(fleet([54]), 0, 0, 2).fleet[0]![0]).toBe(HOME);
    expect(movablePlanes(fleet([HOME]), 0, 6)).toEqual([1]);
  });
  it('counts planes in the same place once', () => {
    expect(movablePlanes(fleet([20, 20]), 0, 3)).toEqual([0]);
  });
});

describe('飛行棋 computer player', () => {
  it('takes a capture over a plain move', () => {
    const f = fleet([4], [], [41, 10]);
    expect(flightBotMove(f, 1, 2, 'hard', () => 0.5)).toBe(0);
  });
});
