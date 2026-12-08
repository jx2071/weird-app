import { GlassButton } from '@/components/liquid-glass/glass-button';
import type { LiveRoom } from '../hooks/useRoom.ts';
import { socket } from '../lib/socket.ts';
import { useText } from '../lib/i18n.ts';
import { mainGlass } from '../ui/glass.ts';
import { RoomRulesForm } from './RoomRulesForm.tsx';
import { Seats } from './Seats.tsx';

export function WaitingRoom({ room }: { room: LiveRoom }) {
  const t = useText();
  const ready = room.players.filter(p => p.connected).length === 2;
  return (
    <main className="waiting">
      <div className="invite"><p>{t.shareCode}</p><h1>{room.code}</h1></div>
      <section className="card"><div className="cardhead"><h2>{t.players}</h2><span>{t.redFirst}</span></div><Seats room={room} />
        {!room.you && room.players.length < 2 && <GlassButton material="tinted" size="lg" className={`${mainGlass} w-full`} onClick={() => socket.emit('room:sit')}>{t.takeSeat}</GlassButton>}
      </section>
      <section className="card">
        <h2>{t.rules}</h2>
        {room.youAreHost ? <>
          <RoomRulesForm rules={room.rules} watching={room.spectators.length} youWatch={room.you === null} onChange={rules => socket.emit('room:rules', rules)} />
          <GlassButton material="tinted" size="lg" className={`${mainGlass} w-full`} disabled={!ready} onClick={() => socket.emit('game:start')}>{ready ? t.start : t.needTwo}</GlassButton>
        </> : <>
          <dl><dt>{t.visibility}</dt><dd>{room.rules.listed ? t.publicRoom : t.privateRoom}</dd>
            <dt>{t.undo}</dt><dd>{room.rules.allowUndo ? t.allowed : t.notAllowed}</dd>
            <dt>{t.spectators}</dt><dd>{room.rules.allowSpectators ? t.allowed : t.notAllowed}</dd>
            <dt>{t.timerRule}</dt><dd>{room.rules.timer ? t.eachTurn(t.seconds(room.rules.secondsPerTurn)) : t.off}</dd></dl>
          <p className="waithost" role="status">{t.waitHost}</p>
        </>}
      </section>
    </main>
  );
}
