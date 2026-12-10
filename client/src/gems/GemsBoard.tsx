import { useEffect, useRef, useState } from 'react';
import {
  GEMS, HAND_LIMIT, RESERVE_LIMIT, TIERS, TOKENS, canTake, noTokens, payment, tokenCount,
  type Gem, type GemCard, type Gems, type GemsAction, type GemsLast, type GemsPlayer, type GemsView, type Tier, type Token, type Tokens,
} from '@xiangqi/shared';
import { GlassButton } from '@/components/liquid-glass/glass-button';
import { useText } from '../lib/i18n.ts';
import { socket } from '../lib/socket.ts';
import { mainGlass, quietGlass } from '../ui/glass.ts';
import { ArtDefs } from './CardArt.tsx';
import { GemsMotion } from './GemsMotion.tsx';
import { RemoveButton } from '../components/RemoveButton.tsx';
import { Dialog } from '../components/Dialog.tsx';
import { GemCardBack, GemCardFace, Bonuses, PatronTile, TokenChip, useSpell } from './Pieces.tsx';

/**
 * What you would still need to buy a card you cannot afford, by colour. Gold stands in for any colour, so it is
 * taken off the smallest shortfalls first, and what is left is what you are really missing.
 */
function shortfall(card: GemCard, tokens: Tokens, bonuses: Gems): Tokens {
  const short = noTokens();
  for (const g of GEMS) short[g] = Math.max(0, Math.max(0, card.cost[g] - bonuses[g]) - tokens[g]);
  let gold = tokens.gold;
  for (const g of [...GEMS].sort((a, b) => short[a] - short[b])) {
    const use = Math.min(gold, short[g]);
    short[g] -= use;
    gold -= use;
  }
  return short;
}

/** What a card would cost you, as gems: each kind once with how many. */
function PayChips({ pay }: { pay: Tokens }) {
  return (
    <span className="paychips" aria-hidden="true">
      {TOKENS.filter(k => pay[k] > 0).map(k => <span key={k} className="paychip"><TokenChip gem={k} size={24} />×{pay[k]}</span>)}
    </span>
  );
}

type Pick = { card: GemCard; from: 'table' | 'reserve' } | { deck: Tier } | null;

/** Adding `g` to a partial take, if that can still lead to a legal one: up to three different, or two of one from four. */
function addGem(picked: Gem[], g: Gem, bank: Tokens): Gem[] | null {
  if (bank[g] < 1) return null;
  if (picked.length === 1 && picked[0] === g) return bank[g] >= 4 ? [g, g] : null;
  if (picked.includes(g) || picked.length >= 3 || (picked.length === 2 && picked[0] === picked[1])) return null;
  return [...picked, g];
}

/** A player's tokens as six small counts. */
function TokenCounts({ tokens, onPick, picked }: { tokens: Tokens; onPick?: (t: Token) => void; picked?: Tokens }) {
  const t = useText();
  return (
    <div className="tokencounts">{TOKENS.map(k => {
      const left = tokens[k] - (picked?.[k] ?? 0);
      const body = <><TokenChip gem={k} size={22} /><b>{left}</b>{picked?.[k] ? <i>−{picked[k]}</i> : null}</>;
      return onPick
        ? <button key={k} type="button" className="tc" data-tc={k} disabled={left < 1} aria-label={`${t.gems.giveBack} ${t.gems.gem[k]}`} onClick={() => onPick(k)}>{body}</button>
        : <span key={k} className={tokens[k] ? 'tc' : 'tc none'} data-tc={k}>{body}</span>;
    })}</div>
  );
}

/** Tokens in a line of the log, small. */
function LogChips({ tokens }: { tokens: Tokens }) {
  return <span className="logchips">{TOKENS.flatMap(k => Array.from({ length: tokens[k] }, (_, i) => <TokenChip key={`${k}${i}`} gem={k} size={16} />))}</span>;
}

/** One turn in the log, in words and chips: what was taken, bought or reserved, what went back, and who visited. */
function LogLine({ x, name }: { x: GemsLast; name: string }) {
  const t = useText();
  const spell = useSpell();
  const card = x.card;
  return (
    <li data-seat={x.seat}>
      <b>{name}</b>{' '}
      {x.kind === 'take' && <>{t.gems.logTook}<LogChips tokens={x.tokens} /></>}
      {x.kind === 'pass' && t.gems.logPassed}
      {x.kind === 'buy' && card && <>{t.gems.logBought(t.gems.gem[card.gem], card.tier, card.points)}{tokenCount(x.tokens) > 0 ? <>{t.gems.logFor}<LogChips tokens={x.tokens} /></> : t.gems.logFree}</>}
      {x.kind === 'reserve' && card && <>{t.gems.logReserved(t.gems.gem[card.gem], card.tier, card.points, x.from === 'deck')}{x.tokens.gold > 0 && <LogChips tokens={x.tokens} />}</>}
      {tokenCount(x.returned) > 0 && <span className="logmore" aria-label={t.gems.logReturned(spell(x.returned))}>{t.gems.logGaveBack}<LogChips tokens={x.returned} /></span>}
      {x.patron && <span className="logmore">{t.gems.logPatron(x.patron.points)}</span>}
    </li>
  );
}

