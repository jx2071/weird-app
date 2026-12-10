import { Link, useNavigate } from 'react-router';
import { BOT_LEVELS, FLIGHT_SEATS, colourOfSeat, type FlightSettings, type FlightView, type TablePerson } from '@xiangqi/shared';
import { GlassButton } from '@/components/liquid-glass/glass-button';
import { Switch } from '@/components/liquid-glass/controls/Switch';
import { GlassSelect } from '@/components/liquid-glass/glass-select';
import { GlassTabs } from '@/components/liquid-glass/glass-tabs';
import { TopBar } from '../components/TopBar.tsx';
import { Plane } from '../flight/FlightBoard.tsx';
import { FlightPlay } from '../flight/FlightPlay.tsx';
import { useFlight } from '../hooks/useFlight.ts';
import { useWakeLock } from '../hooks/useWakeLock.ts';
import { BRAND } from '../lib/art.ts';
import { useText } from '../lib/i18n.ts';
import { GAME_PATH } from '../lib/paths.ts';
import { socket } from '../lib/socket.ts';
import { RemoveButton } from '../components/RemoveButton.tsx';
import { Chat } from '../components/Chat.tsx';
import { JADE, mainGlass, quietGlass } from '../ui/glass.ts';

/** What a seat says under its name: a computer player's level, or whether a person hosts or has gone. */
function seatNote(p: TablePerson, t: ReturnType<typeof useText>) {
  if (p.bot) return t.gems.botTag(t.gems.botLevel[p.bot]);
  return [p.isHost && t.host, !p.connected && t.disconnected].filter(Boolean).join(t.comma);
}

/** The host picks the number of players; everyone else reads it. */
function Settings({ view }: { view: FlightView }) {
  const t = useText();
  const s = view.settings;
  const seated = view.seats.filter(Boolean).length;
  const set = (change: Partial<FlightSettings>) => socket.emit('fly:settings', { ...s, ...change });
  if (!view.youAreHost) {
    return <dl><dt>{t.fly.players}</dt><dd>{s.seats}</dd><dt>{t.visibility}</dt><dd>{s.listed ? t.publicRoom : t.privateRoom}</dd></dl>;
  }
  const pick = (label: string, value: number, options: readonly number[], show: (n: number) => string, onPick: (n: number) => void, disabled?: (n: number) => boolean) => (
    <div className="setting pick-row">
      <span>{label}</span>
      <GlassSelect className="pick w-40! max-w-full" tempo="quick" label={label} value={String(value)} onValueChange={v => v && onPick(Number(v))}
        options={options.map(o => ({ value: String(o), label: show(o), disabled: disabled?.(o) }))} />
    </div>
  );
  return (
    <div className="rules">
      {pick(t.fly.players, s.seats, FLIGHT_SEATS, String, seats => set({ seats }), n => n < seated)}
      <div className="setting"><Switch label={t.listedRule} description={t.listedNote} labelSide="left" color={JADE}
        checked={s.listed} onChange={listed => set({ listed })} /></div>
    </div>
  );
}

/** Seats before a game: who is where, and a button to sit in an empty one. */
function SeatList({ view }: { view: FlightView }) {
  const t = useText();
  return (
    <div className="gseats">
      {view.seats.map((p, i) => (
        <div key={i} className={p ? 'seat' : 'seat empty'}>
          <svg viewBox="-18 -18 36 36" width={44} height={44} aria-hidden="true"><Plane colour={colourOfSeat(i, view.seats.length)} x={0} y={0} /></svg>
          <b>{p ? p.name + (p.key === view.yourKey ? t.you : '') : t.emptySeat}</b>
          <span>{p ? seatNote(p, t) || t.seatN(i + 1) : t.seatN(i + 1)}</span>
          {!p && (
            <div className="seat-tools">
              <GlassButton material="tinted" size="sm" className={quietGlass} onClick={() => socket.emit('fly:sit', i)}>{t.sitHere}</GlassButton>
              {view.youAreHost && <GlassButton material="tinted" size="sm" className={quietGlass} onClick={() => socket.emit('fly:addBot', i)}>{t.gems.addBot}</GlassButton>}
            </div>
          )}
          {p?.bot && view.youAreHost && (
            <GlassTabs aria-label={t.gems.botLevelLabel(p.name)} size="sm" value={p.bot} onValueChange={level => socket.emit('fly:botLevel', p.key, level)}
              options={BOT_LEVELS.map(l => ({ value: l, label: t.gems.botLevel[l] }))} />
          )}
          {p && <RemoveButton person={p} host={view.youAreHost} event="fly:remove" anytime={p.key !== view.yourKey} />}
        </div>
      ))}
    </div>
  );
}

