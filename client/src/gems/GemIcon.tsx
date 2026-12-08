import type { Token } from '@xiangqi/shared';

/** Each gem's colours: the stone, a lighter facet and a darker one. Onyx gets a light edge so it shows on dark felt. */
export const GEM_COLOR: Record<Token, { base: string; light: string; dark: string; edge: string }> = {
  diamond: { base: '#dfe7ee', light: '#ffffff', dark: '#a9b8c6', edge: '#7f8fa0' },
  sapphire: { base: '#2f6bd0', light: '#79a6f2', dark: '#1b3f86', edge: '#152f66' },
  emerald: { base: '#1f9a66', light: '#5fd3a0', dark: '#0f5c3c', edge: '#0a4029' },
  ruby: { base: '#c8213a', light: '#f0687a', dark: '#7d1222', edge: '#5c0c18' },
  onyx: { base: '#2c2f36', light: '#5a606c', dark: '#131519', edge: '#8a919e' },
  gold: { base: '#d6a72c', light: '#f5d36e', dark: '#94701a', edge: '#6b500f' },
};

/**
 * One gem as a cut stone, seen from above. Each has its own cut, so they read apart without colour:
 * a round brilliant diamond, an oval sapphire, a step-cut emerald, a trillion ruby, a hexagonal onyx and a gold coin.
 */
export function GemIcon({ gem, size = 24, className }: { gem: Token; size?: number; className?: string }) {
  const c = GEM_COLOR[gem];
  const facet = { stroke: c.dark, strokeWidth: 1, strokeLinejoin: 'round' as const, opacity: 0.7 };
  const outline = { stroke: c.edge, strokeWidth: 1.4, strokeLinejoin: 'round' as const };
  let shape;
  switch (gem) {
    case 'diamond': {
      const pts = (r: number, turn = 0) => Array.from({ length: 8 }, (_, i) => {
        const a = (i / 8) * Math.PI * 2 + turn;
        return `${16 + r * Math.cos(a)},${16 + r * Math.sin(a)}`;
      }).join(' ');
      shape = (<>
        <circle cx="16" cy="16" r="13" fill={c.base} {...outline} />
        <polygon points={pts(7, Math.PI / 8)} fill={c.light} {...facet} />
        {Array.from({ length: 8 }, (_, i) => {
          const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
          return <line key={i} x1={16 + 7 * Math.cos(a)} y1={16 + 7 * Math.sin(a)} x2={16 + 13 * Math.cos(a + Math.PI / 8)} y2={16 + 13 * Math.sin(a + Math.PI / 8)} {...facet} />;
        })}
      </>);
      break;
    }
    case 'sapphire':
      shape = (<>
        <ellipse cx="16" cy="16" rx="10.5" ry="13.5" fill={c.base} {...outline} />
        <ellipse cx="16" cy="16" rx="5" ry="7" fill={c.light} {...facet} />
        <path d="M16 2.5 L16 9 M16 23 L16 29.5 M5.5 16 L11 16 M21 16 L26.5 16" {...facet} />
      </>);
      break;
    case 'emerald':
      shape = (<>
        <polygon points="9,3 23,3 28,8 28,24 23,29 9,29 4,24 4,8" fill={c.base} {...outline} />
        <polygon points="11.5,8 20.5,8 23,10.5 23,21.5 20.5,24 11.5,24 9,21.5 9,10.5" fill={c.light} {...facet} />
        <path d="M9 3 L11.5 8 M23 3 L20.5 8 M28 8 L23 10.5 M28 24 L23 21.5 M23 29 L20.5 24 M9 29 L11.5 24 M4 24 L9 21.5 M4 8 L9 10.5" {...facet} />
      </>);
      break;
    case 'ruby':
      shape = (<>
        <path d="M16 3.5 Q17.5 3.5 28.5 24.5 Q29 27.5 26 27.5 L6 27.5 Q3 27.5 3.5 24.5 Q14.5 3.5 16 3.5 Z" fill={c.base} {...outline} />
        <polygon points="16,11 22.5,23 9.5,23" fill={c.light} {...facet} />
        <path d="M16 3.5 L16 11 M28.5 25 L22.5 23 M3.5 25 L9.5 23" {...facet} />
      </>);
      break;
    case 'onyx':
      shape = (<>
        <polygon points="16,2.5 28,9.25 28,22.75 16,29.5 4,22.75 4,9.25" fill={c.base} {...outline} />
        <polygon points="16,9 22,12.5 22,19.5 16,23 10,19.5 10,12.5" fill={c.light} {...facet} />
        <path d="M16 2.5 L16 9 M28 9.25 L22 12.5 M28 22.75 L22 19.5 M16 29.5 L16 23 M4 22.75 L10 19.5 M4 9.25 L10 12.5" {...facet} />
      </>);
      break;
    case 'gold':
      shape = (<>
        <circle cx="16" cy="16" r="13" fill={c.base} {...outline} />
        <circle cx="16" cy="16" r="9.5" fill="none" stroke={c.dark} strokeWidth="1.2" opacity="0.8" />
        <path d="M16 9.5 L17.9 14 L22.5 14.2 L18.9 17.1 L20.2 21.6 L16 19 L11.8 21.6 L13.1 17.1 L9.5 14.2 L14.1 14 Z" fill={c.light} stroke={c.dark} strokeWidth="0.8" strokeLinejoin="round" />
      </>);
      break;
  }
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      {shape}
      {/* A small glint, top left. */}
      <path d="M10.5 9.5 Q12 7.5 14.5 7" stroke="#fff" strokeOpacity="0.75" strokeWidth="1.4" strokeLinecap="round" fill="none" />
    </svg>
  );
}
