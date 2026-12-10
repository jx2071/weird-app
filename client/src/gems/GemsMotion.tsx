import { useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { TOKENS, type GemCard, type GemsView, type Patron, type Tier, type Token, type Tokens } from '@xiangqi/shared';
import { GemCardBack, GemCardFace, PatronTile, TokenChip } from './Pieces.tsx';

interface Flight {
  id: number;
  what: { token: Token } | { card: GemCard } | { back: Tier } | { patron: Patron };
  from: DOMRect;
  to: DOMRect;
  delay: number;
  /** A card back folds away on landing, so the card under it can turn face up. */
  fold?: boolean;
}

const FLY = 560;
/** A dealt card's back lands this far into its flight, then folds. */
const LAND = 0.78;
let flightId = 0;

/** One thing in flight, drawn over the page from where it was to where it goes, by their centres. */
function Flying({ f, done }: { f: Flight; done: (id: number) => void }) {
  const dx = f.to.left + f.to.width / 2 - (f.from.left + f.from.width / 2);
  const dy = f.to.top + f.to.height / 2 - (f.from.top + f.from.height / 2);
  const sx = f.to.width / f.from.width, sy = f.to.height / f.from.height;
  const end = `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`;
  const frames: Keyframe[] = f.fold
    ? [{ transform: 'none', easing: 'cubic-bezier(0.77, 0, 0.175, 1)' }, { transform: end, offset: LAND, easing: 'ease-in' }, { transform: `translate(${dx}px, ${dy}px) scale(0.001, ${sy})` }]
    : [{ transform: 'none', opacity: 1 }, { transform: end, opacity: 1, offset: 0.88 }, { transform: end, opacity: 0 }];
  const style = { left: f.from.left, top: f.from.top, width: f.from.width, height: f.from.height };
  const w = f.what;
  return (
    <div className="flight" style={style} ref={el => {
      if (!el || el.dataset.flying) return;
      el.dataset.flying = '1';
      el.animate(frames, { duration: FLY, delay: f.delay, easing: f.fold ? 'linear' : 'cubic-bezier(.25,.7,.25,1)', fill: 'both' })
        .finished.then(() => done(f.id), () => done(f.id));
    }}>
      {'token' in w && <TokenChip gem={w.token} size={f.from.width} />}
      {'card' in w && <GemCardFace card={w.card} />}
      {'back' in w && <GemCardBack tier={w.back} />}
      {'patron' in w && <PatronTile patron={w.patron} />}
    </div>
  );
}

/**
 * Motion for each turn at a gems table, measured from the page itself: gems fly from the bank to the player
 * or back, a card flies to its new owner, a patron walks over, and a fresh card is dealt face down from its deck
 * into the gap, then turns face up. Nothing moves for the state the page opens on, or with reduced motion.
 */
export function GemsMotion({ view, root }: { view: GemsView; root: RefObject<HTMLDivElement | null> }) {
  const [flights, setFlights] = useState<Flight[]>([]);
  const places = useRef(new Map<string, DOMRect>());
  const seen = useRef<{ turn: number | null; board: Set<string> } | null>(null);

  useLayoutEffect(() => {
    const el = root.current, play = view.play;
    if (!el || !play) return;
    const rect = (sel: string) => el.querySelector(sel)?.getBoundingClientRect() ?? null;
    // Where everything was after the last change, and where it is now.
    const before = places.current;
    const now = new Map<string, DOMRect>();
    el.querySelectorAll<HTMLElement>('[data-card]').forEach(e => now.set(`card:${e.dataset.card}`, e.getBoundingClientRect()));
    el.querySelectorAll<HTMLElement>('[data-patron]').forEach(e => now.set(`patron:${e.dataset.patron}`, e.getBoundingClientRect()));
    places.current = now;
    const board = new Set(play.board.flat().flatMap(c => (c ? [c.id] : [])));
    const last = play.last;
    const was = seen.current;
    seen.current = { turn: last?.turn ?? null, board };
    if (!was || !last || last.turn === was.turn || matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const out: Flight[] = [];
    const strip = `.gplayer[data-seat="${last.seat}"]`;
    const pile = (k: Token) => rect(`[data-pile="${k}"] .gtoken:last-child`) ?? rect(`[data-pile="${k}"]`);
    const held = (k: Token) => rect(`${strip} [data-tc="${k}"] .gtoken`);
    const coins: Omit<Flight, 'delay'>[] = [];
    const tokens = (t: Tokens, toPlayer: boolean) => {
      for (const k of TOKENS) for (let n = 0; n < t[k]; n++) {
        const a = pile(k), b = held(k);
        if (a && b) coins.push({ id: ++flightId, what: { token: k }, from: toPlayer ? a : b, to: toPlayer ? b : a });
      }
    };
    if (last.kind === 'take' || last.kind === 'reserve') tokens(last.tokens, true);
    if (last.kind === 'buy') tokens(last.tokens, false);
    tokens(last.returned, false);
    // A short stagger reads as one handful of gems; past 280ms in all it only holds the table up.
    const step = Math.min(70, 280 / Math.max(1, coins.length));
    coins.forEach((c, i) => out.push({ ...c, delay: Math.round((i + 1) * step) }));

    const card = last.card;
    if (card) {
      const from = last.from === 'deck' ? rect(`[data-deck="${card.tier}"]`) : before.get(`card:${card.id}`);
      const to = last.kind === 'buy' ? rect(`${strip} [data-bonus="${card.gem}"]`) : rect(`${strip} [data-card="${card.id}"]`) ?? rect(`${strip} .extras`);
      if (from && to) out.push({ id: ++flightId, what: { card }, from, to, delay: 0 });
    }
    if (last.patron) {
      const from = before.get(`patron:${last.patron.id}`), to = rect(`${strip} [data-patron="${last.patron.id}"]`);
      if (from && to) out.push({ id: ++flightId, what: { patron: last.patron }, from, to, delay: 420 });
    }
    // New cards on the table come off their deck face down, then turn over where they land.
    for (const id of board) {
      if (was.board.has(id)) continue;
      const slot = el.querySelector<HTMLElement>(`[data-card="${id}"]`);
      const c = play.board.flat().find(x => x?.id === id);
      const deck = c && rect(`[data-deck="${c.tier}"]`);
      if (!slot || !c || !deck) continue;
      const wait = 320, flip = 160;
      out.push({ id: ++flightId, what: { back: c.tier }, from: deck, to: slot.getBoundingClientRect(), delay: wait, fold: true });
      slot.animate([{ opacity: 0 }, { opacity: 0 }], { duration: wait + FLY * LAND, fill: 'backwards' });
      slot.animate([{ transform: 'scaleX(0.001)' }, { transform: 'none' }], { duration: flip, delay: wait + FLY * LAND, easing: 'ease-out', fill: 'backwards' });
    }
    if (out.length) setFlights(f => [...f, ...out]);
  });

  const done = (id: number) => setFlights(f => f.filter(x => x.id !== id));
  return createPortal(<div className="flights" aria-hidden="true">{flights.map(f => <Flying key={f.id} f={f} done={done} />)}</div>, document.body);
}
