import type { ReactNode } from 'react';
import { isHonor, kindOf, mjRank, mjSuit, type Kind } from '@xiangqi/shared';

/*
 * Mahjong tiles, drawn in code: ivory faces on a jade back. Each suit has its own ink: characters in deep blue with a
 * red 萬, circles in blue, red and jade, bamboo in jade with red accents. The 1 of bamboo is a young bamboo shoot.
 * A wild wears a small gold 財 seal and a gold rim wherever it sits. Faces are drawn on a 60 × 80 box.
 */
const INK = '#1d3263', RED = '#c2312a', JADE = '#127a55', JADE_L = '#1f9a6c', GOLD = '#d9a326', PAPER = '#fbf7ec';
const NUM = ['一', '二', '三', '四', '五', '六', '七', '八', '九'];
const BRUSH = "'Kaiti TC', 'Kaiti SC', 'STKaiti', 'KaiTi', 'BiauKai', 'Songti TC', serif";

const Glyph = ({ t, x = 30, y, size, fill }: { t: string; x?: number; y: number; size: number; fill: string }) => (
  <text x={x} y={y} fontSize={size} textAnchor="middle" dominantBaseline="central" fill={fill} fontFamily={BRUSH}>{t}</text>
);

const Dot = ({ x, y, r, c }: { x: number; y: number; r: number; c: string }) => (
  <g>
    <circle cx={x} cy={y} r={r} fill="none" stroke={c} strokeWidth={r * 0.32} />
    <circle cx={x} cy={y} r={r * 0.42} fill={c} />
    <circle cx={x} cy={y} r={r * 0.13} fill={PAPER} />
  </g>
);

const PIN: Record<number, [number, number, string][]> = {
  2: [[30, 23, INK], [30, 57, JADE]],
  3: [[15, 18, INK], [30, 40, RED], [45, 62, JADE]],
  4: [[18, 23, INK], [42, 23, JADE], [18, 57, JADE], [42, 57, INK]],
  5: [[17, 20, INK], [43, 20, JADE], [30, 40, RED], [17, 60, JADE], [43, 60, INK]],
  6: [[19, 17, JADE], [41, 17, JADE], [19, 44, RED], [41, 44, RED], [19, 64, RED], [41, 64, RED]],
  7: [[14, 13, JADE], [30, 21, JADE], [46, 29, JADE], [19, 48, RED], [41, 48, RED], [19, 66, RED], [41, 66, RED]],
  8: [[19, 13, INK], [41, 13, INK], [19, 31, INK], [41, 31, INK], [19, 49, INK], [41, 49, INK], [19, 67, INK], [41, 67, INK]],
  9: [[15, 18, INK], [30, 18, INK], [45, 18, INK], [15, 40, RED], [30, 40, RED], [45, 40, RED], [15, 62, JADE], [30, 62, JADE], [45, 62, JADE]],
};
const PIN_R: Record<number, number> = { 2: 11, 3: 9, 4: 9.5, 5: 8, 6: 8, 7: 7, 8: 7, 9: 6.6 };

function Circles({ n }: { n: number }) {
  if (n > 1) return <>{PIN[n]!.map(([x, y, c], i) => <Dot key={i} x={x} y={y} r={PIN_R[n]!} c={c} />)}</>;
  return (
    <g>
      <circle cx={30} cy={40} r={20} fill="none" stroke={JADE} strokeWidth={2.2} />
      {Array.from({ length: 12 }, (_, i) => {
        const a = (i * Math.PI) / 6;
        return <circle key={i} cx={30 + 15.5 * Math.cos(a)} cy={40 + 15.5 * Math.sin(a)} r={2} fill={i % 2 ? INK : JADE} />;
      })}
      <circle cx={30} cy={40} r={10} fill={RED} />
      <circle cx={30} cy={40} r={6} fill="none" stroke={PAPER} strokeWidth={1.4} />
      <circle cx={30} cy={40} r={2} fill={PAPER} />
    </g>
  );
}

const Stick = ({ x, y, c, h = 17, rot = 0 }: { x: number; y: number; c: string; h?: number; rot?: number }) => {
  const w = 5.6;
  return (
    <g transform={`translate(${x} ${y}) rotate(${rot})`}>
      <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={2.6} fill={c} />
      <rect x={-w / 2 - 0.6} y={-1} width={w + 1.2} height={2} rx={1} fill={c} />
      <line x1={0} y1={-h / 2 + 2.5} x2={0} y2={h / 2 - 2.5} stroke={PAPER} strokeWidth={0.9} opacity={0.7} />
    </g>
  );
};
const SOU: Record<number, [number, number, string][]> = {
  2: [[30, 23, JADE], [30, 57, JADE]],
  3: [[30, 23, JADE], [19, 57, JADE], [41, 57, JADE]],
  4: [[19, 23, JADE], [41, 23, JADE], [19, 57, JADE], [41, 57, JADE]],
  5: [[16, 23, JADE], [44, 23, JADE], [30, 40, RED], [16, 57, JADE], [44, 57, JADE]],
  6: [[15, 24, JADE], [30, 24, JADE], [45, 24, JADE], [15, 56, JADE], [30, 56, JADE], [45, 56, JADE]],
  7: [[30, 15, RED], [15, 40, JADE], [30, 40, JADE], [45, 40, JADE], [15, 64, JADE], [30, 64, JADE], [45, 64, JADE]],
  9: [[15, 17, JADE], [30, 17, RED], [45, 17, JADE], [15, 40, JADE], [30, 40, RED], [45, 40, JADE], [15, 63, JADE], [30, 63, RED], [45, 63, JADE]],
};

