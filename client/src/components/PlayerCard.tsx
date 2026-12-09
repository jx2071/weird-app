import { chessStart, other, startingBoard, type RoomView, type Side } from '@xiangqi/shared';
import type { LiveRoom } from '../hooks/useRoom.ts';
import { chessArt, faceOf } from '../lib/art.ts';
import { useText } from '../lib/i18n.ts';
import { RemoveButton } from './RemoveButton.tsx';
import { TurnClock } from './TurnClock.tsx';

const XIANGQI = startingBoard().filter(p => p !== null);
const CHESS = chessStart().board.filter(p => p !== null);
const VALUE = { queen: 0, rook: 1, bishop: 2, knight: 3, pawn: 4, king: 5 };

/** Pictures of the pieces `side` has taken, biggest first in chess. */
function capturedBy(room: RoomView, side: Side): { id: string; src: string }[] {
  // Nothing is taken in 五子棋.
  if (room.game === 'gomoku') return [];
  if (room.game === 'chess') {
    return CHESS.filter(p => p.side === other(side) && !room.board.some(b => b?.id === p.id))
      .sort((a, b) => VALUE[a.type] - VALUE[b.type]).map(p => ({ id: p.id, src: chessArt(p.side, p.type) }));
  }
  return XIANGQI.filter(p => p.side === other(side) && !room.board.some(b => b?.id === p.id))
    .map(p => ({ id: p.id, src: `/art/pieces/${p.side}-${p.type}.svg` }));
}

/** A player, with the pieces they have taken. A vermilion seal marks whose move it is: 走, or 將軍 when in check. */
export function PlayerCard({ room, side, place }: { room: LiveRoom; side: Side; place: 'rival' | 'me' }) {
  const t = useText();
  const player = room.players.find(p => p.side === side);
  const turn = room.phase === 'playing' && room.turn === side;
  const captured = capturedBy(room, side);
  return (
    <section className={`player ${place}${turn ? ' turn' : ''}`} aria-label={t.side(side)}>
      <img className="face" src={faceOf(room.game, side)} alt="" />
      <div className="who">
        <b>{player ? player.name : t.emptySeat}{side === room.you && t.you}</b>
        <span>{t.side(side)}{player && !player.connected && t.comma + t.disconnected}</span>
        {player && <RemoveButton person={player} host={room.youAreHost} event="room:remove" />}
      </div>
      <div className="marks">
        {turn && room.deadline !== null && <TurnClock deadline={room.deadline} total={room.rules.secondsPerTurn} />}
        {turn && (room.inCheck
          ? <strong key="check" className="seal-mark" aria-label={t.check}>將軍</strong>
          : <span key="move" className="seal-mark" role="img" aria-label={t.toMove}>走</span>)}
      </div>
      {captured.length > 0 && (
        <div className="captured" role="img" aria-label={t.captured(captured.length)}>
          {captured.map(p => <img key={p.id} src={p.src} alt="" />)}
        </div>
      )}
    </section>
  );
}
