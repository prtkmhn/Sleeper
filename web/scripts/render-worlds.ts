// Offline render of each world's voice over one of its soundscapes, to WAV, with level stats.
// Usage: npx tsx scripts/render-worlds.ts <outDir> [seconds]
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import data from '../../shared/garden.json';
import { computeSoundParams } from '../src/core/context';
import { modeById } from '../src/core/modes';
import { modesInRealm, worldMusicFor } from '../src/core/garden';
import { LullEngine } from '../src/dsp/engine';
import { loadNodeBank } from './node-bank';

const outDir = process.argv[2] ?? 'renders';
const seconds = Number(process.argv[3] ?? 60);
const bank = loadNodeBank(new URL('../public/samples', import.meta.url).pathname);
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

for (const realm of ['lagoon', 'coral', 'kelp', 'drift', 'ember', 'abyss']) {
  const id = modesInRealm(realm)[0];
  const mode = modeById(id);
  const e = new LullEngine(sr, 11);
  e.setBank(bank);
  e.setMode(mode, computeSoundParams(mode, { hour: 14, heartRate: 70, restingHeartRate: 62, cadence: 0, temperatureC: 12, condition: 'clear', sessionMinutes: 0 }));
  e.setWorld(worldMusicFor(realm));
  e.play();
  const total = sr * seconds, L = new Float32Array(total), R = new Float32Array(total);
  for (let i = 0; i < total; i += 128) { const n = Math.min(128, total - i); e.process(L.subarray(i, i + n), R.subarray(i, i + n), n); }
  let peak = 0, sum = 0;
  for (let i = 0; i < total; i++) { peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i])); sum += L[i] * L[i]; }
  const name = (data.realms as Record<string, { name: string }>)[realm].name;
  console.log(`${realm.padEnd(7)} ${id.padEnd(12)} peak ${peak.toFixed(2)} rms ${Math.sqrt(sum / total).toFixed(3)} notes ${e.telemetry.notes}  ${name}`);
  writeFileSync(join(outDir, `world-${realm}.wav`), wav(L, R));
}
