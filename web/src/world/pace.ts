import type { TideLook } from './tide';

/** Runs once with every picture the sea draws. The buttons and labels move on the same beat, so a still screen wakes the phone less. */
export const everyFrame = new Set<(ms: number) => void>();

/** The water the controls are made of. The buttons set it, the last pass of the picture draws it. */
export const controls: { look: TideLook | null } = { look: null };

/** Schedule from display timestamps. Only frames we actually draw count towards
 * adaptation, with a fresh budget when a touch wakes the water. */
export class FramePace {
  fps = 0;
  frameMs = 0;
  tier: number;
  private last = 0;
  private next = 0;
  private slow = 0;
  private steady = 0;
  private retryAt = 0;
  private backoff = 45_000;
  private halfRate = false;
  /** Extra sharpness steps this screen has shown it can carry. A step that ever cost a frame is not tried again. */
  crisp = 0;
  private trial = 0;

  constructor(private readonly best: number, private readonly fixed: boolean, private most = 0) {
    this.tier = best;
  }

  restart() { this.fps = 0; }

  due(now: number, active: boolean, idle: number, loading = false): boolean {
    // A new step has to hold 60 on its own before a finger ever meets it.
    const requested = active || now < this.trial ? 60 : idle;
    const fps = this.halfRate ? Math.min(30, requested) : requested;
    const budget = 1000 / fps;
    const elapsed = now - this.last;
    if (fps !== this.fps || elapsed > 250) {
      this.fps = fps;
      this.next = now;
      this.reset(budget);
    } else {
      if (now + 1 < this.next) return false;
      if (!loading && elapsed > 0) this.measure(now, elapsed, budget);
    }
    // Keep fractional refreshes (e.g. 90 Hz needs alternating one and two
    // refresh gaps for 60 fps). Drop whole missed deadlines without a burst.
    this.next = (now - this.next >= budget - 1 ? now : this.next) + budget;
    this.last = now;
    return true;
  }

  private reset(budget: number) {
    this.frameMs = budget;
    this.slow = this.steady = 0;
  }

  private measure(now: number, elapsed: number, budget: number) {
    this.frameMs += (elapsed - this.frameMs) * .06;
    if (this.fixed) return;
    if (this.frameMs > budget * 1.12) {
      this.steady = 0;
      this.slow += elapsed;
      if (this.crisp && this.slow >= 450) {
        this.most = --this.crisp;
        this.trial = 0;
        this.reset(budget);
        return;
      }
      if (this.slow < 1400) return;
      // Spend resolution before dropping motion to 30. Never reduce idle
      // cadence just because a listening session has been open a long time.
      if (this.tier < 3) this.tier++;
      else if (this.fps > 30) this.halfRate = true;
      else return;
      this.retryAt = now + this.backoff;
      this.backoff = Math.min(300_000, this.backoff * 2);
      this.reset(budget);
      return;
    }
    this.slow = Math.max(0, this.slow - elapsed);
    this.steady = this.frameMs <= budget * 1.04 ? this.steady + elapsed : Math.max(0, this.steady - elapsed);
    if (now < this.retryAt || this.steady < 8000) return;
    // Recover cadence first. The device's startup tier is the ceiling:
    // a quiet phone must never promote to the desktop pixel budget.
    if (this.halfRate) this.halfRate = false;
    else if (this.tier > this.best) this.tier--;
    else if (this.crisp < this.most) { this.crisp++; this.trial = now + 2500; }
    else if (this.steady >= 60_000) this.backoff = 45_000;
    else return;
    this.steady = 0;
  }
}
