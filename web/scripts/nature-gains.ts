// How loud each recording in public/nature has to be played to stand where the generated sound of the same name stands, by the
// ear's weighting: node --import tsx scripts/nature-gains.ts [name ...]. Writes `gain` into src/core/field-sounds.json.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { computeSoundParams } from '../src/core/context';
import { mixFor, type NatureName } from '../src/core/mix';
import { modeById } from '../src/core/modes';
import { oceanMode } from '../src/core/worlds';
import { LullEngine } from '../src/dsp/engine';
import type { FieldSound } from '../src/dsp/field';
import { weighted } from './measure';

const path = 'src/core/field-sounds.json', all = JSON.parse(readFileSync(path, 'utf8')) as Record<string, { file: string; gain: number }>, sr = 48000, B = 256, saved = { ocean: .5, ambience: .25, mixes: {} };
function side(file: string): FieldSound {
  const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', 'public/nature/' + file, '-ac', '2', '-ar', '32000', '-f', 's16le', '-'], { maxBuffer: 2 ** 30 }), x = new Int16Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));
  return { rate: 32000, gain: 1, left: x.filter((_, i) => !(i & 1)), right: x.filter((_, i) => i & 1) };
}
/** Loudness in dB of only this sound, its slider all the way up, for `seconds` after it has come in, and its loudest moment. */
function loud(name: string, sound: FieldSound | null, seconds = 40) {
  const e = new LullEngine(sr, 9), mode = oceanMode(modeById('focus')), l = new Float32Array(B), r = new Float32Array(B), n = seconds * sr, out = [new Float32Array(n), new Float32Array(n)];
  e.setBends(true); e.setMode(mode, computeSoundParams(mode, { hour: 13 })); e.setAmbience(.25); e.setOcean({ amount: .5, depth: .5, animals: [], stage: 'focus' });
  e.setTrims(Object.fromEntries(['waves', 'rain', 'wind', 'birds', 'stream', 'thunder', 'fire', 'crickets', 'gulls', 'reef', 'whaleSong', 'whaleClicks', 'deepHum', 'softHush', 'vinyl'].map((k) => [k, k === name ? 1 : 0])), { ...mixFor('focus', saved), music: 0, sea: 1, weather: 1 });
  if (sound) e.setField(name as NatureName, sound); e.play(); e.stems = Array.from({ length: 8 }, () => new Float32Array(B));
  for (let i = 0; i < n + 6 * sr; i += B) { e.process(l, r, B); for (let c = 0; c < 2; c++) for (let k = 0; k < B; k++) { const at = i + k - 6 * sr; if (at >= 0 && at < n) out[c][at] = e.stems[4 + c][k]; } }
  let s = 0, peak = 0; for (const x of out) { for (const v of weighted(x, sr)) s += v * v; for (const v of x) peak = Math.max(peak, Math.abs(v)); }
  return { db: 10 * Math.log10(s / n + 1e-12), peak };
}
const names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(all), got: Record<string, number> = {};
for (const name of names) {
  const sound = side(all[name].file), made = loud(name, null), real = loud(name, sound); got[name] = +(10 ** ((made.db - real.db) / 20)).toPrecision(3);
  console.log(name.padEnd(12), 'generated', made.db.toFixed(1), 'recording', real.db.toFixed(1), 'gain', got[name], 'peak then', (real.peak * got[name]).toFixed(3), 'was', made.peak.toFixed(3));
}
const fresh = JSON.parse(readFileSync(path, 'utf8')); for (const n in got) fresh[n].gain = got[n]; writeFileSync(path, JSON.stringify(fresh, null, 1) + '\n');
