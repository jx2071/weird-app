import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { Check, Copy, LogOut, PenLine } from 'lucide-react';
import { MAX_NAME } from '@xiangqi/shared';
import { GlassButton } from '@/components/liquid-glass/glass-button';
import { GlassDialog, GlassDialogContent, GlassDialogDescription, GlassDialogFooter, GlassDialogClose, GlassDialogTitle, GlassDialogTrigger } from '@/components/liquid-glass/glass-dialog';
import { usePlayerName } from '../hooks/usePlayer.ts';
import type { LiveRoom } from '../hooks/useRoom.ts';
import { toggleLang, useText } from '../lib/i18n.ts';
import { BRAND } from '../lib/art.ts';
import { socket } from '../lib/socket.ts';
import { mainGlass, quietGlass } from '../ui/glass.ts';
import { Dialog } from './Dialog.tsx';
import { Logo } from './Logo.tsx';

function RenameDialog({ current, onClose }: { current: string; onClose: () => void }) {
  const t = useText();
  const { save } = usePlayerName();
  const [draft, setDraft] = useState(current);
  return (
    <Dialog title={t.changeName} onClose={onClose}>
      <form onSubmit={e => { e.preventDefault(); socket.emit('player:rename', save(draft)); onClose(); }}>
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

/** Room code, your name, language and leaving: the same place on every room screen. */
export function TopBar({ room, onLeave }: { room: LiveRoom; onLeave: (to?: string) => void }) {
  const t = useText();
  const [open, setOpen] = useState<'name' | 'link' | null>(null);
  const [copied, setCopied] = useState(false);
  const me = [...room.players, ...room.spectators].find(p => p.key === room.yourKey);
  const playing = room.phase === 'playing' && room.you !== null;
  const copy = async () => {
    // Clipboard access is missing on plain http from other devices.
    try {
      await navigator.clipboard.writeText(location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch { setOpen('link'); }
  };
  const leaveButton = <GlassButton material="tinted" className={quietGlass} icon={<LogOut />} iconPosition="start">{t.leave}</GlassButton>;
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
  const brand = playing
    ? confirmLeave(<button type="button" className="brand" lang="zh-Hant"><Logo /><span>{BRAND[room.game]}</span></button>, '/')
    : <Link className="brand" to="/" lang="zh-Hant" onClick={e => { e.preventDefault(); onLeave('/'); }}><Logo /><span>{BRAND[room.game]}</span></Link>;
  return (
    <header className="topbar">
      {brand}
      <button className="code" onClick={copy} aria-label={t.copyInvite(room.code)}>
        {copied ? <><Check aria-hidden="true" />{t.linkCopied}</> : <><span className="wide">{t.room}</span><b>{room.code}</b><Copy aria-hidden="true" /></>}
      </button>
      <div className="tools">
        <GlassButton material="tinted" className={`${quietGlass} who-am-i`} icon={<PenLine />} onClick={() => setOpen('name')} aria-label={`${me?.name}${t.comma}${t.changeName}`}>
          <span>{me?.name}</span>
        </GlassButton>
        <GlassButton material="tinted" className={quietGlass} onClick={toggleLang} lang={t.switchTo === '中文' ? 'zh-Hant' : 'en'}>{t.switchTo}</GlassButton>
        {playing ? confirmLeave(leaveButton) : <GlassButton material="tinted" className={quietGlass} icon={<LogOut />} iconPosition="start" onClick={() => onLeave()}>{t.leave}</GlassButton>}
      </div>

      {open === 'name' && me && <RenameDialog current={me.name} onClose={() => setOpen(null)} />}
      {open === 'link' && <Dialog title={t.inviteLink} onClose={() => setOpen(null)}><p className="link">{location.href}</p><GlassButton material="tinted" className={quietGlass} onClick={() => setOpen(null)}>{t.close}</GlassButton></Dialog>}
    </header>
  );
}
