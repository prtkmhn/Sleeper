// The four parts of a song that was recorded part by part. Each animal holds one of them, and nothing has to be cut out
// of a finished sound: turned down, exactly that instrument is gone.
import { pieceGain } from './pieces';

/** How much of the extra power a raised part asks the others to give back. */
const GIVE = .6;

export class Hands {
  /** 0..2 for each part, deep to bright: what the listener asks for. */
  faders: ArrayLike<number> = [1, 1, 1, 1];
  /** How loud each part is just now, 0..1, for the animal that holds it. */
  readonly level = [0, 0, 0, 0];
  left = 0; right = 0;
  /** All four as they were recorded. */
  dryL = 0; dryR = 0;
  /** Something comes in. */
  on = false;
  private readonly gain = [1, 1, 1, 1];
  private readonly power = [0, 0, 0, 0];
  private readonly sum = [0, 0, 0, 0];
  private make = 1;
  private count = 0;

  /** Every few samples: a slider glides for about a quarter of a second. */
  ease(dt: number): void {
    const k = 1 - Math.exp(-dt / .08), n = Math.max(1, this.count);
    let all = 0, after = 0;
    for (let p = 0; p < 4; p++) {
      this.power[p] += (this.sum[p] / n - this.power[p]) * Math.min(1, dt / .9);
      this.level[p] += (Math.min(1, Math.sqrt(this.sum[p] / n) * this.gain[p] * 6) - this.level[p]) * Math.min(1, dt / .12);
      this.sum[p] = 0;
      const to = pieceGain(this.faders[p] ?? 1);
      this.gain[p] += (to - this.gain[p]) * k;
      if (Math.abs(to - this.gain[p]) < 1e-5) this.gain[p] = to;
      all += this.power[p]; after += this.power[p] * this.gain[p] ** 2;
    }
    this.count = 0;
    // One that comes forward asks the others for room. One that is turned down leaves its room empty.
    const make = all > 1e-10 && after > all ? (after / all) ** (-GIVE / 2) : 1;
    this.make += (make - this.make) * k;
  }

  tick(parts: readonly Float32Array[], i: number): void {
    let l = 0, r = 0, dryL = 0, dryR = 0;
    for (let p = 0; p < 4; p++) {
      const a = parts[p * 2][i], b = parts[p * 2 + 1][i], g = this.gain[p] * this.make;
      dryL += a; dryR += b; l += a * g; r += b * g;
      this.sum[p] += a * a + b * b;
    }
    this.count++;
    this.left = l; this.right = r; this.dryL = dryL; this.dryR = dryR;
  }
  rest(): void { this.left = this.right = this.dryL = this.dryR = 0; this.level.fill(0); }
}
