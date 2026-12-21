// Run against the delivered stereo PCM, independently of the sequencer.
import { readFileSync, writeFileSync } from 'node:fs';
const dir = process.argv[2] ?? '.build/r5-sound/renders';
function read(name: string) {
  const b = readFileSync(dir + '/' + name + '.wav');
  return new Int16Array(b.buffer, b.byteOffset + 44, (b.length - 44) / 2);
}
const mean = (x: number[]) => x.reduce((a, b) => a + b, 0) / x.length;
const median = (x: number[]) => x.sort((a, b) => a - b)[x.length >> 1];
const fmt = (x: number) => +x.toFixed(4);
function envelope(x: Int16Array, frames: number) {
  const out: number[] = [];
  for (let i = 0; i + 2 * frames <= x.length; i += frames * 2) {
    let sum = 0;
    for (let j = i; j < i + 2 * frames; j++) sum += x[j] ** 2;
    out.push(Math.sqrt(sum / (2 * frames)) / 32768);
  }
  return out;
}
function period(x: number[], lo: number, hi: number) {
  const m = mean(x);
  let best = -1, lag = 0;
  for (let k = lo; k <= hi; k++) {
    let a = 0, b = 0, c = 0;
    for (let j = k; j < x.length; j++) {
      const u = x[j] - m, v = x[j - k] - m;
      a += u * u; b += v * v; c += u * v;
    }
    const corr = c / Math.sqrt(a * b);
    if (corr > best) { best = corr; lag = k; }
  }
  return { lag, correlation: fmt(best) };
}
const breath = period(envelope(read('recovery-pad'), 4800), 60, 140);
const kit = envelope(read('study-pulse'), 48);
const edges: number[] = [];
for (let i = 100; i < kit.length - 8; i++) {
  const before = mean(kit.slice(i - 20, i)), after = mean(kit.slice(i, i + 8));
  if (after > 0.004 && after > 2 * before && i - (edges.at(-1) ?? 0) > 200) edges.push(i);
}
const intervals = edges.slice(1).map((x, i) => x - edges[i]);
const long = median(intervals.filter(x => x > 380));
const short = median(intervals.filter(x => x < 380));
const stereo: number[][] = JSON.parse(readFileSync(dir + '/odyssey-pad.json', 'utf8')).stereo;
const pan = period(stereo.map(s => s[2] - s[1]), 14, 26);
const result = {
  recovery: { seconds: breath.lag / 10, correlation: breath.correlation },
  study: { edges, long, short, bpm: fmt(60000 / (long + short)), delayMs: (long - short) / 2, swing: fmt(long / (long + short) - 0.5) },
  odyssey: { seconds: pan.lag, correlation: pan.correlation, lagSamples: [Math.min(...stereo.map(v => v[3])), Math.max(...stereo.map(v => v[3]))], stereo },
};
console.log(JSON.stringify({ ...result, odyssey: { ...result.odyssey, stereo: undefined } }));
writeFileSync(dir + '/envelopes.json', JSON.stringify(result, null, 2));
