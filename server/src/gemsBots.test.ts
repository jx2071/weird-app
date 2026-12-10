import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BotLevel } from '@xiangqi/shared';
import { config } from './config.ts';
import { GemsGame } from './gems/GemsGame.ts';
import { GemsTable } from './rooms/GemsTable.ts';

/** Plays one game between computer players, watched by a host who stands aside. Returns the winners' levels and the turns. */
function botGame(levels: BotLevel[], target = 15) {
  const table = new GemsTable('424242', { onChange: () => {}, onEmpty: () => {}, onRemoved: () => {} }, { seats: levels.length, target, listed: false });
  table.join('host', 'Host', 's1');
  table.stand('host');
  levels.forEach((level, seat) => table.addBot('host', seat, level));
  table.start('host');
  for (let i = 0; i < 1000 && table.viewFor('host').phase === 'playing'; i++) vi.advanceTimersByTime(config.botThinkMs);
  const play = table.viewFor('host').play!;
  const bySeat = table.viewFor('host').seats;
  return { over: !!play.result, turns: play.turnNumber, winners: play.result?.winners.map(s => bySeat[s]!.bot!) ?? [], points: play.players.map(p => p.points) };
}

describe('Gems computer players', () => {
  let skips: ReturnType<typeof vi.spyOn>;
  beforeEach(() => { vi.useFakeTimers(); skips = vi.spyOn(GemsGame.prototype, 'skip'); });
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

  it('play whole games without ever choosing a move the rules refuse', () => {
    for (const levels of [['easy', 'normal'], ['normal', 'hard', 'easy'], ['hard', 'hard', 'normal', 'easy']] as BotLevel[][]) {
      for (let i = 0; i < 4; i++) {
        const g = botGame(levels);
        expect(g.over).toBe(true);
        expect(g.turns).toBeLessThan(200);
      }
    }
    expect(skips).not.toHaveBeenCalled();
  }, 60_000);

  it('play better at each level', () => {
    const rate = (a: BotLevel, b: BotLevel, games = 50) => {
      let wins = 0;
      for (let i = 0; i < games; i++) {
        // Alternate seats, since the first player is chosen at random anyway.
        const g = botGame(i % 2 ? [a, b] : [b, a]);
        if (g.winners.length === 1 && g.winners[0] === a) wins++;
      }
      return wins / games;
    };
    const stats = { normalVsEasy: rate('normal', 'easy'), hardVsNormal: rate('hard', 'normal'), hardVsEasy: rate('hard', 'easy') };
    console.log(stats);
    expect(stats.normalVsEasy).toBeGreaterThan(0.6);
    expect(stats.hardVsEasy).toBeGreaterThan(0.7);
    expect(stats.hardVsNormal).toBeGreaterThan(0.4);
  }, 120_000);
});
