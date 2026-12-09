import { Link, useNavigate } from 'react-router';
import { CLAIM_SECONDS, type MahjongSettings, type MahjongView } from '@xiangqi/shared';
import { GlassButton } from '@/components/liquid-glass/glass-button';
import { Switch } from '@/components/liquid-glass/controls/Switch';
import { GlassSelect } from '@/components/liquid-glass/glass-select';
import { TopBar } from '../components/TopBar.tsx';
import { MahjongBoard } from '../mahjong/MahjongBoard.tsx';
import { Tile } from '../mahjong/Tile.tsx';
import { useMahjong } from '../hooks/useMahjong.ts';
import { useMahjongSounds } from '../hooks/useMahjongSounds.ts';
import { usePref } from '../hooks/usePref.ts';
import { useWakeLock } from '../hooks/useWakeLock.ts';
import { BRAND } from '../lib/art.ts';
import { useText } from '../lib/i18n.ts';
import { GAME_PATH } from '../lib/paths.ts';
import { socket } from '../lib/socket.ts';
import { RemoveButton } from '../components/RemoveButton.tsx';
import { Chat } from '../components/Chat.tsx';
import { JADE, mainGlass, quietGlass } from '../ui/glass.ts';

const WIND = ['東', '南', '西', '北'];
/** The tile that stands for each seat before play: its wind. */
const windTile = (seat: number) => (27 + seat) * 4;

/** The host picks one round or four and the time to claim; everyone else reads them. */
function Settings({ view }: { view: MahjongView }) {
  const t = useText();
  const s = view.settings;
  const set = (change: Partial<MahjongSettings>) => socket.emit('mj:settings', { ...s, ...change });
  if (!view.youAreHost) {
    return <dl><dt>{t.mj.length}</dt><dd>{t.mj.rounds[s.rounds]}</dd><dt>{t.mj.claimTime}</dt><dd>{t.mj.claimSeconds(s.claimSeconds)}</dd><dt>{t.visibility}</dt><dd>{s.listed ? t.publicRoom : t.privateRoom}</dd></dl>;
  }
  return (
    <div className="rules">
      <div className="setting pick-row">
        <span>{t.mj.length}</span>
        <GlassSelect className="pick w-56! max-w-full" tempo="quick" label={t.mj.length} value={String(s.rounds)}
          onValueChange={v => v && set({ rounds: Number(v) === 4 ? 4 : 1 })}
          options={([1, 4] as const).map(n => ({ value: String(n), label: t.mj.rounds[n] }))} />
      </div>
      <div className="setting pick-row">
        <span>{t.mj.claimTime}</span>
        <GlassSelect className="pick w-56! max-w-full" tempo="quick" label={t.mj.claimTime} value={String(s.claimSeconds)}
          onValueChange={v => v && set({ claimSeconds: Number(v) })}
          options={CLAIM_SECONDS.map(n => ({ value: String(n), label: t.mj.claimSeconds(n) }))} />
      </div>
      <div className="setting"><Switch label={t.listedRule} description={t.listedNote} labelSide="left" color={JADE}
        checked={s.listed} onChange={listed => set({ listed })} /></div>
    </div>
  );
}

/** Seats before a match: the four winds, who sits at each, and a button to take an empty one. */
function SeatList({ view }: { view: MahjongView }) {
  const t = useText();
  return (
    <div className="gseats mjseats">
      {view.seats.map((p, i) => (
        <div key={i} className={p ? 'seat' : 'seat empty'}>
          <Tile tile={windTile(i)} size={34} />
          <b>{p ? p.name + (p.key === view.yourKey ? t.you : '') : t.emptySeat}</b>
          <span>{p ? [p.isHost && t.host, !p.connected && t.disconnected].filter(Boolean).join(t.comma) || t.mj.seatOf(WIND[i]!) : t.mj.seatOf(WIND[i]!)}</span>
          {!p && <GlassButton material="tinted" size="sm" className={quietGlass} onClick={() => socket.emit('mj:sit', i)}>{t.sitHere}</GlassButton>}
          {p && <RemoveButton person={p} host={view.youAreHost} event="mj:remove" anytime={p.key !== view.yourKey} />}
        </div>
      ))}
    </div>
  );
}

