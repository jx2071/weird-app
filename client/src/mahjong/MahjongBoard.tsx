import { useRef, useState } from 'react';
import { KONG_ONLY_LEFT, SEATS, WALL, kindOf, type MahjongAction, type MahjongView, type MjHand, type MjMeldView, type MjPlayer } from '@xiangqi/shared';
import { GlassButton } from '@/components/liquid-glass/glass-button';
import { useText } from '../lib/i18n.ts';
import { socket } from '../lib/socket.ts';
import { mainGlass, quietGlass } from '../ui/glass.ts';
import { Tile, kindName } from './Tile.tsx';
import { RemoveButton } from '../components/RemoveButton.tsx';
import { MahjongMotion } from './MahjongMotion.tsx';

const send = (action: MahjongAction) => socket.emit('mj:act', action);
const WIND = ['東', '南', '西', '北'];

/** Where a seat sits on screen for this viewer: 0 bottom (you), 1 left (下家), 2 top (對家), 3 right (上家). */
const placeOf = (seat: number, me: number) => (seat - me + SEATS) % SEATS;

/** The wall seen from above, your own wall at the bottom. */
function WallView({ hand, me }: { hand: MjHand; me: number }) {
  const t = useText();
  const stacks = [];
  for (let s = 0; s < hand.wall.length; s++) {
    const owner = (hand.dealer + Math.floor(s / WALL)) % SEATS;
    const i = s % WALL;
    const left = hand.wall[s]!;
    const isWild = s === hand.wildStack;
    const x = 270.5 - i * 14; // pinwheel: each wall stops short of the next one
    stacks.push(
      <g key={s} transform={`rotate(${placeOf(owner, me) * 90} 150 150)`}>
        {left > 0 && <rect x={x} y={259} width={13} height={9} rx={2} className="st lower" />}
        {left > 1 && <rect x={x} y={255} width={13} height={9} rx={2} className={isWild ? 'st wild' : 'st'} />}
        {left === 0 && <rect x={x} y={257} width={13} height={9} rx={2} className="st gone" />}
      </g>,
    );
  }
  return <svg viewBox="0 0 300 300" role="img" aria-label={t.mj.wallLabel}>{stacks}</svg>;
}

/**
 * The middle of the table: the wall, the latest discard big in its centre where everyone can read it, and the
 * round, wild, dice and tiles left. Those sit in the centre until the first discard, then move to the corners.
 */
function Board({ view, me }: { view: MahjongView; me: number }) {
  const t = useText();
  const play = view.play!;
  const hand = play.hand;
  const going = hand.discard !== null || play.players.some(p => p.discards.length > 0 || p.melds.length > 0);
  const d = hand.discard;
  const thrower = d ? play.players[d.seat]! : null;
  const wild = hand.wildTile === null ? -1 : kindOf(hand.wildTile);
  return (
    <div className={going ? 'mjboard going' : 'mjboard'}>
      <div className="mjwall">
        <WallView hand={hand} me={me} />
        <div className="mjspot" role="status">
          {d && thrower && !hand.result && (
            <>
              <Tile key={d.tile} tile={d.tile} wild={kindOf(d.tile) === wild} className="t" label={kindName(kindOf(d.tile))} />
              <span><b className="w">{WIND[thrower.wind]}</b> {thrower.name}</span>
            </>
          )}
        </div>
      </div>
      <div className="mjinfo">
        <span className="round">{t.mj.roundOf(t.mj.winds[hand.roundWind]!)} · {t.mj.handN(hand.number)}</span>
        {hand.wildTile !== null && (
          <div className="wildshow" key={hand.number}><Tile tile={hand.wildTile} wild size={34} label={`${t.mj.wild} ${kindName(kindOf(hand.wildTile))}`} /><span>{t.mj.wild}</span></div>
        )}
        {hand.dice && <Dice dice={hand.dice} />}
        {hand.dice && <span className="left">{t.mj.wallLeft(hand.live)}{hand.live <= KONG_ONLY_LEFT && hand.step !== 'done' && <em>{t.mj.kongOnly}</em>}</span>}
      </div>
    </div>
  );
}

