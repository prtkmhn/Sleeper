// How a song moves: level, notes, brightness and who is playing, every few seconds.
// Usage: npx tsx scripts/song.ts <stage|all> [seconds] [tide] [solo part@second] [outDir]
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { computeSoundParams } from '../src/core/context';
import { modeById } from '../src/core/modes';
import { STAGE_IDS } from '../src/core/stage';
import type { Part } from '../src/core/types';
import { LullEngine } from '../src/dsp/engine';
import { loadNodeBank } from './node-bank';

const [which = 'focus', len = '120', tide = '0.5', solo = '', out = ''] = process.argv.slice(2);
const sr = 48000, seconds = Number(len), step = seconds > 200 ? 20 : 5;
const bank = loadNodeBank(new URL('../public/samples', import.meta.url).pathname.replace(/^\/(\w:)/, '$1'));
const [part, at] = solo.split('@');

for (const id of which === 'all' ? STAGE_IDS : [which]) {
  const e = new LullEngine(sr, 7), m = modeById(id);
  e.setBank(bank);
  e.setMode(m, computeSoundParams(m, { hour: 14 }));
  e.conduct({ kind: 'tide', amount: Number(tide) });
  e.play();
  const L = new Float32Array(sr * seconds), R = new Float32Array(sr * seconds), rows: string[] = [];
  let sum = 0, diff = 0, peak = 0, notes = 0, last = 0, busiest = 0;
  for (let i = 0; i < L.length; i += 128) {
    if (part && Math.floor(i / 128) === Math.floor(Number(at) * sr / 128)) e.conduct({ kind: 'feature', part: part as Part });
    const l = L.subarray(i, i + 128), r = R.subarray(i, i + 128);
    e.process(l, r, l.length);
    for (const x of l) { sum += x * x; diff += (x - last) ** 2; last = x; peak = Math.max(peak, Math.abs(x)); }
    busiest = Math.max(busiest, ...e.band!.seats.map(s => s.active));
    if ((i + 128) % (sr * step) < 128) {
      const t = e.telemetry, n = sr * step;
      rows.push([String(Math.round(i / sr)).padStart(4), t.section!.padEnd(6), t.full!.toFixed(2),
        (10 * Math.log10(sum / n + 1e-12)).toFixed(1).padStart(6) + 'dB', String(Math.round(Math.sqrt(diff / (sum + 1e-12)) * sr / (2 * Math.PI))).padStart(5) + 'Hz',
        String(t.notes - notes).padStart(3) + ' notes', e.band!.seats.filter(s => s.joined).map(s => s.part).join('+'), t.featured ? 'solo ' + t.featured : ''].join('  '));
      sum = diff = 0; notes = t.notes;
    }
  }
  console.log(`\n${id}  peak ${peak.toFixed(2)}  most voices ${busiest}\n` + rows.join('\n'));
  if (out) {
    mkdirSync(out, { recursive: true });
    const b = Buffer.alloc(44 + L.length * 4);
    b.write('RIFF'); b.writeUInt32LE(36 + L.length * 4, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16);
    b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22); b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34);
    b.write('data', 36); b.writeUInt32LE(L.length * 4, 40);
    L.forEach((x, i) => { b.writeInt16LE(x * 32767, 44 + i * 4); b.writeInt16LE(R[i] * 32767, 46 + i * 4); });
    writeFileSync(join(out, id + '.wav'), b);
  }
}