function FinalScores({ view }: { view: MahjongView }) {
  const t = useText();
  const players = [...view.play!.players].sort((a, b) => b.score - a.score);
  return (
    <div className="mjfinal">
      <h3>{t.mj.finalScores}</h3>
      <ol>{players.map(p => <li key={p.seat}><span>{p.name}{p.key === view.yourKey && t.you}</span><b>{t.mj.points(p.score)}</b></li>)}</ol>
    </div>
  );
}

export function MahjongPage({ code }: { code: string }) {
  const t = useText();
  const { table: view, fatal, toasts, online } = useMahjong(code);
  const [sound, setSound] = usePref('xiangqi.sound', ['on', 'off'] as const, 'on');
  useMahjongSounds(view, sound === 'on');
  useWakeLock(view?.phase === 'playing');
  const navigate = useNavigate();
  const lobby = GAME_PATH.mahjong;
  const leave = (to = lobby) => { socket.emit('mj:leave'); navigate(to); };

  if (fatal) return <main className="message"><h1>{t.server(fatal)}</h1><Link to={lobby}>{t.backHome}</Link></main>;
  if (!view) return <main className="message"><p role="status">{online ? t.joiningTable(code) : t.retrying}</p><Link to={lobby}>{t.backHome}</Link></main>;

  const me = [...view.seats, ...view.watchers].find(p => p?.key === view.yourKey);
  const ready = view.seats.filter(p => p?.connected).length >= 4;
  const between = view.phase !== 'playing';
  const playing = view.phase === 'playing' && view.play;
  return (
    <div className="room gems-room mj-room" data-theme="dark">
      <TopBar code={view.code} brand={BRAND.mahjong} label={t.table} copyLabel={t.copyTableInvite} name={me?.name} playing={false}
        onRename={name => socket.emit('mj:rename', name)} onLeave={leave} />
      <div className="toasts" role="status">
        {!online && <p className="lost">{t.lost}</p>}
        {toasts.map(toast => <p key={toast.id}>{toast.text}</p>)}
      </div>
      <main className={`waiting tablewait gemswait mjwait ${view.phase}`}>
        {view.phase === 'waiting' && <div className="invite"><p>{t.shareTable}</p><h1>{view.code}</h1></div>}
        <section className="card">
          <div className="cardhead">
            <h2>{view.play ? t.mj.name : t.seatsTitle}</h2>
            <div className="headtools">
              {view.play && <span>{t.mj.rounds[view.settings.rounds]}</span>}
              <GlassButton material="tinted" size="sm" className={quietGlass} aria-pressed={sound === 'on'}
                onClick={() => setSound(sound === 'on' ? 'off' : 'on')}>{sound === 'on' ? t.soundOn : t.soundOff}</GlassButton>
            </div>
          </div>
          {playing ? <MahjongBoard view={view} /> : view.play ? <FinalScores view={view} /> : <SeatList view={view} />}
          {view.phase === 'playing' && view.yourSeat === null && <p className="waithost">{t.watching}</p>}
          {view.watchers.length > 0 && (
            <div className="audience"><h3>{t.watchTitle}</h3>
              <ul>{view.watchers.map(p => (
                <li key={p.key}><div><b>{p.name}{p.key === view.yourKey && t.you}</b>
                  {(p.isHost || !p.connected) && <span>{[p.isHost && t.host, !p.connected && t.disconnected].filter(Boolean).join(t.comma)}</span>}</div><RemoveButton person={p} host={view.youAreHost} event="mj:remove" anytime={view.phase !== 'playing' && p.key !== view.yourKey} /></li>
              ))}</ul>
            </div>
          )}
        </section>
        {between && (
          <section className="card">
            <h2>{t.mj.settings}</h2>
            {view.phase === 'finished' && <SeatList view={view} />}
            <Settings view={view} />
            {view.yourSeat !== null && (
              <GlassButton material="tinted" className={quietGlass} onClick={() => socket.emit('mj:stand')}>{t.standUp}</GlassButton>
            )}
            {view.youAreHost
              ? <GlassButton material="tinted" size="lg" className={`${mainGlass} w-full`} disabled={!ready} onClick={() => socket.emit('mj:start')}>
                  {!ready ? t.mj.needFour : view.phase === 'finished' ? t.mj.playAgain : t.startGame}</GlassButton>
              : <p className="waithost" role="status">{view.phase === 'finished' ? t.mj.waitAgain : t.waitHostStart}</p>}
          </section>
        )}
      </main>
      <Chat code={view.code} yourKey={view.yourKey} />
    </div>
  );
}
