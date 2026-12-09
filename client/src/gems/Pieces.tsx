import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { GEMS, type Gem, type GemCard, type Gems, type Patron, type Tier, type Token } from '@xiangqi/shared';
import { useText } from '../lib/i18n.ts';
import { CardArt, PAPERS, PatronArt, mostNeeded } from './CardArt.tsx';
import { GEM_COLOR, GemIcon } from './GemIcon.tsx';

/** "2 diamond, 3 ruby": a cost or a need in words, for screen readers. */
export function useSpell() {
  const t = useText();
  return (g: Partial<Record<Token, number>>) => GEMS.filter(k => (g[k] ?? 0) > 0).map(k => `${g[k]} ${t.gems.gem[k]}`).join(t.comma);
}

/** A token: a round chip in its gem's colour with the stone on it. */
export function TokenChip({ gem, size = 40 }: { gem: Token; size?: number }) {
  const c = GEM_COLOR[gem];
  return (
    <span className="gtoken" style={{ width: size, height: size, ['--g' as string]: c.base, ['--gd' as string]: c.dark, ['--ge' as string]: c.edge }}>
      <GemIcon gem={gem} size={size * 0.62} />
    </span>
  );
}

/** A small cost marker: a coloured disc with a number, the way a card states its price. */
function Pip({ gem, n, shape }: { gem: Token; n: number; shape: 'dot' | 'bar' }) {
  const c = GEM_COLOR[gem];
  return <span className={`pip ${shape} ${gem}`} style={{ background: c.base, borderColor: c.edge }}>{n}</span>;
}

/** A card face up: its points and gem at the top, its cost below. */
export function GemCardFace({ card, dim, children }: { card: GemCard; dim?: boolean; children?: ReactNode }) {
  const t = useText();
  const spell = useSpell();
  const c = GEM_COLOR[card.gem];
  return (
    <div className={`gcard g-${card.gem} tier${card.tier}${dim ? ' dim' : ''}`} role="img" aria-label={t.gems.cardLabel(t.gems.gem[card.gem], card.points, spell(card.cost))}
      style={{ ['--g' as string]: c.base, ['--gl' as string]: c.light, ['--gd' as string]: c.dark, background: PAPERS[card.gem] }}>
      <div className="band">
        <b className="pts">{card.points || ''}</b>
        <GemIcon gem={card.gem} size={30} />
      </div>
      <CardArt card={card} />
      <div className="cost">{GEMS.filter(g => card.cost[g] > 0).map(g => <Pip key={g} gem={g} n={card.cost[g]} shape="dot" />)}</div>
      <span className="tiermark" aria-hidden="true">{'•'.repeat(card.tier)}</span>
      {children}
    </div>
  );
}

/** The back of a card: what a deck or a hidden reserved card looks like. */
export function GemCardBack({ tier, count }: { tier: Tier; count?: number }) {
  const t = useText();
  return (
    <div className={`gcard back tier${tier}`}>
      <span className="roman" aria-hidden="true">{['I', 'II', 'III'][tier - 1]}</span>
      {count !== undefined && <span className="left">{t.gems.left(count)}</span>}
    </div>
  );
}

/** A patron: 3 points, and the cards it asks for as small card shapes. */
export function PatronTile({ patron }: { patron: Patron }) {
  const t = useText();
  const spell = useSpell();
  return (
    <div className="patron" style={{ '--paper': PAPERS[mostNeeded(patron)], background: 'var(--paper)' } as CSSProperties} role="img" aria-label={t.gems.patronLabel(spell(patron.needs))}>
      <PatronArt patron={patron} />
      <b className="pts">{patron.points}</b>
      <div className="needs">{GEMS.filter(g => patron.needs[g] > 0).map(g => <Pip key={g} gem={g} n={patron.needs[g]} shape="bar" />)}</div>
    </div>
  );
}

/** A player's card bonuses as five small cards with counts. */
/**
 * A player's cards counted by colour. With the bought cards given, each colour that has any opens a list of them,
 * newest first: a hover shows it, a click pins it until you click elsewhere or press Escape.
 */
export function Bonuses({ bonuses, bought }: { bonuses: Gems; bought?: GemCard[] }) {
  const t = useText();
  const [hover, setHover] = useState<Gem | null>(null);
  const [pinned, setPinned] = useState<Gem | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!pinned) return;
    const away = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setPinned(null); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setPinned(null); };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc); };
  }, [pinned]);
  const open = pinned ?? hover;
  return (
    <div className="bonuses" ref={ref}>{GEMS.map(g => {
      const style = { background: GEM_COLOR[g].base, borderColor: GEM_COLOR[g].edge };
      const body = <><GemIcon gem={g} size={14} /><b>{bonuses[g]}</b></>;
      if (!bought || !bonuses[g]) return <span key={g} className={bonuses[g] ? 'bonus' : 'bonus none'} data-bonus={g} style={style}>{body}</span>;
      const cards = bought.filter(c => c.gem === g);
      return (
        <span key={g} className="bonuswrap" onPointerEnter={e => e.pointerType === 'mouse' && setHover(g)} onPointerLeave={e => e.pointerType === 'mouse' && setHover(null)}>
          <button type="button" className={pinned === g ? 'bonus open' : 'bonus'} data-bonus={g} style={style} aria-expanded={open === g}
            aria-label={t.gems.boughtLabel(t.gems.gem[g], bonuses[g])} onClick={() => setPinned(pinned === g ? null : g)}>{body}</button>
          {open === g && (
            <span className="boughtpop" role="dialog" aria-label={t.gems.boughtTitle(t.gems.gem[g])}>
              {cards.map(c => <span key={c.id} className="boughtcard"><GemCardFace card={c} /></span>)}
            </span>
          )}
        </span>
      );
    })}</div>
  );
}
