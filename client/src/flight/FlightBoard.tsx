import { useRef, type CSSProperties, type KeyboardEvent } from 'react';
import { HOME, squareColour, startOf } from '@xiangqi/shared';
import {
  ARRIVE, CELLS, FLIGHT_LINES, LOOP_SQUARES, angle, turnN, hangarOf, headingOf, homeSquares, towerWedge, CENTRE, TOWER_R, padOf, pointOf, type Pt,
} from './geometry.ts';
import { Jet, JetDefs } from './Jet.tsx';
import type { Blast } from './useFlightMotion.ts';

/** Board units per cell, and the rim round the edge. */
const S = 32, EDGE = 10;
const SIZE = CELLS * S;

/** Each colour: its paint, the dark outline of its planes, and the softer shade its hangar is tinted from. */
export const PAINT = [
  { fill: '#f5b81c', ink: '#4a3300', soft: '#e2b84f' },
  { fill: '#2b93ec', ink: '#082c52', soft: '#5aa4dc' },
  { fill: '#1fae63', ink: '#06381d', soft: '#5fae8a' },
  { fill: '#ec4a2c', ink: '#4f1006', soft: '#d4563f' },
] as const;
/** A night airfield: deep navy ground, a darker rim, the gaps between squares, and cream for markings. */
const BOARD = '#2f5394', RIM = '#223f75', GAP = '#2f5394', CREAM = '#f6efde';

/** `share` of colour `a` over colour `b`, both #rrggbb. */
const mix = (a: string, b: string, share: number) => '#' + [1, 3, 5].map(i => {
  const v = Math.round(parseInt(a.slice(i, i + 2), 16) * share + parseInt(b.slice(i, i + 2), 16) * (1 - share));
  return v.toString(16).padStart(2, '0');
}).join('');
const pts = (list: readonly Pt[]) => list.map(([x, y]) => `${(x * S).toFixed(1)},${(y * S).toFixed(1)}`).join(' ');

/** A plane seen from above, nose up, in a 32 unit box. */
export const PLANE_PATH = 'M16 2.5C17.6 2.5 18.2 4.5 18.2 7V11.5L29.5 18V20.6L18.2 17.6 18 24.4 22 27.4V29.4L16 28 10 29.4V27.4L14 24.4 13.8 17.6 2.5 20.6V18L13.8 11.5V7C13.8 4.5 14.4 2.5 16 2.5Z';

/** A game piece: a plane in its colour with a cream rim, so it shows on a square of the same colour. */
export function Plane({ colour, x, y, angle: a = 0, scale = 1 }: { colour: number; x: number; y: number; angle?: number; scale?: number }) {
  const p = PAINT[colour]!;
  return (
    <g transform={`translate(${x} ${y}) rotate(${a}) scale(${scale}) translate(-16 -16)`}>
      <path d={PLANE_PATH} fill="none" stroke={CREAM} strokeWidth={4.2} strokeLinejoin="round" />
      <path d={PLANE_PATH} fill={p.fill} stroke={p.ink} strokeWidth={1.3} strokeLinejoin="round" />
      <path d="M16 11.5V24" stroke={p.ink} strokeWidth={0.9} opacity={0.35} strokeLinecap="round" />
      <ellipse cx={16} cy={7.2} rx={1.2} ry={2.2} fill={CREAM} />
    </g>
  );
}

/** A four-point compass star, 32 units across, centred on 0. */
const COMPASS = 'M0-14L3.2-3.2 14 0 3.2 3.2 0 14-3.2 3.2-14 0-3.2-3.2Z';
/** A five-point star about 18 units across, centred on 0. */
const STAR = 'M0-9L2.6-3.2 8.8-2.8 4.1 1.3 5.5 7.4 0 4.1-5.5 7.4-4.1 1.3-8.8-2.8-2.6-3.2Z';

/** A flat plane printed on the board. */
function Mark({ at, a, size, fill, opacity = 1 }: { at: Pt; a: number; size: number; fill: string; opacity?: number }) {
  return (
    <path d={PLANE_PATH} fill={fill} opacity={opacity}
      transform={`translate(${at[0] * S} ${at[1] * S}) rotate(${a}) scale(${size * S / 32}) translate(-16 -16)`} />
  );
}

