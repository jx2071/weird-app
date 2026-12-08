// Playing cards and Texas Hold'em hand ranking.

/** A card as rank then suit: 'As' is the ace of spades, 'Td' the ten of diamonds. */
export type Card = string;
export const RANKS = '23456789TJQKA';
export const SUITS = 'shdc';
export type Suit = 's' | 'h' | 'd' | 'c';

export const rankOf = (c: Card) => RANKS.indexOf(c[0]!) + 2;
export const suitOf = (c: Card) => c[1] as Suit;

/** A fresh, ordered 52-card deck. */
export const newDeck = (): Card[] => [...SUITS].flatMap(s => [...RANKS].map(r => r + s));

/** Shuffles in place with `random`, which gives an integer from 0 up to (not including) its argument. */
export function shuffle<T>(items: T[], random: (below: number) => number): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = random(i + 1);
    [items[i], items[j]] = [items[j]!, items[i]!];
  }
  return items;
}

export const CATEGORIES = ['high', 'pair', 'twoPair', 'trips', 'straight', 'flush', 'fullHouse', 'quads', 'straightFlush'] as const;
export type HandCategory = (typeof CATEGORIES)[number];

/** How strong some cards are. `score` compares element by element: the category first, then the ranks that break ties. */
export interface HandValue { category: HandCategory; score: number[] }

/** The highest card of a five-card run in `ranks`, with the ace also low (A-2-3-4-5), or 0 for none. */
function straightHigh(ranks: Set<number>): number {
  for (let high = 14; high >= 5; high--) {
    let run = true;
    for (let r = high; r > high - 5; r--) if (!ranks.has(r === 1 ? 14 : r)) { run = false; break; }
    if (run) return high;
  }
  return 0;
}

/**
 * The best poker hand in up to seven cards. With fewer than five (before the river, say), only pairs,
 * trips and quads can be made, so a hand on the flop can still be compared with another.
 */
export function evaluate(cards: Card[]): HandValue {
  const value = (category: HandCategory, ...ranks: number[]): HandValue => ({ category, score: [CATEGORIES.indexOf(category), ...ranks] });
  const ranks = cards.map(rankOf).sort((a, b) => b - a);
  if (cards.length >= 5) {
    const bySuit = new Map<string, number[]>();
    for (const c of cards) bySuit.set(suitOf(c), [...(bySuit.get(suitOf(c)) ?? []), rankOf(c)]);
    const flush = [...bySuit.values()].find(r => r.length >= 5)?.sort((a, b) => b - a);
    if (flush) {
      const high = straightHigh(new Set(flush));
      if (high) return value('straightFlush', high);
    }
    const counts = new Map<number, number>();
    for (const r of ranks) counts.set(r, (counts.get(r) ?? 0) + 1);
    const groups = [...counts].sort(([ra, ca], [rb, cb]) => cb - ca || rb - ra);
    const [first, second] = groups;
    if (first![1] === 4) return value('quads', first![0], ...ranks.filter(r => r !== first![0]).slice(0, 1));
    if (first![1] === 3 && second && second[1] >= 2) return value('fullHouse', first![0], second[0]);
    if (flush) return value('flush', ...flush.slice(0, 5));
    const high = straightHigh(new Set(ranks));
    if (high) return value('straight', high);
  }
  const counts = new Map<number, number>();
  for (const r of ranks) counts.set(r, (counts.get(r) ?? 0) + 1);
  const groups = [...counts].sort(([ra, ca], [rb, cb]) => cb - ca || rb - ra);
  const kickers = (...used: number[]) => ranks.filter(r => !used.includes(r));
  const [first, second] = groups;
  if (!first) return value('high');
  if (first[1] === 4) return value('quads', first[0], ...kickers(first[0]).slice(0, 1));
  if (first[1] === 3) return value('trips', first[0], ...kickers(first[0]).slice(0, 2));
  if (first[1] === 2 && second?.[1] === 2) return value('twoPair', first[0], second[0], ...kickers(first[0], second[0]).slice(0, 1));
  if (first[1] === 2) return value('pair', first[0], ...kickers(first[0]).slice(0, 3));
  return value('high', ...ranks.slice(0, 5));
}

/** Positive when `a` beats `b`, negative when it loses, 0 for a tie. */
export function compareHands(a: HandValue, b: HandValue): number {
  for (let i = 0; i < Math.max(a.score.length, b.score.length); i++) {
    const d = (a.score[i] ?? 0) - (b.score[i] ?? 0);
    if (d) return d;
  }
  return 0;
}
