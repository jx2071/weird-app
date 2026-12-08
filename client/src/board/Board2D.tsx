import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { colOf, rowOf, type Piece } from '@xiangqi/shared';
import { useText } from '../lib/i18n.ts';
import type { BoardProps } from './BoardProps.ts';
import { PieceHint } from './PieceHint.tsx';
import { FILES, square } from './coords.ts';

const COBALT = '#1c3f7c', GOLD = '#f2b632', RED = '#d1342b';
type Placed = Piece & { at: number };
const placed = (board: BoardProps['board']): Placed[] => board.flatMap((p, at) => (p ? [{ ...p, at }] : []));

export function Board2D({ board, viewAs, selected, targets, lastMove, checkAt, active, hints, onTap }: BoardProps) {
  const t = useText();
  const layer = useRef<HTMLDivElement>(null);
  const before = useRef<Placed[]>([]);
  const [taken, setTaken] = useState<Placed[]>([]);

  const xy = (i: number): [number, number] => viewAs === 'red'
    ? [100 + colOf(i) * 100, 100 + rowOf(i) * 100]
    : [900 - colOf(i) * 100, 1000 - rowOf(i) * 100];
  const mark = (i: number, key: string, node: ReactNode) => <g key={key} transform={`translate(${xy(i).join(' ')})`}>{node}</g>;
  // A piece is 100 board units wide, so board units equal percentages of its own size.
  const spot = (i: number, lift = 0): CSSProperties => {
    const [x, y] = xy(i);
    return { transform: `translate(${x - 50}%, ${y - 48 - lift}%)` };
  };
  // Stable order keeps each piece's element in place, so moves animate.
  const pieces = placed(board).sort((a, b) => a.id.localeCompare(b.id));
  const layout = pieces.map(p => `${p.id}@${p.at}`).join();

  // When the position changes: lift the piece that moved, and fade out a captured one.
  useEffect(() => {
    const old = before.current;
    before.current = pieces;
    if (old.length === 0) return;
    const gone = old.filter(o => !pieces.some(p => p.id === o.id));
    setTaken(gone.length === 1 ? gone : []);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    for (const p of pieces) {
      if (!old.some(o => o.id === p.id && o.at !== p.at)) continue;
      layer.current?.querySelector(`[data-id="${p.id}"] img`)?.animate(
        [{ scale: 1 }, { scale: 1.22, offset: 0.45 }, { scale: 0.95, offset: 0.85 }, { scale: 1 }], { duration: 380, easing: 'ease-out' });
    }
  }, [layout]);

  return (
    <div className="framed">
      <div className="board" role="group" aria-label={t.board}>
        <img className="surface" src="/art/board.svg" alt="" />
        <svg viewBox="0 0 1000 1100" aria-hidden="true">
          {lastMove && mark(lastMove.from, `from${layout}`, <circle className="fade" r="17" fill="none" stroke="#fff" strokeWidth="6" />)}
          {lastMove && mark(lastMove.to, `to${layout}`, <path className="fade" d="M-46-26V-46H-26M26-46H46V-26M46 26V46H26M-26 46H-46V26" fill="none" stroke="#fff" strokeWidth="6" />)}
          {checkAt !== null && mark(checkAt, 'check', <><circle className="alarm" r="50" fill={RED} /><circle r="52" fill="none" stroke={RED} strokeWidth="7" /></>)}
          {selected !== null && mark(selected, `s${selected}`, <circle className="pop" r="53" fill={GOLD} />)}
        </svg>
        <div className="pieces" ref={layer} aria-hidden="true">
          {taken.map(p => (
            <div key={`x${p.id}`} className="piece taken" style={spot(p.at)} onAnimationEnd={() => setTaken([])}>
              <img src={`/art/pieces/${p.side}-${p.type}.svg`} alt="" />
            </div>
          ))}
          {pieces.map((p, i) => (
            <div key={p.id} data-id={p.id} className={`piece ${p.side}${p.at === lastMove?.to || p.at === selected ? ' top' : ''}`} style={spot(p.at, p.at === selected ? 8 : 0)}>
              <img src={`/art/pieces/${p.side}-${p.type}.svg`} alt="" style={{ animationDelay: `${i * 14}ms` }} />
              {hints && <PieceHint type={p.type} />}
            </div>
          ))}
        </div>
        <svg viewBox="0 0 1000 1100">
          {targets.map(i => mark(i, `t${selected}-${i}`, board[i]
            ? <circle className="pop" r="48" fill="none" stroke={GOLD} strokeWidth="8" strokeDasharray="50.3 25.1" strokeDashoffset="25" />
            : <circle className="pop" r="14" fill={COBALT} stroke="#fff" strokeWidth="4" />))}
          {board.map((p, i) => {
            const [x, y] = xy(i);
            const on = active.has(i);
            const what = p ? t.piece(p.side, p.type) : t.emptyPoint;
            const label = t.point(what, square(i)) + (targets.includes(i) ? (p ? t.capture : t.moveHere) : '');
            return (
              <rect key={i} className={on ? 'point on' : 'point'} x={x - 50} y={y - 50} width="100" height="100" rx="12"
                role={on ? 'button' : p ? 'img' : undefined} aria-label={on || p ? label : undefined}
                aria-pressed={on && p?.side === viewAs ? i === selected : undefined} tabIndex={on ? 0 : undefined}
                onClick={() => onTap(i)}
                onKeyDown={e => { if (on && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onTap(i); } }} />
            );
          })}
        </svg>
      </div>
      {/* Coordinates sit outside the board art, in their own row and column. */}
      <div className="ranks" aria-hidden="true">
        {Array.from({ length: 10 }, (_, r) => (
          <span key={r} style={{ top: `${(viewAs === 'red' ? 100 + r * 100 : 1000 - r * 100) / 11}%` }}>{10 - r}</span>
        ))}
      </div>
      <div className="files" aria-hidden="true">
        {FILES.split('').map((f, c) => (
          <span key={f} style={{ left: `${(viewAs === 'red' ? 100 + c * 100 : 900 - c * 100) / 10}%` }}>{f}</span>
        ))}
      </div>
    </div>
  );
}
