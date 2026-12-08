import { useEffect, useRef } from 'react';
import type { TableView } from '@xiangqi/shared';
import { play } from '../lib/sound.ts';
import { AWARD_DELAY, BOARD_GAP, FLY, HOLE_GAP, RUN_GAP } from '../poker/timing.ts';

interface Seen { hand: number | null; boards: number[]; bets: number[]; won: boolean; yourMove: boolean }

/** A card is heard as it lands, part of the way through its flight. */
const LAND = FLY * 0.5;

/**
 * Sounds at the poker table, in step with what the felt shows: a card for each one dealt,
 * chips for a bet and for the bets going into the pot, a chime when the pot is won,
 * and two notes when it is your move. Nothing plays for the state the page opens on.
 */
export function useTableSounds(table: TableView | null, on: boolean) {
  const before = useRef<Seen | null>(null);
  useEffect(() => {
    if (!table) return;
    const hand = table.hand;
    const now: Seen = {
      hand: hand?.number ?? null,
      boards: hand?.boards.map(b => b.length) ?? [],
      bets: table.seats.map(s => s?.bet ?? 0),
      won: !!hand?.result,
      yourMove: table.you !== null || (hand?.runChooser != null && hand.runChooser === table.yourSeat),
    };
    const last = before.current;
    before.current = now;
    if (!on || !last || !hand) return;

    if (now.hand !== last.hand) {
      // A new hand: two cards to everyone dealt in, one at a time round the table, then the blinds go in.
      const cards = table.seats.filter(s => s?.inHand).length * 2;
      for (let k = 0; k < cards; k++) play('deal', k * HOLE_GAP + LAND);
      if (now.bets.some(b => b > 0)) play('bet');
    } else {
      // New cards on the board, dealt as the felt deals them: one after another, each extra run after the last.
      let runs = 0;
      now.boards.forEach((length, r) => {
        const from = Math.min(length, Math.max(last.boards[r] ?? 0, r > 0 ? last.boards[0] ?? 0 : 0));
        if (length <= from) return;
        const start = runs++ * RUN_GAP;
        for (let i = from; i < length; i++) play('deal', start + (i - from) * BOARD_GAP + LAND);
      });
      if (now.bets.some((b, i) => b > (last.bets[i] ?? 0))) play('bet');
      else if (now.bets.some((b, i) => b === 0 && (last.bets[i] ?? 0) > 0)) play('gather');
      if (now.won && !last.won) play('win', AWARD_DELAY);
    }
    if (now.yourMove && !last.yourMove) play('turn');
  }, [table, on]);
}
