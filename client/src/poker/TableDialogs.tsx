import type { LastHand, TableView } from '@xiangqi/shared';
import { GlassDialog, GlassDialogClose, GlassDialogContent, GlassDialogFooter, GlassDialogTitle, GlassDialogTrigger } from '@/components/liquid-glass/glass-dialog';
import { useText } from '../lib/i18n.ts';
import { quietGlass } from '../ui/glass.ts';
import { PlayingCard } from './PlayingCard.tsx';

/** Everyone who has bought in here, most up first: chips now, what they put in, and the difference. */
function Scoreboard({ table }: { table: TableView }) {
  const t = useText();
  return (
    <table className="scores">
      <thead><tr><th>{t.scorePlayer}</th><th>{t.scoreChips}</th><th>{t.scoreBought}</th><th>{t.scoreNet}</th></tr></thead>
      <tbody>
        {table.scores.map((row, i) => {
          const net = row.chips - row.bought;
          return (
            <tr key={i} className={row.here ? undefined : 'gone'}>
              <td><b>{row.name}{row.you && t.you}</b>{!row.here && <small>{t.scoreLeft}</small>}</td>
              <td>{t.chips(row.chips)}</td>
              <td>{t.chips(row.bought)}</td>
              <td className={net > 0 ? 'up' : net < 0 ? 'down' : undefined}>{net > 0 ? '+' : net < 0 ? '−' : ''}{t.chips(Math.abs(net))}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** The last hand as you may see it: the board, your cards, and the cards held to a showdown. */
function LastHandView({ last }: { last: LastHand }) {
  const t = useText();
  const many = last.boards.length > 1;
  // A shown hand's name on each run, as the result had it.
  const named = (seat: number) => last.runs.map(r => r.hands.find(h => h.seat === seat)?.category).filter(c => c !== undefined);
  const players = [...last.players].sort((a, b) => Number(b.you) - Number(a.you) || Number(a.folded) - Number(b.folded));
  return (
    <div className="lasthand">
      {last.boards.map((board, r) => (
        <div key={r} className="cards">
          {many && <small>{t.runN(r + 1)}</small>}
          {board.map((c, i) => <PlayingCard key={i} card={c} size="md" />)}
        </div>
      ))}
      <ul>
        {players.map(p => {
          const names = named(p.seat);
          return (
            <li key={p.seat} className={p.won > 0 ? 'won' : undefined}>
              <span className="cards">{p.cards ? p.cards.map((c, i) => <PlayingCard key={i} card={c} size="sm" />) : <><PlayingCard card={null} size="sm" /><PlayingCard card={null} size="sm" /></>}</span>
              <div>
                <b>{p.name}{p.you && t.you}</b>
                <small>{p.folded ? t.seatAction.fold : names.length ? [...new Set(names)].map(c => t.handName[c!]).join(' / ') : p.cards ? '' : t.notShown}</small>
              </div>
              {p.won > 0 && <span className="gain">{t.wonN(p.won)}</span>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Buttons by the table that open the scoreboard and the last hand. */
export function TableDialogs({ table }: { table: TableView }) {
  const t = useText();
  if (table.phase !== 'playing') return null;
  return (
    <div className="table-tools">
      <GlassDialog>
        <GlassDialogTrigger material="tinted" size="sm" className={quietGlass}>{t.scoreboard}</GlassDialogTrigger>
        <GlassDialogContent className="poker-dialog">
          <GlassDialogTitle>{t.scoreboard}</GlassDialogTitle>
          <Scoreboard table={table} />
          <GlassDialogFooter><GlassDialogClose>{t.close}</GlassDialogClose></GlassDialogFooter>
        </GlassDialogContent>
      </GlassDialog>
      {table.lastHand && (
        <GlassDialog>
          <GlassDialogTrigger material="tinted" size="sm" className={quietGlass}>{t.lastHand}</GlassDialogTrigger>
          <GlassDialogContent className="poker-dialog">
            <GlassDialogTitle>{t.lastHand} · {t.lastHandN(table.lastHand.number)}</GlassDialogTitle>
            <LastHandView last={table.lastHand} />
            <GlassDialogFooter><GlassDialogClose>{t.close}</GlassDialogClose></GlassDialogFooter>
          </GlassDialogContent>
        </GlassDialog>
      )}
    </div>
  );
}
