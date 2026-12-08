import { useEffect, useState } from 'react';
import type { Message, RoomView } from '@xiangqi/shared';
import { describeChanges } from '../lib/events.ts';
import { text } from '../lib/i18n.ts';
import { socket } from '../lib/socket.ts';
import { identity } from './usePlayer.ts';

/** A room as the server last described it, for either game. */
export type LiveRoom<V extends RoomView = RoomView> = V & {
  /** This turn's end on the local performance clock, so device clocks never matter. */
  deadline: number | null;
};
export interface Toast { id: number; text: string }

let toastId = 0;

export function useRoom(code: string) {
  const [room, setRoom] = useState<LiveRoom | null>(null);
  const [fatal, setFatal] = useState<Message | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [online, setOnline] = useState(true);

  useEffect(() => {
    let last: RoomView | null = null;
    const notify = (text: string) => {
      const id = ++toastId;
      setToasts(all => [...all.slice(-2), { id, text }]);
      setTimeout(() => setToasts(all => all.filter(t => t.id !== id)), 3600);
    };
    const join = () => {
      setOnline(true);
      socket.emit('room:join', { ...identity(), code }, reply => { if (!reply.ok) setFatal(reply.error); });
    };
    const onState = (view: RoomView) => {
      if (last) describeChanges(last, view).forEach(notify);
      last = view;
      setRoom({ ...view, deadline: view.turnMsLeft === null ? null : performance.now() + view.turnMsLeft });
    };
    const onError = (message: Message) => notify(text(last?.game).server(message));
    const onRemoved = (message: Message) => {
      socket.disconnect(); // or an automatic reconnect would rejoin, taking the seat back from a newer tab
      setFatal(message);
    };
    const onDrop = () => { last = null; setOnline(false); };

    socket.on('connect', join);
    socket.on('room:state', onState);
    socket.on('room:error', onError);
    socket.on('room:removed', onRemoved);
    socket.on('disconnect', onDrop);
    socket.on('connect_error', onDrop);
    if (socket.connected) join(); else socket.connect();
    return () => {
      socket.off('connect', join);
      socket.off('room:state', onState);
      socket.off('room:error', onError);
      socket.off('room:removed', onRemoved);
      socket.off('disconnect', onDrop);
      socket.off('connect_error', onDrop);
      socket.disconnect(); // the server holds the seat for a while
    };
  }, [code]);

  return { room, fatal, toasts, online };
}
