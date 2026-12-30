// What scripts/voice.py does with the ready lines, for the ones the phone makes itself: off with the silence, softer on top, as loud as the others.
const LOUD = -20, PEAK = 10 ** (-3 / 20);

type Bi = [number, number, number, number, number];
function run(x: Float32Array, [b0, b1, b2, a1, a2]: Bi): Float32Array {
  const y = new Float32Array(x.length); let p = 0, q = 0;
  for (let i = 0; i < x.length; i++) { const v = b0 * x[i] + p; p = b1 * x[i] - a1 * v + q; q = b2 * x[i] - a2 * v; y[i] = v; }
  return y;
}
const highpass = (f: number, rate: number): Bi => { const k = Math.tan(Math.PI * f / rate), n = 1 / (1 + k * Math.SQRT2 + k * k); return [n, -2 * n, n, 2 * (k * k - 1) * n, (1 - k * Math.SQRT2 + k * k) * n]; };
/** The two filters of ITU-R BS.1770: how loud an ear finds it, not how high it swings. */
function weigh(x: Float32Array, rate: number): Float32Array {
  let k = Math.tan(Math.PI * 1681.974450955533 / rate), q = .7071752369554196; const vh = 10 ** (3.999843853973347 / 20), vb = vh ** .4996667741545416; let a = 1 + k / q + k * k;
  const y = run(x, [(vh + vb * k / q + k * k) / a, 2 * (k * k - vh) / a, (vh - vb * k / q + k * k) / a, 2 * (k * k - 1) / a, (1 - k / q + k * k) / a]);
  k = Math.tan(Math.PI * 38.13547087602444 / rate); q = .5003270373238773; a = 1 + k / q + k * k;
  return run(y, [1, -2, 1, 2 * (k * k - 1) / a, (1 - k / q + k * k) / a]);
}
export function loudness(x: Float32Array, rate: number): number {
  const y = weigh(x, rate), n = Math.min(y.length, Math.floor(rate * .4)), hop = Math.floor(rate * .1), p: number[] = [], db = (v: number) => -.691 + 10 * Math.log10(v + 1e-12), mean = (l: number[]) => l.reduce((a, b) => a + b, 0) / Math.max(1, l.length);
  for (let i = 0; i + n <= y.length; i += hop) { let s = 0; for (let j = i; j < i + n; j++) s += y[j] * y[j]; p.push(s / n); }
  const heard = p.filter((v) => db(v) > -70); if (!heard.length) return -Infinity; const gate = db(mean(heard)) - 10;
  return db(mean(heard.filter((v) => db(v) > gate)));
}
/** Silence at both ends goes, a soft last sound stays. */
export function trim(x: Float32Array, rate: number): Float32Array {
  const n = Math.floor(rate / 100), e: number[] = []; for (let i = 0; i + n <= x.length; i += n) { let s = 0; for (let j = i; j < i + n; j++) s += x[j] * x[j]; e.push(10 * Math.log10(s / n + 1e-14)); }
  const top = [...e].sort((a, b) => a - b)[Math.floor(e.length * .95)] ?? -140, on = e.map((v, i) => v > top - 42 && v > -70 ? i : -1).filter((i) => i >= 0); if (!on.length) return new Float32Array(0);
  const y = x.slice(Math.max(0, on[0] * n - Math.floor(rate * .05)), Math.min(x.length, (on[on.length - 1] + 1) * n + Math.floor(rate * .14)));
  const a = Math.floor(rate * .012), z = Math.floor(rate * .09); for (let i = 0; i < a && i < y.length; i++) y[i] *= i / a; for (let i = 0; i < z && i < y.length; i++) y[y.length - 1 - i] *= Math.sin(Math.PI / 2 * i / z) ** 2;
  return y;
}
/** Ready to be heard: trimmed, soft, level. Empty when there is nothing in it. */
export function finish(x: Float32Array, rate: number): Float32Array {
  let y = trim(x, rate); if (!y.length) return y; y = run(y, highpass(70, rate));
  // 3.5 dB less above about 6 kHz.
  const c = 1 - Math.exp(-2 * Math.PI * 6000 / rate), less = 10 ** (-3.5 / 20); let low = 0; for (let i = 0; i < y.length; i++) { low += (y[i] - low) * c; y[i] = low + (y[i] - low) * less; }
  const by = 10 ** ((LOUD - loudness(y, rate)) / 20), k = PEAK * .7; if (!Number.isFinite(by)) return new Float32Array(0);
  for (let i = 0; i < y.length; i++) { const v = y[i] * by, m = Math.abs(v); y[i] = m > k ? Math.sign(v) * (k + (PEAK - k) * Math.tanh((m - k) / (PEAK - k))) : v; }
  return y;
}
/** As a wav: the browser unpacks it like every other line. */
export function wav(x: Float32Array, rate: number): ArrayBuffer {
  const out = new ArrayBuffer(44 + x.length * 2), v = new DataView(out), word = (at: number, s: string) => [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
  word(0, 'RIFF'); v.setUint32(4, 36 + x.length * 2, true); word(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); word(36, 'data'); v.setUint32(40, x.length * 2, true);
  for (let i = 0; i < x.length; i++) v.setInt16(44 + i * 2, Math.round(Math.max(-1, Math.min(1, x[i])) * 32767), true);
  return out;
}
