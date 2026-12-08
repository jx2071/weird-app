import { useEffect, useState } from 'react';

export function TurnClock({ deadline, total }: { deadline: number; total: number }) {
  const [now, setNow] = useState(() => performance.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(performance.now()), 200);
    return () => clearInterval(timer);
  }, []);
  const ms = Math.max(0, deadline - Math.max(now, performance.now()));
  const s = Math.ceil(ms / 1000);
  return (
    <>
      <span className={s <= 10 ? 'clock low' : 'clock'} role="timer">{Math.floor(s / 60)}:{String(s % 60).padStart(2, '0')}</span>
      <i className={s <= 10 ? 'timebar low' : 'timebar'} style={{ transform: `scaleX(${Math.min(1, ms / (total * 1000))})` }} />
    </>
  );
}
