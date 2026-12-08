// Draws the game art. Run: node art/build.mjs
// Writes board.svg, pieces/*.svg and preview.html next to this file.
// The SVGs are also copied to client/public/art for the app.
import { writeFileSync, mkdirSync, cpSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const C = { cobalt: '#1c3f7c', ink: '#152b52', celadon: '#a8c9ba', river: '#93bbb0', page: '#e3ece7', porcelain: '#fbfcfa', red: '#b3261e', gold: '#f2b632' };
const FONT = "'Kaiti SC','STKaiti','KaiTi','BiauKai','Songti SC',serif";
const TYPES = ['general', 'advisor', 'elephant', 'chariot', 'horse', 'cannon', 'soldier'];
const GLYPH = { red: [...'帥仕相車馬砲兵'], black: [...'將士象車馬炮卒'] };

// Board units: 100 per square, first intersection at (100,100).
const at = (c, r) => [100 + c * 100, 100 + r * 100];

const pieceDefs = `<radialGradient id="glaze" cx=".38" cy=".3" r=".8"><stop offset="0" stop-color="#fff"/><stop offset=".62" stop-color="${C.porcelain}"/><stop offset="1" stop-color="#d5e0e0"/></radialGradient>`;

// 100x100 box. Red has one thick ring, Black two thin ones, so sides differ without colour.
function piece(side, type) {
  const ink = side === 'red' ? C.red : C.cobalt;
  const rings = side === 'red'
    ? `<circle cx="50" cy="48" r="36" fill="none" stroke="${ink}" stroke-width="3"/>`
    : `<circle cx="50" cy="48" r="37.5" fill="none" stroke="${ink}" stroke-width="1.6"/><circle cx="50" cy="48" r="33.5" fill="none" stroke="${ink}" stroke-width="1.6"/>`;
  return `<ellipse cx="51" cy="55" rx="44" ry="42" fill="${C.ink}" opacity=".28"/><circle cx="50" cy="51.5" r="43" fill="#8fa5ac"/><circle cx="50" cy="48" r="43" fill="url(#glaze)"/>${rings}<text x="50" y="66.5" text-anchor="middle" font-family="${FONT}" font-size="52" font-weight="700" fill="${ink}">${GLYPH[side][TYPES.indexOf(type)]}</text>`;
}

function fret(len, n) {
  const w = len / n;
  let d = '';
  for (let i = 0; i < n; i++) { const x = i * w; d += `M${x} 26h${w}M${x + w * .8} 26V9H${x + w * .26}V19H${x + w * .55}`; }
  return `<path d="${d}"/>`;
}

function waves() {
  let s = '';
  for (let row = 0; row < 6; row++) for (let i = -1; i < 18; i++) {
    const x = 100 + i * 50 + (row % 2) * 25, y = 515 + row * 21;
    s += `<circle cx="${x}" cy="${y}" r="27" fill="${C.river}"/>` + [26, 18, 10].map(r => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('');
  }
  return s;
}

function board() {
  let g = '';
  for (let r = 0; r < 10; r++) g += `M100 ${100 + r * 100}H900`;
  for (let c = 0; c < 9; c++) g += c === 0 || c === 8 ? `M${100 + c * 100} 100V1000` : `M${100 + c * 100} 100V500M${100 + c * 100} 600V1000`;
  g += 'M400 100L600 300M600 100L400 300M400 800L600 1000M600 800L400 1000';
  let m = '';
  const marks = [[1, 2], [7, 2], [1, 7], [7, 7], ...[0, 2, 4, 6, 8].flatMap(c => [[c, 3], [c, 6]])];
  for (const [c, r] of marks) {
    const [x, y] = at(c, r);
    for (const sx of [-1, 1]) { if ((c === 0 && sx < 0) || (c === 8 && sx > 0)) continue;
      for (const sy of [-1, 1]) m += `M${x + sx * 8} ${y + sy * 24}V${y + sy * 8}H${x + sx * 24}`; }
  }
  const sideText = (x, t) => `<text x="${x}" y="569" text-anchor="middle" font-family="${FONT}" font-size="56" font-weight="700" letter-spacing="36" fill="${C.ink}" stroke="${C.river}" stroke-width="12" stroke-linejoin="round" paint-order="stroke">${t}</text>`;
  return `<rect width="1000" height="1100" rx="18" fill="${C.cobalt}"/>
<g fill="none" stroke="#d9e8e4" stroke-width="2.4"><g transform="translate(34 0)">${fret(932, 30)}</g><g transform="translate(966 1100) rotate(180)">${fret(932, 30)}</g><g transform="translate(1000 34) rotate(90)">${fret(1032, 33)}</g><g transform="translate(0 1066) rotate(-90)">${fret(1032, 33)}</g></g>
<rect x="36" y="36" width="928" height="1028" rx="4" fill="${C.celadon}"/>
<clipPath id="riverClip"><rect x="100" y="500" width="800" height="100"/></clipPath>
<g clip-path="url(#riverClip)"><rect x="100" y="500" width="800" height="100" fill="${C.river}"/><g fill="none" stroke="#d3e6de" stroke-width="1.8">${waves()}</g></g>
${sideText(318, '楚河')}${sideText(718, '漢界')}
<rect x="90" y="90" width="820" height="920" fill="none" stroke="${C.cobalt}" stroke-width="5"/>
<path d="${g}" fill="none" stroke="${C.cobalt}" stroke-width="2.6"/><path d="${m}" fill="none" stroke="${C.cobalt}" stroke-width="2.6"/>`;
}

// Highlights, centred on 0,0.
const mark = {
  move: `<circle r="13" fill="${C.cobalt}" stroke="#fff" stroke-width="4"/>`,
  capture: `<circle r="47" fill="none" stroke="${C.gold}" stroke-width="7" stroke-dasharray="50 23.8" stroke-dashoffset="25"/>`,
  selected: `<circle r="53" fill="${C.gold}"/>`,
  last: `<path d="M-46-26V-46H-26M26-46H46V-26M46 26V46H26M-26 46H-46V26" fill="none" stroke="#fff" stroke-width="6"/>`,
  from: `<circle r="17" fill="none" stroke="#fff" stroke-width="6"/>`,
  check: `<circle r="49" fill="${C.red}" opacity=".35"/><circle r="49" fill="none" stroke="${C.red}" stroke-width="5"/>`,
};
const put = (c, r, s) => `<g transform="translate(${at(c, r).join(' ')})">${s}</g>`;
const putPiece = (c, r, side, type, lift = 0) => `<g transform="translate(${50 + c * 100} ${52 + r * 100 - lift})">${piece(side, type)}</g>`;

// A real position: 1. cannon to centre, horse out; 2. horse out, chariot across. Red to move.
const back = ['chariot', 'horse', 'elephant', 'advisor', 'general', 'advisor', 'elephant', 'horse', 'chariot'];
const pos = new Map();
back.forEach((t, c) => { pos.set(`${c},0`, ['black', t]); pos.set(`${c},9`, ['red', t]); });
for (const c of [1, 7]) { pos.set(`${c},2`, ['black', 'cannon']); pos.set(`${c},7`, ['red', 'cannon']); }
for (const c of [0, 2, 4, 6, 8]) { pos.set(`${c},3`, ['black', 'soldier']); pos.set(`${c},6`, ['red', 'soldier']); }
for (const [a, b] of [['7,7', '4,7'], ['7,0', '6,2'], ['7,9', '6,7'], ['8,0', '7,0']]) { pos.set(b, pos.get(a)); pos.delete(a); }
const game = `<svg class="board" viewBox="0 0 1000 1100" role="img" aria-label="Chinese chess board, Red to move, cannon selected"><defs>${pieceDefs}</defs>${board()}
${put(8, 0, mark.from)}${put(7, 0, mark.last)}${put(4, 7, mark.selected)}
${[...pos].map(([k, [s, t]]) => putPiece(...k.split(',').map(Number), s, t, k === '4,7' ? 6 : 0)).join('')}
${[[2, 7], [3, 7], [5, 7], [4, 8]].map(([c, r]) => put(c, r, mark.move)).join('')}${put(4, 3, mark.capture)}</svg>`;

const svg = (vb, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}">${body}</svg>\n`;
mkdirSync(join(here, 'pieces'), { recursive: true });
writeFileSync(join(here, 'board.svg'), svg('0 0 1000 1100', board()));
for (const s of ['red', 'black']) for (const t of TYPES) writeFileSync(join(here, 'pieces', `${s}-${t}.svg`), svg('0 0 100 100', `<defs>${pieceDefs}</defs>${piece(s, t)}`));

const mini = (s, t) => `<svg viewBox="0 0 100 100" aria-hidden="true">${piece(s, t)}</svg>`;
const set = s => `<div class="set">${TYPES.map(t => `<figure>${mini(s, t)}<figcaption>${t}</figcaption></figure>`).join('')}</div>`;
const state = (label, under, over, s, t) => `<figure><svg viewBox="-60 -60 120 120" aria-hidden="true"><rect x="-60" y="-60" width="120" height="120" fill="${C.celadon}"/><path d="M-60 0H60M0-60V60" stroke="${C.cobalt}" stroke-width="2.6"/>${under}${s ? `<g transform="translate(-50 -48)">${piece(s, t)}</g>` : ''}${over}</svg><figcaption>${label}</figcaption></figure>`;

writeFileSync(join(here, 'preview.html'), `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Chinese chess artwork</title><style>
*{box-sizing:border-box}body{margin:0;background:${C.page};color:${C.ink};font:16px/1.5 -apple-system,'Segoe UI',sans-serif}
main{max-width:1120px;margin:auto;padding:32px 20px 64px}h2{font-size:20px;margin:56px 0 16px}
.game{display:grid;grid-template-columns:minmax(0,640px) minmax(240px,1fr);gap:40px;align-items:center}.board{width:100%;display:block}
.side{display:grid;gap:20px}.player{display:flex;gap:14px;align-items:center;padding:12px 0}.player svg{width:56px;flex:none}.player b{display:block;font-size:20px}
.turn{border-bottom:4px solid ${C.gold}}.row{display:flex;gap:12px}
button,input{font:inherit;min-height:48px;border-radius:8px;border:2px solid ${C.cobalt};padding:0 18px;color:${C.ink};background:#fff}button{font-weight:600}.primary{background:${C.cobalt};color:#fff}
.home{background:${C.cobalt};color:#fff;border-radius:16px;padding:48px;display:grid;grid-template-columns:1fr minmax(0,360px);gap:40px;align-items:center}
.home h1{font:700 88px/1 ${FONT};margin:0 0 8px}.home p{margin:0;font-size:20px}.home .pair{display:flex;margin-top:28px}.home .pair svg{width:120px}.home .pair svg+svg{margin-left:-18px}
.form{display:grid;gap:16px}.form label{display:grid;gap:6px;font-weight:600}.form input{width:100%;border-color:#fff}.form .primary{background:${C.gold};color:${C.ink};border-color:${C.gold}}.join{display:grid;grid-template-columns:1fr auto;gap:12px;align-items:end}
figure{margin:0;text-align:center}figcaption{font-size:14px;margin-top:4px;text-transform:capitalize}.set{display:grid;grid-template-columns:repeat(7,1fr);gap:12px;margin-bottom:20px}.states{display:grid;grid-template-columns:repeat(6,1fr);gap:16px}.states figcaption{text-transform:none}
h3{margin:0;font-size:18px}.clock{margin-left:auto;font-size:32px;font-weight:700;font-variant-numeric:tabular-nums}
.rooms{display:grid;grid-template-columns:1fr 1fr;gap:20px;align-items:start}.panel{background:#fff;border-radius:16px;padding:28px;display:grid;gap:16px}.panel p{margin:0}.gap{margin-top:20px}
.switch{display:flex;justify-content:space-between;align-items:center;gap:16px;min-height:48px;cursor:pointer}.switch small{display:block;font-size:14px}
.switch input{appearance:none;flex:none;width:52px;height:30px;min-height:0;padding:0;border:0;border-radius:15px;background:#8499a0;position:relative;cursor:pointer}.switch input:before{content:'';position:absolute;width:24px;height:24px;top:3px;left:3px;border-radius:50%;background:#fff;transition:left .15s}.switch input:checked{background:${C.cobalt}}.switch input:checked:before{left:25px}
:focus-visible{outline:3px solid ${C.gold};outline-offset:2px}.times{border:0;padding:0;margin:0}.times legend{font-weight:600;margin-bottom:8px}.chips{display:flex;flex-wrap:wrap;gap:8px}.chips label{border:2px solid ${C.cobalt};border-radius:8px;min-height:44px;padding:0 14px;display:flex;align-items:center;cursor:pointer}.chips input{position:absolute;opacity:0;min-height:0}.chips label:has(:checked){background:${C.cobalt};color:#fff}.chips label:has(:focus-visible){outline:3px solid ${C.gold};outline-offset:2px}
.secs{display:none;margin-top:12px}.secs input{display:block;width:140px}form:has(#custom:checked) .secs{display:block}form:not(:has(#timer:checked)) .times{display:none}
dl{display:grid;grid-template-columns:1fr auto;gap:8px;margin:0}dd{margin:0;font-weight:600}
@media(max-width:800px){.rooms{grid-template-columns:minmax(0,1fr)}.panel{padding:20px}main{padding:16px 12px 48px}.game,.home{grid-template-columns:minmax(0,1fr);gap:24px}.home{padding:28px 20px}.home h1{font-size:68px}.set{grid-template-columns:repeat(4,1fr)}.states{grid-template-columns:repeat(3,1fr)}}
</style></head><body><main>
<section class="game">${game}<div class="side"><div class="player">${mini('black', 'general')}<div><b>Momo</b>Black</div></div><div>Room <b style="font-size:28px;letter-spacing:.08em;display:block">004217</b></div><div class="player turn">${mini('red', 'general')}<div><b>Momo (you)</b>Red, your turn</div><span class="clock">0:42</span></div><div class="row"><button>悔棋 Undo</button><button>投降 Resign</button></div></div></section>
<h2>Home screen</h2><section class="home"><div><h1>象棋</h1><p>Chinese chess with a friend</p><div class="pair">${mini('red', 'general')}${mini('black', 'general')}</div></div><div class="form"><label>Your name<input value="Momo"></label><button class="primary">Create room</button><div class="join"><label>Room code<input placeholder="6 digits" inputmode="numeric" maxlength="6"></label><button>Join</button></div></div></section>
<h2>Room rules (waiting room)</h2><section class="rooms">
<form class="panel"><h3>Room 004217</h3><p>You are the host. Both players see these rules before the game starts.</p>
<label class="switch"><span><b>Allow 悔棋 (undo)</b><small>Your opponent must agree each time</small></span><input type="checkbox" role="switch" checked></label>
<label class="switch"><span><b>Turn timer</b><small>Run out of time and you lose</small></span><input type="checkbox" role="switch" id="timer" checked></label>
<fieldset class="times"><legend>Time per turn</legend><div class="chips">${['30 sec', '1 min', '2 min', '5 min', 'Custom'].map((t, i) => `<label><input type="radio" name="time"${i === 1 ? ' checked' : ''}${t === 'Custom' ? ' id="custom"' : ''}>${t}</label>`).join('')}</div>
<label class="secs">Seconds (10 to 600)<input type="number" min="10" max="600" value="45"></label></fieldset>
<div class="row"><button type="button" class="primary">Start game</button><button type="button">Copy invite link</button></div></form>
<div class="panel"><h3>What your opponent sees</h3><dl><dt>悔棋 (undo)</dt><dd>Allowed</dd><dt>Turn timer</dt><dd>1 min per turn</dd></dl><p>Waiting for the host to start</p>
<h3 class="gap">When someone asks for 悔棋</h3><p><b>Momo</b> wants to take back their last move.</p><div class="row"><button type="button" class="primary">Allow</button><button type="button">Decline</button></div></div></section>
<h2>Pieces</h2>${set('red')}${set('black')}
<h2>Board highlights</h2><div class="states">${state('Selected', mark.selected, '', 'red', 'cannon')}${state('Can move here', '', mark.move)}${state('Can capture', '', mark.capture, 'black', 'soldier')}${state('Moved from', mark.from, '')}${state('Moved to', mark.last, '', 'black', 'chariot')}${state('In check', mark.check, '', 'red', 'general')}</div>
</main></body></html>\n`);
for (const f of ['board.svg', 'pieces']) cpSync(join(here, f), join(here, '../client/public/art', f), { recursive: true });
console.log('art written');
