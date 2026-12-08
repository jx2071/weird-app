import { GalleryVertical, LayoutGrid } from 'lucide-react';
import { GlassTabs } from '@/components/liquid-glass/glass-tabs';
import { SiteHeader } from '../components/SiteHeader.tsx';
import { GameGrid } from '../home/GameGrid.tsx';
import { Showcase } from '../home/Showcase.tsx';
import { usePref } from '../hooks/usePref.ts';
import { useText } from '../lib/i18n.ts';
import { SITE } from '../lib/paths.ts';

/**
 * The main page: every game, either one screen each with its piece in 3D beside it, or all at once in a still grid.
 * The choice is kept in this browser.
 */
export function LandingPage() {
  const t = useText();
  const [view, setView] = usePref('xiangqi.home', ['showcase', 'grid'] as const, 'showcase');
  const toggle = (
    <GlassTabs aria-label={t.homeView} size="sm" value={view} onValueChange={setView}
      options={[
        { value: 'showcase', label: '', icon: <GalleryVertical aria-hidden="true" />, 'aria-label': t.viewShowcase },
        { value: 'grid', label: '', icon: <LayoutGrid aria-hidden="true" />, 'aria-label': t.viewGrid },
      ]} />
  );
  return (
    <div className={view === 'grid' ? 'ink home grid' : 'ink home'} data-theme="dark">
      <SiteHeader brand={SITE} extra={toggle} />
      <main>
        <h1 className="sr">{t.games}</h1>
        {view === 'grid' ? <GameGrid /> : <Showcase />}
      </main>
    </div>
  );
}
