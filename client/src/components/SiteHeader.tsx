import type { ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { GlassButton } from '@/components/liquid-glass/glass-button';
import { toggleLang, useText } from '../lib/i18n.ts';
import { ROOMS_PATH } from '../lib/paths.ts';
import { quietGlass } from '../ui/glass.ts';
import { Logo } from './Logo.tsx';

/** The bar on the landing and home pages: the name, which leads back to the main page, the open rooms, and the language switch. */
export function SiteHeader({ brand, extra }: { brand: string; extra?: ReactNode }) {
  const t = useText();
  const navigate = useNavigate();
  const here = useLocation().pathname === ROOMS_PATH;
  return (
    <header className="topbar">
      <Link className="brand" to="/" lang="zh-Hant"><Logo /><span>{brand}</span></Link>
      <div className="topbar-end">
        {extra}
        {!here && <GlassButton material="tinted" className={quietGlass} onClick={() => navigate(ROOMS_PATH)}>{t.roomsLink}</GlassButton>}
        <GlassButton material="tinted" className={quietGlass} onClick={toggleLang} lang={t.switchTo === '中文' ? 'zh-Hant' : 'en'}>{t.switchTo}</GlassButton>
      </div>
    </header>
  );
}
