// Draws the chess pieces: one silhouette per piece, in a light and a dark set.
// Run with `node art/chess.mjs`. Writes client/public/art/chess/{white,black}-{piece}.svg.
import { mkdirSync, writeFileSync } from 'node:fs';

const out = new URL('../client/public/art/chess/', import.meta.url);
mkdirSync(out, { recursive: true });

const SETS = {
  white: { fill: '#f6f2e8', shade: '#ddd6c6', line: '#1b1f29', detail: '#1b1f29' },
  black: { fill: '#2a2f3a', shade: '#1b1f28', line: '#0b0d14', detail: '#d9d3c4' },
};

// Every piece stands on the same plinth. Shapes are listed back to front.
const plinth = '<rect x="19" y="78" width="62" height="10" rx="3"/>';
const PIECES = {
  pawn: `
    <path d="M33 78c3-10 8-17 9-26h16c1 9 6 16 9 26z"/>
    <rect x="35" y="45" width="30" height="7" rx="3.500"/>
    <circle cx="50" cy="33" r="12.500"/>`,
  rook: `
    <rect x="24" y="70" width="52" height="8" rx="2"/>
    <path d="M31 70l3-32h32l3 32z"/>
    <rect x="27" y="31" width="46" height="7" rx="2"/>
    <path d="M27 31V15h9v6h9v-6h10v6h9v-6h9v16z"/>`,
  knight: `
    <path d="M30 78c-1-12 7-19 15-27-7 3-14 4-19 9l-7-6c0-11 9-22 18-29l2-11 7 8c15 1 26 14 26 32 0 9-4 15-2 24z"/>
    <circle cx="40" cy="31" r="2.800" class="d"/>
    <path d="M58 24c6 6 9 14 9 26" class="s"/>`,
  bishop: `
    <path d="M34 78c3-9 8-15 8-22h16c0 7 5 13 8 22z"/>
    <rect x="34" y="50" width="32" height="7" rx="3.500"/>
    <path d="M50 15c11 8 16 18 13 28-3 5-23 5-26 0-3-10 2-20 13-28z"/>
    <path d="M55 24l-9 12" class="s"/>
    <circle cx="50" cy="11" r="4.500"/>`,
  queen: `
    <path d="M30 78l-8-44 15 18v-25l9 23 4-28 4 28 9-23v25l15-18-8 44z"/>
    <rect x="28" y="68" width="44" height="7" rx="2"/>
    <circle cx="22" cy="32" r="4.500"/><circle cx="37" cy="25" r="4.500"/><circle cx="50" cy="20" r="4.500"/><circle cx="63" cy="25" r="4.500"/><circle cx="78" cy="32" r="4.500"/>`,
  king: `
    <path d="M30 78c-2-14-7-25-3-36 8-5 38-5 46 0 4 11-1 22-3 36z"/>
    <rect x="28" y="68" width="44" height="7" rx="2"/>
    <path d="M46 10h8v7h7v8h-7v12h-8V25h-7v-8h7z"/>`,
};

for (const [set, c] of Object.entries(SETS)) {
  for (const [name, body] of Object.entries(PIECES)) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  <style>.d{fill:${c.detail};stroke:none}.s{fill:none;stroke:${c.detail};stroke-width:3}</style>
  <g fill="${c.fill}" stroke="${c.line}" stroke-width="3.500" stroke-linejoin="round" stroke-linecap="round">
    ${plinth}${body}
  </g>
</svg>
`;
    writeFileSync(new URL(`${set}-${name}.svg`, out), svg);
  }
}
console.log('wrote', Object.keys(SETS).length * Object.keys(PIECES).length, 'pieces');
