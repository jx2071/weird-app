import type { PersonView, RoomView } from '@xiangqi/shared';
import { text } from './i18n.ts';

const people = (r: RoomView): PersonView[] => [...r.players, ...r.spectators];

/** Short messages for what changed between two room updates. */
export function describeChanges(prev: RoomView, next: RoomView): string[] {
  const t = text(next.game);
  const out: string[] = [];
  const old = new Map(people(prev).map(p => [p.key, p]));
  for (const p of people(next)) {
    const was = old.get(p.key);
    old.delete(p.key);
    if (p.key === next.yourKey) {
      if (was && was.side !== p.side && prev.phase === 'waiting') out.push(p.side ? t.nowSide(p.side) : t.nowWatching);
      if (was && !was.isHost && p.isHost) out.push(t.nowHost);
    } else if (!was) out.push(t.joined(p.name));
    else if (was.connected && !p.connected) out.push(t.dropped(p.name));
    else if (!was.connected && p.connected) out.push(t.back(p.name));
  }
  for (const p of old.values()) out.push(t.left(p.name));
  if (prev.undoRequestedBy && !next.undoRequestedBy && next.phase === 'playing') {
    if (next.moveCount < prev.moveCount) out.push(t.undoAllowed);
    else if (next.moveCount === prev.moveCount) out.push(t.undoDeclined);
  }
  return out;
}
