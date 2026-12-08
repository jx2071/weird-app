import { describe, expect, it } from 'vitest';
import { newDeck, type Card } from '@xiangqi/shared';
import { Hand, type Dealt } from './Hand.ts';

/**
 * A deck that deals `holes` (two cards a player, in seat order from the left of the button, round by round
 * as a real deal goes), then `board`, then the rest of a fresh deck.
 */
function stacked(holes: string[][], board: string[] = []): Card[] {
  const n = holes.length;
  const order: Card[] = [];
  for (let round = 0; round < 2; round++) for (let i = 0; i < n; i++) order.push(holes[i]![round]!);
  order.push(...board);
  return [...order, ...newDeck().filter(c => !order.includes(c))];
}
const seats = (...stacks: number[]): Dealt[] => stacks.map((stack, seat) => ({ id: `p${seat}`, seat, stack }));
const stacks = (h: Hand) => h.players.map(p => p.stack);

describe('Hand', () => {
  it('heads-up: the button posts the small blind, acts first before the flop and last after it', () => {
    const h = new Hand({ players: seats(1000, 1000), button: 0, bigBlind: 20, straddlers: [], multiRun: false, deck: stacked([['2c', '3d'], ['4c', '5d']]) });
    expect(h.players.map(p => p.bet)).toEqual([10, 20]);
    expect(h.seatToAct()).toBe(0);
    h.act(0, { type: 'call' });
    expect(h.seatToAct()).toBe(1); // the big blind's option
    h.act(1, { type: 'check' });
    expect(h.street).toBe('flop');
    expect(h.board).toHaveLength(3);
    expect(h.pot).toBe(40);
    expect(h.seatToAct()).toBe(1);
  });

  it('gives the blinds to the last player when everyone folds, without showing', () => {
    const h = new Hand({ players: seats(1000, 1000, 1000), button: 0, bigBlind: 20, straddlers: [], multiRun: false, deck: newDeck() });
    expect(h.seatToAct()).toBe(0); // three-handed, the button is first before the flop
    h.act(0, { type: 'fold' });
    h.act(1, { type: 'fold' });
    expect(h.over).toBe(true);
    expect(h.result?.uncontested).toBe(true);
    expect(stacks(h)).toEqual([1000, 990, 1010]);
  });

  it('makes a raise at least the last raise, and lets a short all-in only be called by those who acted', () => {
    const h = new Hand({ players: seats(1000, 1000, 1000, 130), button: 0, bigBlind: 20, straddlers: [], multiRun: false, deck: newDeck() });
    // Seat 3 is first to act before the flop.
    expect(() => h.act(3, { type: 'raise', to: 30 })).toThrow('Raise to at least the minimum');
    h.act(3, { type: 'call' });
    h.act(0, { type: 'raise', to: 100 }); // a raise of 80
    expect(h.options(1)!.minRaiseTo).toBe(180);
    h.act(1, { type: 'fold' });
    h.act(2, { type: 'call' });
    h.act(3, { type: 'raise', to: 130 }); // all-in, short of a full raise
    expect(h.options(0)).toMatchObject({ toCall: 30, canRaise: false });
    h.act(0, { type: 'call' });
    expect(h.options(2)).toMatchObject({ toCall: 30, canRaise: false });
  });

  it('splits main and side pots by what each player could win', () => {
    // Seat 0 has the best hand but the fewest chips; seat 1 has the second best.
    const h = new Hand({
      players: seats(100, 300, 300), button: 2, bigBlind: 20, straddlers: [], multiRun: false,
      deck: stacked([['Ah', 'As'], ['Kh', 'Ks'], ['2c', '7d']], ['9c', '8d', '4s', 'Jh', '3c']),
    });
    h.act(2, { type: 'raise', to: 300 });
    h.act(0, { type: 'call' });
    h.act(1, { type: 'call' });
    expect(h.over).toBe(true);
    expect(h.pots().map(p => p.amount)).toEqual([300, 400]);
    expect(stacks(h)).toEqual([300, 400, 0]);
    expect(h.result?.runs[0]?.hands.find(x => x.seat === 0)?.category).toBe('pair');
  });

  it('splits a tie, odd chip to the first seat after the button', () => {
    const h = new Hand({
      players: seats(1000, 1000, 1000), button: 0, bigBlind: 20, straddlers: [], multiRun: false,
      deck: stacked([['2c', '3d'], ['2d', '3c'], ['4h', '5h']], ['Ah', 'Kh', 'Qd', 'Jc', 'Ts']),
    });
    h.act(0, { type: 'fold' });
    h.act(1, { type: 'raise', to: 41 });
    h.act(2, { type: 'call' });
    for (const street of ['flop', 'turn', 'river']) { expect(h.street).toBe(street); h.act(1, { type: 'check' }); h.act(2, { type: 'check' }); }
    // Both play the straight on the board: 82 split, 41 each.
    expect(stacks(h)).toEqual([1000, 1000, 1000]);
  });

  it('lets the player ahead choose to run the board more than once after an all-in', () => {
    const h = new Hand({
      players: seats(500, 500), button: 0, bigBlind: 20, straddlers: [], multiRun: true,
      deck: stacked([['7c', '2d'], ['Ah', 'As']]), // dealt from seat 1, after the button
    });
    h.act(0, { type: 'raise', to: 500 });
    h.act(1, { type: 'call' });
    expect(h.street).toBe('runChoice');
    expect(h.chooserSeat()).toBe(0);
    expect(() => h.chooseRuns(1, 2)).toThrow();
    h.chooseRuns(0, 2);
    expect(h.over).toBe(true);
    expect(h.result?.runs).toHaveLength(2);
    expect(new Set(h.result!.runs.flatMap(r => r.board.slice(0))).size).toBe(10);
    expect(stacks(h).reduce((a, b) => a + b)).toBe(1000);
  });

  it('posts a straddle after the big blind, which acts last before the flop', () => {
    const h = new Hand({ players: seats(1000, 1000, 1000, 1000), button: 0, bigBlind: 20, straddlers: [3], multiRun: false, deck: newDeck() });
    expect(h.players.map(p => p.bet)).toEqual([0, 10, 20, 40]);
    expect(h.seatToAct()).toBe(0);
    expect(h.options(0)!.minRaiseTo).toBe(80);
    h.act(0, { type: 'call' });
    h.act(1, { type: 'call' });
    h.act(2, { type: 'call' });
    expect(h.seatToAct()).toBe(3);
    h.act(3, { type: 'check' });
    expect(h.street).toBe('flop');
  });

  it('checks or folds for a player out of time, and folds someone who stands up', () => {
    const h = new Hand({ players: seats(1000, 1000, 1000), button: 0, bigBlind: 20, straddlers: [], multiRun: false, deck: newDeck() });
    h.timeout(); // the button faces the big blind: fold
    expect(h.player(0)!.folded).toBe(true);
    h.act(1, { type: 'call' });
    h.timeout(); // the big blind may check
    expect(h.street).toBe('flop');
    h.fold(2);
    expect(h.over).toBe(true);
    expect(stacks(h)).toEqual([1000, 1020, 980]);
  });
});
