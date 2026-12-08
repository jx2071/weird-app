import { useState } from 'react';
import { chessMoves, findKing, isPromotion, PROMOTIONS, type ChessPosition, type ChessView, type Move } from '@xiangqi/shared';
import { chessArt } from '../../lib/art.ts';
import { useText } from '../../lib/i18n.ts';
import { ChessBoard2D } from './ChessBoard2D.tsx';

/** Handles selecting, moving and choosing a promotion, then hands drawing to the board. */
export function ChessBoardView({ room, onMove }: { room: ChessView; onMove: (move: Move) => void }) {
  const t = useText();
  const { board, you, turn } = room;
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [promoting, setPromoting] = useState<Move | null>(null);
  const pos: ChessPosition = { board, turn, castling: room.castling, ep: room.ep, halfmove: 0 };
  const myTurn = room.phase === 'playing' && turn === you; // never true when watching
  const at = myTurn && pickedId ? board.findIndex(p => p?.id === pickedId) : -1;
  const selected = at >= 0 ? at : null;
  const targets = selected === null ? [] : chessMoves(pos, selected);
  const active = new Set(targets);
  if (myTurn) board.forEach((p, i) => { if (p?.side === you) active.add(i); });
  const choosing = myTurn && promoting && board[promoting.from]?.side === you ? promoting : null;

  const onTap = (square: number) => {
    setPromoting(null);
    if (selected !== null && targets.includes(square)) {
      if (isPromotion(board, selected, square)) { setPromoting({ from: selected, to: square }); return; }
      onMove({ from: selected, to: square });
      setPickedId(null);
    } else {
      const piece = board[square];
      setPickedId(myTurn && piece?.side === you && square !== selected ? piece.id : null);
    }
  };

  return (
    <ChessBoard2D board={board} viewAs={you ?? 'red'} selected={selected} targets={choosing ? [] : targets} lastMove={room.lastMove}
      checkAt={room.inCheck ? findKing(board, turn) : null} active={choosing ? new Set() : active} onTap={onTap}>
      {choosing && you && (
        <div className="promote" role="dialog" aria-label={t.promoteTitle}>
          <p>{t.promoteTitle}</p>
          <div>
            {PROMOTIONS.map(type => (
              <button key={type} type="button" autoFocus={type === 'queen'} aria-label={t.promoteTo(type)}
                onClick={() => { onMove({ ...choosing, promote: type }); setPromoting(null); setPickedId(null); }}>
                <img src={chessArt(you, type)} alt="" />
              </button>
            ))}
          </div>
          <button type="button" className="cancel" onClick={() => setPromoting(null)}>{t.cancel}</button>
        </div>
      )}
    </ChessBoard2D>
  );
}
