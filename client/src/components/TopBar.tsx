import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { Check, Copy, LogOut, PenLine } from 'lucide-react';
import { MAX_NAME } from '@xiangqi/shared';
import { GlassButton } from '@/components/liquid-glass/glass-button';
import { GlassDialog, GlassDialogContent, GlassDialogDescription, GlassDialogFooter, GlassDialogClose, GlassDialogTitle, GlassDialogTrigger } from '@/components/liquid-glass/glass-dialog';
import { usePlayerName } from '../hooks/usePlayer.ts';
import { toggleLang, useText } from '../lib/i18n.ts';
import { mainGlass, quietGlass } from '../ui/glass.ts';
import { Dialog } from './Dialog.tsx';
import { Logo } from './Logo.tsx';

function RenameDialog({ current, onRename, onClose }: { current: string; onRename: (name: string) => void; onClose: () => void }) {
  const t = useText();
  const { save } = usePlayerName();
  const [draft, setDraft] = useState(current);
  return (
    <Dialog title={t.changeName} onClose={onClose}>
      <form onSubmit={e => { e.preventDefault(); onRename(save(draft)); onClose(); }}>
        <label>{t.nameLabel}
          <input autoFocus value={draft} maxLength={MAX_NAME} autoComplete="nickname" onFocus={e => e.target.select()} onChange={e => setDraft(e.target.value)} />
        </label>
        <div className="row">
          <GlassButton type="button" material="tinted" className={quietGlass} onClick={onClose}>{t.cancel}</GlassButton>
          <GlassButton type="submit" material="tinted" className={mainGlass}>{t.save}</GlassButton>
        </div>
      </form>
    </Dialog>
  );
}

interface TopBarProps {
  code: string;
  /** What the corner says: the game's name. */
  brand: string;
  /** Room or table, as it should be read before the code. */
  label: string;
  copyLabel: (code: string) => string;
  name: string | undefined;
  /** Whether leaving now would forfeit a game, so it asks first. */
  playing: boolean;
  onRename: (name: string) => void;
  onLeave: (to?: string) => void;
}

/** Code, your name, language and leaving: the same place on every room and table screen. */
export function TopBar({ code, brand, label, copyLabel, name, playing, onRename, onLeave }: TopBarProps) {
  const t = useText();
  const [open, setOpen] = useState<'name' | 'link' | null>(null);
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    // Clipboard access is missing on plain http from other devices.
    try {
      await navigator.clipboard.writeText(location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch { setOpen('link'); }
  };
  // On a narrow phone the word goes and the icon stays; the button keeps its name for screen readers.
  const leaveLabel = <span className="leave-word">{t.leave}</span>;
  const leaveButton = <GlassButton material="tinted" className={quietGlass} icon={<LogOut />} iconPosition="start" aria-label={t.leave}>{leaveLabel}</GlassButton>;
  // While you are playing, leaving asks first, from the brand as well as the button.
  const confirmLeave = (trigger: ReactNode, to?: string) => (
    <GlassDialog alert>
      <GlassDialogTrigger asChild>{trigger}</GlassDialogTrigger>
      <GlassDialogContent>
        <GlassDialogTitle>{t.leaveTitle}</GlassDialogTitle>
        <GlassDialogDescription>{t.leaveNote}</GlassDialogDescription>
        <GlassDialogFooter>
          <GlassDialogClose>{t.cancel}</GlassDialogClose>
          <GlassDialogClose variant="solid" onClick={() => onLeave(to)}>{t.leaveYes}</GlassDialogClose>
        </GlassDialogFooter>
      </GlassDialogContent>
    </GlassDialog>
  );
  const corner = playing
    ? confirmLeave(<button type="button" className="brand" lang="zh-Hant"><Logo /><span>{brand}</span></button>, '/')
    : <Link className="brand" to="/" lang="zh-Hant" onClick={e => { e.preventDefault(); onLeave('/'); }}><Logo /><span>{brand}</span></Link>;
  return (
    <header className="topbar">
      {corner}
      <button className="code" onClick={copy} aria-label={copyLabel(code)}>
        {copied ? <><Check aria-hidden="true" />{t.linkCopied}</> : <><span className="wide">{label}</span><b>{code}</b><Copy aria-hidden="true" /></>}
      </button>
      <div className="tools">
        <GlassButton material="tinted" className={`${quietGlass} who-am-i`} icon={<PenLine />} onClick={() => setOpen('name')} aria-label={`${name}${t.comma}${t.changeName}`}>
          <span>{name}</span>
        </GlassButton>
        <GlassButton material="tinted" className={quietGlass} onClick={toggleLang} lang={t.switchTo === '中文' ? 'zh-Hant' : 'en'}>{t.switchTo}</GlassButton>
        {playing ? confirmLeave(leaveButton) : <GlassButton material="tinted" className={quietGlass} icon={<LogOut />} iconPosition="start" aria-label={t.leave} onClick={() => onLeave()}>{leaveLabel}</GlassButton>}
      </div>

      {open === 'name' && name !== undefined && <RenameDialog current={name} onRename={onRename} onClose={() => setOpen(null)} />}
      {open === 'link' && <Dialog title={t.inviteLink} onClose={() => setOpen(null)}><p className="link">{location.href}</p><GlassButton material="tinted" className={quietGlass} onClick={() => setOpen(null)}>{t.close}</GlassButton></Dialog>}
    </header>
  );
}
