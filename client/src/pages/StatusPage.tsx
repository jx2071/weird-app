import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import type { AdminReply, DoneReply, Message, RoomSummary, RoomsReply } from '@xiangqi/shared';
import { GlassButton } from '@/components/liquid-glass/glass-button';
import { Dialog } from '../components/Dialog.tsx';
import { SiteHeader } from '../components/SiteHeader.tsx';
import { BRAND, GEMS_ART, MAHJONG_ART, FLIGHT_ART, POKER_ART, faceOf } from '../lib/art.ts';
import { useText } from '../lib/i18n.ts';
import { SITE, roomPath } from '../lib/paths.ts';
import { socket } from '../lib/socket.ts';
import { mainGlass, quietGlass } from '../ui/glass.ts';

/** Where this browser keeps the admin's signed token. The server decides what it is worth on every request. */
const TOKEN_KEY = 'xiangqi.admin';
const readToken = () => { try { return localStorage.getItem(TOKEN_KEY) ?? ''; } catch { return ''; } };
const writeToken = (token: string) => { try { if (token) localStorage.setItem(TOKEN_KEY, token); else localStorage.removeItem(TOKEN_KEY); } catch { /* private mode */ } };

const REFRESH_MS = 4000;

const artOf = (r: RoomSummary) => (r.kind === 'holdem' ? POKER_ART[0]! : r.kind === 'gems' ? GEMS_ART[0]! : r.kind === 'mahjong' ? MAHJONG_ART[0]! : r.kind === 'flight' ? FLIGHT_ART[0]! : faceOf(r.kind, 'red'));

/** The admin login, folded away under one quiet button until it is wanted. */
function AdminLogin({ onToken }: { onToken: (token: string) => void }) {
  const t = useText();
  const [open, setOpen] = useState(false);
  const [account, setAccount] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Message | 'offline' | null>(null);
  if (!open) return <GlassButton material="tinted" size="sm" className={quietGlass} onClick={() => setOpen(true)}>{t.adminLogin}</GlassButton>;
  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const reply: AdminReply = await socket.timeout(8000).emitWithAck('admin:login', { account, password });
      if (reply.ok) { setPassword(''); onToken(reply.token); return; }
      setError(reply.error);
    } catch {
      setError('offline');
    }
    setBusy(false);
  };
  return (
    <form className="adminform" onSubmit={e => { e.preventDefault(); void submit(); }}>
      <h2>{t.adminLogin}</h2>
      <label>{t.account}<input value={account} autoComplete="username" required onChange={e => setAccount(e.target.value)} /></label>
      <label>{t.password}<input type="password" value={password} autoComplete="current-password" required onChange={e => setPassword(e.target.value)} /></label>
      {error && <p className="error" role="alert">{error === 'offline' ? t.noServer : t.server(error)}</p>}
      <div className="row">
        <GlassButton type="submit" material="tinted" className={mainGlass} disabled={busy}>{busy ? t.loggingIn : t.logIn}</GlassButton>
        <GlassButton type="button" material="tinted" className={quietGlass} onClick={() => setOpen(false)}>{t.cancel}</GlassButton>
      </div>
    </form>
  );
}

