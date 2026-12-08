export class TurnTimer {
  private handle: NodeJS.Timeout | null = null;
  private endsAt = 0;

  start(ms: number, onEnd: () => void) {
    this.stop();
    this.endsAt = Date.now() + ms;
    this.handle = setTimeout(() => { this.handle = null; onEnd(); }, ms);
  }
  stop() {
    if (this.handle) clearTimeout(this.handle);
    this.handle = null;
  }
  get msLeft(): number | null {
    return this.handle ? Math.max(0, this.endsAt - Date.now()) : null;
  }
}
