import type { ReactNode } from 'react';
import { GEMS, type Gem, type GemCard, type Patron } from '@xiangqi/shared';

/*
 * Card and patron pictures, distilled scenes printed on paper. Each keeps one subject and a few supporting forms,
 * set off-centre with plenty of bare paper, and is built the way a printed zine is: cut-paper masses layered in two
 * or three grey bands, hatched and stippled texture fields, dry ink with small voids, and outlines that never
 * quite close. One neutral ink system (charcoal, graphite, warm grey, pale stone, a dull ochre for metal) carries
 * everything; the card's own gem is the only strong colour, kept small, printed slightly off register, sometimes
 * with a halftone glow. Each tier is one tension in a stone's life:
 *   I, the mine: what is worth having shows only where the rock gives way.
 *   II, the bench: a stone becomes precious under the smallest gesture of a hand.
 *   III, the treasury: wealth is lifted up to be seen, or shut away.
 *   Patrons: faceless figures who each carry one point of colour, what they came for.
 * Cards are drawn on a 100 × 92 box (the lower left stays clear for the cost), patrons on 100 × 100.
 */

const CHAR = '#302e36', GRAPH = '#64616a', WARM = '#a59d8f', PALE = '#d8cfbf', MIST = '#e7dfd1';
const OCHRE = { base: '#b0955c', light: '#cdb682', dark: '#7f6a3e' };

/** The one strong colour, as a printed ink, and a deeper pull of the same ink for its shaded facets. */
const ACCENT: Record<Gem, { ink: string; deep: string }> = {
  diamond: { ink: '#fbfdff', deep: '#c9d6df' },
  sapphire: { ink: '#2563c9', deep: '#163c86' },
  emerald: { ink: '#13996b', deep: '#0b5e41' },
  ruby: { ink: '#d7263d', deep: '#8c1424' },
  onyx: { ink: '#1a1820', deep: '#000000' },
};
/** The paper each gem is printed on: the same cream, leaning faintly toward the gem, so cards tell apart at a glance. */
export const PAPERS: Record<Gem, string> = {
  diamond: '#f1f4f6',
  sapphire: '#cddbf0',
  emerald: '#cde6d5',
  ruby: '#f2cdc8',
  onyx: '#ccc8cc',
};
/** The gem a patron asks for most, which is the colour they carry. */
export const mostNeeded = (patron: Patron): Gem => [...GEMS].sort((x, y) => patron.needs[y] - patron.needs[x])[0]!;
interface Ink { gem: Gem; ink: string; deep: string; edge: object; paper: string }
const inkOf = (gem: Gem): Ink => ({
  gem, ...ACCENT[gem], paper: PAPERS[gem],
  // Diamond is near-white, so it is cut out with a charcoal edge.
  edge: gem === 'diamond' ? { stroke: CHAR, strokeWidth: 0.9, strokeLinejoin: 'round' } : {},
});
/** The paper-coloured light on a stone; on diamond, which is already pale, a grey line instead. */
const shine = (a: Ink) => (a.gem === 'diamond' ? PALE : a.paper);

/** A seeded random number source, so every card draws its texture the same way every time. */
function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* Printing helpers. */
const paperCut = { filter: 'url(#gz-cut)' };
const dryInk = { filter: 'url(#gz-dry)' };
const broken = (stroke = CHAR, width = 1, dash = '22 3 9 2 30 4') =>
  ({ fill: 'none', stroke, strokeWidth: width, strokeDasharray: dash, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const });

/** A cut-paper mass with its edge built from narrow bands of paler paper underneath, offset down and to the side. */
function Layers({ d, tones, dx = 1.2, dy = 1 }: { d: string; tones: string[]; dx?: number; dy?: number }) {
  return (
    <g {...paperCut}>
      {tones.map((tone, i) => {
        const k = tones.length - 1 - i;
        return <path key={i} d={d} fill={tone} transform={k ? `translate(${dx * k} ${dy * k})` : undefined} />;
      })}
    </g>
  );
}
/** A texture field: the shape filled with hatching or lines instead of flat ink. */
const Field = ({ d, kind, opacity = 1 }: { d: string; kind: 'hatch' | 'cross' | 'lines'; opacity?: number }) =>
  <path d={d} fill={`url(#gz-${kind})`} opacity={opacity} />;

/** Loose dots scattered over a box, thinning out toward one side, for dust, gravel and spray. */
function Stipple({ x, y, w, h, n, seed, color = GRAPH, size = 0.45, fade }: { x: number; y: number; w: number; h: number; n: number; seed: number; color?: string; size?: number; fade?: 'up' | 'down' }) {
  const r = seeded(seed);
  const dots: ReactNode[] = [];
  for (let i = 0; i < n; i++) {
    const u = r();
    let v = r();
    if (fade === 'up') v = Math.sqrt(v); else if (fade === 'down') v = 1 - Math.sqrt(v);
    dots.push(<circle key={i} cx={x + u * w} cy={y + v * h} r={size * (0.6 + r() * 0.8)} />);
  }
  return <g fill={color}>{dots}</g>;
}
/** Short marks, unevenly spaced: a rhythm field (sleepers, ripples, rungs). */
function Marks({ points, color = GRAPH, width = 1 }: { points: [number, number, number, number][]; color?: string; width?: number }) {
  return <g stroke={color} strokeWidth={width} strokeLinecap="round">{points.map(([a, b, c, d], i) => <path key={i} d={`M${a} ${b} L${c} ${d}`} />)}</g>;
}

