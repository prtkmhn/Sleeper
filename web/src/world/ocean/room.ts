import type { Animal, Around } from './life';
import type { V3 } from '../math';
import { clamp, ease } from '../ride/sky';
import { CLOUDS, UP } from './layers';

// Everybody has room. Nobody is pushed apart: each one looks a second or two ahead, sees who will come too near, and turns, climbs or
// slows for it with its own strokes. Before that, the places they are heading for already keep apart, so most of it never has to happen.

/** Seconds an animal looks ahead; the great ones, who turn slowly, a little longer. */
const AHEAD = 2.4;
/** How fast the last resort may move a body, metres a second. Nobody sees it. */
export const NUDGE = .34;

// A horizontal envelope for a body in the water. Project onto its forward
// and lateral axes. The broad dimension of a ray is across the wings.
export function extent(a: Animal, dx: number, dz: number): number {
  if (a.kind.glass) return a.kind.id === 'siphonophore' ? .29 : .48;
  const along = Math.sin(a.way) * dx - Math.cos(a.way) * dz;
  if (a.kind.gait === 'flight') return .48 + .36 * (1 - along * along);
  const broad = a.kind.gait === 'wing';
  return .30 + .20 * (broad ? 1 - along * along : along * along);
}
const flock = (a: Animal) => a.kind.many >= 6;
/** Who gives way: the small one to the great one, a passer-by to a companion, and everybody to the one you hold. */
function yieldOf(a: Animal, b: Animal): number {
  if (a.hand) return .12;
  if (b.hand) return 1;
  const rank = (q: Animal) => q.u.S * (q.sound || q.guest ? .45 : 1) * (q.nth ? .6 : 1);
  return clamp(rank(b) / (rank(a) + rank(b)) * 1.35, .1, 1);
}

/** What it does about whoever comes too near, metres a second east, up and south on top of where it wants to go. */
export function foresee(a: Animal, all: readonly Animal[], out: V3): number {
  out[0] = out[1] = out[2] = 0; let alarm = 0;
  for (const b of all) {
    if (b === a || b.kind.way === 'stand') continue;
    const x = a.p[0] - b.p[0], y = a.p[1] - b.p[1], z = a.p[2] - b.p[2], S = a.u.S + b.u.S, reach = 2.6 + 1.25 * S, ahead = AHEAD + .25 * Math.max(0, S - 2.5);
    if (x * x + y * y + z * z > reach * reach) continue;
    // Where the two are closest, if both swim on as they do now.
    const u = a.v[0] - b.v[0], v = a.v[1] - b.v[1], w = a.v[2] - b.v[2], t = clamp(-(x * u + y * v + z * w) / Math.max(.02, u * u + v * v + w * w), 0, ahead);
    let sx = x + u * t, sy = y + v * t, sz = z + w * t, d = Math.hypot(sx, sy, sz);
    if (d < .06) { sx += a.id > b.id ? .05 : -.05; sy += a.id > b.id ? .07 : -.07; d = Math.hypot(sx, sy, sz); }
    const flat = Math.hypot(sx, sz) || 1, ex = sx / flat, ez = sz / flat;
    // Two great ones, who turn slowly, ask for much more water between them.
    // A school opens wide for somebody large, and closes again behind it.
    const shy = a.sound === b.sound && a.kind === b.kind && flock(a) ? .19 : flock(a) && b.u.S > 2 * a.u.S ? .61 : .22;
    const need = (a.u.S * extent(a, ex, ez) + b.u.S * extent(b, ex, ez)) * (a.mate === b.id ? 1.08 : 1.28) + shy + .55 * Math.max(0, S - 3.5);
    if (d >= need) continue;
    const near = 1 - d / need, k = (1.1 + 2.4 * near) * near * (1 - .6 * t / ahead) * 2.6 * (1 + .25 * Math.max(0, S - 3.5)) * yieldOf(a, b);
    out[0] += sx / d * k; out[1] += sy / d * k * 1.25; out[2] += sz / d * k; alarm = Math.max(alarm, near * (1 - .5 * t / ahead));
  }
  const l = Math.hypot(out[0], out[1], out[2]); if (l > 3) { out[0] *= 3 / l; out[1] *= 3 / l; out[2] *= 3 / l; }
  return alarm;
}

