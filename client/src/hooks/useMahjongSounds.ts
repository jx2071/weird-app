import { useEffect, useRef } from 'react';
import type { MahjongView } from '@xiangqi/shared';
import { play } from '../lib/sound.ts';

interface Seen { n: number | null; yourMove: boolean; claimable: boolean; done: boolean; asks: number }

/**
 * Sounds at a mahjong table: dice and the deal, a click for every discard, a heavier knock for a claim or kong,
 * a chime for a win, and two notes when it is your move, a tile can be claimed or a watcher asks to see your hand. Nothing plays for the opening state.
 */
export function useMahjongSounds(view: MahjongView | null, on: boolean) {
  const before = useRef<Seen | null>(null);
  useEffect(() => {
    const p = view?.play;
    if (!view) return;
    const o = view.options;
    const now: Seen = {
      n: p?.hand.last?.n ?? null,
      yourMove: !!o?.discard,
      claimable: !!o?.claim,
      done: !!p?.hand.result,
      asks: view.peek?.asking.length ?? 0,
    };
    const last = before.current;
    before.current = now;
    if (!on || !last || !p) return;
    const done = p.hand.last;
    if (done && done.n !== last.n) {
      if (done.kind === 'roll') { play('dice'); play('deal', 500); play('deal', 650); }
      if (done.kind === 'discard') play('tile');
      if (done.kind === 'claim' || done.kind === 'kong') play('claim');
    }
    if (now.done && !last.done) play(p.hand.result?.winner === null ? 'gather' : 'gemwin', 250);
    else if ((now.yourMove && !last.yourMove) || (now.claimable && !last.claimable) || now.asks > last.asks) play('turn', 200);
  }, [view, on]);
}
