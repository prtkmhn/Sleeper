// Offline render of every mode to WAV, with level and timing stats.
// Usage: npx tsx scripts/render.ts <outDir> [seconds] [hour]
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { computeSoundParams } from '../src/core/context';
import { MODES } from '../src/core/modes';
import { LullEngine } from '../src/dsp/engine';
import { loadNodeBank } from './node-bank';

const outDir = process.argv[2] ?? 'renders';
const seconds = Number(process.argv[3] ?? 30);
const hour = Number(process.argv[4] ?? 14);
const only = process.argv[5];
const bank = process.env.NO_SAMPLES ? {} : loadNodeBank(new URL('../public/samples', import.meta.url).pathname);
const sr = 48000;
mkdirSync(outDir, { recursive: true });

function wav(L: Float32Array, R: Float32Array): Buffer {
  const n = L.length;
  const buf = Buffer.alloc(44 + n * 4);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + n * 4, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(sr, 24);
  buf.writeUInt32LE(sr * 4, 28);
  buf.writeUInt16LE(4, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) {
    buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, L[i])) * 32767), 44 + i * 4);
    buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, R[i])) * 32767), 46 + i * 4);
  }
  return buf;
}

const rows: string[] = [];
for (const mode of MODES) {
  if (only && mode.id !== only) continue;
  const e = new LullEngine(sr, 7);
  e.setBank(bank);
  const ctx = { hour, heartRate: 70, restingHeartRate: 62, cadence: 150, temperatureC: 8, condition: 'cloudy' as const, sessionMinutes: 0 };
  e.setMode(mode, computeSoundParams(mode, ctx));
  e.play();
  const total = sr * seconds;
  const L = new Float32Array(total);
  const R = new Float32Array(total);
  const block = 128;
  const t0 = performance.now();
  for (let i = 0; i < total; i += block) {
    const n = Math.min(block, total - i);
    e.process(L.subarray(i, i + n), R.subarray(i, i + n), n);
  }
  const ms = performance.now() - t0;
  let peak = 0;
  let sum = 0;
  let maxDelta = 0;
  let nan = 0;
  const skip = sr * 4; // ignore fade-in
  for (let i = skip; i < total; i++) {
    const a = L[i];
    const b = R[i];
    if (!Number.isFinite(a) || !Number.isFinite(b)) nan++;
    peak = Math.max(peak, Math.abs(a), Math.abs(b));
    sum += a * a + b * b;
    maxDelta = Math.max(maxDelta, Math.abs(a - L[i - 1]), Math.abs(b - R[i - 1]));
  }
  const rms = Math.sqrt(sum / ((total - skip) * 2));
  const db = (x: number) => (20 * Math.log10(x + 1e-12)).toFixed(1);
  rows.push(
    `${mode.id.padEnd(9)} rms ${db(rms)} dB  peak ${db(peak)} dB  maxStep ${maxDelta.toFixed(3)}  nan ${nan}  notes ${e.telemetry.notes}  realtime x${((seconds * 1000) / ms).toFixed(0)}`,
  );
  writeFileSync(join(outDir, `${mode.id}.wav`), wav(L, R));
}
console.log(rows.join('\n'));
