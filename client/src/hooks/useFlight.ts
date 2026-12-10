import { useEffect, useState } from 'react';
import type { FlightView, Message, TablePerson } from '@xiangqi/shared';
import { text } from '../lib/i18n.ts';
import { socket } from '../lib/socket.ts';
import type { Toast } from './useRoom.ts';
import { identity } from './usePlayer.ts';

let toastId = 0;

const everyone = (v: FlightView): TablePerson[] => [...v.seats.filter(s => s !== null), ...v.watchers];

/** What changed between two views that is worth a line: people arriving and leaving, and others' planes knocking planes out. */
function describe(before: FlightView, after: FlightView): string[] {
  const t = text();
  const was = new Map(everyone(before).map(p => [p.key, p]));
  const now = new Map(everyone(after).map(p => [p.key, p]));
  const lines: string[] = [];
  for (const [key, p] of now) if (!was.has(key) && key !== after.yourKey) lines.push(t.joined(p.name));
  for (const [key, p] of was) if (!now.has(key)) lines.push(t.left(p.name));
  const play = after.play;
  if (play && before.play) {
    const name = (colour: number) => play.players.find(p => p.colour === colour)?.name ?? t.fly.colours[colour]!;
    for (const r of play.log.slice(before.play.log.length)) {
      const hit = r.captured.filter(c => c.colour !== r.colour);
      if (hit.length) {
        const others = [...new Set(hit.map(c => name(c.colour)))].join(t.comma);
        lines.push(t.fly.knocked(name(r.colour), others));
      }
    }
  }
  return lines;
}

/** A 飛行棋 table as the server last described it. */
export function useFlight(code: string) {
  const [table, setTable] = useState<FlightView | null>(null);
  const [fatal, setFatal] = useState<Message | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [online, setOnline] = useState(true);

  useEffect(() => {
    let last: FlightView | null = null;
    const notify = (line: string) => {
      const id = ++toastId;
      setToasts(all => [...all.slice(-3), { id, text: line }]);
      setTimeout(() => setToasts(all => all.filter(t => t.id !== id)), 3600);
    };
    const join = () => {
      setOnline(true);
      socket.emit('fly:join', { ...identity(), code }, reply => { if (!reply.ok) setFatal(reply.error); });
    };
    const onState = (view: FlightView) => {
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
    socket.on('fly:state', onState);
    socket.on('room:error', onError);
    socket.on('room:removed', onRemoved);
    socket.on('disconnect', onDrop);
    socket.on('connect_error', onDrop);
    if (socket.connected) join(); else socket.connect();
    return () => {
      socket.off('connect', join);
      socket.off('fly:state', onState);
      socket.off('room:error', onError);
      socket.off('room:removed', onRemoved);
      socket.off('disconnect', onDrop);
      socket.off('connect_error', onDrop);
      socket.disconnect(); // the server holds the seat for a while
    };
  }, [code]);

  return { table, fatal, toasts, online };
}
