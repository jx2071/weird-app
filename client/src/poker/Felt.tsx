import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { seatPositions, type Position, type TableSeat, type TableView } from '@xiangqi/shared';
import { BRAND } from '../lib/art.ts';
import { useText } from '../lib/i18n.ts';
import { socket } from '../lib/socket.ts';
import { FlipCard, type Deal } from './PlayingCard.tsx';
import { RemoveButton } from '../components/RemoveButton.tsx';
import { BOARD_GAP, FLY, HOLE_GAP, RUN_GAP, SETTLE } from './timing.ts';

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

/** Seconds to the next hand, counted down on this screen from what the server said. */
function Countdown({ ms }: { ms: number }) {
  const t = useText();
  const [end] = useState(() => Date.now() + ms);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(timer);
  }, []);
  return <small className="paused next" role="timer">{t.nextHandIn(Math.max(1, Math.ceil((end - now) / 1000)))}</small>;
}

/** The winner's crown, set on top of the avatar. */
function Crown() {
  return (
    <svg className="crown" viewBox="0 0 24 16" aria-hidden="true">
      <path d="M2 14 L1 4 L7 8.5 L12 1 L17 8.5 L23 4 L22 14 Z" />
      <circle cx="1" cy="4" r="1.6" /><circle cx="12" cy="1.4" r="1.6" /><circle cx="23" cy="4" r="1.6" />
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

/** Where seat `i` of `n` puts its bet, on the wide table and on the upright one. Bets sit part of the way in. */
/** On the upright phone table the board takes the middle band, so a bet that would land on it moves just above or below. */
function clearOfBoard([x, y]: Point, seat: Point): Point {
  if (y < 36 || y > 64 || x < 10 || x > 90) return [x, y];
  return [x, seat[1] < 50 || (seat[1] === 50 && seat[0] < 50) ? 35 : 65];
}
const betPoints = (i: number, n: number): [Point, Point] => {
  const tall = railPoint(TALL, i / n);
  return [towards(railPoint(WIDE, i / n), 0.42), clearOfBoard(towards(tall, 0.5), tall)];
};

/** A bet on its way into the pot: where it starts (percent of the felt) and how far it goes, in the layout on screen. */
interface Sweep { seat: number; amount: number; from: Point; by: Point }

/**
 * When a betting round ends, the bets in front of the seats slide into the pot. Bets that vanish
 * between two updates of one hand are swept from where they lay to where the pot reads.
 */
function useSweep(table: TableView, felt: React.RefObject<HTMLDivElement | null>, pot: React.RefObject<HTMLSpanElement | null>) {
  const [sweep, setSweep] = useState<{ id: number; chips: Sweep[] } | null>(null);
  const before = useRef<{ hand: number; bets: number[] } | null>(null);
  const n = table.seats.length;
  const bets = table.seats.map(s => s?.bet ?? 0);
  const key = `${table.hand?.number}:${bets.join(',')}`;
  useEffect(() => {
    const hand = table.hand?.number ?? -1;
    const last = before.current;
    before.current = { hand, bets };
    if (!last || last.hand !== hand || !felt.current) return;
    const box = felt.current.getBoundingClientRect();
    if (!box.width) return;
    const to = potPoint(felt.current, pot.current);
    const upright = box.height > box.width;
    const chips = last.bets.flatMap((amount, seat) => {
      if (amount <= 0 || bets[seat]! > 0) return [];
      const from = betPoints(seat, n)[upright ? 1 : 0];
      return [{ seat, amount, from, by: [to[0] - from[0], to[1] - from[1]] as Point }];
    });
    if (!chips.length) return;
    const id = Date.now();
    setSweep({ id, chips });
    const timer = setTimeout(() => setSweep(now => (now?.id === id ? null : now)), 700);
    return () => clearTimeout(timer);
    // The key covers the bets and the hand.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return sweep;
}

/** Where the pot reads, as percentages of the felt; the middle when it is not showing. */
function potPoint(felt: HTMLDivElement, pot: HTMLSpanElement | null): Point {
  const box = felt.getBoundingClientRect();
  if (!pot || !box.width) return [50, 50];
  const mark = pot.getBoundingClientRect();
  return [((mark.left + mark.width / 2 - box.left) / box.width) * 100, ((mark.top + mark.height / 2 - box.top) / box.height) * 100];
}

/**
 * When a hand is won, chips leave the pot for each winner: one stack each, as a sign of who took it,
 * after the last bets have gone in.
 */
function useAward(table: TableView, felt: React.RefObject<HTMLDivElement | null>, pot: React.RefObject<HTMLSpanElement | null>) {
  const [award, setAward] = useState<{ id: number; chips: Sweep[] } | null>(null);
  const before = useRef<string | null>(null);
  const n = table.seats.length;
  const key = `${table.hand?.number}:${table.hand?.result ? 'won' : 'on'}`;
  useEffect(() => {
    const last = before.current;
    before.current = key;
    if (!last || !key.endsWith('won') || last === key || !felt.current) return;
    const box = felt.current.getBoundingClientRect();
    const from = potPoint(felt.current, pot.current), upright = box.height > box.width;
    const seatsOnScreen = felt.current.querySelectorAll<HTMLElement>('.pseat');
    const chips = table.seats.flatMap((seat, i) => {
      if (!seat?.won) return [];
      // Lands on the winner's avatar as it is on screen; the seat's place on the rail if that can't be found.
      const avatar = seatsOnScreen[i]?.querySelector('.avatar')?.getBoundingClientRect();
      const to: Point = avatar
        ? [((avatar.left + avatar.width / 2 - box.left) / box.width) * 100, ((avatar.top + avatar.height / 2 - box.top) / box.height) * 100]
        : railPoint(upright ? TALL : WIDE, i / n);
      return [{ seat: i, amount: seat.won, from, by: [to[0] - from[0], to[1] - from[1]] as Point }];
    });
    if (!chips.length) return;
    const id = Date.now();
    setAward({ id, chips });
    const timer = setTimeout(() => setAward(now => (now?.id === id ? null : now)), 1800);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return award;
}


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
  const feltRef = useRef<HTMLDivElement>(null), potRef = useRef<HTMLSpanElement>(null);
  const sweep = useSweep(table, feltRef, potRef);
  // Who takes the crown: the biggest winner, or both when the pot was shared evenly (an odd chip aside).
  const top = hand?.result ? Math.max(0, ...table.seats.map(s => s?.won ?? 0)) : 0;
  const crowned = top > 0 ? table.seats.flatMap((s, i) => (s?.won && top - s.won <= Math.max(1, top * 0.01) ? [i] : [])) : [];
  // Each seat and name stays on one line, so a long result only wraps between them.
  const named = (i: number) => <span key={i} className="who">{t.seatName(i + 1, table.seats[i]?.name ?? '')}</span>;
  const total = crowned.reduce((sum, i) => sum + (table.seats[i]?.won ?? 0), 0);
  const [before, after] = (crowned.length > 1 ? t.splitPot('\u0000', total) : t.winsPot('\u0000', top)).split('\u0000');
  const winLine = <>{before}{crowned.flatMap((i, k) => (k ? [t.splitJoin, named(i)] : [named(i)]))}{after}</>;
  const award = useAward(table, feltRef, potRef);
  // Whose move it is, said in the middle for everyone: to act, or to choose how many runs.
  const actor = hand && !hand.result ? hand.runChooser ?? hand.toAct : null;
  const actorName = actor === null ? '' : t.seatName(actor + 1, table.seats[actor]?.name ?? '');
  const actingLine = actor === null ? '' : actor === table.yourSeat ? t.yourAction : hand?.runChooser != null ? t.choosingRuns(actorName) : t.toActLine(actorName);
  const blinds = table.blinds;
  // Everyone dealt into the hand gets their position, from the button round the table.
  const positions = hand ? seatPositions(table.seats.flatMap((s, i) => (s?.inHand ? [i] : [])), hand.button) : new Map<number, Position[]>();
  const waitingOn = blinds && [blinds.small, blinds.big].filter(s => !blinds.ready.includes(s)).map(s => table.seats[s]?.name).join(t.and);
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
    <div ref={feltRef} className={hand ? 'felt live' : 'felt'}>
      <div className="baize">
        {hand ? <>
          {crowned.length
            ? <span ref={potRef} className="pot winline" role="status">{winLine}</span>
            : many && table.nextDealMs !== null
              ? <Countdown key={hand.number} ms={table.nextDealMs} />
              : <span ref={potRef} className="pot">{t.pot(hand.pot + inPlay)}</span>}
          {boards.map((board, r) => (
            <div key={r} className={many ? 'cards many' : 'cards'}>
              {many && <small>{t.runN(r + 1)}</small>}
              {Array.from({ length: 5 }, (_, i) => (board[i]
                ? <FlipCard key={`${hand.number}-${i}`} card={board[i]!} size={many ? 'sm' : 'md'} deal={boardDeals[r]!(i)} style={{ '--from': i } as CSSProperties} />
                : <span key={i} className={`slot ${many ? 'sm' : 'md'}`} />))}
            </div>
          ))}
          {table.paused && !many && <small className="paused">{t.paused}</small>}
          {waitingOn && !many && <small className="paused">{t.waitBlinds(waitingOn)}</small>}
          {actingLine && !many && <small className="turnline" role="status">{actingLine}</small>}
          {!many && table.nextDealMs !== null && <Countdown key={hand.number} ms={table.nextDealMs} />}
        </> : <>
          <span className="brand-mark" lang="zh-Hant">{BRAND.holdem}</span>
          <small>{t.blindsLabel} {t.blinds(table.settings.bigBlind)}</small>
          {table.paused && <small className="paused">{t.paused}</small>}
          {waitingOn && <small className="paused">{t.waitBlinds(waitingOn)}</small>}
        </>}
      </div>
      <ol>
        {table.seats.map((seat, i) => {
          const wide = railPoint(WIDE, i / n), tall = railPoint(TALL, i / n);
          const pos = positions.get(i) ?? [];
          const mine = i === table.yourSeat;
          const acting = hand?.toAct === i || hand?.runChooser === i;
          const classes = ['pseat', !seat && 'empty', mine && 'mine', acting && 'acting', acting && hand?.msLeft == null && 'untimed', seat?.folded && 'folded', seat?.won && 'winner', crowned.includes(i) && 'crowned', seat?.sittingOut && 'out', wide[0] > 52 && 'east', tall[0] > 52 && 'meast', (tall[0] < 20 || tall[0] > 80) && 'mside'].filter(Boolean).join(' ');
          return (
            <li key={i} style={place(wide, tall)} className={classes} aria-label={[t.seatN(i + 1), ...pos.map(p => t.positionName[p])].join(', ')}>
              {seat ? <>
                {seat.cards && hand && <span className="hole">{seat.cards.map((c, k) => <FlipCard key={`${hand.number}-${k}`} card={c} size="sm" deal={holeDeal(i, k)} />)}</span>}
                <span className="avatar" aria-hidden="true">
                  {acting && hand?.msLeft != null && <TurnRing key={`${hand.number}-${hand.street}-${hand.toAct}-${hand.runChooser}-${inPlay}`} ms={hand.msLeft} />}
                  {[...seat.name][0]}<i>{i + 1}</i>
                  {pos.length > 0 && <em className={`pos pos-${pos[0] === 'D' ? 'd' : pos[0] === 'SB' || pos[0] === 'BB' ? 'blind' : 'other'}`} title={pos.map(p => t.positionName[p]).join(' · ')}>{pos.join(' · ')}</em>}
                  {crowned.includes(i) && <Crown />}
                </span>
                <b>{seat.name}{mine && t.you}</b>
                <span className="stack">{t.chips(seat.stack)}</span>
                <SeatNote seat={seat} />
                <RemoveButton person={seat} host={table.youAreHost} event="table:remove" anytime={table.phase === 'waiting' && !mine} />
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
      {table.seats.map((seat, i) => {
        if (!seat || seat.bet <= 0) return null;
        const [wide, tall] = betPoints(i, n), [seatW, seatT] = [railPoint(WIDE, i / n), railPoint(TALL, i / n)];
        // Keyed by the amount, so each new bet or raise slides out from the seat again.
        const from = { '--sx': seatW[0] - wide[0], '--sy': seatW[1] - wide[1], '--msx': seatT[0] - tall[0], '--msy': seatT[1] - tall[1] } as CSSProperties;
        return <span key={`${i}-${seat.bet}`} className="bet placed" style={{ ...place(wide, tall), ...from }}>{t.chips(seat.bet)}</span>;
      })}
      {award?.chips.map(c => (
        <span key={`${award.id}-${c.seat}`} className="bet awarded" aria-hidden="true"
          style={{ left: `${c.from[0]}%`, top: `${c.from[1]}%`, '--tx': c.by[0], '--ty': c.by[1] } as CSSProperties}>{t.chips(c.amount)}</span>
      ))}
      {sweep?.chips.map(c => (
        <span key={`${sweep.id}-${c.seat}`} className="bet swept" aria-hidden="true"
          style={{ left: `${c.from[0]}%`, top: `${c.from[1]}%`, '--tx': c.by[0], '--ty': c.by[1] } as CSSProperties}>{t.chips(c.amount)}</span>
      ))}
    </div>
  );
}
