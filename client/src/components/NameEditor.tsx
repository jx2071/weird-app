import { useState } from 'react';
import { MAX_NAME } from '@xiangqi/shared';
import { usePlayerName } from '../hooks/usePlayer.ts';
import { useText } from '../lib/i18n.ts';

/** The name field on the home screen. Saves when you leave the field. */
export function NameEditor() {
  const t = useText();
  const { name, save } = usePlayerName();
  const [draft, setDraft] = useState(name);
  return (
    <label>{t.yourName}
      <input value={draft} maxLength={MAX_NAME} autoComplete="nickname" onChange={e => setDraft(e.target.value)}
        onBlur={() => setDraft(save(draft))} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
    </label>
  );
}
