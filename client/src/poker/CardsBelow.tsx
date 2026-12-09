import { evaluate, type TableView } from '@xiangqi/shared';
import { useText } from '../lib/i18n.ts';
import { PlayingCard } from './PlayingCard.tsx';

/**
 * The board and your own cards, large and apart, under the table. Turned on with the switch under the felt, for
 * phones where the cards on the table are small. Watchers see the board only.
 */
export function CardsBelow({ table }: { table: TableView }) {
  const t = useText();
  const hand = table.hand;
  if (!hand) return null;
  const seat = table.yourSeat === null ? null : table.seats[table.yourSeat];
  const cards = seat?.cards?.filter((c): c is string => c !== null) ?? [];
  const mine = cards.length === 2;
  const folded = !!seat?.folded;
  const many = hand.boards.length > 1;
  return (
    <div className="cardsbelow">
      <section aria-label={t.boardCards}>
        <h3>{t.boardCards}</h3>
        {hand.boards.map((board, r) => (
          <div key={r} className="cards">
            {many && <small>{t.runN(r + 1)}</small>}
            {Array.from({ length: 5 }, (_, i) => (board[i]
              ? <PlayingCard key={`${hand.number}-${r}-${i}`} card={board[i]!} size="lg" />
              : <span key={i} className="slot lg" />))}
          </div>
        ))}
      </section>
      {mine && (
        <section aria-label={t.yourCards} className={folded ? 'folded' : undefined}>
          <h3>{t.yourCards}</h3>
          <div className="cards">{cards.map((c, i) => <PlayingCard key={`${hand.number}-${i}`} card={c} size="lg" />)}</div>
          {folded ? <p className="yourhand">{t.youFolded}</p> : !hand.result && <p className="yourhand">{t.handName[evaluate([...cards, ...(hand.boards[0] ?? [])]).category]}</p>}
        </section>
      )}
    </div>
  );
}
