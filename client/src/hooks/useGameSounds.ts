import { useEffect, useRef } from 'react';
import type { RoomView } from '@xiangqi/shared';
import { play } from '../lib/sound.ts';

const count = (room: RoomView) => (room.board as readonly unknown[]).filter(Boolean).length;

/** A knock for each move, a sharper one for a capture, and a gong for check. Undo is silent. */
export function useGameSounds(room: RoomView | null, on: boolean) {
  const before = useRef<{ moves: number; pieces: number } | null>(null);
  useEffect(() => {
    if (!room) return;
    const old = before.current;
    const now = { moves: room.moveCount, pieces: count(room) };
    before.current = now;
    if (!on || !old || room.phase !== 'playing' && room.phase !== 'finished' || now.moves !== old.moves + 1) return;
    play(now.pieces < old.pieces ? 'capture' : 'move');
    if (room.inCheck) play('check');
  }, [room, on]);
}
