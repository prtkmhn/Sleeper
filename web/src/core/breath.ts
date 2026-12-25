/** The slow breath everyone is led to: four seconds in, six out. */
export const REST_IN = 4, REST_OUT = 6;
const ease = (p: number) => .5 - .5 * Math.cos(Math.PI * Math.min(1, Math.max(0, p)));

/** A breath the sea keeps with you. Left alone it leads. Held while you breathe in and let go as you breathe out, it learns
 * how long yours are, breathes at your pace, and grows a little slower with every one. */
export class Breath {
  /** 0 breathed out .. 1 breathed in. */
  b = 0;
  phase: 'in' | 'out' = 'in';
  count = 0;
  in = 3.4; out = 4.6;
  /** Whether a finger is setting the pace. */
  yours = false;
  private since = 0; private from = 0; private held = false;
  /** `rest`: how long it stays full, and empty, before it turns. */
  constructor(private rest = .25) {}
  /** Full, or empty, and waiting. */
  get resting(): boolean { return this.since > (this.phase === 'in' ? this.in : this.out); }

  private turn(phase: 'in' | 'out'): void {
    if (this.phase === 'out' && phase === 'in') this.count++;
    this.phase = phase; this.since = 0; this.from = this.b;
  }
  /** One step nearer to the slow breath. */
  private slower(k: number): void {
    this.in += (REST_IN - this.in) * k; this.out += (REST_OUT - this.out) * k;
  }
  press(): void {
    if (this.held) return;
    if (this.yours && this.phase === 'out' && this.since > .8) this.out += (Math.min(9, this.since) - this.out) * .5;
    this.held = this.yours = true;
    if (this.phase !== 'in' || this.since > .4) this.turn('in');
  }
  release(): void {
    if (!this.held) return;
    this.held = false;
    // A touch that was only a tap says nothing about breathing.
    if (this.since > .8) this.in += (Math.min(7, this.since) - this.in) * .5;
    this.turn('out');
  }
  step(dt: number): number {
    this.since += dt;
    const long = this.phase === 'in' ? this.in : this.out;
    this.b = this.from + ((this.phase === 'in' ? 1 : 0) - this.from) * ease(this.since / long);
    if (this.held) return this.b;
    // Waiting for a hand that has gone, the sea takes over again at the pace it learned.
    const over = this.yours && this.phase === 'out' ? long * 1.5 + .5 : long + this.rest;
    if (this.since > over) {
      if (this.phase === 'out') { if (this.since > long * 1.5) this.yours = false; this.slower(.09); }
      this.turn(this.phase === 'in' ? 'out' : 'in');
    }
    return this.b;
  }
}
