import type { CSSProperties } from 'react';
import { Link, useNavigate } from 'react-router';
import { BIG_BLINDS, SEAT_COUNTS, STACKS, type TableSettings, type TableView } from '@xiangqi/shared';
import { GlassButton } from '@/components/liquid-glass/glass-button';
import { GlassSelect } from '@/components/liquid-glass/glass-select';
import { Switch } from '@/components/liquid-glass/controls/Switch';
import { TopBar } from '../components/TopBar.tsx';
import { useTable } from '../hooks/useTable.ts';
import { BRAND } from '../lib/art.ts';
import { useText } from '../lib/i18n.ts';
import { GAME_PATH } from '../lib/paths.ts';
import { socket } from '../lib/socket.ts';
import { JADE, mainGlass, quietGlass } from '../ui/glass.ts';

/**
 * A point on the rail of a racetrack table `w` wide and `h` tall, `at` of the way round (0 to 1).
 * It starts at the middle of the bottom and goes clockwise on screen, the way the deal goes.
 * Returns percentages of the table's box.
 */
function onRail(w: number, h: number, at: number): [number, number] {
  const r = Math.min(w, h) / 2, straight = Math.abs(w - h), wide = w >= h;
  const cx = w / 2, cy = h / 2;
  // The track as pieces: [length, point at t from 0 to 1].
  const arc = (ox: number, oy: number, from: number, to: number): [number, (t: number) => [number, number]] =>
    [Math.abs(to - from) * r, t => [ox + r * Math.cos(from + (to - from) * t), oy + r * Math.sin(from + (to - from) * t)]];
  const line = (x1: number, y1: number, x2: number, y2: number): [number, (t: number) => [number, number]] =>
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
const railPoint = ([w, h]: readonly [number, number], at: number) => {
  const inset = Math.min(w, h) * RAIL;
  const [x, y] = onRail(w - 2 * inset, h - 2 * inset, at);
  return [inset / w * 100 + x * (w - 2 * inset) / w, inset / h * 100 + y * (h - 2 * inset) / h];
};

/** The seats round the felt, numbered from 1 at the bottom and clockwise from there, the order the deal goes. */
function Felt({ table }: { table: TableView }) {
  const t = useText();
  const n = table.seats.length;
  return (
    <div className="felt">
      <div className="baize" aria-hidden="true">
        <span lang="zh-Hant">{BRAND.holdem}</span>
        <small>{t.blindsLabel} {t.blinds(table.settings.bigBlind)}</small>
      </div>
      <ol>
        {table.seats.map((seat, i) => {
          const [x, y] = railPoint(WIDE, i / n), [mx, my] = railPoint(TALL, i / n);
          const place = { '--x': `${x}%`, '--y': `${y}%`, '--mx': `${mx}%`, '--my': `${my}%` } as CSSProperties;
          const mine = i === table.yourSeat;
          return (
            <li key={i} style={place} className={seat ? (mine ? 'pseat mine' : 'pseat') : 'pseat empty'} aria-label={t.seatN(i + 1)}>
              {seat ? <>
                <span className="avatar" aria-hidden="true">{[...seat.name][0]}<i>{i + 1}</i></span>
                <b>{seat.name}{mine && t.you}</b>
                <span className="stack">{t.chips(seat.stack)}</span>
                {(seat.isHost || !seat.connected) && <span className="note">{[seat.isHost && t.host, !seat.connected && t.disconnected].filter(Boolean).join(t.comma)}</span>}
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
    </div>
  );
}

/** The host picks the stakes; everyone else reads them. */
function Stakes({ table }: { table: TableView }) {
  const t = useText();
  const s = table.settings;
  const seated = table.seats.filter(Boolean).length;
  const set = (change: Partial<TableSettings>) => socket.emit('table:settings', { ...s, ...change });
  const pick = (label: string, value: number, options: readonly number[], show: (n: number) => string, onPick: (n: number) => void, disabled?: (n: number) => boolean) => (
    <div className="setting pick-row">
      <span>{label}</span>
      <GlassSelect className="pick w-40! max-w-full" tempo="quick" label={label} value={String(value)}
        onValueChange={v => v && onPick(Number(v))}
        options={options.map(o => ({ value: String(o), label: show(o), disabled: disabled?.(o) }))} />
    </div>
  );
  if (!table.youAreHost) {
    return (
      <dl>
        <dt>{t.seatsLabel}</dt><dd>{s.seats}</dd>
        <dt>{t.stackLabel}</dt><dd>{t.chips(s.stack)}</dd>
        <dt>{t.blindsLabel}</dt><dd>{t.blinds(s.bigBlind)}</dd>
        <dt>{t.rebuyRule}</dt><dd>{s.rebuy ? t.allowed : t.notAllowed}</dd>
        <dt>{t.multiRunRule}</dt><dd>{s.multiRun ? t.allowed : t.notAllowed}</dd>
        <dt>{t.straddleRule}</dt><dd>{s.straddle ? t.allowed : t.notAllowed}</dd>
      </dl>
    );
  }
  return (
    <div className="rules">
      {pick(t.seatsLabel, s.seats, SEAT_COUNTS, String, seats => set({ seats }), n => n < seated)}
      {pick(t.stackLabel, s.stack, STACKS, t.chips, stack => set({ stack }))}
      {pick(t.blindsLabel, s.bigBlind, BIG_BLINDS, t.blinds, bigBlind => set({ bigBlind }))}
      {([['rebuy', t.rebuyRule, t.rebuyNote], ['multiRun', t.multiRunRule, t.multiRunNote], ['straddle', t.straddleRule, t.straddleNote]] as const).map(([key, label, note]) => (
        <div key={key} className="setting"><Switch label={label} description={note} labelSide="left" color={JADE}
          checked={s[key]} onChange={on => set({ [key]: on })} /></div>
      ))}
    </div>
  );
}

/** A poker table before the first deal. */
export function TablePage({ code }: { code: string }) {
  const t = useText();
  const { table, fatal, toasts, online } = useTable(code);
  const navigate = useNavigate();
  const lobby = GAME_PATH.holdem;
  const leave = (to = lobby) => { socket.emit('table:leave'); navigate(to); };

  if (fatal) return <main className="message"><h1>{t.server(fatal)}</h1><Link to={lobby}>{t.backHome}</Link></main>;
  if (!table) return <main className="message"><p role="status">{online ? t.joiningTable(code) : t.retrying}</p><Link to={lobby}>{t.backHome}</Link></main>;

  const seated = table.seats.filter(Boolean).length;
  const me = [...table.seats, ...table.watchers].find(p => p?.key === table.yourKey);
  return (
    <div className="room" data-theme="dark">
      <TopBar code={table.code} brand={BRAND.holdem} label={t.table} copyLabel={t.copyTableInvite} name={me?.name} playing={false}
        onRename={name => socket.emit('table:rename', name)} onLeave={leave} />
      <div className="toasts" role="status">
        {!online && <p className="lost">{t.lost}</p>}
        {toasts.map(toast => <p key={toast.id}>{toast.text}</p>)}
      </div>
      <main className="waiting tablewait">
        <div className="invite"><p>{t.shareTable}</p><h1>{table.code}</h1></div>
        <section className="card">
          <div className="cardhead"><h2>{t.seatsTitle}</h2><span>{t.seatedCount(seated, table.seats.length)}</span></div>
          <Felt table={table} />
          {table.watchers.length > 0 && (
            <div className="audience"><h3>{t.watchTitle}</h3>
              <ul>{table.watchers.map(p => (
                <li key={p.key}><div><b>{p.name}{p.key === table.yourKey && t.you}</b>
                  {(p.isHost || !p.connected) && <span>{[p.isHost && t.host, !p.connected && t.disconnected].filter(Boolean).join(t.comma)}</span>}</div></li>
              ))}</ul>
            </div>
          )}
          {table.yourSeat !== null && <GlassButton material="tinted" className={`${quietGlass} justify-self-start`} onClick={() => socket.emit('table:stand')}>{t.standUp}</GlassButton>}
        </section>
        <section className="card">
          <h2>{t.tableTitle}</h2>
          <Stakes table={table} />
          {table.youAreHost
            ? <GlassButton material="tinted" size="lg" className={`${mainGlass} w-full`} disabled>{t.dealSoon}</GlassButton>
            : <p className="waithost" role="status">{t.dealSoon}</p>}
        </section>
      </main>
    </div>
  );
}
