import type { PieceType } from '@xiangqi/shared';

const line = { fill: 'none', stroke: 'currentColor', strokeWidth: 2.4, strokeLinecap: 'round' } as const;
const ICONS = {
  general: <path d="M3 7l5 4.5L12 4l4 7.500L21 7l-2 12H5z" />,
  advisor: <path d="M12 2.500l8 3v6.500c0 5-3.500 8-8 9.500-4.500-1.500-8-4.500-8-9.500V5.500z" />,
  elephant: <path d="M2 13c0-4 3-7 8-7h2c1-1.300 2.600-2 4.300-2C19.600 4 22 6.300 22 9.500V18h-2.400v-5.500h-2V20h-4v-4H9v4H5v-4.500l-1.200-.7V17H2z" />,
  horse: <path d="M7 21h11.500c.5-6.500-.5-11-3.500-14l-2-1.500V2.500l-3 3C7 7 5 10 3.500 13l2.200 2.700 3-1.400 2.800-.8c0 2.500-4 3.500-4.500 7.500z" />,
  chariot: <g {...line}><circle cx="12" cy="12" r="9" /><path d="M12 3v18M3 12h18M5.600 5.600l12.800 12.800M18.400 5.600L5.600 18.400" strokeWidth="1.800" /></g>,
  cannon: <><path d="M3 11L18.500 3l3 5.500L8 17z" /><circle cx="8" cy="16" r="5" /></>,
  soldier: <path d="M12 1.500l2.200 3V14H18v2.400h-4.500V22h-3v-5.600H6V14h3.800V4.500z" />,
} satisfies Record<PieceType, unknown>;

/** A small picture of the piece, for players who do not read the characters. */
export function PieceHint({ type }: { type: PieceType }) {
  return <svg className="hint" viewBox="-4 -4 32 32" fill="currentColor">{ICONS[type]}</svg>;
}