function Bamboo({ n }: { n: number }) {
  if (n === 1) {
    return (
      <g>
        <path d="M30 68 C29 56 31 44 30 30" stroke={JADE} strokeWidth={5} fill="none" strokeLinecap="round" />
        <path d="M27.5 56 h5 M27.6 44 h5" stroke={PAPER} strokeWidth={1.2} />
        <path d="M30 32 C22 26 16 26 10 20 C20 18 27 22 30 32Z" fill={JADE_L} />
        <path d="M30 40 C38 34 44 34 50 27 C40 26 33 30 30 40Z" fill={JADE} />
        <path d="M30 30 C28 22 30 14 34 9 C35 17 33 24 30 30Z" fill={JADE_L} />
        <circle cx={34} cy={9} r={2.4} fill={RED} />
        <path d="M14 70 h32" stroke="#a89a7c" strokeWidth={1.4} strokeLinecap="round" />
      </g>
    );
  }
  if (n === 8) {
    const v: [number, number, number][] = [[14, 24, -14], [24, 24, 14], [36, 24, -14], [46, 24, 14], [14, 56, 14], [24, 56, -14], [36, 56, 14], [46, 56, -14]];
    return <>{v.map(([x, y, r], i) => <Stick key={i} x={x} y={y} c={JADE} h={19} rot={r} />)}</>;
  }
  return <>{SOU[n]!.map(([x, y, c], i) => <Stick key={i} x={x} y={y} c={c} h={n >= 7 ? 17 : 20} />)}</>;
}

function Honor({ k }: { k: Kind }) {
  const i = k - 27;
  if (i === 6) {
    return (
      <g>
        <rect x={12} y={14} width={36} height={52} rx={4} fill="none" stroke={INK} strokeWidth={2.4} />
        <rect x={17} y={19} width={26} height={42} rx={2} fill="none" stroke={INK} strokeWidth={1} />
      </g>
    );
  }
  const t = '東南西北中發'[i]!;
  return <Glyph t={t} y={41} size={40} fill={i === 4 ? RED : i === 5 ? JADE : INK} />;
}

/** The picture on a tile's face. */
export function TileFace({ kind }: { kind: Kind }) {
  if (isHonor(kind)) return <Honor k={kind} />;
  const n = mjRank(kind);
  switch (mjSuit(kind)) {
    case 0: return <><Glyph t={NUM[n - 1]!} y={24} size={24} fill={INK} /><Glyph t="萬" y={56} size={28} fill={RED} /></>;
    case 1: return <Circles n={n} />;
    default: return <Bamboo n={n} />;
  }
}

interface TileProps {
  /** A tile id, or null for one face down. */
  tile: number | null;
  /** This tile's kind is wild. */
  wild?: boolean;
  /** Width in pixels. */
  size?: number;
  /** Turned sideways: a claimed tile in a meld. */
  lying?: boolean;
  className?: string;
  label?: string;
}

/** One tile: face up with its picture, or its jade back. */
export function Tile({ tile, wild = false, size = 40, lying = false, className, label }: TileProps) {
  const body: ReactNode = tile === null
    ? (
      <g>
        <rect x={0} y={4} width={60} height={82} rx={7} fill="#e6dcc4" />
        <rect width={60} height={80} rx={7} fill={JADE} />
        <path d="M0 22 L22 0 M0 44 L44 0 M0 66 L60 6 M8 80 L60 28 M30 80 L60 50 M52 80 L60 72" stroke="#0f6a4a" strokeWidth={4} />
        <rect x={5} y={5} width={50} height={70} rx={4} fill="none" stroke="#7fd0ac" strokeWidth={0.8} opacity={0.6} />
      </g>
    )
    : (
      <g>
        <rect x={0} y={4} width={60} height={82} rx={7} fill="#0d5a3f" />
        <rect x={0} y={2} width={60} height={82} rx={7} fill={JADE_L} />
        <rect width={60} height={80} rx={7} fill="#f6f0e1" stroke={wild ? GOLD : '#d8ccb2'} strokeWidth={wild ? 2.6 : 0.8} />
        <rect x={2} y={1.5} width={56} height={3} rx={1.5} fill="#fff" opacity={0.7} />
        <TileFace kind={kindOf(tile)} />
        {wild && (
          <g transform="translate(43 3)">
            <rect width={14} height={14} rx={3} fill={GOLD} />
            <text x={7} y={11} fontSize={10.5} textAnchor="middle" fill="#3a2600" fontFamily={BRUSH}>財</text>
          </g>
        )}
      </g>
    );
  const w = lying ? size * (90 / 64) : size;
  const h = lying ? size : size * (90 / 64);
  return (
    <svg className={lying ? `${className ?? ''} lying` : className} width={w} height={h} viewBox={lying ? '-2 -2 90 64' : '-2 -2 64 90'} role={label ? 'img' : undefined}
      aria-label={label} aria-hidden={label ? undefined : true} data-tile={tile ?? undefined}>
      {lying ? <g transform="translate(0 62) rotate(-90)">{body}</g> : body}
    </svg>
  );
}

/** The Chinese name of a tile kind, as players say it: 三萬, 五筒, 東. */
export function kindName(k: Kind) {
  if (isHonor(k)) return '東南西北中發白'[k - 27]!;
  return NUM[mjRank(k) - 1]! + '萬筒條'[mjSuit(k)]!;
}
