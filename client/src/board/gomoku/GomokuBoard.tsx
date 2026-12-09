import { useState, type KeyboardEvent, type PointerEvent } from 'react';
import { GOMOKU_SIZE, GOMOKU_STARS, fiveThrough, type GomokuView, type Move, type Side } from '@xiangqi/shared';
import { useText } from '../../lib/i18n.ts';

const N = GOMOKU_SIZE;
/** Board units: the margin round the lines, the space between them, and a stone's radius. */
const M = 24, S = 40, R = 18.4;
const SIZE = M * 2 + S * (N - 1);
const xy = (point: number) => [M + (point % N) * S, M + Math.floor(point / N) * S] as const;
/** The first seat plays Black. */
const STONE: Record<Side, 'black' | 'white'> = { red: 'black', black: 'white' };

/**
 * A 15 by 15 五子棋 board. With a mouse a faint stone follows the pointer and a click places it; on a touch screen the
 * first tap shows where the stone would go and a second tap on the same point places it; the arrow keys move a
 * cursor and Enter places. The last stone carries a dot, and a winning five gets a line through it.
 */
export function GomokuBoard({ room, onMove }: { room: GomokuView; onMove: (move: Move) => void }) {
  const t = useText();
  const { board, you } = room;
  const myTurn = room.phase === 'playing' && room.turn === you; // never true when watching
  const [hover, setHover] = useState<number | null>(null);
  const [pending, setPending] = useState<number | null>(null);
  const [cursor, setCursor] = useState<number | null>(null);
  const last = room.lastMove?.to ?? null;
  const five = room.result?.reason === 'five' && last !== null ? fiveThrough(board, last) : null;
  const open = (p: number | null): p is number => myTurn && p !== null && board[p] === null;
  const place = (p: number) => { onMove({ from: p, to: p }); setPending(null); setHover(null); };

  /** The point nearest the pointer, or null off the board. */
  const pointAt = (e: PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const c = Math.round(((e.clientX - box.left) / box.width * SIZE - M) / S);
    const r = Math.round(((e.clientY - box.top) / box.height * SIZE - M) / S);
    return c >= 0 && c < N && r >= 0 && r < N ? r * N + c : null;
  };
  const onUp = (e: PointerEvent<SVGSVGElement>) => {
    const p = pointAt(e);
    if (!open(p)) { setPending(null); return; }
    if (e.pointerType === 'mouse' || pending === p) place(p);
    else setPending(p);
  };
  const onKey = (e: KeyboardEvent<SVGSVGElement>) => {
    const at = cursor ?? Math.floor((N * N) / 2);
    const step: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
    const move = step[e.key];
    if (move) {
      e.preventDefault();
      const r = Math.min(N - 1, Math.max(0, Math.floor(at / N) + move[0])), c = Math.min(N - 1, Math.max(0, (at % N) + move[1]));
      setCursor(r * N + c);
    } else if ((e.key === 'Enter' || e.key === ' ') && open(at)) {
      e.preventDefault();
      setCursor(at);
      place(at);
    }
  };

  const ghost = myTurn && you ? (open(pending) ? pending : open(hover) ? hover : open(cursor) ? cursor : null) : null;
  const cursorLabel = cursor === null ? '' : `${t.gomokuPoint(cursor)}${board[cursor] ? `, ${t.side(board[cursor]!)}` : ''}`;
  const line = (i: number, horizontal: boolean) => {
    const edge = i === 0 || i === N - 1;
    const at = M + i * S;
    return horizontal
      ? <line key={`h${i}`} x1={M} y1={at} x2={SIZE - M} y2={at} strokeWidth={edge ? 2.2 : 1.2} />
      : <line key={`v${i}`} x1={at} y1={M} x2={at} y2={SIZE - M} strokeWidth={edge ? 2.2 : 1.2} />;
  };

  return (
    <div className="framed bare">
      <div className={`board gomoku${myTurn ? ' live' : ''}`}>
        <svg viewBox={`0 0 ${SIZE} ${SIZE}`} role="application" tabIndex={0} aria-label={`${t.board}${cursorLabel ? `. ${cursorLabel}` : ''}`}
          onPointerMove={e => e.pointerType === 'mouse' && setHover(pointAt(e))} onPointerLeave={() => setHover(null)}
          onPointerUp={onUp} onKeyDown={onKey} onBlur={() => setCursor(null)}>
          <defs>
            <radialGradient id="gk-black" cx="35%" cy="30%" r="70%"><stop offset="0" stopColor="#5a5a5a" /><stop offset=".45" stopColor="#1c1c1c" /><stop offset="1" stopColor="#050505" /></radialGradient>
            <radialGradient id="gk-white" cx="35%" cy="30%" r="75%"><stop offset="0" stopColor="#ffffff" /><stop offset=".6" stopColor="#ecebe6" /><stop offset="1" stopColor="#bdbab0" /></radialGradient>
          </defs>
          <rect width={SIZE} height={SIZE} fill="#dcb56f" />
          <g stroke="#5b3f1a" opacity=".85">{Array.from({ length: N }, (_, i) => [line(i, true), line(i, false)])}</g>
          <g fill="#5b3f1a">{GOMOKU_STARS.map(p => <circle key={p} cx={xy(p)[0]} cy={xy(p)[1]} r={4.6} />)}</g>
          {board.map((side, p) => {
            if (!side) return null;
            const [x, y] = xy(p);
            return (
              <g key={p} className={p === last ? 'stone drop' : 'stone'} transform={`translate(${x} ${y})`}>
                <circle cx={1.6} cy={2.2} r={R} fill="#000" opacity=".25" />
                <circle r={R} fill={`url(#gk-${STONE[side]})`} />
              </g>
            );
          })}
          {ghost !== null && you && (
            <g transform={`translate(${xy(ghost)[0]} ${xy(ghost)[1]})`} pointerEvents="none">
              <circle r={R} fill={`url(#gk-${STONE[you]})`} opacity={ghost === pending ? 0.75 : 0.45} />
              {ghost === pending && <circle r={R + 4} fill="none" stroke="#d23a3a" strokeWidth={2.4} />}
            </g>
          )}
          {cursor !== null && <rect x={xy(cursor)[0] - S / 2} y={xy(cursor)[1] - S / 2} width={S} height={S} rx={6} fill="none" stroke="#d23a3a" strokeWidth={2} strokeDasharray="5 4" pointerEvents="none" />}
          {five && (
            <line className="fiveline" x1={xy(five[0]!)[0]} y1={xy(five[0]!)[1]} x2={xy(five.at(-1)!)[0]} y2={xy(five.at(-1)!)[1]}
              stroke="#d23a3a" strokeWidth={5} strokeLinecap="round" opacity=".9" pointerEvents="none" />
          )}
          {last !== null && board[last] && <circle className="lastdot" cx={xy(last)[0]} cy={xy(last)[1]} r={5.4} fill="#d23a3a" pointerEvents="none" />}
        </svg>
      </div>
    </div>
  );
}
