// Room for one another. Every swimming body is a rounded rod, nose to tail. Two that are about to meet see it
// coming and each slips to the side it will miss on: the small one most of the way, the big one hardly at all.
// It only ever adds a smooth sideways speed, so nobody jumps, and their own route brings them back afterwards.
import { type V3, clamp } from '../math';

const MOST = 128, AHEAD = .9;
export interface Build { half: number; girth: number }
/** Half length and thickness of a body one unit long. */
export const buildOf = (swim: string): Build => swim === 'wing' ? { half: .22, girth: .2 }
  : swim === 'drift' ? { half: .12, girth: .22 } : swim === 'paddle' ? { half: .28, girth: .19 } : { half: .4, girth: .115 };

/** The gap between two rods, and the way from the second to the first in `out`. */
export function between(p: ArrayLike<number>, a: ArrayLike<number>, ha: number, q: ArrayLike<number>, b: ArrayLike<number>, hb: number, i: number, j: number, out: number[]): number {
  const x = p[i] - q[j], y = p[i + 1] - q[j + 1], z = p[i + 2] - q[j + 2];
  const ab = a[i] * b[j] + a[i + 1] * b[j + 1] + a[i + 2] * b[j + 2];
  const ad = a[i] * x + a[i + 1] * y + a[i + 2] * z, bd = b[j] * x + b[j + 1] * y + b[j + 2] * z;
  const s0 = clamp((ab * bd - ad) / Math.max(.02, 1 - ab * ab), -ha, ha);
  const t = clamp(ab * s0 + bd, -hb, hb), s = clamp(ab * t - ad, -ha, ha);
  out[0] = x + a[i] * s - b[j] * t; out[1] = y + a[i + 1] * s - b[j + 1] * t; out[2] = z + a[i + 2] * s - b[j + 2] * t;
  return Math.hypot(out[0], out[1], out[2]);
}

export class Shy {
  count = 0;
  private key = new Int32Array(MOST).fill(-1);
  private p = new Float32Array(MOST * 3);
  private then = new Float32Array(MOST * 3);
  private dir = new Float32Array(MOST * 3);
  /** How each body is moving, and the sideways speed it is giving way with. */
  private going = new Float32Array(MOST * 3);
  readonly slip = new Float32Array(MOST * 3);
  private want = new Float32Array(MOST * 3);
  private half = new Float32Array(MOST);
  private girth = new Float32Array(MOST);
  private weight = new Float32Array(MOST);
  private own = new Float32Array(MOST);
  private hunts = new Uint8Array(MOST);
  /** 0 calm .. 1 startled, for how hard it swims. */
  readonly fear = new Float32Array(MOST);
  private gap = [0, 0, 0];

  begin(): void { this.count = 0; }

  /** Adds a body. `firm` ones, such as the animal in your hand, hold their course. Returns its number, or -1 when full. */
  add(key: number, pos: V3, dir: V3, own: number, build: Build, firm: boolean, hunts: boolean, dt: number): number {
    const i = this.count;
    if (i >= MOST) return -1;
    const k = i * 3, known = this.key[i] === key;
    let far = 0;
    for (let a = 0; a < 3; a++) far = Math.max(far, Math.abs(pos[a] - this.then[k + a]));
    for (let a = 0; a < 3; a++) {
      if (!known || far > 4) this.going[k + a] = 0;
      else this.going[k + a] += ((pos[a] - this.then[k + a]) / Math.max(dt, 1e-3) - this.going[k + a]) * (1 - Math.exp(-dt * 6));
      if (!known) this.slip[k + a] = 0;
      this.p[k + a] = this.then[k + a] = pos[a];
      this.dir[k + a] = dir[a];
      this.want[k + a] = 0;
    }
    if (!known) this.fear[i] = 0;
    this.key[i] = key; this.own[i] = own;
    this.half[i] = build.half * own; this.girth[i] = build.girth * own;
    this.weight[i] = own * own * (firm ? 40 : 1); this.hunts[i] = hunts ? 1 : 0;
    this.count++;
    return i;
  }

