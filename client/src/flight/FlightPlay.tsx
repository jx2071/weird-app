import { useEffect, useState, type CSSProperties } from 'react';
import { FUEL_NEEDED, HANGAR, HOME, LAST_LOOP_STEP, PAD, movePlane, planesOut, type FlightLast, type FlightView } from '@xiangqi/shared';
import { GlassButton } from '@/components/liquid-glass/glass-button';
import { useText } from '../lib/i18n.ts';
import { socket } from '../lib/socket.ts';
import { mainGlass } from '../ui/glass.ts';
import { FlightBoard, PAINT, Plane, type MovePreview, type PlaneSpot } from './FlightBoard.tsx';
import { STOP_MS, shownStops, useFlightMotion } from './useFlightMotion.ts';

/** What the last roll did, in a few words. */
function lastLine(r: FlightLast, name: string, t: ReturnType<typeof useText>) {
  const parts = [t.fly.rolled(name, r.roll)];
  if (r.plane === null) parts.push(r.fuel === 1 ? t.fly.fuelOne : r.roll === 6 ? t.fly.noMove : t.fly.needSix);
  else if (r.fuel === FUEL_NEEDED) parts.push(t.fly.fuelTakeOff);
  if (r.thirdSix) parts.push(t.fly.thirdSix);
  if (r.captured.some(c => c.colour === r.colour)) parts.push(t.fly.lostWith);
  const hows = new Set(r.path.map(s => s.how));
  if (hows.has('jump')) parts.push(t.fly.jumped);
  if (hows.has('fly')) parts.push(t.fly.flew);
  if (r.path.at(-1)?.how === 'home') parts.push(t.fly.landed);
  else if (r.path.some(s => s.how === 'home')) parts.push(t.fly.bounced);
  return parts.join(t.comma);
}

/** What a previewed move would do, in a few words. */
function previewLine(p: MovePreview, t: ReturnType<typeof useText>) {
  const hows = new Set(p.stops.map(s => s.how));
  const parts: string[] = [];
  if (hows.has('launch')) parts.push(t.fly.preview.takeOff);
  else parts.push(t.fly.preview.steps(p.stops.filter(s => s.how === 'step').length + (hows.has('arrive') ? 1 : 0)));
  if (hows.has('jump')) parts.push(t.fly.preview.jump);
  if (hows.has('fly')) parts.push(t.fly.preview.fly);
  if (p.stops.at(-1)?.how === 'park') parts.push(t.fly.preview.home);
  else if (hows.has('arrive')) parts.push(t.fly.preview.bounce);
  if (p.captures.length) parts.push(t.fly.preview.captures(p.captures.length));
  if (p.lost) parts.push(t.fly.preview.lost);
  return parts.join(t.comma);
}

