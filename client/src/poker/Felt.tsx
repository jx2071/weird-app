import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { TableSeat, TableView } from '@xiangqi/shared';
import { BRAND } from '../lib/art.ts';
import { useText } from '../lib/i18n.ts';
import { socket } from '../lib/socket.ts';
import { FlipCard, type Deal } from './PlayingCard.tsx';

type Point = [number, number];

/**
 * A point on the rail of a racetrack table `w` wide and `h` tall, `at` of the way round (0 to 1).
 * It starts at the middle of the bottom and goes clockwise on screen, the way the deal goes.
 * Returns percentages of the table's box.
 */
function onRail(w: number, h: number, at: number): Point {
  const r = Math.min(w, h) / 2, straight = Math.abs(w - h), wide = w >= h;
  const cx = w / 2, cy = h / 2;
  // The track as pieces: [length, point at t from 0 to 1].
  const arc = (ox: number, oy: number, from: number, to: number): [number, (t: number) => Point] =>
    [Math.abs(to - from) * r, t => [ox + r * Math.cos(from + (to - from) * t), oy + r * Math.sin(from + (to - from) * t)]];
  const line = (x1: number, y1: number, x2: number, y2: number): [number, (t: number) => Point] =>
    [Math.hypot(x2 - x1, y2 - y1), t => [x1 + (x2 - x1) * t, y1 + (y2 - y1) * t]];
  const { PI } = Math;
  const pieces = wide
    ? [line(cx, h, cx - straight / 2, h), arc(cx - straight / 2, cy, PI / 2, 1.5 * PI), line(cx - straight / 2, 0, cx + straight / 2, 0),
      arc(cx + straight / 2, cy, -PI / 2, PI / 2), line(cx + straight / 2, h, cx, h)]
    : [arc(cx, cy + straight / 2, PI / 2, PI), line(0, cy + straight / 2, 0, cy - straight / 2), arc(cx, cy - straight / 2, PI, 2 * PI),
      line(w, cy - straight / 2, w, cy + straight / 2), arc(cx, cy + straight / 2, 0, PI / 2)];
  let left = at * pieces.reduce((sum, [len]) => sum + len, 0);
  for (const [len, point] of pieces) {
    if (left <= len) { const [x, y] = point(len ? left / len : 0); return [(x / w) * 100, (y / h) * 100]; }
    left -= len;
  }
  return [50, 100];
}

/** The table's proportions, matching .felt in the CSS: wide on a computer, upright on a phone. */
const WIDE = [16, 10] as const, TALL = [2, 3] as const;
/** How far inside the table's edge the seats sit, as a share of its shorter side. */
const RAIL = 0.035;
function railPoint([w, h]: readonly [number, number], at: number): Point {
  const inset = Math.min(w, h) * RAIL;
  const [x, y] = onRail(w - 2 * inset, h - 2 * inset, at);
  return [(inset / w) * 100 + (x * (w - 2 * inset)) / w, (inset / h) * 100 + (y * (h - 2 * inset)) / h];
}
/** Part of the way from a seat towards the middle, where its bet sits. */
const towards = ([x, y]: Point, t: number): Point => [x + (50 - x) * t, y + (50 - y) * t];
const place = (wide: Point, tall: Point) =>
  ({ '--x': `${wide[0]}%`, '--y': `${wide[1]}%`, '--mx': `${tall[0]}%`, '--my': `${tall[1]}%`,
    '--ux': wide[0], '--uy': wide[1], '--umx': tall[0], '--umy': tall[1] }) as CSSProperties;

/** A ring round the avatar that runs down while the seat is to act. Its time is fixed when the turn starts. */
function TurnRing({ ms }: { ms: number }) {
  const [duration] = useState(ms);
  return (
    <svg className="turn-ring" viewBox="0 0 52 52" aria-hidden="true">
      <circle cx="26" cy="26" r="24" pathLength="100" style={{ animationDuration: `${duration}ms` }} />
    </svg>
  );
}

function SeatNote({ seat }: { seat: TableSeat }) {
  const t = useText();
  if (seat.won) return <span className="note won">+{t.chips(seat.won)}</span>;
  if (seat.last) return <span className="note act">{t.seatAction[seat.last]}</span>;
  if (seat.sittingOut) return <span className="note">{seat.stack === 0 ? t.broke : t.away}</span>;
  if (seat.isHost || !seat.connected) return <span className="note">{[seat.isHost && t.host, !seat.connected && t.disconnected].filter(Boolean).join(t.comma)}</span>;
  return null;
}

/** Timings of the deal, in ms. FLY matches the flight in the CSS. */
const FLY = 380, HOLE_GAP = 90, BOARD_GAP = 110, RUN_GAP = 600, SETTLE = 140;

/**
 * What this page has already shown of the hand, so only cards that arrive while it watches are dealt:
 * opening a table mid-hand shows the cards where they lie.
 */
function useSeen(hand: TableView['hand']) {
  const seen = useRef<{ number: number; watched: boolean; lengths: number[] } | null>(null);
  const boards = hand?.boards ?? [];
  // The first look: a hand already under way stays as it lies. Any hand after that is dealt in front of you.
  if (!seen.current) seen.current = hand ? { number: hand.number, watched: false, lengths: boards.map(b => b.length) } : { number: -1, watched: true, lengths: [] };
  else if (hand && seen.current.number !== hand.number) seen.current = { number: hand.number, watched: true, lengths: [] };
  const before = { watched: seen.current?.watched ?? false, lengths: seen.current?.lengths ?? [] };
  useEffect(() => { if (hand && seen.current) seen.current.lengths = boards.map(b => b.length); });
  return before;
}

