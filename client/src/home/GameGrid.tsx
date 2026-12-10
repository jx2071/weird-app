import { Link } from 'react-router';
import { ArrowRight } from 'lucide-react';
import { GlassButton } from '@/components/liquid-glass/glass-button';
import { FLIGHT_ART, GEMS_ART, MAHJONG_ART, POKER_ART, faceOf } from '../lib/art.ts';
import { text, useText } from '../lib/i18n.ts';
import { GAME_PATH, type SiteGame } from '../lib/paths.ts';
import { mainGlass } from '../ui/glass.ts';
import { SHOWCASE } from './Showcase.tsx';

/** The still way to see the games: every game on one screen, each a card with its pieces, a line about it, and Play. */
export function GameGrid() {
  const t = useText();
  const about = (game: SiteGame) => {
    if (game === 'holdem') return { title: t.holdem, note: t.pokerNote, art: POKER_ART, kind: 'pair cards' };
    if (game === 'gems') return { title: t.gems.name, note: t.gems.note, art: GEMS_ART, kind: 'pair stones' };
    if (game === 'mahjong') return { title: t.mj.name, note: t.mj.note, art: MAHJONG_ART, kind: 'pair tiles' };
    if (game === 'flight') return { title: t.fly.name, note: t.fly.note, art: FLIGHT_ART, kind: 'pair planes' };
    return { title: text(game).title, note: t.homeNote, art: [faceOf(game, 'red'), faceOf(game, 'black')], kind: 'pair' };
  };
  return (
    <div className="gamegrid">
      {SHOWCASE.map(game => {
        const { title, note, art, kind } = about(game);
        return (
          <section key={game} className="gamecell" aria-labelledby={`cell-${game}`}>
            <div className={kind} aria-hidden="true">{art.map(src => <img key={src} src={src} alt="" />)}</div>
            <h2 id={`cell-${game}`}>{title}</h2>
            <p>{note}</p>
            <GlassButton asChild material="tinted" className={mainGlass} icon={<ArrowRight />}>
              <Link to={GAME_PATH[game]}>{t.play}</Link>
            </GlassButton>
          </section>
        );
      })}
    </div>
  );
}
