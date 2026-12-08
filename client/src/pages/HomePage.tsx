import { useState } from 'react';
import { useNavigate } from 'react-router';
import type { GameId, Message } from '@xiangqi/shared';
import { GlassButton } from '@/components/liquid-glass/glass-button';
import { JoinRoomForm } from '../components/JoinRoomForm.tsx';
import { NameEditor } from '../components/NameEditor.tsx';
import { SiteHeader } from '../components/SiteHeader.tsx';
import { identity } from '../hooks/usePlayer.ts';
import { useText } from '../lib/i18n.ts';
import { BRAND, faceOf } from '../lib/art.ts';
import { roomPath } from '../lib/paths.ts';
import { socket } from '../lib/socket.ts';
import { mainGlass } from '../ui/glass.ts';

/** A game's lobby: make a room or join one. */
export function HomePage({ game }: { game: GameId }) {
  const t = useText();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Message | 'offline' | null>(null);

  const create = async () => {
    setBusy(true);
    setError(null);
    socket.connect();
    try {
      const reply = await socket.timeout(8000).emitWithAck('room:create', { ...identity(), game });
      if (reply.ok) { navigate(roomPath(game, reply.code)); return; }
      setError(reply.error);
    } catch {
      socket.disconnect();
      setError('offline');
    }
    setBusy(false);
  };

  return (
    <div className="ink" data-theme="dark">
      <SiteHeader brand={BRAND[game]} />
      <main className="lobby">
        <div className="pitch">
          <div className="pair" aria-hidden="true"><img src={faceOf(game, 'red')} alt="" /><img src={faceOf(game, 'black')} alt="" /></div>
          <h1>{t.homeTitle}</h1>
          <p>{t.homeNote}</p>
        </div>
        <div className="form">
          <NameEditor />
          <GlassButton material="tinted" size="lg" className={`${mainGlass} w-full`} disabled={busy} onClick={create}>{busy ? t.creating : t.createRoom}</GlassButton>
          <p className="or"><span>{t.or}</span></p>
          <JoinRoomForm onJoin={code => navigate(roomPath(game, code))} />
          {error && <p className="error" role="alert">{error === 'offline' ? t.noServer : t.server(error)}</p>}
        </div>
      </main>
    </div>
  );
}
