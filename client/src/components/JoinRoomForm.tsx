import { useState } from 'react';
import { GlassButton } from '@/components/liquid-glass/glass-button';
import { useText } from '../lib/i18n.ts';
import { quietGlass } from '../ui/glass.ts';

export function JoinRoomForm({ onJoin }: { onJoin: (code: string) => void }) {
  const t = useText();
  const [code, setCode] = useState('');
  return (
    <form className="join" onSubmit={e => { e.preventDefault(); if (code.length === 6) onJoin(code); }}>
      <label>{t.roomCode}
        <input value={code} placeholder={t.sixDigits} inputMode="numeric" autoComplete="off" required pattern="\d{6}" title={t.sixDigits}
          onChange={e => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} />
      </label>
      <GlassButton type="submit" material="tinted" size="lg" className={quietGlass}>{t.join}</GlassButton>
    </form>
  );
}