/** A faceted stone in the accent ink: crown and pavilion, the shaded half in the deeper ink, facets as paper lines. */
function Stone({ x, y, r, a, turn = 0, ghost = true }: { x: number; y: number; r: number; a: Ink; turn?: number; ghost?: boolean }) {
  const p = (dx: number, dy: number) => `${x + dx * r},${y + dy * r}`;
  const outline = [p(-1, -0.25), p(-0.55, -0.72), p(0.55, -0.72), p(1, -0.25), p(0, 1)].join(' ');
  const diamond = a.gem === 'diamond';
  return (
    <g transform={`rotate(${turn} ${x} ${y})`}>
      {/* The colour layer, printed a little off register. */}
      {ghost && <polygon points={outline} fill={a.ink} opacity={0.35} transform={`translate(${r * 0.12} ${r * 0.1})`} />}
      <polygon points={outline} fill={a.ink} {...a.edge} />
      <polygon points={[p(0, -0.25), p(1, -0.25), p(0, 1)].join(' ')} fill={a.deep} opacity={0.75} />
      {!diamond && <polygon points={[p(-0.55, -0.72), p(0.55, -0.72), p(0.3, -0.25), p(-0.3, -0.25)].join(' ')} fill={a.paper} opacity={0.28} />}
      <path d={`M${p(-1, -0.25)} L${p(1, -0.25)} M${p(-0.3, -0.25)} L${p(0, 1)} L${p(0.3, -0.25)} M${p(-0.55, -0.72)} L${p(-0.3, -0.25)} M${p(0.55, -0.72)} L${p(0.3, -0.25)}`}
        stroke={diamond ? GRAPH : a.paper} strokeWidth={Math.max(0.35, r * 0.07)} opacity={0.8} fill="none" />
      <path d={`M${p(-0.42, -0.52)} L${p(-0.05, -0.52)}`} stroke={shine(a)} strokeWidth={Math.max(0.6, r * 0.16)} strokeLinecap="round" />
    </g>
  );
}
/** A six-sided crystal growing out of rock, its lit face pale, its shaded face deep. */
function Crystal({ x, y, w, h, a, lean = 0 }: { x: number; y: number; w: number; h: number; a: Ink; lean?: number }) {
  const tip = y - h - w * 0.75;
  const body = `${x - w / 2},${y} ${x - w / 2},${y - h} ${x},${tip} ${x + w / 2},${y - h} ${x + w / 2},${y}`;
  return (
    <g transform={`rotate(${lean} ${x} ${y})`}>
      <polygon points={body} fill={a.ink} opacity={0.35} transform="translate(0.8 0.5)" />
      <polygon points={body} fill={a.ink} {...a.edge} />
      <polygon points={`${x + w * 0.1},${y} ${x + w * 0.1},${y - h} ${x + w / 2},${y - h} ${x + w / 2},${y}`} fill={a.deep} opacity={0.7} />
      <polygon points={`${x - w / 2},${y - h} ${x},${tip} ${x + w * 0.1},${y - h}`} fill={a.paper} opacity={a.gem === 'diamond' ? 0.9 : 0.45} />
      <path d={`M${x - w * 0.25} ${y - 2} V${y - h * 0.7}`} stroke={a.gem === 'diamond' ? GRAPH : a.paper} strokeWidth={0.5} opacity={0.7} />
    </g>
  );
}
/** An uncut stone: an uneven lump. */
const lump = (x: number, y: number, r: number, k = 0) =>
  'M' + [0, 1.1, 2, 2.9, 3.9, 5].map((t, i) => `${x + Math.cos(t + k) * r * [1, 0.8, 0.95, 0.75, 1, 0.85][i]!},${y + Math.sin(t + k) * r * 0.8}`).join(' L') + ' Z';
/** A halftone glow in the accent ink around a point, the dots fading outward. */
const Glow = ({ x, y, r, a }: { x: number; y: number; r: number; a: Ink }) =>
  <circle cx={x} cy={y} r={r} fill={`url(#gz-ht-${a.gem})`} mask="url(#gz-fade)" opacity={a.gem === 'diamond' ? 0.9 : 0.55} />;

/** Paper grain over the whole scene, so flat ink reads as printed. */
const Grain = ({ h }: { h: number }) => <rect width="100" height={h} filter="url(#gz-grain)" opacity="0.3" />;

type Scene = (a: Ink) => ReactNode;

/* ---------- Tier I: the mine ---------- */

