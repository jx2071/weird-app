import { useState } from 'react';
import { useNavigate } from 'react-router';
import type { JoinReply, Message } from '@xiangqi/shared';
import { GlassButton } from '@/components/liquid-glass/glass-button';
import { JoinRoomForm } from '../components/JoinRoomForm.tsx';
import { NameEditor } from '../components/NameEditor.tsx';
import { SiteHeader } from '../components/SiteHeader.tsx';
import { identity } from '../hooks/usePlayer.ts';
import { useText } from '../lib/i18n.ts';
import { BRAND, GEMS_ART, MAHJONG_ART, FLIGHT_ART, POKER_ART, faceOf } from '../lib/art.ts';
import { roomPath, type SiteGame } from '../lib/paths.ts';
import { socket } from '../lib/socket.ts';
import { mainGlass } from '../ui/glass.ts';

/** A game's lobby: make a room (a table, for poker) or join one. */
export function HomePage({ game }: { game: SiteGame }) {
  const t = useText();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Message | 'offline' | null>(null);

  const create = async () => {
    setBusy(true);
    setError(null);
    socket.connect();
    try {
      const reply: JoinReply = game === 'holdem'
        ? await socket.timeout(8000).emitWithAck('table:create', identity())
        : game === 'gems'
          ? await socket.timeout(8000).emitWithAck('gems:create', identity())
          : game === 'mahjong'
          ? await socket.timeout(8000).emitWithAck('mj:create', identity())
          : game === 'flight'
          ? await socket.timeout(8000).emitWithAck('fly:create', identity())
          : await socket.timeout(8000).emitWithAck('room:create', { ...identity(), game });
      if (reply.ok) { navigate(roomPath(game, reply.code)); return; }
      setError(reply.error);
    } catch {
      socket.disconnect();
      setError('offline');
    }
    setBusy(false);
  };

  const poker = game === 'holdem', gems = game === 'gems', mahjong = game === 'mahjong', flight = game === 'flight';
  const tabled = poker || gems || mahjong || flight;
  const art = game === 'holdem' ? POKER_ART : game === 'gems' ? GEMS_ART : game === 'mahjong' ? MAHJONG_ART : game === 'flight' ? FLIGHT_ART : [faceOf(game, 'red'), faceOf(game, 'black')];
  return (
    <div className="ink" data-theme="dark">
      <SiteHeader brand={BRAND[game]} />
      <main className="lobby">
        <div className="pitch">
          <div className={poker ? 'pair cards' : gems ? 'pair stones' : mahjong ? 'pair tiles' : flight ? 'pair planes' : 'pair'} aria-hidden="true">{art.map(src => <img key={src} src={src} alt="" />)}</div>
          <h1>{tabled ? t.pokerTitle : t.homeTitle}</h1>
          <p>{poker ? t.pokerNote : gems ? t.gems.note : mahjong ? t.mj.note : flight ? t.fly.note : t.homeNote}</p>
        </div>
        <div className="form">
          <NameEditor />
          <GlassButton material="tinted" size="lg" className={`${mainGlass} w-full`} disabled={busy} onClick={create}>{tabled ? (busy ? t.creatingTable : t.createTable) : busy ? t.creating : t.createRoom}</GlassButton>
          <p className="or"><span>{t.or}</span></p>
          <JoinRoomForm onJoin={code => navigate(roomPath(game, code))} />
          {error && <p className="error" role="alert">{error === 'offline' ? t.noServer : t.server(error)}</p>}
        </div>
      </main>
    </div>
  );
}
