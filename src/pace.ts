/** Decides which screen refreshes to draw. Phones often refresh 90 or 120 times a second, and drawing every one of them empties the battery for little gain. */
export class Pacer {
  private gaps: number[] = []; private last = 0; private waited = 0; private best = 0;
  /** Draw every n-th refresh, always the same n, so motion stays even: 120 Hz gives 60 a second, 90 Hz gives 45. A little over the limit is fine. */
  private every(hz: number, limit: number) { return Math.max(1, Math.ceil(hz / (limit * 1.25))); }
  /** Call on every refresh. True when this one should be drawn. */
  due(now: number, limit: number): boolean {
    const gap = now - this.last; this.last = now; if (gap > 2 && gap < 100) { this.gaps.push(gap); if (this.gaps.length > 40) this.gaps.shift(); }
    if (this.gaps.length < 10) return true;
    const hz = 1000 / [...this.gaps].sort((a, b) => a - b)[this.gaps.length >> 1]; this.best = Math.max(this.best, hz);
    if (++this.waited < this.every(hz, limit)) return false; this.waited = 0; return true;
  }
  /** Frames a second to expect when the device keeps up. It goes by the fastest refresh seen, because an overloaded device refreshes slower too. */
  goal(limit: number): number { return this.best ? Math.min(60, this.best / this.every(this.best, limit)) : 60; }
}