const vein: Scene = a => (<>
  <Marks color={PALE} width={0.8} points={[[30, 22, 58, 20], [62, 19, 74, 18.5], [38, 28, 50, 27.4]]} />
  <Layers d="M32 92 L36 68 Q42 48 60 41 Q78 34 91 43 Q100 50 100 92 Z" tones={[PALE, WARM, GRAPH]} />
  <Field d="M78 38 Q95 44 100 60 V92 H84 Q87 62 78 38 Z" kind="hatch" />
  <Layers d="M40 66 Q48 52 59 46 L55 62 Q48 64 40 66 Z" tones={[MIST, PALE]} dx={0.6} dy={0.6} />
  <path d="M63 41 L60 49 L65 55 L58 63" {...broken(a.paper, 1.8, '7 1.5 5 1.2 9 1')} />
  <Crystal x={57} y={74} w={5} h={8} a={a} lean={-22} />
  <Crystal x={62} y={73} w={6.5} h={12} a={a} lean={-4} />
  <Crystal x={67.5} y={74} w={4.5} h={7} a={a} lean={18} />
  <Marks color={CHAR} width={0.9} points={[[48, 52, 51, 50], [70, 50, 73, 52], [74, 62, 77, 61], [44, 76, 47, 75]]} />
  <Stipple x={24} y={84} w={30} h={8} n={70} seed={11} fade="up" />
</>);

const shaft: Scene = a => (<>
  <Layers d="M54 0 H82 V74 H54 Z" tones={[MIST, PALE]} />
  <Field d="M58 0 H78 V74 H58 Z" kind="hatch" opacity={0.55} />
  <Field d="M58 40 H78 V74 H58 Z" kind="cross" opacity={0.7} />
  <path d="M61 0 V72" {...broken(CHAR, 1, '14 2 22 2 9 3')} />
  <path d="M73 0 V72" {...broken(CHAR, 1, '8 2 30 3 12 2')} />
  <Marks color={GRAPH} width={1.1} points={[6, 13, 21, 28, 35, 42, 49, 56].map(y => [61.5, y, 72.5, y] as [number, number, number, number])} />
  <path d="M88 0 V20" stroke={GRAPH} strokeWidth={0.5} />
  <circle cx={88} cy={23} r={3.2} fill={OCHRE.light} {...paperCut} />
  <Marks color={OCHRE.base} width={0.6} points={[[88, 28, 88, 31], [92.5, 23, 95, 23], [83.5, 23, 81, 23], [91.5, 26.5, 93.5, 28.5], [84.5, 26.5, 82.5, 28.5]]} />
  <Layers d="M40 92 Q46 74 68 72 Q90 74 96 92 Z" tones={[WARM, GRAPH, CHAR]} />
  <Glow x={68} y={83} r={9} a={a} />
  <Stone x={68} y={82} r={4} a={a} />
  <Stipple x={44} y={86} w={48} h={6} n={40} seed={5} color={PALE} />
</>);

const cart: Scene = a => (<>
  <Layers d="M100 30 Q88 30 86 44 V80 H100 Z" tones={[PALE, WARM]} />
  <Field d="M100 34 Q91 35 90 46 V80 H100 Z" kind="cross" opacity={0.8} />
  <Stipple x={18} y={82} w={82} h={10} n={110} seed={3} fade="up" color={WARM} />
  <path d="M16 79.5 H100" {...broken(CHAR, 1.1, '30 2 12 3 40 2')} />
  <Marks color={GRAPH} width={1.4} points={[20, 27, 34, 42, 50, 59, 68, 78, 89].map(x => [x, 81.5, x - 1.2, 85] as [number, number, number, number])} />
  <path d={lump(44, 53, 6.5, 0.4)} fill={WARM} {...paperCut} />
  <path d={lump(63, 52, 6, 1.6)} fill={PALE} {...paperCut} />
  <path d={lump(54, 49, 5.5, 2.4)} fill={GRAPH} {...paperCut} />
  <Stone x={57} y={47} r={4.2} a={a} turn={-10} />
  <Stone x={69} y={50.5} r={2.2} a={a} turn={14} ghost={false} />
  <Layers d="M34 56 H76 L71 74 H39 Z" tones={[WARM, GRAPH, CHAR]} />
  <Marks color={GRAPH} width={0.6} points={[[37, 62, 73, 62], [38.5, 68, 72, 68]]} />
  <path d="M36 56 L39 74 M74 56 L71 74" stroke={OCHRE.dark} strokeWidth={1.6} />
  {[45, 65].map(cx => (
    <g key={cx}>
      <circle cx={cx} cy={77} r={4.2} {...broken(CHAR, 1, '7 1.5 8 1.2')} fill={a.paper} />
      <Marks color={GRAPH} width={0.5} points={[[cx - 3, 77, cx + 3, 77], [cx, 74, cx, 80], [cx - 2, 75, cx + 2, 79]]} />
    </g>
  ))}
</>);

