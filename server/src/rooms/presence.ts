import { config } from '../config.ts';

/** How long someone's connection is lost, and the timer that marks them away. */
export interface Presence { socketId: string | null; lostAt?: number | null; awayTimer?: NodeJS.Timeout | null }

/**
 * Away: offline for at least `config.awayMs`. A dropped connection that comes back sooner (a phone locking,
 * a page reloading, a train tunnel) is never shown, and nothing in the game treats them as gone meanwhile.
 */
export function isAway(m: Presence) {
  return m.socketId === null && Date.now() - (m.lostAt ?? 0) >= config.awayMs;
}

/** Notes a connection lost or back. `onAway` runs once they have been offline for `config.awayMs`. */
export function trackPresence(m: Presence, onAway: () => void) {
  if (m.awayTimer) clearTimeout(m.awayTimer);
  m.awayTimer = null;
  if (m.socketId) { m.lostAt = null; return; }
  m.lostAt ??= Date.now();
  m.awayTimer = setTimeout(onAway, Math.max(0, m.lostAt + config.awayMs - Date.now()));
}

export function stopPresence(m: Presence) {
  if (m.awayTimer) clearTimeout(m.awayTimer);
  m.awayTimer = null;
}
