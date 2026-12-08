import { describe, expect, it } from 'vitest';
import { compareHands, evaluate, newDeck, shuffle } from './cards.ts';

const hand = (s: string) => s.split(' ');
const category = (s: string) => evaluate(hand(s)).category;
const beats = (a: string, b: string) => compareHands(evaluate(hand(a)), evaluate(hand(b)));

describe('cards', () => {
  it('has 52 different cards and shuffles them all', () => {
    const deck = newDeck();
    expect(new Set(deck).size).toBe(52);
    let n = 7;
    const mixed = shuffle([...deck], below => (n = (n * 31 + 11) % 97) % below);
    expect(mixed).not.toEqual(deck);
    expect([...mixed].sort()).toEqual([...deck].sort());
  });

  it('names every kind of hand from seven cards', () => {
    expect(category('As Ks Qs Js Ts 2d 3c')).toBe('straightFlush');
    expect(category('5h 4h 3h 2h Ah Kd Kc')).toBe('straightFlush');
    expect(category('9c 9d 9h 9s 2d 3c 4h')).toBe('quads');
    expect(category('9c 9d 9h 2s 2d 3c 3h')).toBe('fullHouse');
    expect(category('9c 9d 9h 2s 2d 2c 4h')).toBe('fullHouse');
    expect(category('Ad 9d 7d 4d 2d Kc Ks')).toBe('flush');
    expect(category('Ac 2d 3h 4s 5c Kd Qs')).toBe('straight');
    expect(category('7c 7d 7h Ks 2d 3c 9h')).toBe('trips');
    expect(category('7c 7d Kh Ks 2d 2c 9h')).toBe('twoPair');
    expect(category('7c 7d Kh Qs 2d 3c 9h')).toBe('pair');
    expect(category('Ac Jd 9h 7s 5d 3c 2h')).toBe('high');
  });

  it('breaks ties by the right cards', () => {
    expect(beats('Ac Ad Kh 2s 3d', 'Ac Ad Qh 2s 3d')).toBeGreaterThan(0);
    expect(beats('6c 7d 8h 9s Td', '5c 6d 7h 8s 9d')).toBeGreaterThan(0);
    expect(beats('Ac 2d 3h 4s 5d', '2c 3d 4h 5s 6d')).toBeLessThan(0);
    // Three pairs: only the best two count, then the best other card.
    expect(beats('Kc Kd Qh Qs 2c 2d Ah', 'Kc Kd Qh Qs Jc Jd 3h')).toBeGreaterThan(0);
    expect(beats('Ah Kh 9h 5h 3h', 'Ad Kd 9d 5d 2d')).toBeGreaterThan(0);
    expect(beats('As Kd 7h 5s 3d', 'Ac Kh 7c 5d 3s')).toBe(0);
  });

  it('compares hands before the river', () => {
    expect(category('Ah As')).toBe('pair');
    expect(beats('Ah As', 'Kh Ks')).toBeGreaterThan(0);
    expect(beats('Ah Kd', 'Qh Qs')).toBeLessThan(0);
    expect(category('7h 7s 7d Kc')).toBe('trips');
  });
});
