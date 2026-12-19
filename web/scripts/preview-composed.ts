// Renders a composed soundscape (from words) to WAV, with its realm's world voice, to listen to offline.
// Usage: npx tsx scripts/preview-composed.ts "<words>" <out.wav> [seconds] [hour]
import { writeFileSync } from 'node:fs';
import { computeSoundParams } from '../src/core/context';
import { worldMusicFor } from '../src/core/garden';
import { registerMode } from '../src/core/modes';
import { recipeToMode, sketchRecipe } from '../src/core/recipe';
import { LullEngine } from '../src/dsp/engine';
import { loadNodeBank } from './node-bank';

const words = process.argv[2] ?? 'rain on a tin roof in kyoto at 2am';
const out = process.argv[3] ?? 'composed.wav';
const seconds = Number(process.argv[4] ?? 60);
const hour = Number(process.argv[5] ?? 23);
const sr = 48000;
const c = recipeToMode(sketchRecipe(words));
registerMode(c);
const e = new LullEngine(sr, 7);
e.setBank(loadNodeBank(new URL('../public/samples', import.meta.url).pathname));
e.setMode(c.mode, computeSoundParams(c.mode, { hour, sessionMinutes: 0 }));
e.setWorld(worldMusicFor(c.realm));
e.play();
const n = sr * seconds;
const L = new Float32Array(n); const R = new Float32Array(n);
for (let i = 0; i < n; i += 128) {
  const k = Math.min(128, n - i);
  if (i % (sr * 5) === 0) e.setParams(computeSoundParams(c.mode, { hour, sessionMinutes: i / sr / 60 }));
  e.process(L.subarray(i, i + k), R.subarray(i, i + k), k);
}
const buf = Buffer.alloc(44 + n * 4);
buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 4, 4); buf.write('WAVE', 8); buf.write('fmt ', 12);
buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22); buf.writeUInt32LE(sr, 24);
buf.writeUInt32LE(sr * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(n * 4, 40);
let peak = 0;
for (let i = 0; i < n; i++) {
  peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
  buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, L[i])) * 32767), 44 + i * 4);
  buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, R[i])) * 32767), 46 + i * 4);
}
writeFileSync(out, buf);
console.log(`${c.mode.name} | ${c.realm} | key ${c.mode.rootMidi} | ${c.mode.tempo.base} bpm | ${c.mode.orchestra.melody} | peak ${peak.toFixed(3)} | ${out}`);