const sieve: Scene = a => {
  const ripples: [number, number, number, number][] = [];
  const r = seeded(21);
  for (let row = 0; row < 6; row++) for (let i = 0; i < 9 - row; i++) {
    const x = 16 + i * 10 + row * 3 + r() * 4, y = 68 + row * 4.2, w = 2 + r() * 5;
    ripples.push([x, y, x + w, y]);
  }
  return (<>
    <Marks points={ripples} color={WARM} width={1} />
    <Stipple x={20} y={66} w={80} h={26} n={60} seed={8} color={PALE} />
    <Layers d="M22 50 Q24 40 34 44 L38 52 Q30 56 22 50 Z" tones={[PALE, WARM]} />
    <Layers d="M100 46 Q92 40 86 46 L86 56 Q94 58 100 54 Z" tones={[PALE, WARM]} />
    <Layers d="M34 50 Q36 38 61 38 Q88 38 90 50 Q88 62 61 62 Q36 62 34 50 Z" tones={[PALE, WARM, GRAPH]} />
    <path d="M39 50 Q41 42 61 42 Q83 42 85 50 Q83 58 61 58 Q41 58 39 50 Z" fill={MIST} {...paperCut} />
    <Field d="M39 50 Q41 42 61 42 Q83 42 85 50 Q83 58 61 58 Q41 58 39 50 Z" kind="cross" opacity={0.6} />
    <path d="M34 50 Q36 38 61 38 Q88 38 90 50" {...broken(CHAR, 1.2, '40 3 30 3 50 5')} />
    <path d={lump(50, 50, 2.6, 1)} fill={WARM} />
    <path d={lump(72, 53, 2.2, 2)} fill={GRAPH} />
    <Stone x={62} y={49} r={3.4} a={a} turn={8} />
    {[[54, 54, 1.3], [69, 46, 1.1], [77, 51, 0.9], [46, 47, 0.8]].map(([x, y, s]) => <circle key={x} cx={x} cy={y} r={s} fill={a.ink} {...a.edge} />)}
  </>);
};

/* ---------- Tier II: the bench ---------- */

const fingers: Scene = a => (<>
  <path d="M20 82 H100" {...broken(GRAPH, 0.9, '26 2 14 3 30 2')} />
  <Stipple x={36} y={78} w={30} h={4} n={28} seed={4} color={WARM} />
  <Layers d="M100 30 Q86 28 76 36 Q68 42 60 42 Q54 43 55 47 Q58 51 69 49 Q64 55 60 57 Q54 61 58 65 Q64 66 75 59 Q88 62 100 64 Z" tones={[PALE, WARM]} />
  <Field d="M100 30 Q90 30 84 36 L84 60 Q92 62 100 64 Z" kind="hatch" opacity={0.5} />
  <path d="M59 42 Q66 39 74 40 M58 57 Q64 54 70 54" {...broken(CHAR, 0.7, '6 2 10 2')} />
  <path d="M67 44 q2 1.5 0 3 M72 55 q2 1.5 0 3" fill="none" stroke={GRAPH} strokeWidth={0.6} />
  <Layers d="M90 26 H100 V68 H90 Z" tones={[GRAPH, CHAR]} />
  <Marks color={GRAPH} width={0.5} points={[[91, 30, 99, 30], [91, 34, 99, 34]]} />
  <Glow x={53} y={51} r={8} a={a} />
  <Stone x={53} y={51} r={4} a={a} turn={-14} />
</>);

const loupe: Scene = a => (<>
  <path d="M16 84 H100" {...broken(GRAPH, 0.9, '30 3 18 2 26 3')} />
  <Layers d="M76 58 L94 86 L88 90 L70 62 Z" tones={[PALE, WARM, GRAPH]} />
  <Marks color={CHAR} width={0.5} points={[[77, 63, 89, 82], [79, 61, 91, 80]]} />
  <circle cx={55} cy={40} r={27} fill={GRAPH} {...paperCut} />
  <circle cx={55} cy={40} r={24.5} fill={PALE} {...paperCut} />
  <circle cx={55} cy={40} r={22.5} fill={a.paper} />
  <path d="M38 26 Q44 19 53 18 M36 33 Q37 30 39 28" {...broken(WARM, 1.2, '6 2 8 2')} />
  <Field d="M66 54 A20 20 0 0 0 75 40 L70 40 A15 15 0 0 1 63 50 Z" kind="hatch" opacity={0.5} />
  <Stone x={55} y={41} r={13} a={a} />
  <Stone x={26} y={80.5} r={2} a={a} ghost={false} />
  <Marks color={GRAPH} width={0.6} points={[[22, 83.5, 30, 83.5]]} />
</>);

