import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { chessCol, chessRow, type ChessBoard, type ChessPiece, type Move, type Side } from '@xiangqi/shared';
import { chessArt } from '../../lib/art.ts';
import { useText } from '../../lib/i18n.ts';

const LIGHT = '#e3e8e1', DARK = '#87a497', GOLD = '#f2b632', RED = '#d1342b', INK = 'rgb(11 13 20 / .28)';
const FILES = 'abcdefgh';
export const squareName = (i: number) => `${FILES[chessCol(i)]}${8 - chessRow(i)}`;

export interface ChessBoardProps {
  board: ChessBoard;
  /** The side shown at the bottom. The red seat plays White. */
  viewAs: Side;
  selected: number | null;
  targets: readonly number[];
  lastMove: Move | null;
  /** The king in check, if any. */
  checkAt: number | null;
  /** Squares that respond to a tap right now. */
  active: ReadonlySet<number>;
  onTap: (square: number) => void;
  /** Drawn over the board, such as the promotion choice. */
  children?: ReactNode;
}

type Placed = ChessPiece & { at: number };
const placed = (board: ChessBoard): Placed[] => board.flatMap((p, at) => (p ? [{ ...p, at }] : []));

export function ChessBoard2D({ board, viewAs, selected, targets, lastMove, checkAt, active, onTap, children }: ChessBoardProps) {
  const t = useText();
  const layer = useRef<HTMLDivElement>(null);
  const before = useRef<Placed[]>([]);
  const [taken, setTaken] = useState<Placed[]>([]);

  // Column and row on screen, flipped when Black sits at the bottom.
  const cr = (i: number): [number, number] => (viewAs === 'red' ? [chessCol(i), chessRow(i)] : [7 - chessCol(i), 7 - chessRow(i)]);
  const cell = (i: number, key: string, node: ReactNode) => {
    const [c, r] = cr(i);
    return <g key={key} transform={`translate(${c * 100 + 50} ${r * 100 + 50})`}>{node}</g>;
  };
  // A piece is one square wide, so its own size moves it one square.
  const spot = (i: number, lift = 0): CSSProperties => {
    const [c, r] = cr(i);
    return { transform: `translate(${c * 100}%, ${r * 100 - lift}%)` };
  };
  // Stable order keeps each piece's element in place, so moves animate. Castling moves the rook too.
  const pieces = placed(board).sort((a, b) => a.id.localeCompare(b.id));
  const layout = pieces.map(p => `${p.id}@${p.at}`).join();

  useEffect(() => {
    const old = before.current;
    before.current = pieces;
    if (old.length === 0) return;
    const gone = old.filter(o => !pieces.some(p => p.id === o.id));
    setTaken(gone.length === 1 ? gone : []);
  }, [layout]);

  return (
    <div className="framed">
      <div className="board chess" role="group" aria-label={t.board}>
        <svg viewBox="0 0 800 800" aria-hidden="true">
          {Array.from({ length: 64 }, (_, i) => {
            const [c, r] = cr(i);
            return <rect key={i} x={c * 100} y={r * 100} width="100" height="100" fill={(chessCol(i) + chessRow(i)) % 2 ? DARK : LIGHT} />;
          })}
          {lastMove && [lastMove.from, lastMove.to].map(i => cell(i, `last${i}${layout}`, <rect className="fade" x="-50" y="-50" width="100" height="100" fill={GOLD} opacity=".32" />))}
          {selected !== null && cell(selected, `s${selected}`, <rect className="pop" x="-50" y="-50" width="100" height="100" fill={GOLD} opacity=".62" />)}
          {checkAt !== null && cell(checkAt, 'check', <circle className="alarm" r="48" fill={RED} />)}
        </svg>
        <div className="pieces" ref={layer} aria-hidden="true">
          {taken.map(p => (
            <div key={`x${p.id}`} className="piece taken" style={spot(p.at)} onAnimationEnd={() => setTaken([])}>
              <img src={chessArt(p.side, p.type)} alt="" />
            </div>
          ))}
          {pieces.map((p, i) => (
            <div key={p.id} data-id={p.id} className={`piece${p.at === lastMove?.to || p.at === selected ? ' top' : ''}`} style={spot(p.at, p.at === selected ? 6 : 0)}>
              <img src={chessArt(p.side, p.type)} alt="" style={{ animationDelay: `${i * 10}ms` }} />
            </div>
          ))}
        </div>
        <svg viewBox="0 0 800 800">
          {targets.map(i => cell(i, `t${selected}-${i}`, board[i]
            ? <circle className="pop" r="44" fill="none" stroke={INK} strokeWidth="8" />
            : <circle className="pop" r="15" fill={INK} />))}
          {board.map((p, i) => {
            const [c, r] = cr(i);
            const on = active.has(i);
            const what = p ? t.chessPiece(p.side, p.type) : t.emptySquare;
            const label = t.point(what, squareName(i)) + (targets.includes(i) ? (p ? t.capture : t.moveHere) : '');
            return (
              <rect key={i} className={on ? 'point on' : 'point'} x={c * 100} y={r * 100} width="100" height="100"
                role={on ? 'button' : p ? 'img' : undefined} aria-label={on || p ? label : undefined}
                aria-pressed={on && p?.side === viewAs ? i === selected : undefined} tabIndex={on ? 0 : undefined}
                onClick={() => onTap(i)}
                onKeyDown={e => { if (on && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onTap(i); } }} />
            );
          })}
        </svg>
        {children}
      </div>
      {/* Coordinates sit outside the board, in their own row and column. */}
      <div className="ranks" aria-hidden="true">
        {Array.from({ length: 8 }, (_, r) => <span key={r} style={{ top: `${(r + 0.5) * 12.5}%` }}>{viewAs === 'red' ? 8 - r : r + 1}</span>)}
      </div>
      <div className="files" aria-hidden="true">
        {FILES.split('').map((f, c) => <span key={f} style={{ left: `${((viewAs === 'red' ? c : 7 - c) + 0.5) * 12.5}%` }}>{f}</span>)}
      </div>
    </div>
  );
}
