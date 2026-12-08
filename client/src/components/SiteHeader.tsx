import { Link } from 'react-router';
import { GlassButton } from '@/components/liquid-glass/glass-button';
import { toggleLang, useText } from '../lib/i18n.ts';
import { quietGlass } from '../ui/glass.ts';
import { Logo } from './Logo.tsx';

/** The bar on the landing and home pages: the name, which leads back to the main page, and the language switch. */
export function SiteHeader({ brand }: { brand: string }) {
  const t = useText();
  return (
    <header className="topbar">
      <Link className="brand" to="/" lang="zh-Hant"><Logo /><span>{brand}</span></Link>
      <GlassButton material="tinted" className={`${quietGlass} ml-auto`} onClick={toggleLang} lang={t.switchTo === '中文' ? 'zh-Hant' : 'en'}>{t.switchTo}</GlassButton>
    </header>
  );
}
