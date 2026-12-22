/** Runs once with every picture the sea draws. The buttons and labels move on the same beat, so a still screen wakes the phone less. */
export const everyFrame = new Set<(ms: number) => void>();

/** Measure actual presentation intervals including missed refreshes.
 * Downshift promptly, but wait before retrying a failed tier or 60 Hz. */
export class FramePace {
  frameMs = 0;
  private slow = 0;
  private steady = 0;
  private retry = 0;
  private backoff = 45;
  private halfRate = false;

  constructor(public tier: number, private fixed: boolean) {}

  cap(active: boolean, idle: number) {
    return this.halfRate ? Math.min(30, idle) : active ? 60 : idle;
  }

  reset(interval: number) {
    this.frameMs = interval;
    this.slow = this.steady = 0;
  }

  measure(ms: number, budget: number) {
    if (ms <= 0 || ms > 250) return; // suspend/resume or loading
    this.frameMs += (ms - this.frameMs) * .06;
    if (this.fixed) return;
    const dt = ms / 1000;
    this.retry = Math.max(0, this.retry - dt);
    if (this.frameMs > budget * 1.12) {
      this.steady = 0;
      this.slow += dt;
      if (this.slow < 1.4) return;
      // Try the safe resolution first. On a second miss favour cadence.
      if (budget < 20 && this.tier >= 1) this.halfRate = true;
      else if (this.tier < 3) this.tier++;
      this.retry = this.backoff;
      this.backoff = Math.min(300, this.backoff * 2);
      this.reset(budget);
    } else {
      this.slow = Math.max(0, this.slow - dt);
      this.steady = this.frameMs <= budget * 1.04 ? this.steady + dt : Math.max(0, this.steady - dt);
      if (this.retry || this.steady < 8) return;
      if (this.halfRate) this.halfRate = false;
      else if (this.tier > 0) this.tier--;
      this.steady = 0;
    }
  }
}
