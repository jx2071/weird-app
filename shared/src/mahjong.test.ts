import { describe, expect, it } from 'vitest';
import { WALL_STACKS, bestHand, multiply, planWall, setsCanWin, wallOwner, type HandInput } from './mahjong.ts';

/** Kinds from short names: '1m' 萬, '1p' 筒, '1s' 條, and E S W N C F P for 東南西北中發白. */
const K = (s: string) => s.trim().split(/\s+/).map(t => {
  const honor = 'ESWNCFP'.indexOf(t);
  if (honor >= 0) return 27 + honor;
  return (Number(t[0]) - 1) + 9 * 'mps'.indexOf(t[1]!);
});
const hand = (tiles: string, extra: Partial<HandInput> = {}): HandInput =>
  ({ hand: K(tiles), melds: [], wild: K('P')[0]!, seatWind: 1, roundWind: 0, ...extra });
const keys = (r: ReturnType<typeof bestHand>) => r?.lines.map(l => l.key).sort();

describe('the wall', () => {
  it('reads a 2 + 3 roll: start on the dealer wall at stack 3, wild three stacks into 上家 wall', () => {
    const p = planWall([2, 3]);
    expect(p.startWall).toBe(0);
    expect(p.start).toBe(2);
    // 上家's wall is stacks 51–67, counted from the corner by the dealer's wall at 67.
    expect(p.wildStack).toBe(65);
    expect(p.kong).toEqual([132, 133, 134, 135, 0, 1, 2, 3]);
    expect(p.live[0]).toBe(4);
    expect(p.live.at(-1)).toBe(64 * 2 + 1);
    expect(p.live.length).toBe(126);
  });

  it('picks the starting wall from the total', () => {
    const wall = (a: number, b: number) => planWall([a, b]).startWall;
    expect([wall(1, 4), wall(4, 5)]).toEqual([0, 0]);
    expect([wall(1, 1), wall(3, 3), wall(4, 6)]).toEqual([1, 1, 1]);
    expect([wall(1, 2), wall(3, 4), wall(5, 6)]).toEqual([2, 2, 2]);
    expect([wall(1, 3), wall(4, 4), wall(6, 6)]).toEqual([3, 3, 3]);
  });

  it('leaves 1 + 1 a single kong stack, the wild at the corner before it', () => {
    const p = planWall([1, 1]);
    expect(p.start).toBe(18);
    expect(p.wildStack).toBe(16);
    expect(p.kong).toEqual([34, 35]);
  });

  it('uses every slot exactly once for every roll', () => {
    for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) {
      const p = planWall([a, b]);
      const all = [...p.live, ...p.kong, p.wildStack * 2, p.wildStack * 2 + 1].sort((x, y) => x - y);
      expect(all).toEqual(Array.from({ length: WALL_STACKS * 2 }, (_, i) => i));
      expect(p.kong.length).toBe((Math.min(a, b) + Math.max(a, b) - 1) * 2);
    }
  });

  it('knows whose wall a stack is in', () => {
    expect(wallOwner(0, 2)).toBe(2);
    expect(wallOwner(17, 2)).toBe(3);
    expect(wallOwner(67, 2)).toBe(1);
  });
});