/**
 * Every move so far in a dialog like the chat history, by turn: a turn is one move from each player, in the order they
 * play. The newest turn is on top, where new moves arrive.
 */
export function GameLog({ play, onClose }: { play: NonNullable<GemsView['play']>; onClose: () => void }) {
  const t = useText();
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => { list.current?.scrollTo({ top: 0 }); }, [play.log.length]);
  const name = (seat: number) => play.players.find(p => p.seat === seat)?.name ?? '';
  const size = play.players.length;
  const turns: GemsLast[][] = [];
  play.log.forEach((x, i) => (turns[Math.floor(i / size)] ??= []).push(x));
  return (
    <Dialog title={t.gems.log} onClose={onClose}>
      {play.log.length === 0
        ? <p className="chatempty">{t.gems.logEmpty}</p>
        : <ol className="glog" ref={list}>{turns.map((moves, i) => (
            <li key={i}><h4>{t.gems.turnN(i + 1)}</h4><ol>{moves.map(x => <LogLine key={x.turn} x={x} name={name(x.seat)} />)}</ol></li>
          )).reverse()}</ol>}
      <GlassButton material="tinted" className={quietGlass} onClick={onClose}>{t.close}</GlassButton>
    </Dialog>
  );
}

function PlayerStrip({ p, view, onReserved, selected }: { p: GemsPlayer; view: GemsView; onReserved?: (c: GemCard) => void; selected: string | null }) {
  const t = useText();
  const play = view.play!;
  const acting = !play.result && play.turn === p.seat;
  const winner = play.result?.winners.includes(p.seat);
  // A win seen as it happens gets a moment; a finished game opened later just shows the ring.
  const wasWinner = useRef(!!winner);
  const [crowned, setCrowned] = useState(false);
  useEffect(() => {
    if (winner && !wasWinner.current) setCrowned(true);
    if (!winner) setCrowned(false);
    wasWinner.current = !!winner;
  }, [winner]);
  // Points gained while watching rise from the score; the score the page opens on does not.
  const seenPoints = useRef(p.points);
  const [gain, setGain] = useState<{ n: number; at: number } | null>(null);
  useEffect(() => {
    const n = p.points - seenPoints.current;
    seenPoints.current = p.points;
    if (n > 0) setGain({ n, at: Date.now() });
  }, [p.points]);
  return (
    <div className={`gplayer${acting ? ' acting' : ''}${winner ? ' winner' : ''}${crowned ? ' crowned' : ''}${p.key === view.yourKey ? ' mine' : ''}`} data-seat={p.seat}>
      <div className="who">
        <b className="name">{p.name}{p.key === view.yourKey && t.you}</b>
        {p.bot && <span className="away">{t.gems.botTag(t.gems.botLevel[p.bot])}</span>}
        {!p.connected && <span className="away">{t.away}</span>}
        <RemoveButton person={p} host={view.youAreHost} event="gems:remove" />
        <span className="score">{t.gems.points(p.points)}
          {gain && <i key={gain.at} className="gain" aria-hidden="true" onAnimationEnd={() => setGain(null)}>+{gain.n}</i>}
        </span>
      </div>
      <Bonuses bonuses={p.bonuses} bought={p.bought} />
      <TokenCounts tokens={p.tokens} />
      <div className="extras">
        {p.reserved.map(c => onReserved
          ? <button key={c.id} type="button" className={`mini${selected === c.id ? ' picked' : ''}`} data-card={c.id} onClick={() => onReserved(c)}><GemCardFace card={c} /></button>
          : <div key={c.id} className="mini" data-card={c.id}><GemCardFace card={c} /></div>)}
        {p.patrons.map(x => <div key={x.id} className="mini patron-mini" data-patron={x.id}><PatronTile patron={x} /></div>)}
      </div>
    </div>
  );
}

