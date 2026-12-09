import { describe, expect, it } from 'vitest';
import { seatPositions } from './poker.ts';

describe('seatPositions', () => {
  it('gives the button the small blind heads-up', () => {
    expect([...seatPositions([2, 5], 5)]).toEqual([[5, ['D', 'SB']], [2, ['BB']]]);
  });
  it('goes up the seats from the button, wrapping round, and skips empty seats', () => {
    const p = seatPositions([0, 1, 3, 4, 6, 7], 4);
    expect(Object.fromEntries([...p].map(([s, [x]]) => [s, x]))).toEqual({ 4: 'D', 6: 'SB', 7: 'BB', 0: 'UTG', 1: 'HJ', 3: 'CO' });
  });
  it('names all nine seats at a full table', () => {
    const p = seatPositions([0, 1, 2, 3, 4, 5, 6, 7, 8], 0);
    expect([...p.values()].map(([x]) => x)).toEqual(['D', 'SB', 'BB', 'UTG', 'UTG+1', 'MP', 'LJ', 'HJ', 'CO']);
  });
});