/** The light set into a loop square: a dark well with a small glint of the square's own colour. */
function Light({ at, colour }: { at: Pt; colour: string }) {
  return (
    <g>
      <circle cx={at[0] * S} cy={at[1] * S} r={S * 0.2} fill={mix(colour, '#000000', 0.72)} />
      <circle cx={at[0] * S} cy={at[1] * S} r={S * 0.085} fill={CREAM} />
    </g>
  );
}

export interface PlaneSpot { colour: number; pos: number; n: number }

export interface MovePreview {
  colour: number;
  plane: number;
  from: number;
  stops: { pos: number; how: string }[];
  /** Planes it would send back, by where they stand now. */
  captures: PlaneSpot[];
  /** The stack is three or more: the plane goes back with them. */
  lost: boolean;
}

export interface BoardPlay {
  /** Planes that can be picked to move, by `${colour}-${n}`. */
  pickable?: Set<string>;
  onPick?: (n: number) => void;
  /** Describes a plane for screen readers. */
  describe?: (p: PlaneSpot) => string;
  /** The plane moving right now: the kind of stop, where it set off from, how long the stop takes, and a count per stop. */
  moving?: { colour: number; plane: number; how: string; from: number; ms: number; seq: number } | null;
  /** Where the picked plane would go with the roll: a path, a destination, and what it would capture. */
  preview?: MovePreview | null;
  /** Makes the previewed move. */
  onConfirm?: () => void;
  /** Names the destination for screen readers. */
  confirmLabel?: string;
  /** Planes being knocked out right now, for the strike or the explosion. */
  blast?: Blast | null;
  /** Fuel cans by colour, shown beside the hangar of each colour with no plane out; null hides them. */
  fuel?: (number | null)[];
  fuelLabel?: (n: number) => string;
  /** The die in the tower at the centre: its face, a number that changes with every roll, and a tap to roll. */
  die?: DieProps | null;
  /** The colour whose turn it is: its hangar is outlined. */
  turn?: number | null;
}

/**
 * The 飛行棋 board as a night airfield: a navy chart with a faint grid, hangar bays in the corners, the coloured loop
 * round the cross with an inset light on every square, each home column a runway with a cream centre line into the
 * tower at the middle, and a dashed flight path across each arm between the inner corners.
 */