/** The seats round the felt, numbered from 1 at the bottom and clockwise from there, the order the deal goes. */
export function Felt({ table }: { table: TableView }) {
  const t = useText();
  const n = table.seats.length;
  const hand = table.hand;
  const boards = hand?.boards ?? [];
  const many = boards.length > 1;
  // Changes whenever anyone puts chips in, so a turn that comes round again restarts its clock.
  const inPlay = table.seats.reduce((sum, s) => sum + (s?.bet ?? 0), 0);
  const seen = useSeen(hand);
  // Hole cards go out one at a time, starting left of the button, twice round.
  const dealtTo = hand ? table.seats.map((s, i) => (s?.inHand ? i : -1)).filter(i => i >= 0) : [];
  const fromButton = hand ? [...dealtTo.filter(i => i > hand.button), ...dealtTo.filter(i => i <= hand.button)] : [];
  const holeDeal = (seat: number, k: number): Deal | null => {
    if (!seen.watched) return null;
    const order = fromButton.indexOf(seat), count = fromButton.length;
    return { fly: (k * count + order) * HOLE_GAP, turn: (2 * count - 1) * HOLE_GAP + FLY + SETTLE };
  };
  // Cards new to a board leave the deck one after another, then turn over together, the flop left to right.
  let newRuns = 0;
  const boardDeals = boards.map((board, r) => {
    // Extra runs share the cards already out on the first board, so only what follows is dealt.
    const from = Math.min(board.length, Math.max(seen.lengths[r] ?? 0, r > 0 ? seen.lengths[0] ?? 0 : 0));
    const count = board.length - from;
    const start = count > 0 ? newRuns++ * RUN_GAP : 0;
    return (i: number): Deal | null => i < from ? null
      : { fly: start + (i - from) * BOARD_GAP, turn: start + (count - 1) * BOARD_GAP + FLY + SETTLE + (i - from) * 70 };
  });
  return (
    <div className={hand ? 'felt live' : 'felt'}>
      <div className="baize">
        {hand ? <>
          <span className="pot">{t.pot(hand.pot + inPlay)}</span>
          {boards.map((board, r) => (
            <div key={r} className={many ? 'cards many' : 'cards'}>
              {many && <small>{t.runN(r + 1)}</small>}
              {Array.from({ length: 5 }, (_, i) => (board[i]
                ? <FlipCard key={`${hand.number}-${i}`} card={board[i]!} size={many ? 'sm' : 'md'} deal={boardDeals[r]!(i)} style={{ '--from': i } as CSSProperties} />
                : <span key={i} className={`slot ${many ? 'sm' : 'md'}`} />))}
            </div>
          ))}
          {table.paused && !many && <small className="paused">{t.paused}</small>}
        </> : <>
          <span className="brand-mark" lang="zh-Hant">{BRAND.holdem}</span>
          <small>{t.blindsLabel} {t.blinds(table.settings.bigBlind)}</small>
          {table.paused && !many && <small className="paused">{t.paused}</small>}
        </>}
      </div>
      <ol>
        {table.seats.map((seat, i) => {
          const wide = railPoint(WIDE, i / n), tall = railPoint(TALL, i / n);
          const mine = i === table.yourSeat;
          const acting = hand?.toAct === i || hand?.runChooser === i;
          const classes = ['pseat', !seat && 'empty', mine && 'mine', acting && 'acting', seat?.folded && 'folded', seat?.won && 'winner', seat?.sittingOut && 'out', wide[0] > 52 && 'east', tall[0] > 52 && 'meast'].filter(Boolean).join(' ');
          return (
            <li key={i} style={place(wide, tall)} className={classes} aria-label={t.seatN(i + 1)}>
              {seat ? <>
                {seat.cards && hand && <span className="hole">{seat.cards.map((c, k) => <FlipCard key={`${hand.number}-${k}`} card={c} size="sm" deal={holeDeal(i, k)} />)}</span>}
                <span className="avatar" aria-hidden="true">
                  {acting && hand?.msLeft != null && <TurnRing key={`${hand.number}-${hand.street}-${hand.toAct}-${hand.runChooser}-${inPlay}`} ms={hand.msLeft} />}
                  {[...seat.name][0]}<i>{i + 1}</i>
                  {hand?.button === i && <em title={t.dealer}>D</em>}
                </span>
                <b>{seat.name}{mine && t.you}</b>
                <span className="stack">{t.chips(seat.stack)}</span>
                <SeatNote seat={seat} />
              </> : (
                <button type="button" onClick={() => socket.emit('table:sit', i)} aria-label={t.sitAt(i + 1)}>
                  <span className="avatar" aria-hidden="true">{i + 1}</span>
                  <span>{t.sitHere}</span>
                </button>
              )}
            </li>
          );
        })}
      </ol>
      {table.seats.map((seat, i) => seat && seat.bet > 0 && (
        <span key={i} className="bet" style={place(towards(railPoint(WIDE, i / n), 0.42), towards(railPoint(TALL, i / n), 0.5))}>{t.chips(seat.bet)}</span>
      ))}
    </div>
  );
}
