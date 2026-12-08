/** Stops one address from trying room codes until one works. */
export class GuessLimit {
  private misses = new Map<string, { count: number; until: number }>();
  constructor(private max: number, private windowMs: number) {}

  blocked(who: string, now = Date.now()): boolean {
    const m = this.misses.get(who);
    return m !== undefined && m.until > now && m.count >= this.max;
  }
  miss(who: string, now = Date.now()) {
    for (const [key, m] of this.misses) { if (m.until > now) break; this.misses.delete(key); }
    const m = this.misses.get(who);
    if (m && m.until > now) m.count++;
    else { this.misses.delete(who); this.misses.set(who, { count: 1, until: now + this.windowMs }); }
  }
}
