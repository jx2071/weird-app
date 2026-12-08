import { useState, type CSSProperties } from 'react';
import { suitOf, type Card, type Suit } from '@xiangqi/shared';

/** Suit shapes on a 100-unit square centred on 0, drawn as paths so no font can turn them into emoji. */
const SUIT_PATH: Record<Suit, string> = {
  s: 'M0-50C-6-40-50-14-50 10C-50 34-18 38-5 20L-16 50H16L5 20C18 38 50 34 50 10C50-14 6-40 0-50Z',
  h: 'M0 42C-6 34-50 8-50-16C-50-44-12-50 0-24C12-50 50-44 50-16C50 8 6 34 0 42Z',
  d: 'M0-50L38 0L0 50L-38 0Z',
  c: 'M-5 8L-16 50H16L5 8Z',
};
const SUIT_NAME: Record<Suit, string> = { s: 'spades', h: 'hearts', d: 'diamonds', c: 'clubs' };

export function SuitIcon({ suit }: { suit: Suit }) {
  return (
    <svg viewBox="-50 -50 100 100" aria-hidden="true">
      <path d={SUIT_PATH[suit]} />
      {/* A club is three leaves on its stem. */}
      {suit === 'c' && <><circle cx="0" cy="-26" r="22" /><circle cx="-24" cy="10" r="22" /><circle cx="24" cy="10" r="22" /></>}
    </svg>
  );
}

/** A card face up, or its back when `card` is null. `size` follows the CSS: sm by a seat, md on the board, lg for your own hand. */
export function PlayingCard({ card, size = 'md' }: { card: Card | null; size?: 'sm' | 'md' | 'lg' }) {
  if (!card) return <span className={`pcard back ${size}`} aria-hidden="true" />;
  const suit = suitOf(card);
  const rank = card[0] === 'T' ? '10' : card[0];
  return (
    <span className={`pcard ${size} ${suit === 'h' || suit === 'd' ? 'red' : 'black'}`} role="img" aria-label={`${rank} ${SUIT_NAME[suit]}`}>
      <b>{rank}</b><SuitIcon suit={suit} />
    </span>
  );
}

/** When a card arrives: how long after the update it leaves the deck, and when it turns over (ms). */
export type Deal = { fly: number; turn: number };

/**
 * A card with two faces that can turn over. Dealt (`deal` given when it first appears), it flies in
 * face down from the deck and, if its face is known, turns over at `deal.turn`. A face-down card
 * whose face becomes known later, as at a showdown, turns over then. Where the deck is comes from the CSS.
 */
export function FlipCard({ card, size = 'md', deal, style }: { card: Card | null; size?: 'sm' | 'md'; deal?: Deal | null; style?: CSSProperties }) {
  // Fixed when the card first appears, so later updates never deal it again. Both steps run in CSS, on one clock.
  const [arrival] = useState(deal ?? null);
  const [known] = useState(card !== null);
  const vars = arrival ? ({ ...style, '--fly': `${arrival.fly}ms`, '--turn': `${arrival.turn}ms` } as CSSProperties) : style;
  const faces = card === null ? 'faces down' : arrival && known ? 'faces turning' : 'faces';
  return (
    <span className={`flip ${size}${arrival ? ' dealt' : ''}`} style={vars}>
      <span className={faces}>
        <PlayingCard card={card} size={size} />
        <PlayingCard card={null} size={size} />
      </span>
    </span>
  );
}
