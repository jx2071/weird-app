import { useState } from 'react';
import { GlassButton } from '@/components/liquid-glass/glass-button';
import type { LiveRoom } from '../hooks/useRoom.ts';
import { useText } from '../lib/i18n.ts';
import { ending, headline } from './GamePanel.tsx';

/** Big moments shown over the board. 將軍, 勝, 負 and 和 stay in Chinese in both languages. */
export function BoardAlerts({ room }: { room: LiveRoom }) {
  const t = useText();
  const [closed, setClosed] = useState(false);
  if (room.result) {
    if (closed) return null;
    const { winner } = room.result;
    const won = !room.you || winner === room.you;
    return (
      <div className="result">
        <span className="seal" aria-hidden="true">{winner === null ? '和' : won ? '勝' : '負'}</span>
        <h2>{headline(room, t)}</h2>
        <p>{ending(room, t)}</p>
        <GlassButton material="clear" onClick={() => setClosed(true)}>{t.viewBoard}</GlassButton>
      </div>
    );
  }
  if (!room.inCheck) return null;
  return <div key={room.moveCount} className="checkbanner" role="alert"><b aria-hidden="true">將軍</b><span className="sr">{t.check}</span></div>;
}
