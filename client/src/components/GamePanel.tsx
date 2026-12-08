import type { ReactNode } from 'react';
import { other } from '@xiangqi/shared';
import { GlassButton } from '@/components/liquid-glass/glass-button';
import { GlassButtonGroup, GlassButtonGroupItem } from '@/components/liquid-glass/glass-button-group';
import { GlassDialog, GlassDialogClose, GlassDialogContent, GlassDialogDescription, GlassDialogFooter, GlassDialogTitle, GlassDialogTrigger } from '@/components/liquid-glass/glass-dialog';
import { Switch } from '@/components/liquid-glass/controls/Switch';
import type { LiveRoom } from '../hooks/useRoom.ts';
import { useText, type Text } from '../lib/i18n.ts';
import { socket } from '../lib/socket.ts';
import { JADE, mainGlass, quietGlass } from '../ui/glass.ts';

export function headline(room: LiveRoom, t: Text): string {
  if (room.result) {
    if (room.result.winner === null) return t.draw;
    if (!room.you) return t.sideWins(room.result.winner);
    return room.result.winner === room.you ? t.win : t.lose;
  }
  if (room.turn === room.you) return t.yourTurn;
  return t.thinking(room.players.find(p => p.side === room.turn)?.name ?? t.side(room.turn));
}

/** Why the game ended, saying who lost. */
export function ending(room: LiveRoom, t: Text): string | null {
  if (!room.result) return null;
  const { winner, reason } = room.result;
  if (winner === null) return t.ended(reason, 'you'); // a draw names nobody
  return t.ended(reason, !room.you ? other(winner) : winner === room.you ? 'opponent' : 'you');
}

/** `settings` holds the game's own board settings, shown above the sound switch. */
interface Props { room: LiveRoom; settings?: ReactNode; sound: boolean; onSound: (on: boolean) => void }

/** What is happening now, what you can do about it, and how the board looks. */
export function GamePanel({ room, settings, sound, onSound }: Props) {
  const t = useText();
  const rival = room.players.find(p => p.side !== room.you);
  const asked = room.you && room.undoRequestedBy && room.undoRequestedBy !== room.you;
  const voted = room.you !== null && room.rematchVotes.includes(room.you);

  return (
    <section className="panel">
      <div className="status" role="status">
        <h2 key={headline(room, t)} className="rise">{headline(room, t)}</h2>
        {room.result ? <p>{ending(room, t)}</p> : !room.you && <p>{t.watching}</p>}
      </div>

      {asked && (
        <div className="notice" role="alert">
          <p><b>{rival?.name}</b>{t.asksUndo}</p>
          <div className="actions">
            <GlassButton material="tinted" className={quietGlass} onClick={() => socket.emit('undo:respond', false)}>{t.decline}</GlassButton>
            <GlassButton material="tinted" className={mainGlass} onClick={() => socket.emit('undo:respond', true)}>{t.allow}</GlassButton>
          </div>
        </div>
      )}
      {room.phase === 'finished' && room.you && (
        <div className="actions">
          {!voted && room.rematchVotes.length > 0 && <p className="watchers">{t.wantsAgain(rival?.name ?? '')}</p>}
          <GlassButton material="tinted" className={mainGlass} disabled={voted} onClick={() => socket.emit('game:rematch')}>{voted ? t.waitOpponent : t.playAgain}</GlassButton>
        </div>
      )}
      {room.phase === 'finished' && !room.you && room.players.length < 2 && (
        <div className="actions"><GlassButton material="tinted" className={mainGlass} onClick={() => socket.emit('room:sit')}>{t.takeSeat}</GlassButton></div>
      )}
      {room.phase === 'playing' && room.you && !asked && (
        <GlassDialog alert>
          <GlassButtonGroup aria-label={t.title} className={`${quietGlass} justify-self-start`}>
            {room.rules.allowUndo && (
              <GlassButtonGroupItem disabled={!room.canUndo} onClick={() => socket.emit('undo:request')}>{room.undoRequestedBy ? t.undoAsked : t.undo}</GlassButtonGroupItem>
            )}
            <GlassDialogTrigger asChild><GlassButtonGroupItem>{t.resign}</GlassButtonGroupItem></GlassDialogTrigger>
          </GlassButtonGroup>
          <GlassDialogContent>
            <GlassDialogTitle>{t.resignTitle}</GlassDialogTitle>
            <GlassDialogDescription>{t.resignNote}</GlassDialogDescription>
            <GlassDialogFooter>
              <GlassDialogClose>{t.cancel}</GlassDialogClose>
              <GlassDialogClose variant="solid" onClick={() => socket.emit('game:resign')}>{t.resignYes}</GlassDialogClose>
            </GlassDialogFooter>
          </GlassDialogContent>
        </GlassDialog>
      )}

      <div className="settings">
        {settings}
        <div className="setting"><Switch label={t.sound} labelSide="left" color={JADE} checked={sound} onChange={onSound} /></div>
      </div>
      {room.spectators.length > 0 && <p className="watchers">{t.watchers(room.spectators.map(s => s.name + (s.key === room.yourKey ? t.you : '')).join(t.comma))}</p>}
    </section>
  );
}
