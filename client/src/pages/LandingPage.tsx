import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { ArrowRight } from 'lucide-react';
import type { GameId } from '@xiangqi/shared';
import { BoardPreview } from '../board/BoardPreview.tsx';
import { ChessPreview } from '../board/chess/ChessPreview.tsx';
import { SiteHeader } from '../components/SiteHeader.tsx';
import { text, useText } from '../lib/i18n.ts';
import { GAME_PATH, SITE } from '../lib/paths.ts';

const PREVIEWS: Record<GameId, ReactNode> = { xiangqi: <BoardPreview />, chess: <ChessPreview /> };

/** The main page: what the site is, and every game on it. Each game is shown by its own board. */
export function LandingPage() {
  const t = useText();
  return (
    <div className="ink" data-theme="dark">
      <SiteHeader brand={SITE} />
      <main className="hero">
        <h1 className="sr">{t.games}</h1>
        <ul className="games">
          {(['xiangqi', 'chess'] as const).map(game => (
            <li key={game}>
              <Link to={GAME_PATH[game]}>
                <span className="art">{PREVIEWS[game]}</span>
                <span className="name"><b>{text(game).title}</b><ArrowRight aria-hidden="true" /></span>
              </Link>
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}
