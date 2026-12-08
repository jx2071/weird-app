import { SiteHeader } from '../components/SiteHeader.tsx';
import { Showcase } from '../home/Showcase.tsx';
import { useText } from '../lib/i18n.ts';
import { SITE } from '../lib/paths.ts';

/** The main page: every game, one screen each, with its piece in 3D beside it. */
export function LandingPage() {
  const t = useText();
  return (
    <div className="ink home" data-theme="dark">
      <SiteHeader brand={SITE} />
      <main>
        <h1 className="sr">{t.games}</h1>
        <Showcase />
      </main>
    </div>
  );
}
