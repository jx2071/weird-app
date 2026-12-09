import { useEffect, useState } from 'react';
import { MAX_RUNS, evaluate, type PokerAction, type TableView, type YourMove } from '@xiangqi/shared';
import { GlassButton } from '@/components/liquid-glass/glass-button';
import { useText } from '../lib/i18n.ts';
import { socket } from '../lib/socket.ts';
import { PlayingCard } from './PlayingCard.tsx';
import { mainGlass, quietGlass } from '../ui/glass.ts';

/**
 * Your choices: fold, check or call, and a bet or raise with quick amounts. They stay on screen all hand; off your
 * turn the actions are disabled, but the amount can be set ahead, and it is kept when your turn comes.
 */
function Moves({ move, myBet, live, to, setTo, steps }: {
  move: YourMove; myBet: number; live: boolean; to: number | null; setTo: (n: number | null) => void; steps: number[];
}) {
  const t = useText();
  const current = myBet + move.toCall;
  const clamp = (n: number) => Math.round(Math.min(move.maxRaiseTo, Math.max(move.minRaiseTo, n)));
  const amount = clamp(to ?? move.minRaiseTo);
  // What is being typed in the amount box; shown as typed until it is left, then as the amount it stands for.
  const [typed, setTyped] = useState<string | null>(null);
  const pick = (n: number) => { setTo(clamp(n)); setTyped(null); };
  // A quick add starts from nothing the first time, then adds to whatever was chosen: +5, +5 makes 10.
  const add = (n: number) => pick((to ?? 0) + n);
  // A pot-sized raise: call, then raise by everything in the middle after the call.
  const potRaise = (share: number) => clamp(current + (move.pot + move.toCall) * share);
  const allInOnly = move.minRaiseTo >= move.maxRaiseTo;
  const act = (action: PokerAction) => { if (live) socket.emit('table:act', action); };
  const sizing = move.canRaise && !allInOnly;
  return (
    <div className={live ? 'moves' : 'moves idle'}>
      <div className="row">
        {!move.canCheck && <GlassButton material="tinted" size="lg" className={quietGlass} disabled={!live} onClick={() => act({ type: 'fold' })}>{t.fold}</GlassButton>}
        <GlassButton material="tinted" size="lg" className={quietGlass} disabled={!live} onClick={() => act({ type: move.canCheck ? 'check' : 'call' })}>
          {move.canCheck ? t.checkMove : t.callN(move.toCall)}
        </GlassButton>
        {move.canRaise && (
          <GlassButton material="tinted" size="lg" className={mainGlass} disabled={!live} onClick={() => act({ type: 'raise', to: allInOnly ? move.maxRaiseTo : amount })}>
            {allInOnly || amount === move.maxRaiseTo ? t.allIn : current === 0 ? t.betN(amount) : t.raiseToN(amount)}
          </GlassButton>
        )}
      </div>
      {sizing && (
        <div className="sizing">
          <div className="amount-row">
            <input type="text" inputMode="numeric" className="amount" aria-label={t.amount} value={typed ?? String(amount)}
              onChange={e => { const v = e.target.value.replace(/[^0-9]/g, ''); setTyped(v); if (v) setTo(Number(v)); }}
              onBlur={() => { if (to !== null) setTo(clamp(to)); setTyped(null); }} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }} onFocus={e => e.currentTarget.select()} />
            <input type="range" aria-label={t.amount} min={move.minRaiseTo} max={move.maxRaiseTo} step={1} value={amount} onChange={e => pick(Number(e.target.value))} />
          </div>
          <div className="presets">
            {steps.map(n => <button key={`add${n}`} type="button" className="add" aria-label={t.addChips(n)} onClick={() => add(n)}>+{n}</button>)}
            {([[t.minBet, move.minRaiseTo], [t.halfPot, potRaise(0.5)], [t.potSize, potRaise(1)], [t.allIn, move.maxRaiseTo]] as const).map(([label, n]) => (
              <button key={label} type="button" className={to !== null && amount === n ? 'on' : ''} onClick={() => pick(n)}>{label}</button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/** Under the felt, for the seated player: your turn, the run choice, your hand, and your own settings. */
/** At a casual table, the next hand's blinds deal it by putting their chips in. */
function PostBlind({ table }: { table: TableView }) {
  const t = useText();
  const blinds = table.blinds, mine = table.yourSeat;
  if (!blinds || mine === null || (mine !== blinds.small && mine !== blinds.big)) return null;
  if (blinds.ready.includes(mine)) return <p className="waithost" role="status">{t.blindPosted}</p>;
  const big = mine === blinds.big;
  const amount = big ? table.settings.bigBlind : table.settings.bigBlind / 2;
  return (
    <div className="row">
      <GlassButton material="tinted" size="lg" className={mainGlass} onClick={() => socket.emit('table:blind')}>{big ? t.postBig(amount) : t.postSmall(amount)}</GlassButton>
    </div>
  );
}

export function ActionBar({ table }: { table: TableView }) {
  const t = useText();
  const hand = table.hand;
  // The amount you have chosen, or null for the smallest bet. A new hand or a new round of betting starts afresh.
  const [to, setTo] = useState<number | null>(null);
  useEffect(() => { setTo(null); }, [hand?.number, hand?.street]);
  const seat = table.yourSeat === null ? null : table.seats[table.yourSeat];
  if (!seat) return null;
  const board = hand?.boards[0] ?? [];
  const cards = seat.cards?.filter((c): c is string => c !== null) ?? [];
  const live = hand && !hand.result;
  const chooser = hand?.runChooser != null ? table.seats[hand.runChooser] : null;
  const showCards = cards.length === 2 && !seat.folded;
  // Off your turn the moves stay in place, greyed, as they would be if nobody had bet yet.
  const bb = table.settings.bigBlind;
  const move: YourMove = table.you ?? {
    toCall: 0, canCheck: true, canRaise: seat.stack > 0,
    minRaiseTo: Math.min(seat.bet + bb, seat.bet + seat.stack), maxRaiseTo: seat.bet + seat.stack, pot: 0,
  };
  const steps = [...new Set([table.settings.stack / 40, table.settings.stack / 10].map(n => Math.max(1, Math.round(n))))];
  return (
    <div className={showCards ? 'actionbar with-cards' : 'actionbar'}>
      {showCards && (
        <aside className="mycards" aria-label={t.yourCards}>
          <div className="cards">{cards.map((c, i) => <PlayingCard key={`${hand?.number}-${i}`} card={c} size="lg" />)}</div>
          {live && <p className="yourhand">{t.handName[evaluate([...cards, ...board]).category]}</p>}
        </aside>
      )}
      <div className="actions">
      {/* Once the table is playing, the moves stay on screen between turns and between hands. */}
      {table.phase === 'playing' && <>
        <p className={table.you ? 'yourturn' : 'yourturn waiting'} role="status">{table.you ? t.yourAction : ''}</p>
        <Moves move={move} myBet={seat.bet} live={!!table.you} to={to} setTo={setTo} steps={steps} />
      </>}
      {hand?.runChooser === table.yourSeat && (
        <div className="runs">
          <p className="yourturn" role="status">{t.runsAsk}</p>
          <div className="row">
            {Array.from({ length: MAX_RUNS }, (_, i) => i + 1).map(n => (
              <GlassButton key={n} material="tinted" size="lg" className={n === 1 ? quietGlass : mainGlass} onClick={() => socket.emit('table:runs', n)}>{t.runsN(n)}</GlassButton>
            ))}
          </div>
        </div>
      )}
      {chooser && hand?.runChooser !== table.yourSeat && <p className="waithost" role="status">{t.choosingRuns(chooser.name)}</p>}
      <PostBlind table={table} />
      </div>
    </div>
  );
}
