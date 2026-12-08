import { useState } from 'react';
import { MAX_RUNS, evaluate, type PokerAction, type TableView, type YourMove } from '@xiangqi/shared';
import { GlassButton } from '@/components/liquid-glass/glass-button';
import { useText } from '../lib/i18n.ts';
import { socket } from '../lib/socket.ts';
import { mainGlass, quietGlass } from '../ui/glass.ts';

/** Your choices when it is your turn: fold, check or call, and a bet or raise with quick amounts. */
function Moves({ move, myBet }: { move: YourMove; myBet: number }) {
  const t = useText();
  const current = myBet + move.toCall;
  const clamp = (n: number) => Math.round(Math.min(move.maxRaiseTo, Math.max(move.minRaiseTo, n)));
  const [to, setTo] = useState(move.minRaiseTo);
  // A pot-sized raise: call, then raise by everything in the middle after the call.
  const potRaise = (share: number) => clamp(current + (move.pot + move.toCall) * share);
  const allInOnly = move.minRaiseTo >= move.maxRaiseTo;
  const act = (action: PokerAction) => socket.emit('table:act', action);
  return (
    <div className="moves">
      <div className="row">
        {!move.canCheck && <GlassButton material="tinted" size="lg" className={quietGlass} onClick={() => act({ type: 'fold' })}>{t.fold}</GlassButton>}
        <GlassButton material="tinted" size="lg" className={quietGlass} onClick={() => act({ type: move.canCheck ? 'check' : 'call' })}>
          {move.canCheck ? t.checkMove : t.callN(move.toCall)}
        </GlassButton>
        {move.canRaise && (
          <GlassButton material="tinted" size="lg" className={mainGlass} onClick={() => act({ type: 'raise', to: allInOnly ? move.maxRaiseTo : clamp(to) })}>
            {allInOnly || clamp(to) === move.maxRaiseTo ? t.allIn : current === 0 ? t.betN(clamp(to)) : t.raiseToN(clamp(to))}
          </GlassButton>
        )}
      </div>
      {move.canRaise && !allInOnly && (
        <div className="sizing">
          <input type="range" aria-label={t.amount} min={move.minRaiseTo} max={move.maxRaiseTo} step={1} value={clamp(to)} onChange={e => setTo(Number(e.target.value))} />
          <div className="presets">
            {([[t.minBet, move.minRaiseTo], [t.halfPot, potRaise(0.5)], [t.potSize, potRaise(1)], [t.allIn, move.maxRaiseTo]] as const).map(([label, n]) => (
              <button key={label} type="button" className={clamp(to) === n ? 'on' : ''} onClick={() => setTo(n)}>{label}</button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/** Under the felt, for the seated player: your turn, the run choice, your hand, and your own settings. */
export function ActionBar({ table }: { table: TableView }) {
  const t = useText();
  const hand = table.hand;
  const seat = table.yourSeat === null ? null : table.seats[table.yourSeat];
  if (!seat) return null;
  const board = hand?.boards[0] ?? [];
  const cards = seat.cards?.filter((c): c is string => c !== null) ?? [];
  const live = hand && !hand.result;
  const chooser = hand?.runChooser != null ? table.seats[hand.runChooser] : null;
  return (
    <div className="actionbar">
      {live && cards.length === 2 && !seat.folded && (
        <p className="yourhand">{t.yourHand(t.handName[evaluate([...cards, ...board]).category])}</p>
      )}
      {table.you && <>
        <p className="yourturn" role="status">{t.yourAction}</p>
        <Moves key={`${hand?.number}-${hand?.street}-${table.you.toCall}-${table.you.minRaiseTo}`} move={table.you} myBet={seat.bet} />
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
    </div>
  );
}
