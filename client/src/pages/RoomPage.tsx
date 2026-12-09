import { Link, Navigate, useNavigate } from 'react-router';
import { other, type GameId, type Move } from '@xiangqi/shared';
import { Switch } from '@/components/liquid-glass/controls/Switch';
import { BoardView } from '../board/BoardView.tsx';
import { ChessBoardView } from '../board/chess/ChessBoardView.tsx';
import { GomokuBoard } from '../board/gomoku/GomokuBoard.tsx';
import { BoardAlerts } from '../components/BoardAlerts.tsx';
import { GamePanel } from '../components/GamePanel.tsx';
import { PlayerCard } from '../components/PlayerCard.tsx';
import { TopBar } from '../components/TopBar.tsx';
import { WaitingRoom } from '../components/WaitingRoom.tsx';
import { useGameSounds } from '../hooks/useGameSounds.ts';
import { usePref } from '../hooks/usePref.ts';
import { useRoom } from '../hooks/useRoom.ts';
import { useWakeLock } from '../hooks/useWakeLock.ts';
import { GameContext, useText } from '../lib/i18n.ts';
import { GAME_PATH, roomPath } from '../lib/paths.ts';
import { BRAND } from '../lib/art.ts';
import { socket } from '../lib/socket.ts';
import { Chat } from '../components/Chat.tsx';
import { JADE } from '../ui/glass.ts';

/** A room of any two-player board game. `game` is the one in the address; a code for the other game moves there. */
export function RoomPage({ game, code }: { game: GameId; code: string }) {
  const t = useText();
  const { room, fatal, toasts, online } = useRoom(code);
  const navigate = useNavigate();
  const [hints, setHints] = usePref('xiangqi.hints', ['on', 'off'] as const, 'off');
  const [sound, setSound] = usePref('xiangqi.sound', ['on', 'off'] as const, 'on');
  useGameSounds(room, sound === 'on');
  useWakeLock(room?.phase === 'playing');
  const lobby = GAME_PATH[game];
  const leave = (to = lobby) => { socket.emit('room:leave'); navigate(to); };

  if (fatal) return <main className="message"><h1>{t.server(fatal)}</h1><Link to={lobby}>{t.backHome}</Link></main>;
  if (!room) return <main className="message"><p role="status">{online ? t.joining(code) : t.retrying}</p><Link to={lobby}>{t.backHome}</Link></main>;
  if (room.game !== game) return <Navigate to={roomPath(room.game, code)} replace />;

  const bottom = room.you ?? 'red';
  const move = (m: Move) => socket.emit('game:move', m);
  const settings = room.game === 'xiangqi'
    && <div className="setting"><Switch label={t.hints} labelSide="left" color={JADE} checked={hints === 'on'} onChange={on => setHints(on ? 'on' : 'off')} /></div>;
  return (
    <GameContext value={room.game}>
      <div className="room" data-theme="dark">
        <TopBar code={room.code} brand={BRAND[room.game]} label={t.room} copyLabel={t.copyInvite} playing={room.phase === 'playing' && room.you !== null}
          name={[...room.players, ...room.spectators].find(p => p.key === room.yourKey)?.name}
          onRename={name => socket.emit('player:rename', name)} onLeave={leave} />
        <div className="toasts" role="status">
          {!online && <p className="lost">{t.lost}</p>}
          {toasts.map(toast => <p key={toast.id}>{toast.text}</p>)}
        </div>
        {room.phase === 'waiting' ? <WaitingRoom room={room} /> : (
          <main className={`game ${room.game}`}>
            <PlayerCard room={room} side={other(bottom)} place="rival" />
            <div className="stage">
              {room.game === 'chess' ? <ChessBoardView room={room} onMove={move} />
                : room.game === 'gomoku' ? <GomokuBoard room={room} onMove={move} />
                : <BoardView room={room} hints={hints === 'on'} onMove={move} />}
              <BoardAlerts room={room} />
            </div>
            <PlayerCard room={room} side={bottom} place="me" />
            <GamePanel room={room} settings={settings} sound={sound === 'on'} onSound={on => setSound(on ? 'on' : 'off')} />
          </main>
        )}
        <Chat code={room.code} yourKey={room.yourKey} />
      </div>
    </GameContext>
  );
}
