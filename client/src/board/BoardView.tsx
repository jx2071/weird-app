import { useState } from 'react';
import { findGeneral, legalMoves, type Move, type XiangqiView } from '@xiangqi/shared';
import { Board2D } from './Board2D.tsx';

interface Props { room: XiangqiView; hints: boolean; onMove: (move: Move) => void }

/** Handles selecting and moving, then hands drawing to a renderer. */
export function BoardView({ room, hints, onMove }: Props) {
  const { board, you, turn } = room;
  const [pickedId, setPickedId] = useState<string | null>(null);
  const myTurn = room.phase === 'playing' && turn === you; // never true when watching
  const at = myTurn && pickedId ? board.findIndex(p => p?.id === pickedId) : -1;
  const selected = at >= 0 ? at : null;
  const targets = selected === null ? [] : legalMoves(board, selected);
  const active = new Set(targets);
  if (myTurn) board.forEach((p, i) => { if (p?.side === you) active.add(i); });

  const onTap = (point: number) => {
    if (selected !== null && targets.includes(point)) {
      onMove({ from: selected, to: point });
      setPickedId(null);
    } else {
      const piece = board[point];
      setPickedId(myTurn && piece?.side === you && point !== selected ? piece.id : null);
    }
  };

  const boardProps = {
    board, viewAs: you ?? 'red', selected, targets, lastMove: room.lastMove,
    checkAt: room.inCheck ? findGeneral(board, turn) : null, active, hints, onTap,
  } as const;
  return <Board2D {...boardProps} />;
}