const thread: Scene = a => (<>
  <Layers d="M56 0 H74 V92 H56 Z" tones={[MIST]} />
  <Layers d="M14 0 Q16 8 24 10 Q30 10 30 4 V0 Z" tones={[PALE, WARM]} />
  <path d="M26 8 Q40 48 68 54" fill="none" stroke={CHAR} strokeWidth={1.6} strokeDasharray="0.1 2.8" strokeLinecap="round" />
  <path d="M26 8 Q40 48 68 54" fill="none" stroke={OCHRE.light} strokeWidth={0.6} strokeDasharray="0.1 2.8" strokeLinecap="round" transform="translate(0.5 -0.4)" />
  <circle cx={68.5} cy={55.5} r={2.2} fill="none" stroke={OCHRE.dark} strokeWidth={1.2} />
  <Layers d="M69 58 C59 67 60 81 69 85 C78 81 79 67 69 58 Z" tones={[OCHRE.light, OCHRE.base]} dx={0.6} dy={0.6} />
  <path d="M69 61 C61.5 68.5 62.5 79.5 69 82.5 C75.5 79.5 76.5 68.5 69 61 Z" fill={a.ink} opacity={0.35} transform="translate(0.7 0.5)" />
  <path d="M69 61 C61.5 68.5 62.5 79.5 69 82.5 C75.5 79.5 76.5 68.5 69 61 Z" fill={a.ink} {...a.edge} />
  <path d="M69 61 C75.5 68.5 75.5 79.5 69 82.5 Z" fill={a.deep} opacity={0.7} />
  <path d="M66.5 67 Q65 72 66 77" fill="none" stroke={shine(a)} strokeWidth={1.3} strokeLinecap="round" />
  <Stipple x={56} y={84} w={26} h={8} n={24} seed={14} color={PALE} />
</>);

const bench: Scene = a => (<>
  <Layers d="M14 70 L100 62 L100 74 L14 82 Z" tones={[PALE, WARM, GRAPH]} />
  <Field d="M14 74 L100 66 L100 74 L14 82 Z" kind="lines" opacity={0.6} />
  <Layers d="M50 58 L72 46 L74 50 L52 62 Z" tones={[PALE, WARM]} />
  <Layers d="M40 66 L52 60 L58 62 L44 69 Z" tones={[MIST, PALE]} dx={0.5} dy={0.5} />
  <Layers d="M78 30 L88 48 L84 50 L74 32 Z" tones={[OCHRE.light, OCHRE.base]} />
  <ellipse cx={81} cy={41} rx={5.2} ry={2} fill="none" stroke={OCHRE.dark} strokeWidth={1.8} transform="rotate(-62 81 41)" />
  <Stone x={78.5} y={37} r={2.8} a={a} turn={-30} />
  <path d="M30 40 L46 56 M33 38 L48 54" stroke={CHAR} strokeWidth={1} strokeLinecap="round" />
  <Stone x={48.5} y={57.5} r={1.8} a={a} ghost={false} />
  <Stipple x={56} y={62} w={34} h={6} n={30} seed={6} color={GRAPH} size={0.35} />
  <Layers d="M24 20 L32 18 L30 25 L23 26 Z" tones={[MIST, PALE]} dx={0.5} dy={0.5} />
  <Layers d="M60 16 L66 18 L63 23 Z" tones={[MIST, PALE]} dx={0.5} dy={0.5} />
</>);

/* ---------- Tier III: the treasury ---------- */

const crown: Scene = a => (<>
  <Layers d="M36 84 Q38 70 66 70 Q94 70 96 84 Q66 90 36 84 Z" tones={[PALE, WARM, GRAPH]} />
  <Field d="M36 84 Q66 90 96 84 Q94 78 66 78 Q38 78 36 84 Z" kind="hatch" opacity={0.45} />
  <path d="M40 80 q-3 3 -2 7 M92 80 q3 3 2 7" fill="none" stroke={OCHRE.dark} strokeWidth={0.9} />
  <g transform="translate(0 6) rotate(-9 64 44)">
    <Layers d="M44 58 L42 30 L53 43 L63 22 L73 43 L84 30 L82 58 Z" tones={[OCHRE.light, OCHRE.base, OCHRE.dark]} dx={0.8} dy={0.8} />
    <Field d="M63 26 L71 42 L82 33 L80 56 L63 56 Z" kind="hatch" opacity={0.35} />
    <path d="M44 58 H82 V63 H44 Z" fill={CHAR} {...dryInk} />
    {[47, 52, 57, 62, 67, 72, 77].map(x => <circle key={x} cx={x + 1} cy={60.5} r={1} fill={PALE} />)}
    {[[42, 30], [63, 22], [84, 30]].map(([x, y]) => <circle key={x} cx={x} cy={y! - 2} r={1.8} fill={PALE} stroke={GRAPH} strokeWidth={0.5} />)}
    <Stone x={63} y={48} r={4.4} a={a} />
    <Stone x={51} y={52} r={1.6} a={a} ghost={false} />
    <Stone x={75} y={52} r={1.6} a={a} ghost={false} />
  </g>
  <path d="M50 66 Q66 64 82 66" {...broken(PALE, 0.8, '4 3 6 3')} />
</>);

