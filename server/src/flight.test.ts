import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HANGAR, HOME, PAD, type BotLevel } from '@xiangqi/shared';
import { config } from './config.ts';
import { FlightGame } from './flight/FlightGame.ts';
import { FlightTable } from './rooms/FlightTable.ts';

/** Dice that roll these numbers in turn, then 1s. */
const dice = (...rolls: number[]) => () => (rolls.shift() ?? 1) - 1;

describe('飛行棋 game', () => {
  it('launches on a six, rolls again, and passes the turn on anything else', () => {
    const g = new FlightGame([{ id: 'a', seat: 0, colour: 0 }, { id: 'b', seat: 1, colour: 2 }], dice(6, 3, 2));
    g.act(0, { type: 'roll' });
    expect(g.step).toBe('move'); // even with one choice, the player picks it
    g.act(0, { type: 'move', plane: 0 });
    expect(g.fleet[0]![0]).toBe(PAD);
    expect(g.toAct.seat).toBe(0);
    g.act(0, { type: 'roll' });
    g.act(0, { type: 'move', plane: 0 });
    expect(g.fleet[0]![0]).toBe(3);
    expect(g.toAct.seat).toBe(1);
    g.act(1, { type: 'roll' }); // a 2 with everything in the hangar: nothing moves
    expect(g.last!.plane).toBeNull();
    expect(g.toAct.seat).toBe(0);
  });
  it('waits for a choice when planes in different places could move', () => {
    const g = new FlightGame([{ id: 'a', seat: 0, colour: 0 }, { id: 'b', seat: 1, colour: 2 }], dice(6, 6, 2));
    g.act(0, { type: 'roll' });
    g.act(0, { type: 'move', plane: 0 });
    g.act(0, { type: 'roll' });
    expect(g.step).toBe('move');
    expect(() => g.act(0, { type: 'roll' })).toThrow();
    g.act(0, { type: 'move', plane: 1 });
    expect(g.fleet[0]!.slice(0, 2)).toEqual([PAD, PAD]);
  });
  it('moves on a third six, but rolls no more', () => {
    const g = new FlightGame([{ id: 'a', seat: 0, colour: 0 }, { id: 'b', seat: 1, colour: 2 }], dice(6, 6, 6));
    g.fleet[0] = [20, HANGAR, HANGAR, HANGAR];
    for (let i = 0; i < 3; i++) {
      g.act(0, { type: 'roll' });
      g.act(0, { type: 'move', plane: 0 });
    }
    expect(g.last!.thirdSix).toBe(true);
    expect(g.fleet[0]![0]).not.toBe(HANGAR);
    expect(g.toAct.seat).toBe(1);
  });
  it('takes a plane off on a 1 with two fuel cans, only while none is out', () => {
    const g = new FlightGame([{ id: 'a', seat: 0, colour: 0 }, { id: 'b', seat: 1, colour: 2 }], dice(1, 3, 1, 3));
    g.act(0, { type: 'roll' });
    expect(g.fuel[0]).toBe(1);
    expect(g.last!.plane).toBeNull();
    g.act(1, { type: 'roll' });
    g.act(0, { type: 'roll' });
    expect(g.fuel[0]).toBe(2);
    expect(g.movable).toEqual([0]);
    g.act(0, { type: 'move', plane: 0 });
    expect(g.fleet[0]![0]).toBe(PAD);
    expect(g.fuel[0]).toBe(0);
    // A 1 earns no roll again.
    expect(g.toAct.seat).toBe(1);
  });
  it('fills no fuel while a plane is out', () => {
    const g = new FlightGame([{ id: 'a', seat: 0, colour: 0 }, { id: 'b', seat: 1, colour: 2 }], dice(1));
    g.fleet[0] = [10, HANGAR, HANGAR, HANGAR];
    g.act(0, { type: 'roll' });
    expect(g.fuel[0]).toBe(0);
    expect(g.movable).toEqual([0]);
  });
  it('ends when one colour has all four planes home', () => {
    const g = new FlightGame([{ id: 'a', seat: 0, colour: 0 }, { id: 'b', seat: 1, colour: 2 }], dice(2));
    g.fleet[0] = [HOME, HOME, HOME, HOME - 2];
    g.act(0, { type: 'roll' });
    g.act(0, { type: 'move', plane: 3 });
    expect(g.result).toEqual({ winner: 0 });
  });
});

describe('飛行棋 table with computer players', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  const botGame = (levels: BotLevel[]) => {
    const table = new FlightTable('515151', { onChange: () => {}, onEmpty: () => {}, onRemoved: () => {} }, { seats: levels.length, listed: false });
    table.join('host', 'Host', 's1');
    table.stand('host');
    levels.forEach((level, seat) => table.addBot('host', seat, level));
    table.start('host');
    for (let i = 0; i < 5000 && table.viewFor('host').phase === 'playing'; i++) vi.advanceTimersByTime(config.botThinkMs);
    const view = table.viewFor('host');
    return { view, winner: view.play?.result ? view.seats[view.play.result.winner]!.bot! : null };
  };

  it('plays games to the end with two, three and four players', () => {
    for (const levels of [['easy', 'hard'], ['normal', 'normal', 'normal'], ['easy', 'normal', 'hard', 'hard']] as BotLevel[][]) {
      const { view } = botGame(levels);
      expect(view.phase).toBe('finished');
      const winner = view.play!.players.find(p => p.seat === view.play!.result!.winner)!;
      expect(winner.planes.every(p => p === HOME)).toBe(true);
    }
  });
  it('lets Hard beat Easy most of the time', () => {
    // Dice luck counts for a lot in this game, so a fixed seed keeps the result from turning on chance.
    let seed = 7;
    vi.spyOn(Math, 'random').mockImplementation(() => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; });
    let hard = 0;
    for (let i = 0; i < 30; i++) if (botGame(i % 2 ? ['hard', 'easy'] : ['easy', 'hard']).winner === 'hard') hard++;
    vi.restoreAllMocks();
    expect(hard).toBeGreaterThan(17);
  }, 60_000);
});