export function FlightPage({ code }: { code: string }) {
  const t = useText();
  const { table: view, fatal, toasts, online } = useFlight(code);
  useWakeLock(view?.phase === 'playing');
  const navigate = useNavigate();
  const lobby = GAME_PATH.flight;
  const leave = (to = lobby) => { socket.emit('fly:leave'); navigate(to); };

  if (fatal) return <main className="message"><h1>{t.server(fatal)}</h1><Link to={lobby}>{t.backHome}</Link></main>;
  if (!view) return <main className="message"><p role="status">{online ? t.joiningTable(code) : t.retrying}</p><Link to={lobby}>{t.backHome}</Link></main>;

  const me = [...view.seats, ...view.watchers].find(p => p?.key === view.yourKey);
  const ready = view.seats.filter(p => p?.connected).length >= 2;
  const between = view.phase !== 'playing';
  return (
    <div className="room flight-room" data-theme="dark">
      <TopBar code={view.code} brand={BRAND.flight} label={t.table} copyLabel={t.copyTableInvite} name={me?.name} playing={false}
        onRename={name => socket.emit('fly:rename', name)} onLeave={leave} />
      <div className="toasts" role="status">
        {!online && <p className="lost">{t.lost}</p>}
        {toasts.map(toast => <p key={toast.id}>{toast.text}</p>)}
      </div>
      <main className={`waiting tablewait flightwait ${view.phase}`}>
        {view.phase === 'waiting' && <div className="invite"><p>{t.shareTable}</p><h1>{view.code}</h1></div>}
        <section className="card">
          <div className="cardhead">
            <h2>{view.play ? t.fly.name : t.seatsTitle}</h2>
          </div>
          {view.play ? <FlightPlay view={view} /> : <SeatList view={view} />}
          {view.phase === 'playing' && view.yourSeat === null && <p className="waithost">{t.watching}</p>}
          {view.watchers.length > 0 && (
            <div className="audience"><h3>{t.watchTitle}</h3>
              <ul>{view.watchers.map(p => (
                <li key={p.key}><div><b>{p.name}{p.key === view.yourKey && t.you}</b>
                  {(p.isHost || !p.connected) && <span>{[p.isHost && t.host, !p.connected && t.disconnected].filter(Boolean).join(t.comma)}</span>}</div><RemoveButton person={p} host={view.youAreHost} event="fly:remove" anytime={view.phase !== 'playing' && p.key !== view.yourKey} /></li>
              ))}</ul>
            </div>
          )}
        </section>
        {/* Between games: who sits where next, the settings, and the host's start. */}
        {between && (
          <section className="card">
            <h2>{t.fly.settings}</h2>
            {view.phase === 'finished' && <SeatList view={view} />}
            <Settings view={view} />
            {view.yourSeat !== null && (
              <GlassButton material="tinted" className={quietGlass} onClick={() => socket.emit('fly:stand')}>{t.standUp}</GlassButton>
            )}
            {view.youAreHost
              ? <GlassButton material="tinted" size="lg" className={`${mainGlass} w-full`} disabled={!ready} onClick={() => socket.emit('fly:start')}>
                  {!ready ? t.needTwoSeated : view.phase === 'finished' ? t.fly.playAgain : t.startGame}</GlassButton>
              : <p className="waithost" role="status">{view.phase === 'finished' ? t.fly.waitAgain : t.waitHostStart}</p>}
          </section>
        )}
      </main>
      <Chat code={view.code} yourKey={view.yourKey} />
    </div>
  );
}