const sceptre: Scene = a => (<>
  <Layers d="M70 0 H86 V92 H70 Z" tones={[MIST]} />
  <Layers d="M40 92 Q44 78 54 76 Q64 76 66 86 L64 92 Z" tones={[PALE, WARM]} />
  <Field d="M40 92 Q44 80 52 78 L54 92 Z" kind="hatch" opacity={0.5} />
  <path d="M55 86 L66 26" stroke={OCHRE.dark} strokeWidth={4} strokeLinecap="round" {...paperCut} />
  <path d="M55 86 L66 26" stroke={OCHRE.base} strokeWidth={2.6} strokeLinecap="round" />
  <path d="M54.5 84 L65 28" stroke={OCHRE.light} strokeWidth={0.7} />
  {[70, 54, 38].map(y => {
    const x = 55 + ((86 - y) / 60) * 11;
    return <ellipse key={y} cx={x} cy={y} rx={3.4} ry={1.4} fill={CHAR} transform={`rotate(-12 ${x} ${y})`} {...dryInk} />;
  })}
  <path d="M60 30 Q67 22 74 30" fill={OCHRE.base} stroke={OCHRE.dark} strokeWidth={0.8} />
  <Glow x={67.5} y={16} r={12} a={a} />
  <circle cx={68.5} cy={17} r={7.4} fill={a.ink} opacity={0.35} />
  <circle cx={67.5} cy={16} r={7.4} fill={a.ink} {...a.edge} />
  <path d="M67.5 8.6 A7.4 7.4 0 0 1 67.5 23.4 Z" fill={a.deep} opacity={0.6} />
  <path d="M60.1 16 H74.9 M67.5 8.6 V23.4" stroke={OCHRE.base} strokeWidth={1.4} />
  <path d="M63.5 12 Q65 10 67 9.8" fill="none" stroke={shine(a)} strokeWidth={1.2} strokeLinecap="round" />
  <path d="M67.5 3 V8.6 M65 5.6 H70" stroke={OCHRE.dark} strokeWidth={1.4} strokeLinecap="round" />
</>);

const vault: Scene = a => (<>
  <Layers d="M38 92 V42 Q38 14 66 14 Q94 14 94 42 V92 Z" tones={[PALE, GRAPH, CHAR]} />
  <Field d="M44 92 V44 Q44 22 64 20 L64 92 Z" kind="lines" opacity={0.35} />
  <Glow x={62} y={70} r={14} a={a} />
  <Marks color={GRAPH} width={0.7} points={[[46, 58, 78, 58], [46, 64, 78, 64], [46, 74, 70, 74]]} />
  <Stone x={62} y={68} r={3.6} a={a} />
  <Stone x={53} y={55} r={1.5} a={a} ghost={false} />
  <Layers d="M80 18 Q94 26 96 42 V92 H80 Z" tones={[MIST, PALE]} dx={-1} dy={0.6} />
  <Field d="M80 18 Q94 26 96 42 V92 H88 V30 Q86 22 80 18 Z" kind="hatch" opacity={0.6} />
  {[30, 46, 62, 78].map(y => <circle key={y} cx={84} cy={y} r={0.9} fill={GRAPH} />)}
  <path d="M38 42 Q38 14 66 14 Q94 14 94 42" {...broken(CHAR, 1.2, '28 3 18 2 40 3')} transform="translate(0 -2.5)" />
  <Stipple x={36} y={86} w={60} h={6} n={34} seed={17} color={WARM} />
</>);

const chalice: Scene = a => (<>
  <Layers d="M46 22 H88 Q88 50 67 56 Q46 50 46 22 Z" tones={[OCHRE.light, OCHRE.base, OCHRE.dark]} dx={0.8} dy={0.8} />
  <Field d="M67 22 H88 Q88 50 67 56 Z" kind="hatch" opacity={0.4} />
  <path d="M48 34 H86 M49 39 H85" stroke={OCHRE.dark} strokeWidth={0.6} />
  {[54, 67, 80].map(x => <Stone key={x} x={x} y={36.5} r={x === 67 ? 2.4 : 1.5} a={a} ghost={false} />)}
  <Layers d="M64 55 H70 L69.5 74 H64.5 Z" tones={[OCHRE.base, OCHRE.dark]} />
  <ellipse cx={67} cy={64} rx={4.5} ry={1.6} fill={OCHRE.dark} />
  <Layers d="M50 86 Q67 70 84 86 Z" tones={[OCHRE.light, OCHRE.base, OCHRE.dark]} dx={0.6} dy={0.6} />
  <ellipse cx={67.8} cy={23} rx={19} ry={2.8} fill={a.ink} opacity={0.35} />
  <ellipse cx={67} cy={22.5} rx={19} ry={2.8} fill={a.ink} {...a.edge} />
  <path d="M86 23 Q88 30 86.5 34" fill="none" stroke={a.gem === 'diamond' ? GRAPH : a.ink} strokeWidth={1.6} strokeLinecap="round" />
  <circle cx={86.6} cy={38} r={1.3} fill={a.ink} {...a.edge} />
  <path d="M50 28 Q52 42 59 49" {...broken(OCHRE.light, 1.2, '8 3 6 2')} />
  <Stipple x={44} y={86} w={46} h={6} n={30} seed={19} color={WARM} />
</>);

