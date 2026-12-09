import type { PersonView, Side } from '@xiangqi/shared';
import type { LiveRoom } from '../hooks/useRoom.ts';
import { useText, type Text } from '../lib/i18n.ts';
import { socket } from '../lib/socket.ts';
import { faceOf } from '../lib/art.ts';
import { RemoveButton } from './RemoveButton.tsx';
import { GlassSelect } from '@/components/liquid-glass/glass-select';

function MoveMenu({ room, person }: { room: LiveRoom; person: PersonView }) {
  const t = useText();
  if (!room.youAreHost) return null;
  return (
    <GlassSelect className="seat-move w-40! max-w-full" tempo="quick" label={t.movePerson(person.name)} value={person.side ?? 'watch'}
      onValueChange={to => to && socket.emit('room:place', { key: person.key, to: to === 'watch' ? null : to as Side })}
      options={[
        { value: 'red', label: t.side('red') },
        { value: 'black', label: t.side('black') },
        { value: 'watch', label: t.spectator, disabled: !room.rules.allowSpectators },
      ]} />
  );
}

function notes(person: PersonView, t: Text) {
  return [person.isHost && t.host, !person.connected && t.disconnected].filter(Boolean).join(t.comma);
}

/** Everyone in the room before the game starts. The host can move people. */
export function Seats({ room }: { room: LiveRoom }) {
  const t = useText();
  const you = (p: PersonView) => p.name + (p.key === room.yourKey ? t.you : '');
  return (
    <>
      <div className="versus">
        {(['red', 'black'] as const).map(side => {
          const person = room.players.find(p => p.side === side);
          return (
            <div key={side} className={person ? 'seat' : 'seat empty'}>
              <img key={person?.key ?? 'none'} src={faceOf(room.game, side)} alt="" />
              <b>{person ? you(person) : t.emptySeat}</b>
              <span>{[t.side(side), person && notes(person, t)].filter(Boolean).join(t.comma)}</span>
              {person && <MoveMenu room={room} person={person} />}
              {person && <RemoveButton person={person} host={room.youAreHost} event="room:remove" anytime={person.key !== room.yourKey} />}
            </div>
          );
        })}
      </div>
      {room.spectators.length > 0 && (
        <div className="audience"><h3>{t.watchTitle}</h3>
          <ul>{room.spectators.map(p => <li key={p.key}><div><b>{you(p)}</b>{notes(p, t) && <span>{notes(p, t)}</span>}</div><RemoveButton person={p} host={room.youAreHost} event="room:remove" anytime={p.key !== room.yourKey} /><MoveMenu room={room} person={p} /></li>)}</ul>
        </div>
      )}
    </>
  );
}
