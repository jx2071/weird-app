import { useEffect, useRef } from 'react';
import type { GemsView } from '@xiangqi/shared';
import { play } from '../lib/sound.ts';

interface Seen { turn: number | null; yourMove: boolean; over: boolean }

/**
 * Sounds at a gems table: stones for gems taken, a card slide for a buy or a reserve, notes for a patron,
 * a chime when the game is won, and two notes when it is your move. Nothing plays for the state the page opens on.
 */
export function useGemsSounds(view: GemsView | null, on: boolean) {
  const before = useRef<Seen | null>(null);
  useEffect(() => {
    const play_ = view?.play;
    if (!view) return;
    const me = play_?.players.find(p => p.key === view.yourKey);
    const now: Seen = {
      turn: play_?.last?.turn ?? null,
      yourMove: !!play_ && !play_.result && view.phase === 'playing' && !!me && play_.turn === me.seat,
      over: !!play_?.result,
    };
    const last = before.current;
    before.current = now;
    if (!on || !last || !play_) return;
    const done = play_.last;
    if (done && done.turn !== last.turn) {
      if (done.kind === 'take') play('gems');
      if (done.kind === 'buy') play('buy');
      if (done.kind === 'reserve') play('deal');
      // A card dealt into the gap left on the table.
      if ((done.kind === 'buy' || done.kind === 'reserve') && done.from === 'table') play('deal', 450);
      if (done.patron) play('patron', 500);
    }
    if (now.over && !last.over) play('gemwin', 300);
    else if (now.yourMove && !last.yourMove) play('turn', 350);
  }, [view, on]);
}
