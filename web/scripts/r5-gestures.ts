// A/B gesture proof. Both sides start in the same score and bank, at the same
// transport position. Write just the response window, including one second of pre-roll.
import { mkdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { LullEngine } from '../src/dsp/engine';
import { modeById } from '../src/core/modes';
import { computeSoundParams } from '../src/core/context';
import type { ConductCmd } from '../src/core/stage';
import type { Part } from '../src/core/types';
import { applyMessage } from '../src/audio/messages';
import { loadNodeBank } from './node-bank';
import { spectrum } from './r5-spectrum';

const dir = process.argv[2] ?? '.build/r5-sound/gestures';
mkdirSync(dir, { recursive: true });
const sr = 48000, bank = loadNodeBank('public/samples');
function setup(id: string) {
  const m = modeById(id), e = new LullEngine(sr, 14);
  e.setBank(bank);
  e.setMode(m, computeSoundParams(m, { hour: 12 }));
  e.play();
  return e;
}
type Case = [string, string, Part, ConductCmd, ConductCmd?];
const cases: Case[] = [
  ['solo', 'hibernation', 'pad', { kind: 'solo', part: 'bells' }, { kind: 'solo', part: null }],
  ['swell', 'hibernation', 'pad', { kind: 'swell', part: 'pad', amount: 1 }, { kind: 'swell', part: 'pad', amount: -1 }],
  ['hush', 'hibernation', 'pad', { kind: 'hush' }, { kind: 'swell', part: 'pad', amount: 0 }],
  ['tempo', 'study', 'pulse', { kind: 'tempo', scale: 1.25 }],
  ['cue', 'study', 'bells', { kind: 'cue', part: 'bells' }],
  ['accent-low', 'study', 'bells', { kind: 'accent', x: -0.85, y: -0.8 }],
  ['accent-high', 'study', 'bells', { kind: 'accent', x: 0.85, y: 0.8 }],
  ['synth-lead', 'hibernation', 'pad', { kind: 'cue', part: 'pad' }],
];
const fmt = (v: number) => +v.toFixed(5);
const db = (v: number) => fmt(10 * Math.log10(Math.max(1e-15, v)));
function run([name, id, part, cmd, release]: Case) {
  const a = setup(id), b = setup(id);
  const n = sr * 4;
  const channels = Array.from({ length: 4 }, () => new Float32Array(n));
  const [l, r, u, v] = channels;
  const seat = a.band!.seats.find(s => s.part === part)!;
  const ref = b.band!.seats.find(s => s.part === part)!;
  const bins = [];
  const step = sr / 100;
  for (let i = 0; i < n; i += step) {
    if (i === sr) applyMessage(a, { type: 'conduct', cmd });
    if (release && i === sr * 3.25) applyMessage(a, { type: 'conduct', cmd: release });
    seat.energy = ref.energy = 0;
    a.process(l.subarray(i, i + step), r.subarray(i, i + step), step);
    b.process(u.subarray(i, i + step), v.subarray(i, i + step), step);
    bins.push([i / sr, db(seat.energy / step), db(ref.energy / step)]);
  }
  const pcm = new Float32Array(n * 2);
  let diff = -1, peak = 0, sum = 0, dl = 0, dr = 0;
  for (let i = 0; i < n; i++) {
    pcm[i * 2] = l[i]; pcm[i * 2 + 1] = r[i];
    const left = l[i] - u[i], right = r[i] - v[i];
    if (diff < 0 && Math.max(Math.abs(left), Math.abs(right)) > 1e-4) diff = i;
    dl += left * left; dr += right * right;
    peak = Math.max(peak, Math.abs(l[i]), Math.abs(r[i]));
    sum += l[i] ** 2 + r[i] ** 2;
  }
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'f32le', '-ar', String(sr), '-ac', '2', '-i', '-', '-c:a', 'pcm_s16le', dir + '/' + name + '.wav'], { input: pcm });
  let mass = 0, moment = 0, events = 0;
  const flux: number[] = [];
  let prev = new Float64Array(1024);
  for (let i = 0; i + 2048 < n; i += 512) {
    const p = spectrum(l, i), q = spectrum(r, i);
    let f = 0;
    for (let j = 1; j < p.length; j++) {
      const e = p[j] + q[j];
      mass += e; moment += e * j * sr / 2048;
      f += Math.max(0, Math.sqrt(e) - prev[j]);
      prev[j] = Math.sqrt(e);
    }
    flux.push(f);
  }
  const floor = flux.reduce((x, y) => x + y) * 2 / flux.length;
  for (let i = 8; i < flux.length - 8; i++) if (flux[i] > floor && flux[i] === Math.max(...flux.slice(i - 8, i + 9))) events++;
  const stats = {
    name, cmd, release, part, firstDifferenceMs: diff < 0 ? null : fmt(1000 * (diff / sr - 1)), rms: db(sum / (2 * n)),
    peak: db(peak ** 2), centroid: fmt(moment / mass), onsetsPerSecond: events / 4, differencePanDb: db(dr / dl)
  };
  console.log(JSON.stringify(stats));
  writeFileSync(dir + '/' + name + '.json', JSON.stringify({ stats, bins }, null, 2));
}
cases.forEach(run);