/** The table during a game: the board, and beside it the players, the die and what to do. */
export function FlightPlay({ view }: { view: FlightView }) {
  const t = useText();
  const play = view.play!;
  const shown = useFlightMotion(play);
  const me = play.players.find(p => p.key === view.yourKey) ?? null;
  const toAct = play.players.find(p => p.seat === play.turn)!;
  const myTurn = !play.result && me?.seat === play.turn;
  const winner = play.result ? play.players.find(p => p.seat === play.result!.winner)! : null;

  const planes: PlaneSpot[] = play.players.flatMap(p => (shown.fleet[p.colour] ?? p.planes).map((pos, n) => ({ colour: p.colour, pos, n })));
  // Any plane in the same place as one the server lists may be picked.
  const pickable = new Set<string>();
  if (myTurn && play.step === 'move' && me) {
    const places = new Set(play.movable.map(i => me.planes[i]));
    me.planes.forEach((pos, n) => { if (places.has(pos)) pickable.add(`${me.colour}-${n}`); });
  }
  // The plane picked to preview; a second tap on it, or on where it would land, moves it.
  const [chosen, setChosen] = useState<number | null>(null);
  useEffect(() => setChosen(null), [play.log.length, play.step, play.turn]);
  const fleet = [0, 1, 2, 3].map(c => play.players.find(p => p.colour === c)?.planes ?? null);
  let preview: MovePreview | null = null;
  if (myTurn && me && play.step === 'move' && play.dice !== null && chosen !== null) {
    const out = movePlane(fleet, me.colour, chosen, play.dice, me.fuel >= FUEL_NEEDED);
    preview = {
      colour: me.colour, plane: chosen, from: me.planes[chosen]!, stops: shownStops(out.path),
      captures: out.captured.filter(c => c.colour !== me.colour).map(c => ({ colour: c.colour, n: c.plane, pos: fleet[c.colour]![c.plane]! })),
      lost: out.captured.some(c => c.colour === me.colour),
    };
  }
  const roll = () => socket.emit('fly:act', { type: 'roll' });
  // The die shows the roll waiting for a move, or else the last roll. Its count is the number that roll will be logged
  // as, so it does not tumble again when the move is made.
  const face = play.step === 'move' && play.dice !== null ? play.dice : play.last?.roll ?? null;
  const faceRoll = play.step === 'move' && play.dice !== null ? play.log.length + 1 : play.last?.turn ?? 0;
  const commit = () => { if (chosen !== null) socket.emit('fly:act', { type: 'move', plane: chosen }); setChosen(null); };
  const pick = (n: number) => {
    if (chosen !== null && me && me.planes[chosen] === me.planes[n]) commit();
    else setChosen(n);
  };
  const where = (pos: number) => (pos === HANGAR ? t.fly.where.hangar : pos === PAD ? t.fly.where.pad : pos >= HOME ? t.fly.where.home
    : pos <= LAST_LOOP_STEP ? t.fly.where.loop(pos) : t.fly.where.column(pos - LAST_LOOP_STEP));
  const nameOf = (colour: number) => play.players.find(p => p.colour === colour)?.name ?? t.fly.colours[colour]!;

  return (
    <div className="flight-play">
      <div className="fl-boardwrap">
        <FlightBoard planes={planes} label={t.fly.boardLabel} pickable={pickable} turn={play.result ? null : toAct.colour}
          onPick={pick} preview={preview} onConfirm={commit} confirmLabel={t.fly.moveIt}
          fuel={[0, 1, 2, 3].map(c => { const p = play.players.find(q => q.colour === c); return p && !planesOut(p.planes) ? p.fuel : null; })}
          fuelLabel={t.fly.fuelLabel}
          describe={p => t.fly.planeLabel(t.fly.colours[p.colour]!, p.n, where(p.pos))}
          moving={shown.moving && { ...shown.moving, ms: STOP_MS[shown.moving.how] }} blast={shown.blast}
          die={{ n: face, roll: faceRoll, label: myTurn && play.step === 'roll' ? t.fly.roll : face ? t.fly.dieLabel(face) : t.fly.roll,
            onRoll: myTurn && play.step === 'roll' ? roll : undefined }} />
      </div>
      <aside className="fl-side">
        <ul className="fl-players">
          {play.players.map(p => (
            <li key={p.seat} className={p.seat === play.turn && !play.result ? 'on' : ''} style={{ '--paint': PAINT[p.colour]!.fill } as CSSProperties}>
              <svg viewBox="-16 -16 32 32" aria-hidden="true"><Plane colour={p.colour} x={0} y={0} scale={0.85} /></svg>
              <div>
                <b>{p.name}{p.key === view.yourKey && t.you}</b>
                <span>{[p.bot && t.gems.botTag(t.gems.botLevel[p.bot]), !p.connected && !p.bot && t.disconnected].filter(Boolean).join(t.comma) || t.fly.colours[p.colour]}</span>
              </div>
              <em>{t.fly.home(p.planes.filter(x => x >= HOME).length)}</em>
            </li>
          ))}
        </ul>
        <div className="fl-status" role="status">
          {winner
            ? <h3>{winner.key === view.yourKey ? t.fly.youWin : t.fly.wins(winner.name)}</h3>
            : <h3>{myTurn ? t.fly.yourTurn : t.fly.toAct(toAct.name)}</h3>}
          {/* A roll waiting for a plane to move is the news; otherwise, what the last roll did. */}
          {play.step === 'move' && play.dice !== null && !winner ? (
            <p className="fl-last">{t.fly.rolled(toAct.name, play.dice)}</p>
          ) : play.last && (
            <p className="fl-last">{lastLine(play.last, nameOf(play.last.colour), t)}</p>
          )}
          {!winner && play.sixes > 0 && play.step === 'roll' && <p className="fl-sixes">{play.sixes === 2 ? t.fly.sixes(2) : t.fly.rollAgain}</p>}
        </div>
        {myTurn && (
          <div className="fl-action">
            {play.step === 'roll'
              ? <GlassButton material="tinted" size="lg" className={`${mainGlass} w-full`} onClick={roll}>{t.fly.roll}</GlassButton>
              : (
                <div className="fl-choose">
                  <p className="fl-pick">{preview ? previewLine(preview, t) : t.fly.pick}</p>
                  {preview && <>
                    <GlassButton material="tinted" size="lg" className={`${mainGlass} w-full`} onClick={commit}>{t.fly.moveIt}</GlassButton>
                    <p className="fl-hint">{t.fly.again}</p>
                  </>}
                </div>
              )}
          </div>
        )}
      </aside>
    </div>
  );
}
