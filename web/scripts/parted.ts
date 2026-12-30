// A song in four real parts, woven and played through the engine as the app does it. Run from web:
//   node --import tsx scripts/parted.ts p-rain-1            how loud it is, and what each animal's slider does
//   WAV=/some/folder ROUNDS=6 node --import tsx scripts/parted.ts p-rain-1
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import type { BedPiece } from '../src/audio/beds';
import { overlap } from '../src/audio/beds';
import { Weave } from '../src/audio/weave';
import { computeSoundParams } from '../src/core/context';
import { BANDS, bandOf } from '../src/core/garden';
import { carryMix, mixFor, type SongMix } from '../src/core/mix';
import { modeById } from '../src/core/modes';
import { PARTED } from '../src/core/parted';
import type { LayerTrims } from '../src/core/types';
import { oceanMode } from '../src/core/worlds';
import type { BedCue } from '../src/dsp/bed';
import { LullEngine } from '../src/dsp/engine';
import { keys } from '../src/dsp/score';
import { weighted } from './measure';
import { loadNodeBank } from './node-bank';

const sr = 24000, block = 256, rounds = Number(process.env.ROUNDS ?? 3), KEY = ['bass', 'pad', 'bells', 'arp'] as const;
const bank = loadNodeBank('public/samples'), saved = { ocean: .5, ambience: .25, mixes: {} };
const files = new Map<string, Float32Array[]>();
function open(p: BedPiece): Float32Array[] {
  let got = files.get(p.file);
  if (!got) {
    const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', 'public/beds/' + p.file, '-ac', '2', '-ar', String(sr), '-f', 'f32le', '-'], { maxBuffer: 1 << 28 }), pcm = new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4);
    got = [0, 1].map((c) => Float32Array.from({ length: pcm.length / 2 }, (_, i) => pcm[i * 2 + c])); files.set(p.file, got);
  }
  return got;
}
/** The same weaving each time, so that only the sliders differ. */
function woven(id: string) {
  let s = Number(process.env.SEED ?? 5); const random = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  const song = PARTED.find((p) => p.id === id)!.song, w = new Weave(song.chapters!, random), cues: BedCue[] = [], lay: string[] = [];
  let zero = 0, before: BedPiece | undefined, end = 0; const all: { p: BedPiece; zero: number; both: number }[] = [];
  for (let i = 0; i < rounds; i++) { const p = w.next(), both = before ? overlap(before, p) : 3; if (before) zero += before.end - both; all.push({ p, zero, both }); before = p; end = zero + p.end; lay.push(p.parts!.map((x) => x?.file.replace(/.*\/|\.m4a/g, '') ?? 'rest').join(' ')); }
  const total = Math.floor(end * sr / block) * block, ch = Array.from({ length: 8 }, () => new Float32Array(total));
  all.forEach(({ p, zero: z, both }, i) => {
    const out = all[i + 1]?.both ?? 8, len = p.end * sr, at = Math.round(z * sr);
    p.parts!.forEach((t, k) => { if (!t) return; const x = open(t); for (let c = 0; c < 2; c++) for (let j = 0; j < Math.min(len, x[c].length) && at + j < total; j++) {
      const up = Math.min(1, j / sr / both), down = Math.min(1, (len - j) / sr / out); ch[k * 2 + c][at + j] += x[c][j] * (t.gain ?? 1) * Math.sin(up * Math.PI / 2) * Math.sin(down * Math.PI / 2);
    } });
    cues.push({ zero: z, from: z, to: z + p.end, beat: p.beat ?? null, real: p.parts!.map(Boolean), notes: p.notes.map((l) => l.map((n) => (keys[song.key] + n) % 12)) });
  });
  return { ch, cues, total, tempo: song.tempo, lay };
}
type Woven = ReturnType<typeof woven>;
function loud(l0: Float32Array, r0: Float32Array, from = 6, to = Infinity): number {
  const l = weighted(l0, sr), r = weighted(r0, sr); let s = 0, n = 0; for (let i = from * sr; i < Math.min(l.length, to * sr); i++) { s += l[i] ** 2 + r[i] ** 2; n++; } return -.691 + 10 * Math.log10(s / n + 1e-12);
}
function play(id: string, w: Woven, levels = [1, 1, 1, 1], alone?: number) {
  const e = new LullEngine(sr, 9), mode = oceanMode(modeById(id)), stage = mode.home ?? id, base = carryMix(id, saved), mix = { ...mixFor(id, saved), ...base.mix } as SongMix, trims = { ...base.trims } as LayerTrims & { monitorPlayer?: number };
  KEY.forEach((k, i) => { trims[k] = alone === undefined ? levels[i] : i === alone ? 1 : 0; }); if (alone !== undefined) { trims.monitorPlayer = alone; mix.ambience = 0; }
  e.setBank(bank); e.conduct({ kind: 'carry', on: true }); e.setBends(true); e.setMode(mode, computeSoundParams(mode, { hour: 13 })); e.setAmbience(.25);
  e.setOcean({ amount: .5, depth: BANDS.indexOf(bandOf(stage)) / (BANDS.length - 1), animals: [], stage }); e.setTrims(trims, mix); e.setHush(0, 'pink'); e.setVolume(.8);
  (['strings', 'clarinet', 'piano', 'flute'] as const).forEach((voice, slot) => e.conduct({ kind: 'friend', slot, voice, pan: 0, level: .8 }));
  e.setBed({ cues: w.cues, tempo: w.tempo, wait: 0 }); e.play();
  const t = Array.from({ length: 10 }, () => new Float32Array(w.total)), l = new Float32Array(block), r = new Float32Array(block), none = new Float32Array(block); e.stems = Array.from({ length: 8 }, () => new Float32Array(block));
  for (let i = 0; i < w.total; i += block) { e.bed.time = i / sr; e.process(l, r, block, none, none, w.ch.map((c) => c.subarray(i, i + block))); e.stems.forEach((s, k) => t[k].set(s, i)); t[8].set(l, i); t[9].set(r, i); }
  return t;
}
const db = (x: number) => (x < -80 ? 'off' : x.toFixed(1)).padStart(6);
for (const id of process.argv.slice(2)) {
  const w = woven(id), t = play(id, w); let peak = 0; for (const c of [t[8], t[9]]) for (const v of c) peak = Math.max(peak, Math.abs(v));
  console.log(`${id}  music ${db(loud(t[0], t[1]))}  animals' own notes ${db(loud(t[2], t[3]))}  nature ${db(loud(t[4], t[5]))}  out ${db(loud(t[8], t[9]))}  peak ${peak.toFixed(2)}`);
  w.lay.forEach((x, i) => console.log(`  round ${i + 1}: ${x}  ${db(loud(t[0], t[1], i * 32 + 4, i * 32 + 36))}`));
  if (process.env.WAV) { const b = Buffer.alloc(44 + w.total * 4); b.write('RIFF', 0); b.writeUInt32LE(36 + w.total * 4, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22); b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(w.total * 4, 40);
    for (let i = 0; i < w.total; i++) for (let c = 0; c < 2; c++) b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, t[8 + c][i])) * 32767), 44 + i * 4 + c * 2); writeFileSync(`${process.env.WAV}/${id}.wav`, b); }
  if (!process.env.QUICK) PARTED.find((p) => p.id === id)!.parts.forEach((name, k) => {
    const lv = (v: number) => [0, 1, 2, 3].map((i) => i === k ? v : 1), off = play(id, w, lv(0)), up = play(id, w, lv(2)), alone = play(id, w, undefined, k);
    console.log(`  ${name.padEnd(12)} off: whole ${db(loud(off[0], off[1]))}   up: whole ${db(loud(up[0], up[1]))}   alone ${db(loud(alone[0], alone[1]))}`);
  });
}