export function FlightBoard({ planes, label, pickable, onPick, describe, moving, turn = null, preview, onConfirm, confirmLabel, die, fuel, fuelLabel, blast }: { planes: PlaneSpot[]; label?: string } & BoardPlay) {
  // Planes sharing a square stand side by side, a little smaller.
  const groups = new Map<string, PlaneSpot[]>();
  for (const p of planes) {
    const key = pointOf(p.colour, p.pos, p.n).join();
    groups.set(key, [...(groups.get(key) ?? []), p]);
  }
  // Turns take the short way round: each plane remembers its last heading and the new one is moved within 180° of it.
  const headings = useRef(new Map<string, number>());
  const nearest = (id: string, a: number) => {
    const was = headings.current.get(id);
    const next = was === undefined ? a : was + ((((a - was) % 360) + 540) % 360) - 180;
    headings.current.set(id, next);
    return next;
  };
  return (
    <svg className="flightboard" viewBox={`${-EDGE} ${-EDGE} ${SIZE + EDGE * 2} ${SIZE + EDGE * 2}`} role="img" aria-label={label}>
      <defs>
        {PAINT.map((p, c) => (
          <pattern key={c} id={`fl-runway-${c}`} width={8} height={8} patternUnits="userSpaceOnUse" patternTransform={`rotate(${45 + 90 * c})`}>
            <rect width={8} height={8} fill={mix(p.fill, CREAM, 0.35)} />
            <rect width={3} height={8} fill={mix(p.fill, CREAM, 0.7)} />
          </pattern>
        ))}
        <JetDefs colours={PAINT} />
        <pattern id="fl-grid" width={S / 2} height={S / 2} patternUnits="userSpaceOnUse">
          <path d={`M${S / 2} 0V${S / 2}H0`} fill="none" stroke={CREAM} strokeOpacity={0.08} strokeWidth={1} />
        </pattern>
      </defs>
      <rect x={-EDGE} y={-EDGE} width={SIZE + EDGE * 2} height={SIZE + EDGE * 2} rx={18} fill={RIM} />
      <rect x={-EDGE / 2} y={-EDGE / 2} width={SIZE + EDGE} height={SIZE + EDGE} rx={14} fill={BOARD} />
      <rect x={-EDGE / 2} y={-EDGE / 2} width={SIZE + EDGE} height={SIZE + EDGE} rx={14} fill="url(#fl-grid)" />

      {[0, 1, 2, 3].map(c => {
        const h = hangarOf(c), p = PAINT[c]!, pad = padOf(c);
        const heading = angle(pad.centre, LOOP_SQUARES[startOf(c)]!.centre);
        return (
          <g key={c}>
            <polygon points={pts(h.shape)} fill={mix(p.soft, CREAM, 0.62)} stroke={GAP} strokeWidth={4} strokeLinejoin="round" />
            {turn === c && <polygon className="fl-turn" points={pts(h.shape)} fill="none" stroke={p.fill} strokeWidth={5} strokeLinejoin="round" />}
            <polygon points={pts(h.shape.map(q => turnN(q, -c)).map(([x, y]): Pt => [0.25 + x * 0.875, 0.25 + y * 0.875]).map(q => turnN(q, c)))}
              fill="none" stroke={p.ink} strokeOpacity={0.3} strokeWidth={1.5} strokeLinejoin="round" />
            {h.spots.map((s, i) => (
              <g key={i}>
                <rect x={(s[0] - 0.68) * S} y={(s[1] - 0.68) * S} width={1.36 * S} height={1.36 * S} rx={9} fill={mix(p.soft, CREAM, 0.14)}
                  stroke={mix(p.soft, BOARD, 0.75)} strokeWidth={1.5} />
                <Mark at={s} a={angle(s, pad.centre)} size={0.9} fill={p.fill} opacity={0.35} />
              </g>
            ))}
            {/* The take-off spot: pale runway stripes in the colour, a plane, and an arrow toward the first square. */}
            <polygon points={pts(pad.shape)} fill={`url(#fl-runway-${c})`} stroke={GAP} strokeWidth={3} strokeLinejoin="round" />
            <Mark at={turnN([0.52, 4.52], c)} a={heading} size={0.55} fill={p.fill} />
            <path d="M-4-5L3 0-4 5" fill="none" stroke={p.fill} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round"
              transform={`translate(${turnN([1.12, 4.58], c)[0] * S} ${turnN([1.12, 4.58], c)[1] * S}) rotate(${heading - 90})`} />
          </g>
        );
      })}

      {LOOP_SQUARES.map((s, i) => {
        const p = PAINT[squareColour(i)]!;
        const from = FLIGHT_LINES.find(l => l.from === i), to = FLIGHT_LINES.some(l => l.to === i);
        return (
          <g key={i}>
            <polygon points={pts(s.shape)} fill={p.fill} stroke={GAP} strokeWidth={3.5} strokeLinejoin="round" />
            {from ? <Mark at={s.centre} a={angle(from.a, from.b)} size={0.62} fill={CREAM} />
              : !to && <Light at={s.centre} colour={p.fill} />}
          </g>
        );
      })}

      {[0, 1, 2, 3].map(c => {
        const p = PAINT[c]!;
        return (
          <g key={c}>
            {homeSquares(c).map((s, i) => (
              <polygon key={i} points={pts(s.shape)} fill={p.fill} opacity={0.9} stroke={GAP} strokeWidth={3.5} strokeLinejoin="round" />
            ))}
            {/* A runway centre line down the home column, up to the tower. */}
            {(() => {
              const [a, b] = [homeSquares(c)[0]!.centre, turnN([CENTRE[0] - TOWER_R - 0.15, CENTRE[1]], c)];
              return <line x1={a[0] * S} y1={a[1] * S} x2={b[0] * S} y2={b[1] * S} stroke={CREAM} strokeOpacity={0.7}
                strokeWidth={2.5} strokeDasharray="7 9" strokeDashoffset={-4} strokeLinecap="round" />;
            })()}
          </g>
        );
      })}

      {/* Fuel cans in the free corner beside each hangar: with no plane out, each 1 fills one, and two let a 1 take off. */}
      {fuel?.map((n, c) => n === null ? null : (
        <g key={c} className="fl-fuel" role="img" aria-label={fuelLabel?.(n)}>
          {[0, 1].map(i => {
            const [x, y] = turnN([4.4 + i * 0.6, 0.46], c);
            return <FuelCan key={i} x={x * S} y={y * S} full={i < n} paint={PAINT[c]!} />;
          })}
        </g>
      ))}

      {/* The tower at the centre: four wedges, each facing its home column, round a compass. */}
      <g>
        <circle cx={CENTRE[0] * S} cy={CENTRE[1] * S} r={(TOWER_R + 0.12) * S} fill={RIM} />
        {[0, 1, 2, 3].map(c => (
          <polygon key={c} points={pts(towerWedge(c))} fill={PAINT[c]!.fill} stroke={GAP} strokeWidth={3} strokeLinejoin="round" />
        ))}
        {/* The inner circle takes the colour of whoever is to play. */}
        <circle className="fl-hub" cx={CENTRE[0] * S} cy={CENTRE[1] * S} r={TOWER_R * 0.62 * S} fill={turn === null ? RIM : PAINT[turn]!.fill} stroke={CREAM} strokeWidth={2} />
        {die ? <CentreDie {...die} /> : <>
          <path d={COMPASS} fill={CREAM} transform={`translate(${CENTRE[0] * S} ${CENTRE[1] * S}) scale(${S / 32})`} />
          <circle cx={CENTRE[0] * S} cy={CENTRE[1] * S} r={2.2} fill={RIM} />
        </>}
      </g>

      {FLIGHT_LINES.map(f => {
        const [ax, ay] = f.a, [bx, by] = f.b;
        const p = PAINT[squareColour(f.from)]!;
        // The dashed line runs between the two squares; an arrowhead sits in the square it lands on.
        const len = Math.hypot(bx - ax, by - ay), ux = (bx - ax) / len, uy = (by - ay) / len;
        return (
          <g key={f.from}>
            <line x1={(ax + ux * 0.45) * S} y1={(ay + uy * 0.45) * S} x2={(bx - ux * 0.45) * S} y2={(by - uy * 0.45) * S}
              stroke={p.fill} strokeWidth={2.5} strokeDasharray="2 6" strokeLinecap="round" />
            <path d="M-7 5L0-6 7 5Z" fill={CREAM} transform={`translate(${bx * S} ${by * S}) rotate(${angle(f.a, f.b)})`} />
          </g>
        );
      })}

      {preview && <PreviewLayer preview={preview} onConfirm={onConfirm} label={confirmLabel} />}

      {[...groups.values()].flatMap(group => group.map((p, i) => {
        const [x, y] = pointOf(p.colour, p.pos, p.n);
        const k = group.length, off = i - (k - 1) / 2;
        const home = p.pos >= HOME && p.pos !== ARRIVE;
        const id = `${p.colour}-${p.n}`;
        const pick = pickable?.has(id) && onPick;
        const chosen = preview && preview.colour === p.colour && preview.plane === p.n;
        const move = moving && moving.colour === p.colour && moving.plane === p.n ? moving : null;
        const struck = blast?.planes.some(b => b.colour === p.colour && b.n === p.n)
          ? blast.after ? (blast.big ? ' reborn' : '') : blast.big ? ' doomed' : ' hit' : '';
        const at = home || move ? [x * S, y * S] : [x * S + off * 10, y * S - off * 5];
        // A moving plane faces the way it travels; a resting one faces where it goes next.
        const from = move ? pointOf(p.colour, move.from, p.n) : null;
        const travel = from && (from[0] !== x || from[1] !== y) && move!.how !== 'park' ? angle(from, [x, y]) : null;
        const heading = nearest(id, travel ?? headingOf(p.colour, Math.min(p.pos, HOME), p.n));
        return (
          <g key={id} className={`fl-plane${pick ? ' pick' : ''}${chosen ? ' chosen' : ''}${move ? ` going ${move.how}` : ''}${struck}`}
            style={{ transform: `translate(${at[0]!.toFixed(1)}px, ${at[1]!.toFixed(1)}px)`, transitionDuration: move ? `${move.ms}ms` : undefined }}
            {...(pick ? {
              role: 'button', tabIndex: 0, 'aria-label': describe?.(p), 'aria-pressed': !!chosen,
              onClick: () => onPick(p.n),
              onKeyDown: (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(p.n); } },
            } : {})}>
            {pick && <circle className="fl-ring" r={S * 0.56} fill={CREAM} fillOpacity={0.18} stroke={CREAM} strokeWidth={2.5} />}
            {/* A new key every stop restarts the hop or the cruise. */}
            <g key={move ? move.seq : 'rest'} className="fl-lift" style={move ? { animationDuration: `${move.ms}ms` } : undefined}>
              <g className="fl-turnto" style={{ transform: `rotate(${heading}deg)` }}>
                {home
                  ? <Jet colour={p.colour} x={0} y={0} size={1.3 * S} />
                  : <Plane colour={p.colour} x={0} y={0} scale={k === 1 || move ? 0.95 : 0.75} />}
              </g>
            </g>
            {/* Home: a polished airliner back in its bay with a gold star, mission done. */}
            {home && <path d={STAR} fill="#ffcf3a" stroke="#5a3d00" strokeWidth={1.2} strokeLinejoin="round"
              transform={`translate(${0.5 * S} ${-0.5 * S})`} />}
          </g>
        );
      }))}

      {blast && !blast.after && <BlastLayer blast={blast} />}
    </svg>
  );
}