/** Every public room that is open now, with a way in. An admin also sees private rooms and can close any of them. */
export function StatusPage() {
  const t = useText();
  const navigate = useNavigate();
  const [token, setToken] = useState(readToken);
  const [rooms, setRooms] = useState<RoomSummary[] | null>(null);
  const [admin, setAdmin] = useState(false);
  const [offline, setOffline] = useState(false);
  const [closing, setClosing] = useState<RoomSummary | null>(null);
  const [closeError, setCloseError] = useState<Message | 'offline' | null>(null);

  const keep = (next: string) => { writeToken(next); setToken(next); };

  const refresh = useCallback(async () => {
    socket.connect();
    try {
      const reply: RoomsReply = await socket.timeout(8000).emitWithAck('rooms:list', token ? { token } : {});
      setRooms(reply.rooms);
      setAdmin(reply.admin);
      setOffline(false);
      // A token the server no longer accepts (expired, or the server restarted) is dropped.
      if (token && !reply.admin) keep('');
    } catch {
      setOffline(true);
    }
  }, [token]);

  useEffect(() => {
    void refresh();
    const timer = setInterval(() => { if (document.visibilityState === 'visible') void refresh(); }, REFRESH_MS);
    return () => clearInterval(timer);
  }, [refresh]);

  const close = async (room: RoomSummary) => {
    setCloseError(null);
    try {
      const reply: DoneReply = await socket.timeout(8000).emitWithAck('admin:close', { token, code: room.code });
      if (!reply.ok) { setCloseError(reply.error); return; }
      setClosing(null);
      void refresh();
    } catch {
      setCloseError('offline');
    }
  };

  return (
    <div className="ink rooms-page" data-theme="dark">
      <SiteHeader brand={SITE} />
      <main className="roomlist">
        <div className="rl-head">
          <h1>{t.roomsTitle}</h1>
          <p>{t.roomsNote}</p>
        </div>
        {admin && (
          <div className="adminon" role="status">
            <span>{t.adminOn}</span>
            <GlassButton material="tinted" size="sm" className={quietGlass} onClick={() => { keep(''); setAdmin(false); }}>{t.logOut}</GlassButton>
          </div>
        )}
        {offline && <p className="error" role="alert">{t.noServer}</p>}
        {rooms === null ? <p className="rl-empty">{t.roomsLoading}</p>
          : rooms.length === 0 ? <p className="rl-empty">{t.roomsEmpty}</p>
            : (
              <ul className="rl">
                {rooms.map(r => (
                  <li key={r.code} className={r.listed ? 'rl-row' : 'rl-row private'}>
                    <img className="rl-art" src={artOf(r)} alt="" />
                    <div className="rl-main">
                      <div className="rl-title">
                        <b lang="zh-Hant">{BRAND[r.kind]}</b>
                        <span className="rl-code">{r.code}</span>
                        {!r.listed && <span className="rl-tag">{t.privateRoom}</span>}
                      </div>
                      <div className="rl-meta">
                        <span className={`rl-phase rl-${r.phase}`}>{t.phaseName[r.phase]}</span>
                        {/* Gems is always casual, so only the games with a choice say which they are. */}
                        {r.kind !== 'gems' && r.kind !== 'mahjong' && r.kind !== 'flight' && <span className={r.casual ? 'rl-pace' : 'rl-pace timed'}>{r.casual ? t.casualTag : t.timedTag}</span>}
                        <span>{t.seatedOf(r.players, r.seats)}</span>
                        {r.watching > 0 && <span>{t.watchingN(r.watching)}</span>}
                        {r.host && <span className="rl-host">{t.hostedBy(r.host)}</span>}
                      </div>
                    </div>
                    <div className="rl-actions">
                      <GlassButton material="tinted" className={mainGlass} onClick={() => navigate(roomPath(r.kind, r.code))}>{t.joinRoom}</GlassButton>
                      {admin && <GlassButton material="tinted" className={`${quietGlass} rl-close`} onClick={() => { setCloseError(null); setClosing(r); }}>{t.closeRoom}</GlassButton>}
                    </div>
                  </li>
                ))}
              </ul>
            )}
        {!admin && <div className="rl-admin"><AdminLogin onToken={keep} /></div>}
        {closing && (
          <Dialog title={t.closeRoom} onClose={() => setClosing(null)}>
            <p>{t.closeAsk(closing.code)}</p>
            {closeError && <p className="error" role="alert">{closeError === 'offline' ? t.noServer : t.server(closeError)}</p>}
            <div className="row">
              <GlassButton material="tinted" className={`${mainGlass} rl-danger`} onClick={() => void close(closing)}>{t.closeYes}</GlassButton>
              <GlassButton material="tinted" className={quietGlass} onClick={() => setClosing(null)}>{t.keepOpen}</GlassButton>
            </div>
          </Dialog>
        )}
      </main>
    </div>
  );
}
