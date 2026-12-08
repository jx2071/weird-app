import { useEffect } from 'react';

/** Keeps the screen on while `on` is true, where the browser allows it. */
export function useWakeLock(on: boolean) {
  useEffect(() => {
    if (!on || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null, done = false;
    const take = async () => {
      if (done || document.visibilityState !== 'visible' || (lock && !lock.released)) return;
      try { lock = await navigator.wakeLock.request('screen'); } catch { /* refused, e.g. low battery */ }
      if (done) void lock?.release();
    };
    // The browser drops the lock when the page is hidden, so take it again on return.
    document.addEventListener('visibilitychange', take);
    void take();
    return () => { done = true; document.removeEventListener('visibilitychange', take); void lock?.release(); };
  }, [on]);
}