/**
 * The move a picked plane would make: a dotted line through every square it steps on, an arc for a jump, a dashed
 * line along a flying route, a ghost of the plane where it ends, and a red mark on every plane it would send back.
 * Tapping the ghost makes the move.
 */
function PreviewLayer({ preview, onConfirm, label }: { preview: MovePreview; onConfirm?: () => void; label?: string }) {
  const { colour, plane, from, stops, captures, lost } = preview;
  const p = PAINT[colour]!;
  const pts: Pt[] = [pointOf(colour, from, plane), ...stops.map(s => pointOf(colour, s.pos, plane))];
  const end = pts.at(-1)!;
  const last = stops.at(-1);
  return (
    <g className="fl-preview" pointerEvents="none">
      {stops.map((s, i) => {
        const [a, b] = [pts[i]!, pts[i + 1]!];
        if (s.how === 'jump') {
          // A jump arcs over the squares it skips.
          const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, dx = b[0] - a[0], dy = b[1] - a[1];
          const len = Math.hypot(dx, dy) || 1, lift = 0.6;
          return <path key={i} d={`M${a[0] * S} ${a[1] * S}Q${(mx + (dy / len) * lift) * S} ${(my - (dx / len) * lift) * S} ${b[0] * S} ${b[1] * S}`}
            fill="none" stroke={CREAM} strokeWidth={3} strokeDasharray="1 7" strokeLinecap="round" />;
        }
        return <line key={i} x1={a[0] * S} y1={a[1] * S} x2={b[0] * S} y2={b[1] * S} stroke={CREAM}
          strokeWidth={s.how === 'fly' ? 3.5 : 3} strokeDasharray={s.how === 'fly' ? '10 7' : '1 7'} strokeLinecap="round" />;
      })}
      {pts.slice(1, -1).map(([x, y], i) => <circle key={i} cx={x * S} cy={y * S} r={3.2} fill={CREAM} />)}
      {/* Every square the plane touches down on before its last: where the roll's count ends, and where each jump or
          flight lands. A ring on each, and a tap on any of them makes the move, as a tap on the destination does. */}
      {stops.flatMap((s, i) => {
        if (i === stops.length - 1) return [];
        const next = stops[i + 1]!;
        const lands = s.how === 'jump' || s.how === 'fly' || next.how === 'jump' || next.how === 'fly';
        if (!lands) return [];
        const [x, y] = pts[i + 1]!;
        return [<g key={i} className="fl-stop" transform={`translate(${x * S} ${y * S})`} pointerEvents="all" onClick={onConfirm} aria-hidden="true">
          <circle r={S * 0.5} fill={p.fill} fillOpacity={0.25} stroke={CREAM} strokeWidth={2.5} strokeDasharray="5 4" />
        </g>];
      })}
      {captures.map(c => {
        const [x, y] = pointOf(c.colour, c.pos, c.n);
        return <g key={`${c.colour}-${c.n}`} transform={`translate(${x * S} ${y * S})`}><Strike /></g>;
      })}
      <g className="fl-dest" transform={`translate(${end[0] * S} ${end[1] * S})`} pointerEvents="all"
        role="button" tabIndex={0} aria-label={label} onClick={onConfirm}
        onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onConfirm?.(); } }}>
        <circle r={S * 0.62} fill={p.fill} fillOpacity={0.25} stroke={CREAM} strokeWidth={2.5} strokeDasharray="5 4" />
        <g opacity={0.6} transform={`rotate(${last?.how === 'park' ? 0 : angle(pts.at(-2) ?? end, end)})`}><Plane colour={colour} x={0} y={0} scale={0.8} /></g>
        {lost && <Strike />}
      </g>
    </g>
  );
}