  /** `kin` says who belongs together, `close` who may touch. */
  solve(dt: number, kin: (a: number, b: number) => boolean, close: (a: number, b: number) => boolean): void {
    const { p, going, want, dir, gap, own } = this, n = this.count;
    for (let i = 0; i < n; i++) this.fear[i] *= Math.exp(-dt * 1.3);
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const a = i * 3, b = j * 3, reach = this.half[i] + this.half[j] + this.girth[i] + this.girth[j];
      const x = p[a] - p[b], y = p[a + 1] - p[b + 1], z = p[a + 2] - p[b + 2], far = Math.hypot(x, y, z);
      if (far > reach + 14 || close(this.key[i], this.key[j])) continue;
      const u = going[a] - going[b], v = going[a + 1] - going[b + 1], w = going[a + 2] - going[b + 2];
      const soon = clamp(-(x * u + y * v + z * w) / Math.max(.05, u * u + v * v + w * w), 0, AHEAD);
      const touch = this.girth[i] + this.girth[j], big = Math.max(own[i], own[j]), small = Math.min(own[i], own[j]);
      const chased = small < big * .6 && this.hunts[own[i] > own[j] ? i : j];
      const room = (kin(this.key[i], this.key[j]) ? .5 : 1.1 + touch * .35) * (chased ? 1.9 : 1);
      const now = between(p, dir, this.half[i], p, dir, this.half[j], a, b, gap) - touch;
      let press = clamp(1 - now / room, 0, 1.7), nx = gap[0], ny = gap[1], nz = gap[2];
      if (soon > 0) {
        for (let c = 0; c < 3; c++) { p[a + c] += going[a + c] * soon; p[b + c] += going[b + c] * soon; }
        const later = clamp(1 - (between(p, dir, this.half[i], p, dir, this.half[j], a, b, gap) - touch) / room, 0, 1.7) * (1 - .4 * soon / AHEAD);
        for (let c = 0; c < 3; c++) { p[a + c] -= going[a + c] * soon; p[b + c] -= going[b + c] * soon; }
        if (later > press) { press = later; nx = gap[0]; ny = gap[1]; nz = gap[2]; }
      }
      if (press <= 0) continue;
      // Meeting exactly nose to nose there is no nearer side: one goes over, the other under.
      const long = Math.hypot(nx, ny, nz), shy = Math.max(0, 1 - long / (touch + .3)) * .6 * (touch + .3);
      ny += y >= 0 ? shy : -shy;
      const size = Math.hypot(nx, ny, nz) || 1, speed = press * press * (chased ? 5.5 : 4.2);
      const share = this.weight[j] / (this.weight[i] + this.weight[j]);
      nx *= speed / size; ny *= speed / size; nz *= speed / size;
      want[a] += nx * share * 1.5; want[a + 1] += ny * share * 1.5; want[a + 2] += nz * share * 1.5;
      want[b] -= nx * (1 - share) * 1.5; want[b + 1] -= ny * (1 - share) * 1.5; want[b + 2] -= nz * (1 - share) * 1.5;
      if (own[i] !== own[j]) {
        const k = own[i] < own[j] ? i : j;
        this.fear[k] = Math.max(this.fear[k], Math.min(1, press * (chased ? 1.1 : .8) * clamp(1.4 - small / big)));
      }
    }
    for (let i = 0; i < n; i++) {
      // The small are quick, the big are slow to move aside.
      const k = i * 3, most = clamp(7.2 - own[i] * .5, 1.6, 6.4), ease = 1 - Math.exp(-dt * clamp(8 - own[i] * .4, 3, 7));
      const speed = Math.hypot(want[k], want[k + 1], want[k + 2]), cap = speed > most ? most / speed : 1;
      for (let c = 0; c < 3; c++) this.slip[k + c] += (want[k + c] * cap - this.slip[k + c]) * ease;
    }
  }

  /** Where a small fish of a shoal at x, y, z is pushed by the bodies near it: the shoal parts around them and closes again. */
  part(x: number, y: number, z: number, out: number[]): void {
    out[0] = out[1] = out[2] = 0;
    for (let i = 0, k = 0; i < this.count; i++, k += 3) {
      const dx = x - this.p[k] - this.going[k] * .25, dy = y - this.p[k + 1] - this.going[k + 1] * .25, dz = z - this.p[k + 2] - this.going[k + 2] * .25;
      const room = this.girth[i] + (this.hunts[i] ? 3.4 : 2) * clamp(this.own[i] / 4, .35, 1);
      const s = clamp(dx * this.dir[k] + dy * this.dir[k + 1] + dz * this.dir[k + 2], -this.half[i], this.half[i]);
      const ax = dx - this.dir[k] * s, ay = dy - this.dir[k + 1] * s, az = dz - this.dir[k + 2] * s, d = Math.hypot(ax, ay, az);
      if (d >= room || d < 1e-3) continue;
      const push = (1 - d / room) * 62 / d;
      out[0] += ax * push; out[1] += ay * push; out[2] += az * push;
    }
  }
}