/** The places they are heading for part, long before the bodies would meet. `yields` grows while two of them ask for the same water, and is given back slowly. */
export function share(all: readonly Animal[], dt: number, still = 1): void {
  for (const a of all) for (let i = 0; i < 3; i++) a.yields[i] *= Math.exp(-dt * .34);
  for (let i = 0; i < all.length; i++) {
    const a = all[i]; if (a.leaving || a.kind.way === 'stand') continue;
    for (let j = 0; j < i; j++) {
      const b = all[j]; if (b.leaving || b.kind.way === 'stand' || a.mate === b.id) continue;
      let x = a.goal[0] - b.goal[0], y = a.goal[1] - b.goal[1], z = a.goal[2] - b.goal[2]; const S = a.u.S + b.u.S, own = a.kind === b.kind && a.sound === b.sound && flock(a), need = own ? .74 * S : .62 * S + .22, d = Math.hypot(x, y * 1.2, z);
      if (d >= need) continue;
      if (d < .02) { x = .03 * (i % 2 ? 1 : -1); y = .04; }
      // Whoever is above goes above: that parts them soonest, and neither has to leave its side.
      const k = (need - d) / Math.max(.12, d) * Math.min(1, dt * 1.7 * still), m = yieldOf(a, b) / (yieldOf(a, b) + yieldOf(b, a));
      a.yields[0] += x * k * m * .6; a.yields[1] += y * k * m * 1.7; a.yields[2] += z * k * m;
      b.yields[0] -= x * k * (1 - m) * .6; b.yields[1] -= y * k * (1 - m) * 1.7; b.yields[2] -= z * k * (1 - m);
    }
  }
  for (const a of all) { const l = Math.hypot(...a.yields), most = 1.1 + .5 * a.u.S; if (l > most) for (let i = 0; i < 3; i++) a.yields[i] *= most / l; }
}

/** Over you and in front of your face the water stays clear: an animal that would drift in there swims out or up in time. In your own axes: right, up, behind. */
export function shoulder(a: Animal, x: number, y: number, z: number, u: number, v: number, w: number, side: number, out: V3, span = 0): void {
  out[0] = out[1] = out[2] = 0; const S = a.u.S, t = .9, X = x + u * t, Y = y + v * t, Z = z + w * t;
  if (span) {
    // Broad wings beat to both sides of you there: whoever comes near them goes over them, or under them when it is already below.
    const low = Y < -.45, k = ease(clamp((span + .35 * S + .3 - Math.abs(X)) / .6)) * ease(clamp((1.1 + .35 * S - Math.abs(Z)) / .7)) * ease(clamp((.62 * span + .2 * S - Math.abs(Y)) / .5));
    out[0] += k * .5 * Math.sign(X); out[1] += k * (low ? -1.5 : 1.5);
  }
  const wide = 1.02 + .20 * S, high = 2.15 + .20 * S + .35 * clamp(Z), inside = ease(clamp((wide + .45 - Math.abs(X)) / .8)) * ease(clamp((Z + 3.6 + .3 * S) / 1.1)) * ease(clamp((5.6 - Z) / 1.2)) * ease(clamp((high + .5 - Math.abs(Y - .3)) / .8));
  if (inside <= 0) return;
  const over = clamp((Y - .7) / .9); out[0] += inside * (1.5 + .6 * over) * (Math.sign(X) === side || Math.abs(X) > .5 ? Math.sign(X) || side : side) * (1 - .35 * over); out[1] += inside * (.35 + 1.3 * over); out[2] -= inside * (.4 + .9 * clamp(Z - .4));
}

/** The very last resort: two bodies that touch in spite of everything ease apart, never faster than a slow drift. Says how far it had to go, in metres. */
export function makeRoom(all: readonly Animal[], o: Around, dt: number): number {
  const top = o.sky ? CLOUDS + 16 : UP - .28, most = NUDGE * dt; let moved = 0;
  for (let i = 0; i < all.length; i++) for (let j = 0; j < i; j++) {
    const a = all[i], b = all[j], p = a.p, q = b.p; if (a.kind.way === 'stand' || b.kind.way === 'stand') continue;
    const x = p[0] - q[0], y = p[1] - q[1], z = p[2] - q[2], r = a.u.S + b.u.S, d2 = x * x + y * y + z * z; if (d2 >= r * r * .72) continue;
    const d = Math.max(.001, Math.sqrt(d2)), flat = Math.hypot(x, z) || 1, gap = .96 * (a.u.S * extent(a, x / flat, z / flat) + b.u.S * extent(b, x / flat, z / flat));
    if (d >= gap) continue;
    const k = Math.min(most, (gap - d) * Math.min(1, dt * 5)) / d, m = a.age < .1 && b.age > a.age ? 1 : b.age < .1 && a.age > b.age ? 0 : yieldOf(a, b) / (yieldOf(a, b) + yieldOf(b, a)); moved = Math.max(moved, k * d);
    p[0] += x * k * m; p[1] = Math.min(top, p[1] + y * k * m); p[2] += z * k * m; q[0] -= x * k * (1 - m); q[1] = Math.min(top, q[1] - y * k * (1 - m)); q[2] -= z * k * (1 - m);
  }
  return moved;
}