/** A red ring with a cross: this plane goes back to its hangar. */
function Strike() {
  return (
    <g className="fl-strike">
      <circle r={S * 0.5} fill="none" stroke="#ff4a3a" strokeWidth={3} />
      <path d="M-8-8L8 8M8-8L-8 8" stroke="#ff4a3a" strokeWidth={3.2} strokeLinecap="round" />
    </g>
  );
}

const PIPS: Record<number, [number, number][]> = {
  1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
  5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]],
};

export interface DieProps {
  /** The face showing, or null before the first roll. */
  n: number | null;
  /** Changes with every roll, so the die tumbles in again. */
  roll: number;
  label: string;
  /** Rolls, when it is yours to roll. */
  onRoll?: () => void;
}

/** The die, sitting in the tower's inner circle. It tumbles in with each roll, and pulses when tapping it rolls. */
function CentreDie({ n, roll, label, onRoll }: DieProps) {
  const half = S * 0.56;
  return (
    <g transform={`translate(${CENTRE[0] * S} ${CENTRE[1] * S})`} className={onRoll ? 'fl-cdie ready' : 'fl-cdie'}
      {...(onRoll ? {
        role: 'button', tabIndex: 0, 'aria-label': label, onClick: onRoll,
        onKeyDown: (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onRoll(); } },
      } : { role: 'img', 'aria-label': label })}>
      {onRoll && <circle className="fl-cdie-ring" r={TOWER_R * 0.62 * S - 3} fill="none" stroke={CREAM} strokeWidth={2.5} />}
      <g key={roll} className="fl-cdie-face">
        <rect x={-half} y={-half} width={half * 2} height={half * 2} rx={8} fill="#fbf7ec" stroke="#d8ccb2" />
        {n ? PIPS[n]!.map(([x, y], i) => <circle key={i} cx={x * half * 0.52} cy={y * half * 0.52} r={n === 1 ? 6 : 3.6}
          fill={n === 1 || n === 6 ? '#c2312a' : '#1d3263'} />)
          : <path d={COMPASS} fill="#1d3263" transform={`scale(${S / 48})`} />}
      </g>
    </g>
  );
}

