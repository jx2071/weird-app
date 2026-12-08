// This site's own cards and patrons for Gems. Every gem gets the same cards, turned round the colour wheel,
// so no gem is cheaper to build than another.
import { GEMS, noGems, type Gem, type GemCard, type Gems, type Patron, type Tier } from './gems.ts';

/** [points, cost]: the cost lists the card's own gem, then the next gems round the wheel. */
type Template = [number, [number, number, number, number, number]];

const TEMPLATES: Record<Tier, Template[]> = {
  1: [
    [0, [0, 1, 1, 1, 0]],
    [0, [0, 2, 0, 1, 0]],
    [0, [0, 0, 2, 0, 2]],
    [0, [0, 1, 1, 1, 1]],
    [0, [0, 0, 0, 3, 0]],
    [0, [1, 0, 2, 0, 1]],
    [0, [0, 1, 2, 2, 0]],
    [1, [0, 0, 3, 0, 2]],
  ],
  2: [
    [1, [0, 2, 2, 3, 0]],
    [1, [2, 3, 0, 0, 2]],
    [2, [0, 0, 4, 2, 0]],
    [2, [0, 1, 0, 5, 0]],
    [2, [3, 0, 0, 0, 4]],
    [3, [0, 3, 0, 4, 0]],
  ],
  3: [
    [3, [0, 3, 4, 3, 3]],
    [4, [0, 7, 0, 0, 0]],
    [4, [3, 6, 0, 0, 3]],
    [5, [0, 0, 3, 7, 0]],
  ],
};

const around = (gem: Gem, cost: number[]): Gems => {
  const out = noGems();
  const i = GEMS.indexOf(gem);
  cost.forEach((n, k) => { out[GEMS[(i + k) % GEMS.length]!] = n; });
  return out;
};

/** 40 cards in tier 1, 30 in tier 2 and 20 in tier 3. */
export const GEM_CARDS: GemCard[] = ([1, 2, 3] as const).flatMap(tier =>
  GEMS.flatMap(gem => TEMPLATES[tier].map(([points, cost], n) => ({ id: `${tier}${gem[0]}${n}`, tier, gem, points, cost: around(gem, cost) }))),
);

const needs = (pairs: [Gem, number][]): Gems => {
  const out = noGems();
  for (const [g, n] of pairs) out[g] = n;
  return out;
};

/** Ten patrons, each asking for cards in two or three gems. */
export const PATRONS: Patron[] = [
  needs([['diamond', 4], ['sapphire', 4]]),
  needs([['emerald', 4], ['ruby', 4]]),
  needs([['onyx', 4], ['diamond', 4]]),
  needs([['sapphire', 3], ['emerald', 3], ['ruby', 3]]),
  needs([['ruby', 3], ['onyx', 3], ['diamond', 3]]),
  needs([['emerald', 3], ['onyx', 3], ['sapphire', 3]]),
  needs([['diamond', 5], ['ruby', 3]]),
  needs([['sapphire', 5], ['onyx', 3]]),
  needs([['emerald', 4], ['diamond', 2], ['onyx', 2]]),
  needs([['ruby', 4], ['sapphire', 2], ['emerald', 2]]),
].map((n, i) => ({ id: `p${i}`, points: 3, needs: n }));
