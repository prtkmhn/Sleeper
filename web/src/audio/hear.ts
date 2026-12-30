// Listens through a whole recording once, before it is played: how loud it is, where it begins and ends, and which notes
// sound in it, two seconds at a time. With that any piece of music joins the sea like the songs that came with it: the
// animals share it, what they add fits it, and it goes on without end.
import type { BedPiece } from './beds';

/** Every recording is levelled to this, in LUFS (dsp/bed.ts). */
const LOUD = -20;
/** Seconds. Shorter than this it could not be joined to itself; longer than that a phone could not hold it. */
export const SHORTEST = 24, LONGEST = 12 * 60;

const filter = (x: Float32Array, [b0, b1, b2, a1, a2]: number[]) => {
  const y = new Float32Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) { const v = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x[i]; y2 = y1; y[i] = y1 = v; }
  return y;
};
/** As the ear weighs it (ITU-R BS.1770). */
function weighted(x: Float32Array, sr: number): Float32Array {
  const A = 10 ** (4 / 40), w = 2 * Math.PI * 1681.97 / sr, c = Math.cos(w), al = Math.sin(w) / 2 / .7072, r = 2 * Math.sqrt(A) * al, a0 = A + 1 - (A - 1) * c + r;
  const shelf = [A * (A + 1 + (A - 1) * c + r) / a0, -2 * A * (A - 1 + (A + 1) * c) / a0, A * (A + 1 + (A - 1) * c - r) / a0, 2 * (A - 1 - (A + 1) * c) / a0, (A + 1 - (A - 1) * c - r) / a0];
  const v = 2 * Math.PI * 38.13 / sr, k = Math.cos(v), be = Math.sin(v) / 2 / .5003, d = 1 + be;
  return filter(filter(x, shelf), [(1 + k) / 2 / d, -(1 + k) / d, (1 + k) / 2 / d, -2 * k / d, (1 - be) / d]);
}
/** Power of all sides together, ten times a second. */
function powers(sides: readonly Float32Array[], sr: number): number[] {
  const hop = Math.round(sr / 10), out: number[] = [];
  for (let at = 0; at + hop <= sides[0].length; at += hop) { let s = 0; for (const x of sides) for (let i = at; i < at + hop; i++) s += x[i] * x[i]; out.push(s / hop); }
  return out;
}
const mean = (v: number[]) => v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0, db = (p: number) => 10 * Math.log10(p + 1e-12);

/** The notes of each two seconds, 0 = C, the strongest first. */
function notesOf(sides: readonly Float32Array[], sr: number): number[][] {
  const by = Math.max(1, Math.floor(sr / 11025)), n = Math.floor(sides[0].length / by), low = new Float32Array(n), slow = sr / by;
  for (let i = 0; i < n; i++) { let s = 0; for (const x of sides) for (let k = 0; k < by; k++) s += x[i * by + k]; low[i] = s; }
  const size = Math.min(n, Math.round(slow * .9)), out: number[][] = [];
  for (let t = 0; t < sides[0].length / sr; t += 2) {
    const from = Math.max(0, Math.min(n - size, Math.round((t + .55) * slow))), v = Array<number>(12).fill(0);
    for (let m = 40; m < 88; m++) {
      const c = 2 * Math.cos(2 * Math.PI * 440 * 2 ** ((m - 69) / 12) / slow); let a = 0, b = 0;
      for (let i = 0; i < size; i++) { const z = low[from + i] * (.5 - .5 * Math.cos(2 * Math.PI * i / size)) + c * a - b; b = a; a = z; }
      v[m % 12] += Math.sqrt(Math.max(0, a * a + b * b - c * a * b));
    }
    const top = Math.max(...v);
    out.push(top < 1e-6 * size ? out.at(-1) ?? [] : v.map((x, k) => [x, k]).filter(([x]) => x > top * .38).sort((a, b) => b[0] - a[0]).slice(0, 5).map(([, k]) => k));
  }
  return out;
}

/** What the player has to know about it. Throws in plain words when it cannot be a song here. */
export function hear(sides: readonly Float32Array[], sr: number): Omit<BedPiece, 'file'> {
  const seconds = sides[0].length / sr;
  if (seconds < SHORTEST) throw new Error('This one is too short. Pick a song of at least half a minute.');
  const plain = powers(sides, sr), heard = powers(sides.map((x) => weighted(x, sr)), sr);
  const loud = heard.filter((p) => db(p) > -70), gate = mean(loud) / 10, level = -.691 + db(mean(loud.filter((p) => p > gate)));
  if (!loud.length || level < -55) throw new Error('There is hardly any sound in this one.');
  // The silence before the first note and after the last one is not part of the music.
  const sounds = (p: number) => db(p) > level - 32, first = plain.findIndex(sounds), last = plain.map(sounds).lastIndexOf(true);
  let start = Math.max(0, first / 10 - .1), end = Math.min(seconds - .05, last / 10 + .4);
  if (end - start < SHORTEST - 2) { start = 0; end = seconds - .05; }
  let peak = 0; for (const x of sides) for (let i = 0; i < x.length; i++) { const v = Math.abs(x[i]); if (v > peak) peak = v; }
  const gain = Math.min(10 ** ((LOUD - level) / 20), 6, .98 / Math.max(peak, .01));
  return { start: +start.toFixed(2), end: +end.toFixed(2), gain: +gain.toFixed(3), rate: sr, beat: null, notes: notesOf(sides, sr) };
}