/** A jerry can: in the colour when full, a faint outline when empty. */
function FuelCan({ x, y, full, paint }: { x: number; y: number; full: boolean; paint: { fill: string; ink: string } }) {
  return (
    <g transform={`translate(${x} ${y}) scale(1.15)`} className={full ? 'fl-can full' : 'fl-can'}>
      <path d="M-2 -8.5H3.5" fill="none" stroke={full ? paint.ink : CREAM} strokeOpacity={full ? 1 : 0.35} strokeWidth={2.2} strokeLinecap="round" />
      <path d="M-6.5 -3L-2.5 -7H5A1.5 1.5 0 0 1 6.5 -5.5V6.5A1.5 1.5 0 0 1 5 8H-5A1.5 1.5 0 0 1 -6.5 6.5Z"
        fill={full ? paint.fill : 'none'} stroke={full ? paint.ink : CREAM} strokeOpacity={full ? 1 : 0.35} strokeWidth={1.6}
        strokeLinejoin="round" strokeDasharray={full ? undefined : '2.5 2'} />
      {full && <path d="M-3.5 -1L3.5 5.5M3.5 -1L-3.5 5.5" stroke={paint.ink} strokeOpacity={0.55} strokeWidth={1.4} strokeLinecap="round" />}
    </g>
  );
}

