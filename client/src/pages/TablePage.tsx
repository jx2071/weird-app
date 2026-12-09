import { Link, useNavigate } from 'react-router';
import { BIG_BLINDS, SEAT_COUNTS, STACKS, type TableSettings, type TableView } from '@xiangqi/shared';
import { GlassButton } from '@/components/liquid-glass/glass-button';
import { GlassSelect } from '@/components/liquid-glass/glass-select';
import { Switch } from '@/components/liquid-glass/controls/Switch';
import { GlassTabs } from '@/components/liquid-glass/glass-tabs';
import { Eye, EyeOff } from 'lucide-react';
import { TopBar } from '../components/TopBar.tsx';
import { ActionBar } from '../poker/ActionBar.tsx';
import { TableDialogs } from '../poker/TableDialogs.tsx';
import { Felt } from '../poker/Felt.tsx';
import { CardsBelow } from '../poker/CardsBelow.tsx';
import { usePref } from '../hooks/usePref.ts';
import { useTable } from '../hooks/useTable.ts';
import { useTableSounds } from '../hooks/useTableSounds.ts';
import { useWakeLock } from '../hooks/useWakeLock.ts';
import { BRAND } from '../lib/art.ts';
import { useText } from '../lib/i18n.ts';
import { GAME_PATH } from '../lib/paths.ts';
import { socket } from '../lib/socket.ts';
import { RemoveButton } from '../components/RemoveButton.tsx';
import { Chat } from '../components/Chat.tsx';
import { JADE, mainGlass, quietGlass } from '../ui/glass.ts';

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
        <dt>{t.casualRule}</dt><dd>{s.casual ? t.turnedOn : t.off}</dd>
        <dt>{t.visibility}</dt><dd>{s.listed ? t.publicRoom : t.privateRoom}</dd>
      </dl>
    );
  }
  return (
    <div className="rules">
      {pick(t.seatsLabel, s.seats, SEAT_COUNTS, String, seats => set({ seats }), n => n < seated)}
      {pick(t.stackLabel, s.stack, STACKS, t.chips, stack => set({ stack }))}
      {pick(t.blindsLabel, s.bigBlind, BIG_BLINDS, t.blinds, bigBlind => set({ bigBlind }))}
      {([['rebuy', t.rebuyRule, t.rebuyNote], ['multiRun', t.multiRunRule, t.multiRunNote], ['straddle', t.straddleRule, t.straddleNote], ['casual', t.casualRule, t.casualNote], ['listed', t.listedRule, t.listedNote]] as const).map(([key, label, note]) => (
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
  // The same sound setting as the board games, kept in this browser.
  const [sound, setSound] = usePref('xiangqi.sound', ['on', 'off'] as const, 'on');
  const [below, setBelow] = usePref('xiangqi.cardsBelow', ['on', 'off'] as const, 'on');
  useTableSounds(table, sound === 'on');
  useWakeLock(table?.phase === 'playing');
  const navigate = useNavigate();
  const lobby = GAME_PATH.holdem;
  const leave = (to = lobby) => { socket.emit('table:leave'); navigate(to); };

  if (fatal) return <main className="message"><h1>{t.server(fatal)}</h1><Link to={lobby}>{t.backHome}</Link></main>;
  if (!table) return <main className="message"><p role="status">{online ? t.joiningTable(code) : t.retrying}</p><Link to={lobby}>{t.backHome}</Link></main>;

  const seated = table.seats.filter(Boolean).length;
  const me = [...table.seats, ...table.watchers].find(p => p?.key === table.yourKey);
  const ready = table.seats.filter(p => p?.connected).length >= 2;
  const mySeat = table.yourSeat === null ? null : table.seats[table.yourSeat];
  return (
    <div className="room" data-theme="dark">
      <TopBar code={table.code} brand={BRAND.holdem} label={t.table} copyLabel={t.copyTableInvite} name={me?.name} playing={false}
        onRename={name => socket.emit('table:rename', name)} onLeave={leave} />
      <div className="toasts" role="status">
        {!online && <p className="lost">{t.lost}</p>}
        {toasts.map(toast => <p key={toast.id}>{toast.text}</p>)}
      </div>
      <main className={`waiting tablewait ${table.phase}`}>
        {table.phase === 'waiting' && <div className="invite"><p>{t.shareTable}</p><h1>{table.code}</h1></div>}
        <section className="card">
          <div className="cardhead">
            <div className="headline"><h2>{t.seatsTitle}</h2><span>{table.paused ? t.paused : t.seatedCount(seated, table.seats.length)}</span></div>
            <div className="headtools"><TableDialogs table={table} />
              <GlassButton material="tinted" size="sm" className={quietGlass} aria-pressed={sound === 'on'}
                onClick={() => setSound(sound === 'on' ? 'off' : 'on')}>{sound === 'on' ? t.soundOn : t.soundOff}</GlassButton>
            </div>
          </div>
          <Felt table={table} />
          {table.hand && (
            <div className="belowswitch">
              <GlassTabs aria-label={t.cardsBelow} size="md" value={below} onValueChange={setBelow}
                options={[
                  { value: 'on', label: '', icon: <Eye aria-hidden="true" />, 'aria-label': t.cardsBelowShow },
                  { value: 'off', label: '', icon: <EyeOff aria-hidden="true" />, 'aria-label': t.cardsBelowHide },
                ]} />
            </div>
          )}
          {below === 'on' && <CardsBelow table={table} />}
          <ActionBar table={table} />
          {mySeat && (
            <div className="mine-tools">
              <div className="row">
                {table.settings.straddle && table.phase === 'playing' && (
                  <GlassButton material="tinted" className={table.yourStraddle ? mainGlass : quietGlass} aria-pressed={table.yourStraddle}
                    onClick={() => socket.emit('table:straddle', !table.yourStraddle)}>{table.yourStraddle ? t.straddleOff : t.straddleOn}</GlassButton>
                )}
                {table.canRebuy && <GlassButton material="tinted" className={quietGlass} onClick={() => socket.emit('table:rebuy')}>{t.rebuyN(table.settings.stack)}</GlassButton>}
              </div>
              {/* Leaving the seat goes on its own line, apart from the chips and straddle. */}
              <div className="row">
                <GlassButton material="tinted" className={quietGlass} onClick={() => socket.emit('table:stand')}>{table.yourStandPending ? t.cancelStand : t.standUp}</GlassButton>
              </div>
              {table.yourStraddle && table.settings.straddle && <p className="waithost" role="status">{t.straddleMe(table.settings.bigBlind * 2)}</p>}
              {table.yourStandPending && <p className="waithost" role="status">{t.standAfter}</p>}
            </div>
          )}
          {table.watchers.length > 0 && (
            <div className="audience"><h3>{t.watchTitle}</h3>
              <ul>{table.watchers.map(p => (
                <li key={p.key}><div><b>{p.name}{p.key === table.yourKey && t.you}</b>
                  {(p.isHost || !p.connected) && <span>{[p.isHost && t.host, !p.connected && t.disconnected].filter(Boolean).join(t.comma)}</span>}</div><RemoveButton person={p} host={table.youAreHost} event="table:remove" anytime={table.phase === 'waiting' && p.key !== table.yourKey} /></li>
              ))}</ul>
            </div>
          )}
          {table.yourSeat === null && table.yourStack !== null && <p className="waithost">{t.chipsLeft(table.yourStack)}</p>}
        </section>
        {/* The table's settings are for before the game: once it starts, the felt has the page. */}
        {table.phase === 'waiting' && (
          <section className="card">
            <h2>{t.tableTitle}</h2>
            <Stakes table={table} />
            {table.youAreHost
              ? <GlassButton material="tinted" size="lg" className={`${mainGlass} w-full`} disabled={!ready} onClick={() => socket.emit('table:start')}>{ready ? t.startGame : t.needTwoSeated}</GlassButton>
              : <p className="waithost" role="status">{t.waitHostStart}</p>}
          </section>
        )}
      </main>
      <Chat code={table.code} yourKey={table.yourKey} />
    </div>
  );
}
