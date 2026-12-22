/** Reads a ring a fraction of a sample behind. A hair below zero wraps to exactly the length, which must still land on a real sample. */
function behind(ring: Float32Array, index: number, samples: number): number {
  const size = ring.length;
  let pos = index - samples;
  if (pos < 0) pos += size;
  const i = Math.min(pos | 0, size - 1);
  return ring[i] + (pos - i) * (ring[i + 1 === size ? 0 : i + 1] - ring[i]);
}

// Far ear only: fractional propagation delay, high-frequency shadow and level loss.
export class Rotation {
  private ring: Float32Array;
  private index = 0;
  private pan = 0;
  private step = 0;
  private lp = 0;
  private pole = 1;
  private back = 0;
  private backStep = 0;
  private dull = 0;
  left = 0;
  right = 0;
  constructor(private sr: number, private seat: number) {
    this.ring = new Float32Array(Math.ceil(sr * 0.0006) + 2);
  }
  aim(t: number, frames: number) {
    const angle = (t / (20 + this.seat * 3) + this.seat / 3) * Math.PI * 2;
    const p = Math.sin(angle);
    this.step = (p - this.pan) / frames;
    // Behind the listener the ears themselves take the edge off a sound.
    this.backStep = (.5 - .5 * Math.cos(angle) - this.back) / frames;
    this.pole = 1 - Math.exp(-2 * Math.PI * (1800 + 11000 * (1 - Math.abs(p)) ** 2) / this.sr);
  }
  tick(x: number) {
    const b = this.ring, p = this.pan = Math.min(1, Math.max(-1, this.pan + this.step));
    this.back += this.backStep;
    this.dull += .16 * (x - this.dull);
    x = (x + (this.dull - x) * .62 * this.back) * (1 - .14 * this.back);
    b[this.index] = x;
    // The one-pole contributes (1-a)/a samples of low-frequency delay.
    // Include it in the 600 microsecond budget.
    const samples = Math.max(0, 0.0006 * this.sr - (1 - this.pole) / this.pole);
    const delayed = behind(b, this.index, Math.abs(p) * samples);
    if (++this.index === b.length) this.index = 0;
    this.lp += this.pole * (delayed - this.lp);
    const far = delayed + (this.lp - delayed) * Math.abs(p);
    this.left = (p > 0 ? far : x) * (1 - 0.46 * p);
    this.right = (p < 0 ? far : x) * (1 + 0.46 * p);
  }
}

/**
 * Sits a whole section where its animals swim, moving as they move: the far ear hears it a moment later,
 * softer and duller. Works on the section's own stereo picture, so chords keep their width.
 */
export class Place {
  private rings: [Float32Array, Float32Array];
  private index = 0;
  private lp = [0, 0];
  private pan = 0;
  private near = 1;
  constructor(private sr: number) {
    const n = Math.ceil(sr * 0.00045) + 2;
    this.rings = [new Float32Array(n), new Float32Array(n)];
  }
  left = 0;
  right = 0;
  tick(a: number, b: number, pan: number, near: number) {
    const glide = 1.6 / this.sr;
    this.pan += (pan - this.pan) * glide;
    this.near += (near - this.near) * glide;
    this.left = this.ear(0, a, this.pan);
    this.right = this.ear(1, b, -this.pan);
    if (++this.index === this.rings[0].length) this.index = 0;
  }
  private ear(side: 0 | 1, x: number, away: number): number {
    const ring = this.rings[side];
    ring[this.index] = x;
    const far = Math.max(0, away);
    const late = far > 0 ? behind(ring, this.index, far * 0.00045 * this.sr) : x;
    this.lp[side] += 0.22 * (late - this.lp[side]);
    return (late + (this.lp[side] - late) * far * 0.8) * (1 - 0.42 * away) * this.near;
  }
}
