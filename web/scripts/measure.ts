// What can be measured about a song without hearing it: loudness, peaks, height, sudden starts, holes, clicks, and how it differs from another one.
// Used by scripts/world-songs.ts for all of them and by src/dsp/live-song.test.ts for a few.

/** One of the usual second-order filters, run over a whole signal. */
export function biquad(x: Float32Array, b: number[], a: number[]): Float32Array {
  const y = new Float32Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) { const v = b[0] * x[i] + b[1] * x1 + b[2] * x2 - a[0] * y1 - a[1] * y2; x2 = x1; x1 = x[i]; y2 = y1; y[i] = y1 = v; }
  return y;
}
/** High pass, Q .707. */
export function above(x: Float32Array, hz: number, sr: number, q = Math.SQRT1_2): Float32Array {
  const w = 2 * Math.PI * hz / sr, c = Math.cos(w), al = Math.sin(w) / 2 / q, a0 = 1 + al;
  return biquad(x, [(1 + c) / 2 / a0, -(1 + c) / a0, (1 + c) / 2 / a0], [-2 * c / a0, (1 - al) / a0]);
}
/** The shelf and the high pass of ITU-R BS.1770, for any sample rate. */
export function weighted(x: Float32Array, sr: number): Float32Array {
  const w = 2 * Math.PI * 1681.97 / sr, A = 10 ** (4 / 40), c = Math.cos(w), al = Math.sin(w) / 2 / .7072, r = 2 * Math.sqrt(A) * al, a0 = A + 1 - (A - 1) * c + r;
  return above(biquad(x, [A * (A + 1 + (A - 1) * c + r) / a0, -2 * A * (A - 1 + (A + 1) * c) / a0, A * (A + 1 + (A - 1) * c - r) / a0], [2 * (A - 1 - (A + 1) * c) / a0, (A + 1 - (A - 1) * c - r) / a0]), 38.1, sr, .5);
}
const db = (p: number) => 10 * Math.log10(p + 1e-12);
/** Power of both sides in steps of `hop` samples. */
const steps = (xs: Float32Array[], hop: number) => Array.from({ length: Math.floor(xs[0].length / hop) }, (_, k) => { let s = 0; for (const x of xs) for (let i = k * hop; i < (k + 1) * hop; i++) s += x[i] * x[i]; return s / hop; });
export interface Measured { lufs: number; peak: number; high: number; rise: number; hole: number; click: number; print: number[] }
export function measure(L: Float32Array, R: Float32Array, sr: number): Measured {
  const p = steps([weighted(L, sr), weighted(R, sr)], Math.round(sr / 10)), b = p.map((_, i) => (p[i] + (p[i + 1] ?? 0) + (p[i + 2] ?? 0) + (p[i + 3] ?? 0)) / 4), mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
  const gate = mean(b.filter((v) => db(v) > -69.3)) / 10, lufs = -.691 + db(mean(b.filter((v) => v > gate && db(v) > -69.3)));
  let peak = 0; for (const x of [L, R]) for (const v of x) peak = Math.max(peak, Math.abs(v));
  const all = mean(steps([L, R], 1024)), hi = (x: Float32Array) => above(above(x, 4000, sr, .541), 4000, sr, 1.307), high = db(mean(steps([hi(L), hi(R)], 1024))) - db(all);
  // The steepest start: how much louder the next 20 ms are than the 20 before, counted only where it is loud.
  const f = steps([L, R], Math.round(sr / 50)); let rise = 0;
  for (let i = 3; i < f.length; i++) if (f[i] > all) rise = Math.max(rise, db(f[i]) - db(Math.max(f[i - 1], all / 100)));
  // The longest time below -55 dB after the first second.
  let hole = 0, run = 0; for (let i = 50; i < f.length; i++) { run = db(f[i]) < -55 ? run + 1 : 0; hole = Math.max(hole, run / 50); }
  // A click is a corner: the second difference against what is usual around it.
  let click = 0;
  for (const x of [L, R]) { const near = new Float32Array(Math.ceil(x.length / 480)), top = new Float32Array(near.length); for (let i = 2; i < x.length; i++) { const d = Math.abs(x[i] - 2 * x[i - 1] + x[i - 2]), k = Math.floor(i / 480); near[k] += d / 480; top[k] = Math.max(top[k], d); } for (let k = 100; k < near.length - 1; k++) click = Math.max(click, top[k] / (.002 + 3 * Math.max(near[k - 1], near[k + 1]))); }
  // Its print: which of the twelve notes sound in each half second, C3 to C6, coarse but enough to tell two songs apart.
  const print: number[] = [], size = Math.round(sr / 2);
  for (let at = 0; at + size <= L.length; at += size) {
    const v = Array<number>(12).fill(0);
    for (let m = 48; m < 84; m++) { const w = 2 * Math.PI * 440 * 2 ** ((m - 69) / 12) / sr, c = 2 * Math.cos(w); let s1 = 0, s2 = 0; for (let i = at; i < at + size; i++) { const s = L[i] + R[i] + c * s1 - s2; s2 = s1; s1 = s; } v[m % 12] += Math.sqrt(Math.max(0, s1 * s1 + s2 * s2 - c * s1 * s2)); }
    const n = Math.hypot(...v) || 1; print.push(...v.map((q) => q / n));
  }
  return { lufs, peak, high, rise, hole, click, print };
}
/** 1: the same music at the same time. */
export function alike(a: number[], b: number[]): number { let s = 0, n = 0; for (let i = 24; i < Math.min(a.length, b.length); i++) { s += a[i] * b[i]; n += (a[i] ** 2 + b[i] ** 2) / 2; } return s / (n || 1); }