const SCENES = { 1: [vein, shaft, cart, sieve], 2: [fingers, loupe, thread, bench], 3: [crown, sceptre, vault, chalice] } as const;

export function CardArt({ card }: { card: GemCard }) {
  // The card's number in its gem and tier picks the scene, so the same card always looks the same.
  const n = Number(card.id.slice(2)) || 0;
  return (
    <svg className="art" viewBox="0 0 100 92" preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false">
      {SCENES[card.tier][n % 4]!(inkOf(card.gem))}
      <Grain h={92} />
    </svg>
  );
}

/* ---------- Patrons: faceless figures, each carrying one point of colour ---------- */

type Figure = (a: Ink) => ReactNode;

const merchant: Figure = a => (<>
  <Layers d="M10 100 Q12 70 28 64 L34 62 L40 64 Q56 70 58 100 Z" tones={[PALE, GRAPH, CHAR]} />
  <path d="M28 64 L34 82 L40 64" fill={MIST} {...paperCut} />
  <path d="M28 64 L34 82 L40 64" {...broken(GRAPH, 0.7, '6 1.5 8 1.5')} />
  <Field d="M44 66 Q56 72 58 100 H46 Z" kind="hatch" opacity={0.6} />
  <Layers d="M27 54 Q27 44 34 44 Q41 44 41 54 Q41 62 34 63 Q27 62 27 54 Z" tones={[MIST, WARM]} dx={0.6} dy={0.6} />
  <g transform="translate(0 3)">
  <Layers d="M25 41 H43 V22 Q34 20 26 22 Z" tones={[GRAPH, CHAR]} />
  <path d="M25.5 37 H42.5" stroke={a.ink} strokeWidth={1.6} />
  <path d="M18 42 Q34 39 50 42" {...broken(CHAR, 1.6, '14 2 18 2')} />
  </g>
  <Stone x={42} y={76} r={3} a={a} />
</>);
const hooded: Figure = a => (<>
  <Layers d="M6 100 Q6 56 34 30 Q62 56 62 100 Z" tones={[PALE, GRAPH, CHAR]} />
  <Field d="M38 40 Q60 60 62 100 H44 Q46 68 38 40 Z" kind="hatch" opacity={0.5} />
  <path d="M34 30 Q20 46 18 76 M34 30 Q48 46 50 76" {...broken(GRAPH, 0.7, '10 3 6 2')} />
  <Layers d="M25 58 Q25 46 34 46 Q43 46 43 58 Q43 70 34 72 Q25 70 25 58 Z" tones={[MIST, PALE]} dx={0.6} dy={0.6} />
  <path d="M34 76 V84" stroke={OCHRE.base} strokeWidth={0.8} />
  <Glow x={34} y={88} r={8} a={a} />
  <Stone x={34} y={88} r={3.2} a={a} />
</>);
const profile: Figure = a => (<>
  <Layers d="M10 100 Q12 72 28 62 Q44 64 46 82 L60 84 L60 100 Z" tones={[PALE, GRAPH, CHAR]} />
  <Field d="M30 66 Q42 68 44 84 L58 86 V100 H36 Z" kind="lines" opacity={0.5} />
  <Layers d="M18 46 Q18 34 29 34 Q40 34 40 46 Q40 54 33 58 L28 60 Q19 56 18 46 Z" tones={[MIST, WARM]} dx={0.6} dy={0.6} />
  <Layers d="M24 34 Q28 22 38 26 Q44 30 40 38 Q36 32 24 34 Z" tones={[GRAPH, CHAR]} />
  <circle cx={42} cy={28} r={4.4} fill={CHAR} {...paperCut} />
  <path d="M26 60 L32 66 L36 60" {...broken(PALE, 1, '4 1 5 1')} />
  <path d="M21.5 49 V52" stroke={OCHRE.base} strokeWidth={0.7} />
  <path d="M21.5 52 C19 55 19.4 58.6 21.5 59.5 C23.6 58.6 24 55 21.5 52 Z" fill={a.ink} {...a.edge} />
</>);
const lamplighter: Figure = a => (<>
  <Layers d="M10 100 Q12 68 26 62 Q40 68 42 100 Z" tones={[PALE, GRAPH, CHAR]} />
  <Field d="M30 66 Q40 72 42 100 H32 Z" kind="hatch" opacity={0.5} />
  <Layers d="M19 50 Q19 42 26 42 Q33 42 33 50 Q33 58 26 59 Q19 58 19 50 Z" tones={[MIST, WARM]} dx={0.6} dy={0.6} />
  <Layers d="M17 44 Q26 32 35 44 Q26 40 17 44 Z" tones={[GRAPH, CHAR]} />
  <path d="M38 72 Q46 70 54 62" fill="none" stroke={GRAPH} strokeWidth={3} strokeLinecap="round" {...paperCut} />
  <path d="M56 58 V62" stroke={CHAR} strokeWidth={0.8} />
  <Glow x={56} y={70} r={13} a={a} />
  <path d="M51 63 H61 L60 76 H52 Z" fill={CHAR} {...dryInk} />
  <rect x={53} y={65} width={6} height={9} fill={a.ink} {...a.edge} />
  <path d="M56 66.5 V72.5" stroke={shine(a)} strokeWidth={1} strokeLinecap="round" />
</>);
const fanholder: Figure = a => (<>
  <Layers d="M8 100 Q8 70 32 62 Q56 70 56 100 Z" tones={[PALE, GRAPH, CHAR]} />
  <Field d="M8 100 Q10 80 20 72 L24 100 Z" kind="cross" opacity={0.5} />
  <Layers d="M24 62 L32 70 L40 62 L36 58 H28 Z" tones={[MIST, PALE]} dx={0.5} dy={0.5} />
  <Layers d="M24 46 Q24 36 32 36 Q40 36 40 46 Q40 55 32 56 Q24 55 24 46 Z" tones={[MIST, WARM]} dx={0.6} dy={0.6} />
  <Layers d="M22 40 Q24 28 32 28 Q40 28 42 40 Q36 34 22 40 Z" tones={[GRAPH, CHAR]} />
  <path d="M38 84 L22 70 A20 20 0 0 1 46 62 Z" fill={a.ink} opacity={0.35} transform="translate(0.8 0.6)" />
  <path d="M38 84 L22 70 A20 20 0 0 1 46 62 Z" fill={a.ink} {...a.edge} />
  <path d="M38 84 L34 64.6 A20 20 0 0 1 46 62 Z" fill={a.deep} opacity={0.55} />
  <Marks color={a.gem === 'diamond' ? GRAPH : a.paper} width={0.5} points={[[38, 84, 26, 66.5], [38, 84, 30, 64.2], [38, 84, 38, 62.6], [38, 84, 42, 62]]} />
  <Layers d="M36 82 Q42 84 46 80 L44 86 Q38 88 36 82 Z" tones={[MIST, WARM]} dx={0.4} dy={0.4} />
</>);
const FIGURES = [merchant, hooded, profile, lamplighter, fanholder];

