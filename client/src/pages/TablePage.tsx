import type { CSSProperties } from 'react';
import { Link, useNavigate } from 'react-router';
import { Plus } from 'lucide-react';
import { BIG_BLINDS, SEAT_COUNTS, STACKS, type TableSettings, type TableView } from '@xiangqi/shared';
import { GlassButton } from '@/components/liquid-glass/glass-button';
import { GlassSelect } from '@/components/liquid-glass/glass-select';
import { TopBar } from '../components/TopBar.tsx';
import { useTable } from '../hooks/useTable.ts';
import { BRAND } from '../lib/art.ts';
import { useText } from '../lib/i18n.ts';
import { GAME_PATH } from '../lib/paths.ts';
import { socket } from '../lib/socket.ts';
import { mainGlass, quietGlass } from '../ui/glass.ts';

/**
 * The seats around the felt, turned so your own seat is at the bottom.
 * Seat numbers go clockwise, the order the deal will go round.
 */
function Felt({ table }: { table: TableView }) {
  const t = useText();
  const n = table.seats.length;
  const turn = table.yourSeat ?? 0;
  return (
    <div className="felt">
      <div className="baize" aria-hidden="true">
        <span lang="zh-Hant">{BRAND.holdem}</span>
        <small>{t.blindsLabel} {t.blinds(table.settings.bigBlind)}</small>
      </div>
      <ol>
        {table.seats.map((seat, i) => {
          // From the bottom of the oval, clockwise on screen.
          const angle = Math.PI / 2 + (((i - turn + n) % n) * 2 * Math.PI) / n;
          const place = { '--x': `${50 + 47 * Math.cos(angle)}%`, '--y': `${50 + 45 * Math.sin(angle)}%` } as CSSProperties;
          const mine = i === table.yourSeat;
          return (
            <li key={i} style={place} className={seat ? (mine ? 'pseat mine' : 'pseat') : 'pseat empty'} aria-label={t.seatN(i + 1)}>
              {seat ? <>
                <span className="avatar" aria-hidden="true">{[...seat.name][0]}</span>
                <b>{seat.name}{mine && t.you}</b>
                <span className="stack">{t.chips(seat.stack)}</span>
                {(seat.isHost || !seat.connected) && <span className="note">{[seat.isHost && t.host, !seat.connected && t.disconnected].filter(Boolean).join(t.comma)}</span>}
              </> : (
                <button type="button" onClick={() => socket.emit('table:sit', i)} aria-label={t.sitAt(i + 1)}>
                  <span className="avatar" aria-hidden="true"><Plus /></span>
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
      </dl>
    );
  }
  return (
    <div className="rules">
      {pick(t.seatsLabel, s.seats, SEAT_COUNTS, String, seats => set({ seats }), n => n < seated)}
      {pick(t.stackLabel, s.stack, STACKS, t.chips, stack => set({ stack }))}
      {pick(t.blindsLabel, s.bigBlind, BIG_BLINDS, t.blinds, bigBlind => set({ bigBlind }))}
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
