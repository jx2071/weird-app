import { useEffect, useState } from 'react';
import type { MahjongView, Message, TablePerson } from '@xiangqi/shared';
import { text } from '../lib/i18n.ts';
import { socket } from '../lib/socket.ts';
import type { Toast } from './useRoom.ts';
import { identity } from './usePlayer.ts';

let toastId = 0;

const everyone = (v: MahjongView): TablePerson[] => [...v.seats.filter(s => s !== null), ...v.watchers];

/** What changed between two views that is worth a line: people arriving and leaving, claims, kongs and a duel starting. */
function describe(before: MahjongView, after: MahjongView): string[] {
  const t = text();
  const was = new Map(everyone(before).map(p => [p.key, p]));
  const now = new Map(everyone(after).map(p => [p.key, p]));
  const lines: string[] = [];
  for (const [key, p] of now) if (!was.has(key) && key !== after.yourKey) lines.push(t.joined(p.name));
  for (const [key, p] of was) if (!now.has(key)) lines.push(t.left(p.name));
  const hand = after.play?.hand;
  const last = hand?.last;
  if (hand && last && before.play && last.n !== before.play.hand.last?.n) {
    const who = after.play!.players[last.seat];
    if (who && who.key !== after.yourKey) {
      if (last.kind === 'claim') lines.push({ pung: t.mj.pungs, chow: t.mj.chows, kong: t.mj.kongs }[last.claim!](who.name));
      if (last.kind === 'kong') lines.push(t.mj.kongs(who.name));
    }
  }
  if (hand?.duel && !before.play?.hand.duel) {
    const [a, b] = hand.duel.members.map(s => after.play!.players[s]!.name);
    lines.push(t.mj.duelStarts(a!, b!));
  }
  return lines;
}

/** A mahjong table as the server last described it. */
export function useMahjong(code: string) {
  const [table, setTable] = useState<MahjongView | null>(null);
  const [fatal, setFatal] = useState<Message | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [online, setOnline] = useState(true);

  useEffect(() => {
    let last: MahjongView | null = null;
    const notify = (line: string) => {
      const id = ++toastId;
      setToasts(all => [...all.slice(-3), { id, text: line }]);
      setTimeout(() => setToasts(all => all.filter(t => t.id !== id)), 3600);
    };
    const join = () => {
      setOnline(true);
      socket.emit('mj:join', { ...identity(), code }, reply => { if (!reply.ok) setFatal(reply.error); });
    };
    const onState = (view: MahjongView) => {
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
    socket.on('mj:state', onState);
    socket.on('room:error', onError);
    socket.on('room:removed', onRemoved);
    socket.on('disconnect', onDrop);
    socket.on('connect_error', onDrop);
    if (socket.connected) join(); else socket.connect();
    return () => {
      socket.off('connect', join);
      socket.off('mj:state', onState);
      socket.off('room:error', onError);
      socket.off('room:removed', onRemoved);
      socket.off('disconnect', onDrop);
      socket.off('connect_error', onDrop);
      socket.disconnect(); // the server holds the seat for a while
    };
  }, [code]);

  return { table, fatal, toasts, online };
}
