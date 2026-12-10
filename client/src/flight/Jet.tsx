/**
 * A detailed airliner seen from above, nose up, in a 64 unit box: polished metal fuselage and wings, engine pods,
 * cockpit glass, and the colour's livery on the tail and wingtips. It stands for a plane that has landed.
 * `JetDefs` holds its gradients and shadow and must be inside the same SVG.
 */

const BODY = 'M32 2C35 2 35.7 7.5 35.7 13V49C35.7 54.5 33.8 59.6 32 61.5 30.2 59.6 28.3 54.5 28.3 49V13C28.3 7.5 29 2 32 2Z';
const WING_R = 'M35.4 23.5L60.5 37.2C61.4 37.7 61.6 38.6 61.6 39.6V41.3L35.4 35.6Z';
const WING_L = 'M28.6 23.5L3.5 37.2C2.6 37.7 2.4 38.6 2.4 39.6V41.3L28.6 35.6Z';
const TAIL_R = 'M35.2 50.5L46.5 56.6V59.2L34.6 56.8Z';
const TAIL_L = 'M28.8 50.5L17.5 56.6V59.2L29.4 56.8Z';

export function JetDefs({ colours }: { colours: readonly { fill: string; ink: string }[] }) {
  return (
    <>
      <linearGradient id="jet-body" x1="0" x2="1" y1="0" y2="0">
        <stop offset="0" stopColor="#7d8794" />
        <stop offset="0.28" stopColor="#f4f6f9" />
        <stop offset="0.45" stopColor="#ffffff" />
        <stop offset="0.75" stopColor="#c9ced6" />
        <stop offset="1" stopColor="#6b7480" />
      </linearGradient>
      <linearGradient id="jet-wing" x1="0" x2="0" y1="0" y2="1">
        <stop offset="0" stopColor="#eef1f5" />
        <stop offset="0.55" stopColor="#c3c9d1" />
        <stop offset="1" stopColor="#8c95a1" />
      </linearGradient>
      <linearGradient id="jet-engine" x1="0" x2="1" y1="0" y2="0">
        <stop offset="0" stopColor="#4b525c" />
        <stop offset="0.4" stopColor="#d9dde3" />
        <stop offset="1" stopColor="#3d434b" />
      </linearGradient>
      <linearGradient id="jet-glass" x1="0" x2="0" y1="0" y2="1">
        <stop offset="0" stopColor="#8fd0ff" />
        <stop offset="1" stopColor="#0d2a45" />
      </linearGradient>
      {colours.map((c, i) => (
        <linearGradient key={i} id={`jet-livery-${i}`} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor={c.ink} />
          <stop offset="0.45" stopColor={c.fill} />
          <stop offset="1" stopColor={c.ink} />
        </linearGradient>
      ))}
      <filter id="jet-shadow" x="-30%" y="-30%" width="160%" height="160%">
        <feDropShadow dx="2.5" dy="3.5" stdDeviation="2.2" floodColor="#000" floodOpacity="0.45" />
      </filter>
    </>
  );
}

export function Jet({ colour, x, y, angle = 0, size }: { colour: number; x: number; y: number; angle?: number; size: number }) {
  const livery = `url(#jet-livery-${colour})`;
  return (
    <g transform={`translate(${x} ${y}) rotate(${angle}) scale(${size / 64}) translate(-32 -32)`}>
      <g filter="url(#jet-shadow)">
        <path d={WING_L} fill="url(#jet-wing)" />
        <path d={WING_R} fill="url(#jet-wing)" />
        <path d={TAIL_L} fill="url(#jet-wing)" />
        <path d={TAIL_R} fill="url(#jet-wing)" />
        <path d={BODY} fill="url(#jet-body)" />
      </g>
      {/* Panel lines and flaps on the wings. */}
      <g fill="none" stroke="#6d7682" strokeWidth={0.45} opacity={0.7}>
        <path d="M36 33.2L60.8 39.6M28 33.2L3.2 39.6" />
        <path d="M45 33.6L46 36.9M52 36.3L52.6 38.4M19 33.6L18 36.9M12 36.3L11.4 38.4" />
      </g>
      {/* Leading edges catch the light. */}
      <path d="M35.6 23.9L60.3 37.4M28.4 23.9L3.7 37.4" stroke="#fff" strokeWidth={0.8} opacity={0.85} strokeLinecap="round" />
      {/* Engine pods under the wings. */}
      {[17.2, 42.8].map(ex => (
        <g key={ex}>
          <rect x={ex - 2.4} y={25.5} width={4.8} height={10.5} rx={2.2} fill="url(#jet-engine)" />
          <ellipse cx={ex} cy={25.9} rx={2.1} ry={0.9} fill="#1b1f25" />
        </g>
      ))}
      {/* Livery: wingtips, tail planes' tips, the fin along the tail, and a cheatline. */}
      <path d="M58 36L60.5 37.2C61.4 37.7 61.6 38.6 61.6 39.6V41.3L58.6 40.6Z" fill={livery} />
      <path d="M6 36L3.5 37.2C2.6 37.7 2.4 38.6 2.4 39.6V41.3L5.4 40.6Z" fill={livery} />
      <path d="M44 55.2L46.5 56.6V59.2L44.3 58.7ZM20 55.2L17.5 56.6V59.2L19.7 58.7Z" fill={livery} />
      <path d="M32 44C33 44 33.3 46 33.3 48V60.2C32.8 61 32.4 61.4 32 61.5 31.6 61.4 31.2 61 30.7 60.2V48C30.7 46 31 44 32 44Z" fill={livery} />
      <rect x={28.6} y={13.4} width={6.8} height={1.2} fill={livery} />
      <rect x={28.4} y={40.4} width={7.2} height={1.2} fill={livery} />
      {/* Cockpit glass and a highlight down the fuselage. */}
      <path d="M29.9 6.4C30.6 5.3 33.4 5.3 34.1 6.4L33.6 8.2H30.4Z" fill="url(#jet-glass)" />
      <path d="M30.4 10V47" stroke="#fff" strokeWidth={0.9} opacity={0.7} strokeLinecap="round" />
    </g>
  );
}
