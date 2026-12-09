/** Small sounds made on the fly with Web Audio, so there are no files to load. */
let ctx: AudioContext | null = null;

function audio() {
  ctx ??= new AudioContext();
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

// Browsers only let a page make sound after the person has touched it, so wake the audio on the first touch.
for (const type of ['pointerdown', 'keydown'] as const) addEventListener(type, () => audio(), { once: true, capture: true });

/** One hard little impact, like two marbles or a die on a table: a short burst of bright, out-of-tune ringing. */
function clack(a: AudioContext, at: number, pitch: number, loud: number) {
  const tune = pitch * (0.94 + Math.random() * 0.12); // no two hits sound quite the same
  // Ringing modes of a small solid ball are not in tune with each other, which is what makes it sound hard.
  for (const [ratio, level, ring] of [[1, 1, 0.05], [2.76, 0.5, 0.03], [5.4, 0.25, 0.018]] as const) {
    const out = a.createGain();
    out.connect(a.destination);
    out.gain.setValueAtTime(0.0001, at);
    out.gain.exponentialRampToValueAtTime(loud * level, at + 0.0015);
    out.gain.exponentialRampToValueAtTime(0.0001, at + ring);
    const tone = a.createOscillator();
    tone.frequency.value = tune * ratio;
    tone.connect(out);
    tone.start(at); tone.stop(at + ring + 0.01);
  }
  // The tick of the contact itself.
  const length = Math.floor(a.sampleRate * 0.006);
  const buffer = a.createBuffer(1, length, a.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 2;
  const noise = a.createBufferSource();
  noise.buffer = buffer;
  const high = a.createBiquadFilter();
  high.type = 'highpass';
  high.frequency.value = 3000;
  const tick = a.createGain();
  tick.gain.value = loud * 0.8;
  noise.connect(high).connect(tick).connect(a.destination);
  noise.start(at);
}

/** Hits that come quicker and softer each time, like something bouncing to rest. */
function bounce(a: AudioContext, at: number, pitch: number, loud: number, hits: number, gap: number) {
  let t = at;
  for (let n = 0; n < hits; n++) {
    clack(a, t, pitch, loud * 0.45 ** n);
    t += gap * 0.68 ** n;
  }
}

/** A soft gong for check. */
function gong(a: AudioContext, at: number) {
  for (const [f, loud] of [[392, 0.16], [588, 0.08], [784, 0.05], [1176, 0.025]] as const) {
    const out = a.createGain();
    out.connect(a.destination);
    out.gain.setValueAtTime(0.0001, at);
    out.gain.exponentialRampToValueAtTime(loud, at + 0.01);
    out.gain.exponentialRampToValueAtTime(0.0001, at + 1.1);
    const tone = a.createOscillator();
    tone.frequency.value = f;
    tone.connect(out);
    tone.start(at); tone.stop(at + 1.15);
  }
}

/** A burst of noise through a band of frequencies, shaped by a quick rise and a fall. */
function hiss(a: AudioContext, at: number, length: number, from: number, to: number, loud: number) {
  const size = Math.floor(a.sampleRate * length);
  const buffer = a.createBuffer(1, size, a.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < size; i++) data[i] = Math.random() * 2 - 1;
  const noise = a.createBufferSource();
  noise.buffer = buffer;
  const band = a.createBiquadFilter();
  band.type = 'bandpass';
  band.Q.value = 0.9;
  band.frequency.setValueAtTime(from, at);
  band.frequency.exponentialRampToValueAtTime(to, at + length);
  const out = a.createGain();
  out.gain.setValueAtTime(0.0001, at);
  out.gain.exponentialRampToValueAtTime(loud, at + length * 0.25);
  out.gain.exponentialRampToValueAtTime(0.0001, at + length);
  noise.connect(band).connect(out).connect(a.destination);
  noise.start(at);
}

/** A soft bell: a tone with a slightly sharp overtone, fading out. */
function bell(a: AudioContext, at: number, f: number, loud: number, ring: number) {
  for (const [ratio, level] of [[1, 1], [2.01, 0.3], [3.02, 0.08]] as const) {
    const out = a.createGain();
    out.connect(a.destination);
    out.gain.setValueAtTime(0.0001, at);
    out.gain.exponentialRampToValueAtTime(loud * level, at + 0.008);
    out.gain.exponentialRampToValueAtTime(0.0001, at + ring);
    const tone = a.createOscillator();
    tone.frequency.value = f * ratio;
    tone.connect(out);
    tone.start(at); tone.stop(at + ring + 0.02);
  }
}

/** Clay chips set down on each other: a few bright clicks close together. */
function chips(a: AudioContext, at: number, count: number, loud: number) {
  for (let n = 0, t = at; n < count; n++, t += 0.025 + Math.random() * 0.03) clack(a, t, 2600 + Math.random() * 900, loud * 0.85 ** n);
}

/** Cut stones touching: short, bright, glassy tings at scattered pitches. */
function clinks(a: AudioContext, at: number, count: number, loud: number) {
  for (let n = 0, t = at; n < count; n++, t += 0.05 + Math.random() * 0.05) bell(a, t, 2100 + Math.random() * 1500, loud * 0.85 ** n, 0.22);
}

export type Sound = 'move' | 'capture' | 'check' | 'deal' | 'bet' | 'gather' | 'win' | 'turn' | 'gems' | 'buy' | 'patron' | 'gemwin' | 'tile' | 'claim' | 'dice';

/** Plays a sound now, or `delay` ms from now, so it can land with something on screen. */
export function play(sound: Sound, delay = 0) {
  if (!ctx || ctx.state !== 'running') return; // not allowed yet: stay quiet rather than queue sounds
  const a = ctx, now = a.currentTime + 0.01 + delay / 1000;
  // A card dealt: the flick of it sliding across the felt, and the soft pat of it landing.
  if (sound === 'deal') { hiss(a, now, 0.09, 5200, 1800, 0.16); hiss(a, now + 0.08, 0.035, 900, 500, 0.12); }
  // Chips put in: a short stack clicking down.
  if (sound === 'bet') chips(a, now, 3, 0.2);
  // The bets pushed into the pot: chips sliding together, quieter.
  if (sound === 'gather') { hiss(a, now, 0.18, 2600, 1400, 0.05); chips(a, now + 0.08, 5, 0.12); }
  // A pot won: the chips pour over to the winner, and a small rising chime.
  if (sound === 'win') {
    chips(a, now, 9, 0.18);
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => bell(a, now + 0.05 + i * 0.09, f, 0.07, 0.9));
  }
  // A mahjong tile set down on the cloth: a dull, woody knock with a short slide before it.
  if (sound === 'tile') { hiss(a, now, 0.05, 2400, 1200, 0.05); clack(a, now + 0.04, 1150, 0.34); clack(a, now + 0.043, 1900, 0.12); }
  // A claim: tiles knocked together, then laid down as a set.
  if (sound === 'claim') { clack(a, now, 1300, 0.4); clack(a, now + 0.07, 1250, 0.32); clack(a, now + 0.15, 1100, 0.3); }
  // Two dice rattling to a stop.
  if (sound === 'dice') {
    for (let n = 0, t = now; n < 9; n++, t += 0.045 * 0.9 ** n + Math.random() * 0.02) clack(a, t, 2000 + Math.random() * 1200, 0.28 * 0.8 ** n);
  }
  // Your turn: two soft notes, up.
  if (sound === 'turn') { bell(a, now, 659.25, 0.09, 0.5); bell(a, now + 0.12, 987.77, 0.08, 0.7); }
  // A move: a marble set down, with a couple of small bounces.
  if (sound === 'move') bounce(a, now, 2300, 0.32, 3, 0.07);
  // A capture: a hard knock of piece on piece, then a rattle like a rolled die.
  if (sound === 'capture') {
    clack(a, now, 1700, 0.5);
    clack(a, now + 0.004, 2600, 0.3);
    for (let n = 0, t = now + 0.06; n < 6; n++, t += 0.05 * 0.82 ** n + Math.random() * 0.015) clack(a, t, 1900 + Math.random() * 900, 0.22 * 0.72 ** n);
  }
  if (sound === 'check') gong(a, now + 0.12);
  // Gems taken or given back: a few stones knocking together.
  if (sound === 'gems') clinks(a, now, 3, 0.05);
  // A card bought: it slides off the table, and a soft two-note close.
  if (sound === 'buy') { hiss(a, now, 0.1, 4200, 1600, 0.12); bell(a, now + 0.1, 783.99, 0.07, 0.6); bell(a, now + 0.2, 1174.66, 0.06, 0.8); }
  // A patron arrives: three slow, warm notes.
  if (sound === 'patron') [523.25, 783.99, 1046.5].forEach((f, i) => bell(a, now + i * 0.16, f, 0.07, 1.2));
  // The game won: stones pour, then the rising chime.
  if (sound === 'gemwin') {
    clinks(a, now, 7, 0.06);
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => bell(a, now + 0.2 + i * 0.1, f, 0.07, 1));
  }
}