export function PatronArt({ patron }: { patron: Patron }) {
  // The colour a patron asks for most is the one they carry.
  const most = mostNeeded(patron);
  const n = Number(patron.id.slice(1)) || 0;
  return (
    <svg className="art" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false">
      {FIGURES[n % FIGURES.length]!(inkOf(most))}
      <Grain h={100} />
    </svg>
  );
}

/** The shared print textures, rendered once wherever cards appear: paper cuts, dry ink, grain, hatching, halftones. */
export function ArtDefs() {
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true" focusable="false">
      <defs>
        {/* Torn fibre along cut edges. */}
        <filter id="gz-cut" x="-8%" y="-8%" width="116%" height="116%">
          <feTurbulence type="fractalNoise" baseFrequency="0.12" numOctaves="3" seed="4" result="n" />
          <feDisplacementMap in="SourceGraphic" in2="n" scale="2.4" xChannelSelector="R" yChannelSelector="G" />
        </filter>
        {/* Dry ink: small voids where the ink did not take. */}
        <filter id="gz-dry" x="-5%" y="-5%" width="110%" height="110%">
          <feTurbulence type="fractalNoise" baseFrequency="1.1" numOctaves="1" seed="2" result="t" />
          <feColorMatrix in="t" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -3 2.1" result="m" />
          <feComposite in="SourceGraphic" in2="m" operator="in" />
        </filter>
        <filter id="gz-grain" x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency="1.4" numOctaves="2" seed="9" />
          <feColorMatrix values="0 0 0 0 0.24  0 0 0 0 0.21  0 0 0 0 0.18  0 0 0 1.4 -0.78" />
        </filter>
        <pattern id="gz-hatch" width="2.4" height="2.4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <path d="M0 0 V2.4" stroke={CHAR} strokeWidth="0.45" opacity="0.7" />
        </pattern>
        <pattern id="gz-cross" width="2.2" height="2.2" patternUnits="userSpaceOnUse" patternTransform="rotate(30)">
          <path d="M0 0 V2.2 M0 0 H2.2" stroke={CHAR} strokeWidth="0.4" opacity="0.75" />
        </pattern>
        <pattern id="gz-lines" width="3" height="2" patternUnits="userSpaceOnUse">
          <path d="M0 1 H3" stroke={CHAR} strokeWidth="0.35" opacity="0.6" />
        </pattern>
        {GEMS.map(g => (
          <pattern key={g} id={`gz-ht-${g}`} width="1.9" height="1.9" patternUnits="userSpaceOnUse" patternTransform="rotate(15)">
            <circle cx="0.95" cy="0.95" r="0.62" fill={g === 'diamond' ? '#9fb3c2' : ACCENT[g].ink} />
          </pattern>
        ))}
        <radialGradient id="gz-fade-g"><stop offset="0.2" stopColor="#fff" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></radialGradient>
        <mask id="gz-fade" maskContentUnits="objectBoundingBox"><rect width="1" height="1" fill="url(#gz-fade-g)" /></mask>
      </defs>
    </svg>
  );
}