const PIPS: Record<number, [number, number][]> = {
  1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
  5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]],
};
function Dice({ dice }: { dice: [number, number] }) {
  const t = useText();
  return (
    <div className="dice" role="img" aria-label={t.mj.dice(dice[0], dice[1])}>
      {dice.map((n, k) => (
        <svg key={k} viewBox="-22 -22 44 44" className="die" style={{ animationDelay: `${k * 80}ms` }}>
          <rect x={-21} y={-21} width={42} height={42} rx={9} fill="#fbf7ec" stroke="#d8ccb2" />
          {PIPS[n]!.map(([x, y], i) => <circle key={i} cx={x * 12} cy={y * 12} r={n === 1 ? 7 : 4.4} fill={n === 1 || n === 4 ? '#c2312a' : '#1d3263'} />)}
        </svg>
      ))}
    </div>
  );
}

/**
 * Laid-down sets. A claimed set carries a chip with the wind of the player it came from, so everyone can count
 * claims off one player: chips turn gold once two sets came from the same one, since a third starts a duel.
 */
/** Sets laid down, all face up; a concealed kong (暗槓) is named as one. */
function Melds({ melds, wild, size, players }: { melds: MjMeldView[]; wild: number; size: 'meld' | 'small'; players?: MjPlayer[] }) {
  const t = useText();
  if (!melds.length) return null;
  const count = new Map<number, number>();
  for (const m of melds) if (m.from !== null) count.set(m.from, (count.get(m.from) ?? 0) + 1);
  return (
    <div className={`mjmelds ${size}`}>
      {melds.map((m, i) => {
        const src = m.from === null || !players ? null : players[m.from]!;
        const first = m.tiles[0] ?? null;
        const named = m.concealed && first !== null ? t.mj.concealedKong(kindName(kindOf(first))) : undefined;
        return (
          <div key={i} className="meld" data-meld={i} title={named}>
            <div className="meldtiles">
              {m.tiles.map((tile, j) => (
                <Tile key={j} tile={tile} wild={tile !== null && kindOf(tile) === wild} lying={tile !== null && tile === m.claimed} className="t" />
              ))}
            </div>
            {src && (
              <span className={count.get(src.seat)! >= 2 ? 'from near' : 'from'} title={t.mj.claimedFrom(src.name)} aria-label={t.mj.claimedFrom(src.name)}>
                {WIND[src.wind]}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}

function River({ tiles, wild, fresh, label }: { tiles: number[]; wild: number; fresh: number | null; label: string }) {
  return (
    <div className="mjriver" aria-label={label}>
      {tiles.map(tile => (
        <Tile key={tile} tile={tile} wild={kindOf(tile) === wild} className={tile === fresh ? 't fresh' : 't'} />
      ))}
    </div>
  );
}

function Who({ p, hand, view }: { p: MjPlayer; hand: MjHand; view: MahjongView }) {
  const t = useText();
  const inDuel = hand.duel?.members.includes(p.seat);
  // Someone watching can ask a player to show them their hand.
  const asked = view.peek?.watching.find(w => w.seat === p.seat);
  const canAsk = view.yourSeat === null && view.peek !== null && p.hand === null;
  return (
    <div className="who">
      <span className={p.seat === hand.dealer ? 'wind dealer' : 'wind'} title={p.seat === hand.dealer ? t.mj.dealer : undefined}>{WIND[p.wind]}</span>
      <b className="name">{p.name}</b>
      {inDuel && <span className="tag duel">×5</span>}
      {hand.duel?.out.includes(p.seat) && <span className="tag">{t.mj.out}</span>}
      {!p.connected && <span className="tag">{t.away}</span>}
      <RemoveButton person={p} host={view.youAreHost} event="mj:remove" />
      {canAsk && (asked
        ? <span className="tag">{t.mj.asked}</span>
        : <button type="button" className="peekask" aria-label={t.mj.seeHandOf(p.name)} onClick={() => socket.emit('mj:peek', p.seat)}>{t.mj.askHand}</button>)}
      <span className="score">{p.score}</span>
    </div>
  );
}

/** Watchers who asked to see your hand, and those you already let see it. */
function PeekAsks({ view }: { view: MahjongView }) {
  const t = useText();
  const peek = view.peek;
  if (!peek || (!peek.asking.length && !peek.showing.length)) return null;
  const answer = (key: number, allow: boolean) => socket.emit('mj:peekAnswer', { key, allow });
  return (
    <div className="mjpeekasks">
      {peek.asking.map(w => (
        <div key={w.key} className="ask" role="alertdialog" aria-label={t.mj.wantsHand(w.name)}>
          <span>{t.mj.wantsHand(w.name)}</span>
          <GlassButton material="tinted" className={mainGlass} onClick={() => answer(w.key, true)}>{t.mj.allow}</GlassButton>
          <GlassButton material="tinted" className={quietGlass} onClick={() => answer(w.key, false)}>{t.mj.refuse}</GlassButton>
        </div>
      ))}
      {peek.showing.length > 0 && (
        <p className="showing">
          {t.mj.showingTo}
          {peek.showing.map(w => (
            <button key={w.key} type="button" className="peekwho" aria-label={t.mj.stopShowing(w.name)} title={t.mj.stopShowing(w.name)} onClick={() => answer(w.key, false)}>
              {w.name}<span aria-hidden="true">×</span>
            </button>
          ))}
        </p>
      )}
    </div>
  );
}

/** Someone else at the table: their tiles face down, what they laid down and what they threw away. */
function Opponent({ p, view, place }: { p: MjPlayer; view: MahjongView; place: number }) {
  const t = useText();
  const hand = view.play!.hand;
  const wild = hand.wildTile === null ? -1 : kindOf(hand.wildTile);
  const acting = !hand.result && hand.step !== 'roll' && hand.turn === p.seat;
  const fresh = hand.claim?.from === p.seat ? hand.claim.tile : null;
  return (
    <section className={`mjseat place-${place}${acting ? ' acting' : ''}${hand.result?.winner === p.seat ? ' winner' : ''}`} data-seat={p.seat}>
      <Who p={p} hand={hand} view={view} />
      <div className="backs" aria-label={`${p.handCount}`}>
        {p.hand
          ? [...p.hand, ...(p.drawn === null ? [] : [p.drawn])].map(tile => <Tile key={tile} tile={tile} wild={kindOf(tile) === wild} className="t" />)
          : Array.from({ length: p.handCount }, (_, i) => <Tile key={i} tile={null} className="t" />)}
      </div>
      <Melds melds={p.melds} wild={wild} size="small" players={view.play!.players} />
      <River tiles={p.discards} wild={wild} fresh={fresh} label={t.mj.seatOf(WIND[p.wind]!)} />
    </section>
  );
}

/** The 番 lines of a won hand, its multipliers and what everyone pays. */
function Result({ view }: { view: MahjongView }) {
  const t = useText();
  const play = view.play!;
  const r = play.hand.result!;
  const wild = play.hand.wildTile === null ? -1 : kindOf(play.hand.wildTile);
  const winner = r.winner === null ? null : play.players[r.winner]!;
  return (
    <div className="mjresult" role="status">
      <h3>{winner ? (winner.key === view.yourKey ? t.mj.youWin : t.mj.wins(winner.name)) : t.mj.drawn}</h3>
      {winner && r.hand && r.score && (
        <>
          <div className="winhand">
            {r.hand.map(tile => <Tile key={tile} tile={tile} wild={kindOf(tile) === wild} className={tile === r.winTile ? 't won' : 't'} />)}
            <Melds melds={r.melds} wild={wild} size="small" />
          </div>
          <ul className="fanlines">
            {r.score.lines.map((l, i) => <li key={i}><span>{t.mj.fan[l.key]}{l.kind !== undefined && ` ${kindName(l.kind)}`}</span><b>{t.mj.fanN(l.fan)}</b></li>)}
            {r.score.mults.map(m => <li key={m} className="mult"><span>{t.mj.mult[m]}</span><b>×{m === 'duel' ? 5 : 2}</b></li>)}
            {r.robbedFrom !== null
              ? <li className="total"><span>{t.mj.robPays(play.players[r.robbedFrom]!.name, r.deltas[r.winner!]!)}</span></li>
              : <li className="total"><span>{t.mj.eachPays(r.score.total)}</span></li>}
          </ul>
        </>
      )}
      <ul className="deltas">
        {play.players.map(p => <li key={p.seat} className={r.deltas[p.seat]! > 0 ? 'up' : r.deltas[p.seat]! < 0 ? 'down' : ''}>
          <span>{WIND[p.wind]} {p.name}</span><b>{t.mj.points(r.deltas[p.seat]!)}</b></li>)}
      </ul>
    </div>
  );
}

/** What you can do now: roll, win, kong, claim, answer a duel; and a line saying whose move it is. */
function Actions({ view, selected }: { view: MahjongView; selected: number | null }) {
  const t = useText();
  const play = view.play!;
  const hand = play.hand;
  const o = view.options;
  const name = (seat: number) => play.players[seat]!.name;
  const wild = hand.wildTile === null ? -1 : kindOf(hand.wildTile);
  let status = '';
  if (play.over) status = t.mj.matchOver;
  else if (hand.step === 'roll' || hand.result) status = o?.roll ? t.mj.youRoll : t.mj.rolls(name(hand.result ? nextDealer(view) : hand.dealer));
  else if (hand.step === 'act') status = hand.turn === view.yourSeat ? t.mj.yourTurn : t.mj.toAct(name(hand.turn));
  else if (hand.step === 'claim') status = t.mj.claiming;
  else if (hand.step === 'duel') status = t.mj.duelWait;
  return (
    <div className="mjactions">
      {!o?.claim && !o?.duel && <p className="status" role="status">{status}</p>}
      {o?.duel && hand.duel && (
        <div className="ask">
          <p>{t.mj.duelAsk(name(hand.duel.members[0]!), name(hand.duel.members[1]!))}</p>
          <GlassButton material="tinted" className={mainGlass} onClick={() => send({ type: 'duel', join: true })}>{t.mj.join}</GlassButton>
          <GlassButton material="tinted" className={quietGlass} onClick={() => send({ type: 'duel', join: false })}>{t.mj.stayOut}</GlassButton>
        </div>
      )}
      {o?.claim && hand.claim && (
        <div className="ask claim" key={hand.claim.tile}>
          <Tile tile={hand.claim.tile} wild={false} className="t claimtile" />
          <p>{hand.claim.rob ? t.mj.robAsk(name(hand.claim.from), kindName(kindOf(hand.claim.tile))) : t.mj.claimAsk(kindName(kindOf(hand.claim.tile)))}</p>
          {o.claim.rob && <GlassButton material="tinted" className="bg-[#e2b84f] text-[#2a1d00]" onClick={() => send({ type: 'rob' })}>{t.mj.robFan(o.claim.rob.total)}</GlassButton>}
          {o.claim.pung && <GlassButton material="tinted" className={mainGlass} onClick={() => send({ type: 'claim', claim: 'pung' })}>{t.mj.pung}</GlassButton>}
          {o.claim.kong && <GlassButton material="tinted" className={mainGlass} onClick={() => send({ type: 'claim', claim: 'kong' })}>{t.mj.kong}</GlassButton>}
          {o.claim.chows.map(pair => (
            <GlassButton key={pair.join()} material="tinted" className={quietGlass} onClick={() => send({ type: 'claim', claim: 'chow', tiles: pair })}>
              <span className="chowpick">{t.mj.chow}{[...pair, hand.claim!.tile].sort((a, b) => kindOf(a) - kindOf(b)).map(tile => <Tile key={tile} tile={tile} wild={kindOf(tile) === wild} className="t" />)}</span>
            </GlassButton>
          ))}
          <GlassButton material="tinted" className={quietGlass} onClick={() => send({ type: 'pass' })}>{t.mj.pass}</GlassButton>
          {view.settings.claimSeconds > 0 && <i className="claimclock" style={{ animationDuration: `${view.settings.claimSeconds}s` }} />}
        </div>
      )}
      <div className="buttons">
        {o?.roll && <GlassButton material="tinted" size="lg" className={mainGlass} onClick={() => send({ type: 'roll' })}>{hand.result ? t.mj.nextHand : t.mj.roll}</GlassButton>}
        {o?.win && <GlassButton material="tinted" size="lg" className="bg-[#e2b84f] text-[#2a1d00]" onClick={() => send({ type: 'win' })}>{t.mj.winFan(o.win.total)}</GlassButton>}
        {o?.kongs.map(k => <GlassButton key={k} material="tinted" className={quietGlass} onClick={() => send({ type: 'kong', kind: k })}>{t.mj.kongOf(kindName(k))}</GlassButton>)}
        {o?.discard && (
          <GlassButton material="tinted" className={selected === null ? quietGlass : mainGlass} disabled={selected === null}
            onClick={() => selected !== null && send({ type: 'discard', tile: selected })}>{selected === null ? t.mj.pickTile : t.mj.discard}</GlassButton>
        )}
      </div>
    </div>
  );
}

/** Who deals the hand after this one: the same dealer after their own win or a drawn hand, otherwise the next seat. */
function nextDealer(view: MahjongView) {
  const h = view.play!.hand;
  const w = h.result?.winner;
  return w === null || w === undefined || w === h.dealer ? h.dealer : (h.dealer + 1) % SEATS;
}

/** The table: the others round the wall, you at the bottom with your hand. */
export function MahjongBoard({ view }: { view: MahjongView }) {
  const t = useText();
  const play = view.play!;
  const hand = play.hand;
  const me = view.yourSeat ?? 0;
  const mine = play.players[me]!;
  const seated = view.yourSeat !== null;
  const wild = hand.wildTile === null ? -1 : kindOf(hand.wildTile);
  const [selected, setSelected] = useState<number | null>(null);
  const canDiscard = !!view.options?.discard;
  const pick = (tile: number) => {
    if (!canDiscard) return;
    if (selected === tile) { send({ type: 'discard', tile }); setSelected(null); return; }
    setSelected(tile);
  };
  // A selection only means something on your own turn.
  const chosen = canDiscard && selected !== null && (mine.hand?.includes(selected) || mine.drawn === selected) ? selected : null;
  const others = [1, 2, 3].map(place => play.players[(me + place) % SEATS]!);
  const acting = !hand.result && hand.step !== 'roll' && hand.turn === me;
  // The dealer can roll the next hand at once, so the last result stays one tap away until the next one ends.
  const root = useRef<HTMLDivElement>(null);
  const done = useRef<MahjongView | null>(null);
  if (hand.result) done.current = view;
  const [peek, setPeek] = useState(0); // the hand number whose previous result is open
  const previous = !hand.result && done.current?.play?.hand.number === hand.number - 1 ? done.current : null;
  return (
    <div className="mjtable" ref={root}>
      {others.map((p, i) => <Opponent key={p.seat} p={p} view={view} place={i + 1} />)}
      <div className="mjcenter">
        <Board view={view} me={me} />
        {hand.result && <Result view={view} />}
        {previous && (peek === hand.number
          ? <div className="mjpeek"><Result view={previous} /><GlassButton material="tinted" className={quietGlass} onClick={() => setPeek(0)}>{t.close}</GlassButton></div>
          : <GlassButton material="tinted" className={`${quietGlass} mjlast`} onClick={() => setPeek(hand.number)}>{t.lastHand}</GlassButton>)}
      </div>
      <section className={`mjseat mjme place-0${acting ? ' acting' : ''}${hand.result?.winner === me ? ' winner' : ''}`} data-seat={me}>
        <Who p={mine} hand={hand} view={view} />
        <River tiles={mine.discards} wild={wild} fresh={hand.claim?.from === me ? hand.claim.tile : null} label={t.mj.seatOf(WIND[mine.wind]!)} />
        {seated && <PeekAsks view={view} />}
        {seated && <Actions view={view} selected={chosen} />}
        <div className="mjhandrow">
          <Melds melds={mine.melds} wild={wild} size="meld" players={play.players} />
          {mine.hand
            ? (
              <div className="mjhand" aria-label={t.mj.hand}>
                {mine.hand.map(tile => (
                  <button key={tile} type="button" className={tile === chosen ? 'tilebtn chosen' : 'tilebtn'} disabled={!canDiscard}
                    aria-label={kindName(kindOf(tile))} onClick={() => pick(tile)}>
                    <Tile tile={tile} wild={kindOf(tile) === wild} className="t" />
                  </button>
                ))}
                {mine.drawn !== null && (
                  <button key={mine.drawn} type="button" className={mine.drawn === chosen ? 'tilebtn drawn chosen' : 'tilebtn drawn'} disabled={!canDiscard}
                    aria-label={kindName(kindOf(mine.drawn))} onClick={() => pick(mine.drawn!)}>
                    <Tile tile={mine.drawn} wild={kindOf(mine.drawn) === wild} className="t" />
                  </button>
                )}
              </div>
            )
            : <div className="backs">{Array.from({ length: mine.handCount }, (_, i) => <Tile key={i} tile={null} className="t" />)}</div>}
        </div>
      </section>
      <MahjongMotion view={view} root={root} />
    </div>
  );
}
