// Offline render of each stage without external ambience, to WAV, with level stats.
// Usage: npx tsx scripts/render-worlds.ts <outDir> [seconds]
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { computeSoundParams } from '../src/core/context';
import { modeById } from '../src/core/modes';
import { STAGE_IDS } from '../src/core/stage';
import { LullEngine } from '../src/dsp/engine';
import { loadNodeBank } from './node-bank';

const outDir = process.argv[2] ?? 'renders';
const seconds = Number(process.argv[3] ?? 45);
const bank = loadNodeBank('public/samples');
const sr = 48000;
mkdirSync(outDir, { recursive: true });

function wav(L: Float32Array, R: Float32Array): Buffer {
  const n = L.length, buf = Buffer.alloc(44 + n * 4);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 4, 4); buf.write('WAVE', 8); buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22); buf.writeUInt32LE(sr, 24);
  buf.writeUInt32LE(sr * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) {
    buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, L[i])) * 32767), 44 + i * 4);
    buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, R[i])) * 32767), 46 + i * 4);
  }
  return buf;
}


import { spectrum } from './r5-spectrum';
import type { Part } from '../src/core/types';
const db = (v: number) => 10 * Math.log10(Math.max(1e-15, v));
const fmt = (v: number) => +v.toFixed(3);

function render(id: string, solo?: Part, len = seconds) {
  const name = solo ? id + '-' + solo : id;
  const mode = modeById(id), e = new LullEngine(sr, 11);
  e.setBank(bank);
  e.setMode(mode, computeSoundParams(mode, { hour: 14 }));
  const b = e.band!;
  if (solo) e.setTrims(Object.fromEntries(b.seats.map(s => [s.part, Number(s.part === solo)])));
  e.play();
  const total = len * sr, l = new Float32Array(total), r = new Float32Array(total);
  const entries: Record<string, number> = {}, hits: Record<string, number[]> = {};
  const env: Record<string, number[]> = {};
  for (const s of b.seats) { hits[s.part] = []; env[s.part] = []; }
  const before = performance.now();
  for (let i = 0; i < total; i += 128) {
    const n = Math.min(128, total - i);
    e.process(l.subarray(i, i + n), r.subarray(i, i + n), n);
    for (const s of b.seats) {
      const time = fmt(i / sr);
      if (s.energy / n > 1e-9 && !(s.part in entries)) entries[s.part] = time;
      if (s.last >= i) hits[s.part].push(fmt(s.last / sr));
      const k = Math.floor(i / (sr * 0.1)), a = env[s.part];
      a[k] = (a[k] ?? 0) + s.energy / (sr * 0.1);
      s.energy = 0;
    }
  }
  const speed = 1000 * len / (performance.now() - before);
  const path = join(outDir, name + '.wav');
  writeFileSync(path, wav(l, r));
  const ff = execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-i', path, '-af', 'aresample=192000', '-f', 'f32le', '-'], { maxBuffer: 1 << 28 });
  const up = new Float32Array(ff.buffer, ff.byteOffset, ff.byteLength / 4);
  let peak = 0, sum = 0, clicks = 0, jump = 0;
  for (let i = 0; i < up.length; i++) peak = Math.max(peak, Math.abs(up[i]));
  for (const x of [l, r]) for (let i = 0; i < total; i++) {
    sum += x[i] * x[i];
    const d = Math.abs(x[i] - (x[i - 1] ?? 0));
    jump = Math.max(jump, d);
    if (d > 0.18) clicks++;
  }
  const bands = [0, 0, 0], flux: number[] = [];
  let mass = 0, moment = 0;
  let prev = new Float64Array(1024);
  for (let i = 0; i + 2048 < total; i += 512) {
    const p = spectrum(l, i), q = spectrum(r, i);
    let f = 0;
    for (let j = 1; j < p.length; j++) {
      const hz = j * sr / 2048, energy = p[j] + q[j];
      mass += energy;
      moment += energy * hz;
      bands[hz < 250 ? 0 : hz < 2000 ? 1 : 2] += energy;
      const v = Math.sqrt(energy);
      f += Math.max(0, v - prev[j]);
      prev[j] = v;
    }
    flux.push(f);
  }
  const onsets: number[] = [];
  const smooth = flux.map((f, i) => (f * 2 + (flux[i - 1] ?? 0) + (flux[i + 1] ?? 0)) * 0.25);
  const floor = 2 * smooth.reduce((a, v) => a + v, 0) / smooth.length;
  for (let i = 8; i < flux.length - 8; i++) {
    const local = smooth.slice(i - 8, i + 9);
    if (smooth[i] > 1.65 * local.reduce((x, y) => x + y) / 17 && smooth[i] === Math.max(...local) && smooth[i] > floor)
      onsets.push(fmt(i * 512 / sr));
  }
  // Fit the pulse to observed attack intervals, resolving half/double ambiguity
  // with the chart's starting tempo. Sparse pads can span many beats.
  const attacks = [...new Set(b.stage.swing ? hits.pulse.filter((_, i) => !(i % 2)) : Object.values(hits).flat())].sort((a, b) => a - b);
  const periods: number[] = [];
  for (let i = 1; i < attacks.length; i++) {
    const d = attacks[i] - attacks[i - 1], beats = Math.round(d * b.score.bpm / 30) / 2;
    if (beats >= 0.5 && Math.abs(d * b.score.bpm / 60 - beats) < 0.14) periods.push(60 * beats / d);
  }
  const bpm = periods.length ? periods.sort((a, b) => a - b)[periods.length >> 1] : 0;
  const row = {
    name, bpm: fmt(bpm), rate: fmt(onsets.length / len), centroid: fmt(moment / mass), rms: fmt(db(sum / (total * 2))),
    bands: bands.map(v => fmt(100 * v / mass)), peak: fmt(db(peak * peak)), clicks, jump: fmt(jump), speed: fmt(speed),
    instruments: b.seats.filter(s => !solo || s.part === solo).map(s => s.inst).sort(), entries
  };
  console.log(name, row.rms, row.peak, row.clicks, row.speed, row.centroid, row.rate, entries);
  const stereo = [];
  for (let i = 0; i < total; i += sr) {
    let a = 0, c = 0, lag = 0, best = -Infinity;
    for (let j = i; j < i + sr; j++) { a += l[j] ** 2; c += r[j] ** 2; }
    if (solo === 'pad' && id === 'odyssey') for (let k = -40; k <= 40; k++) {
      let corr = 0;
      for (let j = i + 40; j < i + sr - 40; j += 4) corr += l[j] * r[j + k];
      if (corr > best) { best = corr; lag = k; }
    }
    stereo.push([i / sr, fmt(db(a / sr)), fmt(db(c / sr)), lag]);
  }
  writeFileSync(join(outDir, name + '.json'), JSON.stringify({ row, hits, onsets, stereo, partRms: Object.fromEntries(Object.entries(env).map(([k, v]) => [k, v.map(a => fmt(db(a)))])) }, null, 2));
  return row;
}
const rows = STAGE_IDS.map(id => render(id));
writeFileSync(join(outDir, 'stats.json'), JSON.stringify(rows, null, 2));
render('study', 'pulse', 12);
render('recovery', 'pad', 40);
render('odyssey', 'pad', 60);
render('hibernation', 'pad', 20);