describe('winning hands', () => {
  it('scores 清一色 with runs', () => {
    expect(keys(bestHand(hand('1m 2m 3m 4m 5m 6m 7m 8m 9m 2m 3m 4m 5m 5m')))).toEqual(['noWild', 'qingyise']);
  });

  it('scores 混一色 and adds a dragon pung', () => {
    const r = bestHand(hand('1p 2p 3p 4p 5p 6p 7p 7p 7p C C C S S'));
    expect(keys(r)).toEqual(['dragon', 'hunyise', 'noWild']);
    expect(r!.base).toBe(4);
  });

  it('adds 碰碰胡 to a one-suit hand', () => {
    const r = bestHand(hand('1s 1s 1s 3s 3s 3s 5s 5s 5s 7s 7s 7s 9s 9s'));
    expect(keys(r)).toEqual(['noWild', 'pengpeng', 'qingyise']);
    expect(r!.base).toBe(7);
  });

  it('lets 碰碰胡 mix suits', () => {
    expect(keys(bestHand(hand('1s 1s 1s 3m 3m 3m 5p 5p 5p 7s 7s 7s 9m 9m')))).toEqual(['noWild', 'pengpeng']);
  });

  it('turns down a mixed hand with runs', () => {
    expect(bestHand(hand('1s 2s 3s 3m 3m 3m 5p 5p 5p 7s 7s 7s 9m 9m'))).toBeNull();
  });

  it('scores 清風牌 with its pungs: seat wind 南 and round wind 東', () => {
    const r = bestHand(hand('E E E S S S C C C F F F N N', { wild: 0 }));
    expect(keys(r)).toEqual(['dragon', 'dragon', 'noWild', 'qingfeng', 'roundWind', 'seatWind']);
    expect(r!.base).toBe(16 + 2 + 1 + 1 + 1);
  });

  it('counts a wind pung twice when it is both the seat and round wind', () => {
    const r = bestHand(hand('E E E 1m 2m 3m 4m 5m 6m 7m 8m 9m 9m 9m', { seatWind: 0, roundWind: 0, wild: 33 }));
    expect(r!.lines.filter(l => l.key === 'seatWind' || l.key === 'roundWind').length).toBe(2);
  });

  it('fills a gap with a wild, and then gives no 無百搭 番', () => {
    // 白 is wild here: it stands in for the 5 of bamboo.
    const r = bestHand(hand('1s 2s 3s 4s P 6s 7s 7s 7s 9s 9s E E E'));
    expect(keys(r)).toEqual(['hunyise', 'roundWind']);
  });

  it('reads the best way: wilds make a pung rather than a run when that scores more', () => {
    const r = bestHand(hand('1m 1m 1m 4m 4m 4m 7m 7m P 9m 9m 9m 2m 2m'));
    expect(keys(r)).toEqual(['pengpeng', 'qingyise']);
  });

  it('gives an all-wild pung no dragon 番', () => {
    const r = bestHand(hand('P P P 1m 1m 1m 2m 2m 2m 5m 5m 5m 9m 9m'));
    expect(keys(r)).toEqual(['pengpeng', 'qingyise']);
  });

  it('counts laid-down melds', () => {
    const r = bestHand({ ...hand('5m 5m'), melds: [
      { type: 'pung', kind: K('C')[0]! }, { type: 'chow', kind: K('1m')[0]! },
      { type: 'kong', kind: K('9m')[0]! }, { type: 'pung', kind: K('S')[0]! },
    ] });
    expect(keys(r)).toEqual(['dragon', 'hunyise', 'noWild', 'seatWind']);
  });

  it('needs the right number of tiles', () => {
    expect(bestHand(hand('1m 1m 1m'))).toBeNull();
  });

  it('multiplies: a duel won on a kong replacement is ×10', () => {
    expect(multiply(4, ['duel', 'gangkai'])).toBe(40);
    expect(multiply(3, ['diaoche', 'haidi'])).toBe(12);
  });
});

describe('sets that can still win', () => {
  const set = (type: 'chow' | 'pung' | 'kong', name: string) => ({ type, kind: K(name)[0]! });
  it('keeps a hand with a chow to one suit and honours', () => {
    expect(setsCanWin([set('chow', '1s'), set('pung', '5s'), set('pung', 'C')])).toBe(true);
    expect(setsCanWin([set('chow', '1s'), set('pung', '5p')])).toBe(false);
    expect(setsCanWin([set('chow', '1s'), set('chow', '3m')])).toBe(false);
  });
  it('lets pungs of any suits stand, for 碰碰胡, but not a chow beside them', () => {
    expect(setsCanWin([set('pung', '1s'), set('kong', '5p'), set('pung', '9m')])).toBe(true);
    expect(setsCanWin([set('pung', '1s'), set('pung', '5p'), set('chow', '1s')])).toBe(false);
  });
});
