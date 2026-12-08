import { useEffect, useState } from 'react';
import type { GemsView, Message, TablePerson } from '@xiangqi/shared';
import { text } from '../lib/i18n.ts';
import { socket } from '../lib/socket.ts';
import type { Toast } from './useRoom.ts';
import { identity } from './usePlayer.ts';

let toastId = 0;

const everyone = (v: GemsView): TablePerson[] => [...v.seats.filter(s => s !== null), ...v.watchers];

/** What changed between two views that is worth a line: people arriving and leaving, and what others did on their turn. */
function describe(before: GemsView, after: GemsView): string[] {
  const t = text();
  const was = new Map(everyone(before).map(p => [p.key, p]));
  const now = new Map(everyone(after).map(p => [p.key, p]));
  const lines: string[] = [];
  for (const [key, p] of now) if (!was.has(key) && key !== after.yourKey) lines.push(t.joined(p.name));
  for (const [key, p] of was) if (!now.has(key)) lines.push(t.left(p.name));
  const last = after.play?.last;
  if (last && last.turn !== before.play?.last?.turn && before.play) {
    const who = after.play!.players.find(p => p.seat === last.seat);
    if (who && who.key !== after.yourKey) {
      const line = { take: t.gems.took, buy: t.gems.bought, reserve: t.gems.reservedLine, pass: t.gems.passed }[last.kind];
      lines.push(line(who.name));
    }
    if (who && last.patron) lines.push(who.key === after.yourKey ? t.gems.visitedYou : t.gems.visited(who.name));
  }
  return lines;
}

/** A gems table as the server last described it. */
export function useGems(code: string) {
  const [table, setTable] = useState<GemsView | null>(null);
  const [fatal, setFatal] = useState<Message | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [online, setOnline] = useState(true);

  useEffect(() => {
    let last: GemsView | null = null;
    const notify = (line: string) => {
      const id = ++toastId;
      setToasts(all => [...all.slice(-3), { id, text: line }]);
      setTimeout(() => setToasts(all => all.filter(t => t.id !== id)), 3600);
    };
    const join = () => {
      setOnline(true);
      socket.emit('gems:join', { ...identity(), code }, reply => { if (!reply.ok) setFatal(reply.error); });
    };
    const onState = (view: GemsView) => {
      if (last) describe(last, view).forEach(notify);
      last = view;
      setTable(view);
    };
    const onError = (message: Message) => notify(text().server(message));
    const onRemoved = (message: Message) => {
      socket.disconnect(); // or an automatic reconnect would rejoin, taking the seat back from a newer tab
      setFatal(message);
    };
    const onDrop = () => { last = null; setOnline(false); };

    socket.on('connect', join);
    socket.on('gems:state', onState);
    socket.on('room:error', onError);
    socket.on('room:removed', onRemoved);
    socket.on('disconnect', onDrop);
    socket.on('connect_error', onDrop);
    if (socket.connected) join(); else socket.connect();
    return () => {
      socket.off('connect', join);
      socket.off('gems:state', onState);
      socket.off('room:error', onError);
      socket.off('room:removed', onRemoved);
      socket.off('disconnect', onDrop);
      socket.off('connect_error', onDrop);
      socket.disconnect(); // the server holds the seat for a while
    };
  }, [code]);

  return { table, fatal, toasts, online };
}
