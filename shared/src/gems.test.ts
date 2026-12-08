import { describe, expect, it } from 'vitest';
import { GEMS, canTake, noGems, noTokens, payment, type GemCard, type Tokens } from './gems.ts';
import { GEM_CARDS, PATRONS } from './gemsDeck.ts';

const total = (c: GemCard) => GEMS.reduce((n, g) => n + c.cost[g], 0);
const bank = (n = 7): Tokens => ({ diamond: n, sapphire: n, emerald: n, ruby: n, onyx: n, gold: 5 });

describe('gems deck', () => {
  it('has 40, 30 and 20 cards, all different', () => {
    expect([1, 2, 3].map(t => GEM_CARDS.filter(c => c.tier === t).length)).toEqual([40, 30, 20]);
    expect(new Set(GEM_CARDS.map(c => c.id)).size).toBe(90);
    const shapes = GEM_CARDS.map(c => `${c.tier}:${c.gem}:${c.points}:${GEMS.map(g => c.cost[g]).join()}`);
    expect(new Set(shapes).size).toBe(90);
  });

  it('gives every gem the same cards and points in each tier', () => {
    for (const tier of [1, 2, 3]) {
      const sig = (gem: string) => GEM_CARDS.filter(c => c.tier === tier && c.gem === gem).map(c => `${c.points}/${total(c)}`).sort().join();
      for (const g of GEMS) expect(sig(g)).toBe(sig('diamond'));
    }
  });

  it('makes higher tiers cost more and score more', () => {
    const avg = (tier: number, f: (c: GemCard) => number) => {
      const cards = GEM_CARDS.filter(c => c.tier === tier);
      return cards.reduce((n, c) => n + f(c), 0) / cards.length;
    };
    expect(avg(1, total)).toBeLessThan(avg(2, total));
    expect(avg(2, total)).toBeLessThan(avg(3, total));
    expect(avg(1, c => c.points)).toBeLessThan(avg(2, c => c.points));
    expect(avg(2, c => c.points)).toBeLessThan(avg(3, c => c.points));
  });

  it('has ten patrons asking for two or three gems', () => {
    expect(PATRONS).toHaveLength(10);
    for (const p of PATRONS) {
      const kinds = GEMS.filter(g => p.needs[g] > 0).length;
      expect(kinds === 2 || kinds === 3).toBe(true);
      expect(p.points).toBe(3);
    }
  });
});

describe('gems rules', () => {
  it('takes three different gems, or two of one from a pile of four', () => {
    expect(canTake(['ruby', 'onyx', 'emerald'], bank())).toBe(true);
    expect(canTake(['ruby', 'ruby'], bank())).toBe(true);
    expect(canTake(['ruby', 'ruby'], { ...bank(), ruby: 3 })).toBe(false);
    expect(canTake(['ruby', 'onyx'], bank())).toBe(false);
    expect(canTake(['ruby', 'ruby', 'onyx'], bank())).toBe(false);
    expect(canTake(['ruby', 'onyx', 'emerald'], { ...bank(), emerald: 0 })).toBe(false);
  });

  it('allows fewer than three when fewer gems are left', () => {
    const low = { ...bank(0), ruby: 2, onyx: 1 };
    expect(canTake(['ruby', 'onyx'], low)).toBe(true);
    expect(canTake(['ruby'], low)).toBe(false);
    expect(canTake(['onyx'], { ...bank(0), onyx: 1 })).toBe(true);
  });

  it('pays with bonuses first, then gems, then gold', () => {
    const card: GemCard = { id: 'x', tier: 1, gem: 'ruby', points: 0, cost: { ...noGems(), diamond: 3, onyx: 2 } };
    const bonuses = { ...noGems(), diamond: 1 };
    expect(payment(card, { ...noTokens(), diamond: 1, onyx: 2, gold: 1 }, bonuses)).toEqual({ ...noTokens(), diamond: 1, onyx: 2, gold: 1 });
    expect(payment(card, { ...noTokens(), diamond: 1, onyx: 1, gold: 1 }, bonuses)).toBeNull();
    expect(payment(card, noTokens(), { ...noGems(), diamond: 3, onyx: 2 })).toEqual(noTokens());
  });
});