/** The game in play: patrons, the three tiers, the gem bank, everyone's holdings, and your choices on your turn. */
export function GemsBoard({ view }: { view: GemsView }) {
  const t = useText();
  const spell = useSpell();
  const play = view.play!;
  const me = view.phase === 'playing' ? play.players.find(p => p.key === view.yourKey) : undefined;
  const myTurn = !!me && play.turn === me.seat && !play.result;
  const root = useRef<HTMLDivElement>(null);
  const [picked, setPicked] = useState<Gem[]>([]);
  const [pick, setPick] = useState<Pick>(null);
  const [back, setBack] = useState<Tokens>(noTokens());
  // A new turn, or a new step of this one, starts with no gems chosen. A card you picked ahead of your turn stays
  // picked while it is still on the table or in your reserve.
  useEffect(() => {
    setPicked([]);
    setBack(noTokens());
    setPick(p => {
      if (!p || !('card' in p)) return null;
      const id = p.card.id;
      const there = p.from === 'table' ? play.board.flat().some(c => c?.id === id) : !!me?.reserved.some(c => c?.id === id);
      return there ? p : null;
    });
  }, [play.turnNumber, play.step]); // eslint-disable-line react-hooks/exhaustive-deps

  const acting = myTurn && play.step === 'act';
  const send = (action: GemsAction) => socket.emit('gems:act', action);
  const clickGem = (g: Gem) => {
    if (!acting) return;
    setPick(null);
    const next = addGem(picked, g, play.bank);
    if (next) setPicked(next);
    else if (picked.includes(g)) setPicked(picked.length === 2 && picked[0] === picked[1] ? [] : picked.filter(x => x !== g));
  };
  // Seated players can pick a card at any time to see what it costs; only your own turn can act on it.
  const browsing = !!me && view.phase === 'playing' && !play.result;
  const choose = (p: Pick) => {
    if (!browsing || ('deck' in p! && !acting)) return;
    setPicked([]);
    setPick(cur => (cur && p && 'card' in cur && 'card' in p && cur.card.id === p.card.id ? null : p));
  };
  const pickedCount = (g: Gem) => picked.filter(x => x === g).length;
  const selectedId = pick && 'card' in pick ? pick.card.id : null;

  const affordable = (c: GemCard) => !!me && !!payment(c, me.tokens, me.bonuses);
  const extra = me ? tokenCount(me.tokens) - HAND_LIMIT : 0;
  const actor = play.players.find(p => p.seat === play.turn);
  const winners = play.result ? play.players.filter(p => play.result!.winners.includes(p.seat)) : [];

  let status: string;
  if (play.result) status = winners.some(w => w.key === view.yourKey) ? t.gems.youWin : t.gems.wins(winners.map(w => w.name).join(t.and));
  else if (myTurn) status = t.gems.yourTurn;
  else status = t.gems.toAct(actor?.name ?? '');

  // Others first in seat order after you, so the table reads clockwise from where you sit.
  const order = [...play.players].sort((a, b) => a.seat - b.seat);
  const mineAt = order.findIndex(p => p.key === view.yourKey);
  const players = mineAt < 0 ? order : [...order.slice(mineAt + 1), ...order.slice(0, mineAt + 1)];

  return (
    <div className="gems-play" ref={root}>
      <ArtDefs />
      <GemsMotion view={view} root={root} />
      <div className="gtable">
        <div className="gboard">
          <div className="patrons-row" aria-label={t.gems.patrons}>
            {play.patrons.map(x => {
              const can = myTurn && play.step === 'patron' && play.patronChoices.includes(x.id);
              return can
                ? <button key={x.id} type="button" className="patron-pick" data-patron={x.id} onClick={() => send({ type: 'patron', id: x.id })}><PatronTile patron={x} /></button>
                : <div key={x.id} data-patron={x.id}><PatronTile patron={x} /></div>;
            })}
          </div>
          {[...TIERS].reverse().map(tier => (
            <div key={tier} className="tier-row">
              <button type="button" data-deck={tier} className={`deck${pick && 'deck' in pick && pick.deck === tier ? ' picked' : ''}`} disabled={!acting || play.decks[tier - 1] === 0}
                aria-label={t.gems.deckLabel(tier, play.decks[tier - 1]!)} onClick={() => choose({ deck: tier })}>
                {play.decks[tier - 1] ? <GemCardBack tier={tier} count={play.decks[tier - 1]} /> : <div className="gcard empty" />}
              </button>
              {play.board[tier - 1]!.map((c, i) => c
                ? <button key={c.id} type="button" data-card={c.id} className={`slot${selectedId === c.id ? ' picked' : ''}${acting && affordable(c) ? ' can' : ''}`} disabled={!browsing}
                    onClick={() => choose({ card: c, from: 'table' })}><GemCardFace card={c} /></button>
                : <div key={`gap${i}`} className="slot"><div className="gcard empty" /></div>)}
            </div>
          ))}
        </div>
        <div className="bank" aria-label={t.gems.bank}>
          {TOKENS.map(k => {
            const n = play.bank[k] - (k === 'gold' ? 0 : pickedCount(k));
            const chosen = k !== 'gold' && pickedCount(k) > 0;
            return (
              <button key={k} type="button" data-pile={k} className={`pile${chosen ? ' picked' : ''}`} disabled={k === 'gold' || !acting || (play.bank[k] === 0 && !chosen)}
                aria-label={t.gems.tokenLabel(t.gems.gem[k], n)} aria-pressed={chosen} onClick={() => k !== 'gold' && clickGem(k)}>
                <span className="stack" style={{ ['--n' as string]: Math.min(n, 7) }}>{Array.from({ length: Math.max(1, Math.min(n, 7)) }, (_, i) => <TokenChip key={i} gem={k} size={44} />)}</span>
                <b className={n ? '' : 'none'}>{n}</b>
                {chosen && <i className="took">+{pickedCount(k)}</i>}
              </button>
            );
          })}
        </div>
      </div>

      <p className={`gstatus${myTurn ? ' mine' : ''}`} role="status">
        <span key={status} className="gstatus-text">{status}</span>{play.finalRound && !play.result && <span className="final">{t.gems.finalRound}</span>}
      </p>

      {browsing && (
        <div className="gaction">
          {!myTurn && !(pick && 'card' in pick) && <span className="ghint">{t.gems.previewHint}</span>}
          {myTurn && play.step === 'act' && picked.length > 0 && (<>
            <span className="ghint">{picked.map((g, i) => <TokenChip key={i} gem={g} size={28} />)}</span>
            <GlassButton material="tinted" className={mainGlass} disabled={!canTake(picked, play.bank)} onClick={() => send({ type: 'take', gems: picked })}>{t.gems.take}</GlassButton>
            <GlassButton material="tinted" className={quietGlass} onClick={() => setPicked([])}>{t.gems.clear}</GlassButton>
          </>)}
          {(play.step === 'act' || !myTurn) && pick && 'card' in pick && (() => {
            const pay = payment(pick.card, me!.tokens, me!.bonuses);
            return (<>
              {pay
                ? (tokenCount(pay)
                  ? <span className="ghint pay" aria-label={t.gems.payWith(spell(pay))}>{t.gems.pay}<PayChips pay={pay} /></span>
                  : <span className="ghint">{t.gems.free}</span>)
                : (() => {
                  const short = shortfall(pick.card, me!.tokens, me!.bonuses);
                  return <span className="ghint pay" aria-label={t.gems.missingLabel(spell(short))}>{t.gems.missing}<PayChips pay={short} /></span>;
                })()}
              <GlassButton material="tinted" className={mainGlass} disabled={!pay || !acting} onClick={() => send({ type: 'buy', card: pick.card.id })}>{t.gems.buy}</GlassButton>
              {pick.from === 'table' && (
                <GlassButton material="tinted" className={quietGlass} disabled={!acting || me!.reserved.length >= RESERVE_LIMIT}
                  onClick={() => send({ type: 'reserve', card: pick.card.id })}>{t.gems.reserve}</GlassButton>
              )}
            </>);
          })()}
          {myTurn && play.step === 'act' && pick && 'deck' in pick && (
            <GlassButton material="tinted" className={mainGlass} disabled={me!.reserved.length >= RESERVE_LIMIT}
              onClick={() => send({ type: 'reserveTop', tier: pick.deck })}>{t.gems.reserveTop}</GlassButton>
          )}
          {myTurn && play.step === 'act' && !pick && picked.length === 0 && (
            view.youCanPass
              ? <><span className="ghint">{t.gems.stuck}</span><GlassButton material="tinted" className={mainGlass} onClick={() => send({ type: 'pass' })}>{t.gems.pass}</GlassButton></>
              : <span className="ghint">{t.gems.pickHint}</span>
          )}
          {myTurn && play.step === 'discard' && (<>
            <span className="ghint">{t.gems.discardAsk(extra)}</span>
            <TokenCounts tokens={me!.tokens} picked={back} onPick={k => tokenCount(back) < extra && setBack({ ...back, [k]: back[k] + 1 })} />
            <GlassButton material="tinted" className={mainGlass} disabled={tokenCount(back) !== extra} onClick={() => send({ type: 'discard', tokens: back })}>{t.gems.giveBack}</GlassButton>
            <GlassButton material="tinted" className={quietGlass} onClick={() => setBack(noTokens())}>{t.gems.clear}</GlassButton>
          </>)}
          {myTurn && play.step === 'patron' && <span className="ghint">{t.gems.patronAsk}</span>}
        </div>
      )}

      <div className="gplayers">
        {players.map(p => (
          <PlayerStrip key={p.seat} p={p} view={view} selected={selectedId}
            onReserved={p.key === view.yourKey && browsing ? c => choose({ card: c, from: 'reserve' }) : undefined} />
        ))}
      </div>
    </div>
  );
}
