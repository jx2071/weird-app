import { useState } from 'react';
import { MAX_SECONDS, MIN_SECONDS, type RoomRules } from '@xiangqi/shared';
import { Switch } from '@/components/liquid-glass/controls/Switch';
import { GlassTabs } from '@/components/liquid-glass/glass-tabs';
import { useText } from '../lib/i18n.ts';
import { JADE } from '../ui/glass.ts';

const PRESETS = [30, 60, 120, 300];
const isPreset = (s: number) => PRESETS.includes(s);

interface Props { rules: RoomRules; watching: number; youWatch: boolean; onChange: (rules: RoomRules) => void }

export function RoomRulesForm({ rules, watching, youWatch, onChange }: Props) {
  const t = useText();
  const spectatorNote = youWatch ? t.watchSeat
    : watching > 0 ? t.watchKick(watching) : t.watchNote;
  const [custom, setCustom] = useState(!isPreset(rules.secondsPerTurn));
  const [draft, setDraft] = useState(String(rules.secondsPerTurn));
  const commit = () => {
    const n = Math.round(Number(draft));
    const secondsPerTurn = n ? Math.min(MAX_SECONDS, Math.max(MIN_SECONDS, n)) : rules.secondsPerTurn;
    setDraft(String(secondsPerTurn));
    onChange({ ...rules, secondsPerTurn });
  };
  const pick = (value: string) => {
    if (value === 'custom') return setCustom(true);
    const s = Number(value);
    setCustom(false);
    setDraft(value);
    onChange({ ...rules, secondsPerTurn: s });
  };
  return (
    <div className="rules">
      <div className="setting"><Switch label={t.listedRule} description={t.listedNote} labelSide="left" color={JADE}
        checked={rules.listed} onChange={on => onChange({ ...rules, listed: on })} /></div>
      <div className="setting"><Switch label={t.undoRule} description={t.undoNote} labelSide="left" color={JADE}
        checked={rules.allowUndo} onChange={on => onChange({ ...rules, allowUndo: on })} /></div>
      <div className="setting"><Switch label={t.watchRule} description={spectatorNote} labelSide="left" color={JADE}
        checked={rules.allowSpectators} disabled={youWatch} onChange={on => onChange({ ...rules, allowSpectators: on })} /></div>
      <div className="setting"><Switch label={t.timerRule} description={t.timerNote} labelSide="left" color={JADE}
        checked={rules.timer} onChange={on => onChange({ ...rules, timer: on })} /></div>
      {rules.timer && (
        <div className="pertime">
          <span>{t.perTurn}</span>
          <GlassTabs aria-label={t.perTurn} value={custom ? 'custom' : String(rules.secondsPerTurn)} onValueChange={pick}
            options={[...PRESETS.map(s => ({ value: String(s), label: t.seconds(s) })), { value: 'custom', label: t.custom }]} />
          {custom && <label className="secs">{t.secondsRange}
            <input type="number" min={MIN_SECONDS} max={MAX_SECONDS} value={draft} onChange={e => setDraft(e.target.value)}
              onBlur={commit} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }} /></label>}
        </div>
      )}
    </div>
  );
}