/** Sparks and debris fly out at these angles, in degrees. */
const RAYS = [0, 45, 90, 135, 180, 225, 270, 315];
const DEBRIS = [12, 58, 101, 147, 193, 236, 284, 330, 30, 170, 260];

/**
 * A capture: a white flash, a ring and sparks on each plane struck. Landing on a stack of three or more: one explosion
 * over the square, a fireball, a shock wave, flying debris and smoke, and every plane there gone.
 */
function BlastLayer({ blast }: { blast: Blast }) {
  if (!blast.big) return (
    <g key={blast.seq} pointerEvents="none">
      {blast.planes.map(b => {
        const [x, y] = pointOf(b.colour, b.pos, b.n);
        return (
          <g key={`${b.colour}-${b.n}`} transform={`translate(${x * S} ${y * S})`} className="fl-hitfx">
            <circle className="fl-hit-flash" r={S * 0.5} fill="#fff" />
            <circle className="fl-hit-ring" r={S * 0.55} fill="none" stroke="#ffe08a" strokeWidth={3} />
            {RAYS.map(a => (
              <g key={a} transform={`rotate(${a})`}>
                <line className="fl-hit-spark" x1={S * 0.42} x2={S * 0.78} y1={0} y2={0} stroke="#ffd34d" strokeWidth={2.6} strokeLinecap="round" />
              </g>
            ))}
          </g>
        );
      })}
    </g>
  );
  const pts = blast.planes.map(b => pointOf(b.colour, b.pos, b.n));
  const cx = pts.reduce((t, p) => t + p[0], 0) / pts.length * S, cy = pts.reduce((t, p) => t + p[1], 0) / pts.length * S;
  return (
    <g key={blast.seq} transform={`translate(${cx} ${cy})`} pointerEvents="none" className="fl-boom">
      <defs>
        <radialGradient id={`fl-fire-${blast.seq}`}>
          <stop offset="0" stopColor="#fff8d8" />
          <stop offset="0.35" stopColor="#ffd34d" />
          <stop offset="0.7" stopColor="#ff7a1f" />
          <stop offset="1" stopColor="#d9361c" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle className="fl-boom-wave" r={S * 1.6} fill="none" stroke="#fff3c4" strokeWidth={4} />
      {[[-0.35, -0.2], [0.4, -0.1], [0.05, 0.38], [-0.2, 0.25], [0.3, 0.3]].map(([dx, dy], i) => (
        <circle key={i} className="fl-boom-smoke" cx={dx! * S} cy={dy! * S} r={S * 0.55} fill="#5d6472"
          style={{ animationDelay: `${180 + i * 40}ms` }} />
      ))}
      <circle className="fl-boom-fire" r={S * 1.1} fill={`url(#fl-fire-${blast.seq})`} />
      {DEBRIS.map((a, i) => {
        const r = (a * Math.PI) / 180, d = S * (1.3 + (i % 3) * 0.35);
        return (
          <rect key={a} className="fl-boom-bit" x={-2.5} y={-1.5} width={i % 2 ? 6 : 4} height={3} rx={1}
            fill={i % 3 ? '#ffb43a' : '#e9edf2'}
            style={{ '--dx': `${(Math.cos(r) * d).toFixed(1)}px`, '--dy': `${(Math.sin(r) * d).toFixed(1)}px`, '--spin': `${(i % 2 ? 1 : -1) * 260}deg` } as CSSProperties} />
        );
      })}
      <circle className="fl-boom-flash" r={S * 0.9} fill="#fff" />
    </g>
  );
}
