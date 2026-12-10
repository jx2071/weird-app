import { useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { kindOf, type MahjongView } from '@xiangqi/shared';
import { Tile } from './Tile.tsx';

interface Flight {
  id: number;
  tile: number | null;
  wild: boolean;
  from: DOMRect;
  to: DOMRect;
  delay: number;
}

const FLY = 420;
/** Tiles in your hand sliding to their sorted place, after a draw joins it or a tile leaves it. */
const SLIDE = 180;
const DEAL_STEP = 35;
/** How long a discard rests in the middle before going to its pile. */
const HOLD = 450;
let flightId = 0;

/** Tiles that sit at a seat: hands, melds and rivers, not the copies in the result or the claim prompt. */
const PLACED = '.mjseat .mjriver [data-tile], .mjseat .mjmelds [data-tile], .mjseat .mjhand [data-tile]';

/** One tile in flight over the page, from one box to another by their centres, scaled to the landing size. */
function Flying({ f, done }: { f: Flight; done: (id: number) => void }) {
  const dx = f.to.left + f.to.width / 2 - (f.from.left + f.from.width / 2);
  const dy = f.to.top + f.to.height / 2 - (f.from.top + f.from.height / 2);
  const s = Math.min(f.to.width / f.from.width, f.to.height / f.from.height);
  const end = `translate(${dx}px, ${dy}px) scale(${s})`;
  return (
    <div className="flight" style={{ left: f.from.left, top: f.from.top, width: f.from.width, height: f.from.height }} ref={el => {
      if (!el || el.dataset.flying) return;
      el.dataset.flying = '1';
      el.animate(
        [{ transform: 'none', opacity: 1 }, { transform: end, opacity: 1, offset: 0.9 }, { transform: end, opacity: 0 }],
        { duration: FLY, delay: f.delay, easing: 'cubic-bezier(.25,.7,.25,1)', fill: 'both' },
      ).finished.then(() => done(f.id), () => done(f.id));
    }}>
      <Tile tile={f.tile} wild={f.wild} size={f.from.width} />
    </div>
  );
}

/** A box the size of `like`, centred on `at`. */
function centred(at: DOMRect, like: DOMRect) {
  return new DOMRect(at.left + at.width / 2 - like.width / 2, at.top + at.height / 2 - like.height / 2, like.width, like.height);
}

/**
 * Motion at a mahjong table, worked out by comparing where every tile was with where it is now: a discard flies
 * from its hand to the middle of the table, rests, then goes to its owner's pile; a claimed tile flies from the
 * middle into the claimer's meld, your own draws come off the wall, your hand slides into its new order, and a
 * new hand deals your tiles in from the wall. Nothing moves on the state the page opens on, or with
 * reduced motion.
 */
export function MahjongMotion({ view, root }: { view: MahjongView; root: RefObject<HTMLDivElement | null> }) {
  const [flights, setFlights] = useState<Flight[]>([]);
  const places = useRef<Map<number, Spot> | null>(null);
  const handNo = useRef<number | null>(null);
  const centre = useRef<{ tile: number; rect: DOMRect } | null>(null);

  useLayoutEffect(() => {
    const el = root.current, play = view.play;
    if (!el || !play) return;
    const before = places.current;
    // A tile still sliding along your hand counts as where it is going; where it shows is kept, to slide on from.
    const showing = new Map<number, DOMRect>();
    const placeOf = (t: SVGElement) => {
      const rect = t.getBoundingClientRect();
      if (!t.getAnimations().some(a => a.id === 'slide')) return rect;
      showing.set(Number(t.dataset.tile), rect);
      const shift = new DOMMatrix(getComputedStyle(t).transform).m41;
      return new DOMRect(rect.left - shift, rect.top, rect.width, rect.height);
    };
    const now = new Map<number, Spot>();
    el.querySelectorAll<SVGElement>(PLACED).forEach(t => now.set(Number(t.dataset.tile), { rect: placeOf(t), area: areaOf(t) }));
    places.current = now;
    const spotEl = el.querySelector<SVGElement>('.mjspot [data-tile]');
    const spotNow = spotEl ? { tile: Number(spotEl.dataset.tile), rect: spotEl.getBoundingClientRect() } : null;
    const wasSpot = centre.current;
    centre.current = spotNow;
    const hand = play.hand;
    const wasHand = handNo.current;
    handNo.current = hand.number;
    if (!before || matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const wild = hand.wildTile === null ? -1 : kindOf(hand.wildTile);
    const wall = el.querySelector('.mjwall svg')?.getBoundingClientRect();
    const out: Flight[] = [];
    const hide = (tile: number, until: number) =>
      el.querySelector<SVGElement>(`.mjseat [data-tile="${tile}"]`)?.animate([{ opacity: 0 }, { opacity: 0 }], { duration: until });

    // A new hand: your tiles come in from the wall a few at a time.
    if (wasHand !== hand.number) {
      if (!wall || hand.result) return;
      let delay = 0;
      el.querySelectorAll<SVGElement>('.mjme .mjhand [data-tile]').forEach(t => {
        const to = t.getBoundingClientRect(), tile = Number(t.dataset.tile);
        out.push({ id: ++flightId, tile, wild: kindOf(tile) === wild, from: centred(wall, to), to, delay });
        hide(tile, delay + FLY * 0.9);
        delay += DEAL_STEP;
      });
      if (out.length) setFlights(f => [...f, ...out]);
      return;
    }

    for (const [tile, spot] of now) {
      const was = before.get(tile);
      if (was && was.area === spot.area) {
        // Still in your hand but somewhere else along it: it slides there instead of jumping. Only across, so a tile
        // lifted by being picked never counts as a move.
        const t = Math.abs(was.rect.left - spot.rect.left) > 1 ? el.querySelector<SVGElement>(`.mjme .mjhand [data-tile="${tile}"]`) : null;
        if (t) {
          // Its place changed: from wherever it shows now, even part way along a slide, to the new place.
          const dx = (showing.get(tile) ?? was.rect).left - spot.rect.left;
          t.getAnimations().filter(a => a.id === 'slide').forEach(a => a.cancel());
          t.animate([{ transform: `translateX(${dx}px)` }, { transform: 'none' }], { id: 'slide', duration: SLIDE, easing: 'cubic-bezier(.22, 1, .36, 1)' });
        }
        continue;
      }
      const to = spot.rect;
      // A claimed tile leaves from the middle of the table, where it was on show.
      let from = wasSpot?.tile === tile ? wasSpot.rect : was?.rect;
      const seat = el.querySelector(`.mjseat [data-tile="${tile}"]`)?.closest('.mjseat');
      // A discard from another player's hidden hand leaves from the back of it; a draw of your own comes off the wall.
      if (!from && spot.area.endsWith('river')) from = seat?.querySelector('.backs > :last-child')?.getBoundingClientRect();
      if (!from && spot.area.endsWith('hand') && wall) from = centred(wall, to);
      if (!from) continue;
      const w = kindOf(tile) === wild;
      if (spotNow && spotNow.tile === tile && wasSpot?.tile !== tile && spot.area.endsWith('river')) {
        // A fresh discard flies to the middle for everyone to see, rests, then goes down on its owner's pile.
        out.push({ id: ++flightId, tile, wild: w, from, to: spotNow.rect, delay: 0 });
        spotEl!.animate([{ opacity: 0 }, { opacity: 0 }], { duration: FLY * 0.9 });
        out.push({ id: ++flightId, tile, wild: w, from: spotNow.rect, to, delay: FLY + HOLD });
        hide(tile, FLY * 1.9 + HOLD);
        continue;
      }
      out.push({ id: ++flightId, tile, wild: w, from, to, delay: 0 });
      hide(tile, FLY * 0.9);
    }
    if (out.length) setFlights(f => [...f, ...out]);
  });

  const done = (id: number) => setFlights(f => f.filter(x => x.id !== id));
  return createPortal(<div className="flights" aria-hidden="true">{flights.map(f => <Flying key={f.id} f={f} done={done} />)}</div>, document.body);
}

interface Spot { rect: DOMRect; area: string }

/** Which part of which seat a tile sits in, such as `2 river`. */
function areaOf(t: Element) {
  const seat = t.closest<HTMLElement>('.mjseat')?.dataset.seat;
  const kind = t.closest('.mjriver') ? 'river' : t.closest('.mjmelds') ? 'meld' : 'hand';
  return `${seat} ${kind}`;
}
