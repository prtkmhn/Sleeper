// The whole songs through the engine as the app plays them: is the song untouched, does nobody add a note, and what does
// each animal's slider do? Run from web:  node --import tsx scripts/real-songs.ts rain
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { meet, overlap, type BedPiece } from '../src/audio/beds';
import { joins } from '../src/audio/reel';
import { computeSoundParams } from '../src/core/context';
import { BANDS, bandOf } from '../src/core/garden';
import { carryMix, mixFor, type SongMix } from '../src/core/mix';
import { modeById } from '../src/core/modes';
import { realOf, withReal } from '../src/core/real';
import type { LayerTrims } from '../src/core/types';
import { oceanMode } from '../src/core/worlds';
import type { BedCue } from '../src/dsp/bed';
import { LullEngine } from '../src/dsp/engine';
import { weighted } from './measure';
import { loadNodeBank } from './node-bank';

const sr = 48000, block = 256, KEY = ['bass', 'pad', 'bells', 'arp'] as const, FROM = Number(process.env.FROM ?? 20), LONG = Number(process.env.LONG ?? 40);
const place = process.argv[2] ?? 'rain', pick = process.argv[3], bank = loadNodeBank('public/samples'), saved = { ocean: .5, ambience: .25, mixes: {} };
const open = (p: BedPiece) => { const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', 'public/beds/' + p.file, '-ac', '2', '-ar', String(sr), '-f', 'f32le', '-'], { maxBuffer: 1 << 28 }), pcm = new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4); return [0, 1].map((c) => Float32Array.from({ length: pcm.length / 2 }, (_, i) => pcm[i * 2 + c])); };
/** The first two files of a song, joined as the player joins them. */
function laid(pieces: BedPiece[]) {
  const total = Math.floor((FROM + LONG) * sr / block) * block, out = [new Float32Array(total), new Float32Array(total)], cues: BedCue[] = []; let zero = 0;
  pieces.forEach((p, i) => {
    if (i) zero = meet(pieces[i - 1], zero, p) - p.start; const from = zero + p.start; if (from * sr > total) return;
    const x = open(p), next = pieces[i + 1], a = i ? overlap(pieces[i - 1], p) : .2, b = next ? overlap(p, next) : .2; if (next && !joins(p, next)) throw new Error('order');
    for (let c = 0; c < 2; c++) for (let j = Math.round(p.start * sr); j < Math.min(x[c].length, Math.round(p.end * sr)); j++) { const at = Math.round(zero * sr) + j; if (at < total) out[c][at] += x[c][j] * Math.min(1, (j / sr - p.start) / a, (p.end - j / sr) / b); }
    cues.push({ zero, from, to: zero + p.end, beat: null, notes: p.notes, whole: true, since: 0 });
  });
  return { out, cues, total };
}
type Laid = ReturnType<typeof laid>;
function play(id: string, w: Laid, levels = [1, 1, 1, 1]) {
  const e = new LullEngine(sr, 9), mode = oceanMode(modeById(id)), stage = mode.home ?? id, base = carryMix(id, saved), mix = { ...mixFor(id, saved), ...base.mix } as SongMix, trims = { ...base.trims } as LayerTrims;
  KEY.forEach((k, i) => { trims[k] = levels[i]; });
  e.setBank(bank); e.conduct({ kind: 'carry', on: true }); e.setBends(true); e.setMode(mode, computeSoundParams(mode, { hour: 13 })); e.setAmbience(.25);
  e.setOcean({ amount: .5, depth: BANDS.indexOf(bandOf(stage)) / (BANDS.length - 1), animals: [], stage }); e.setTrims(trims, mix); e.setHush(0, 'pink'); e.setVolume(.8);
  (['strings', 'clarinet', 'piano', 'flute'] as const).forEach((voice, slot) => e.conduct({ kind: 'friend', slot, voice, pan: 0, level: .8 }));
  e.setBed({ cues: w.cues, tempo: 60, wait: 0 }); e.play();
  const t = Array.from({ length: 10 }, () => new Float32Array(w.total)), l = new Float32Array(block), r = new Float32Array(block); e.stems = Array.from({ length: 8 }, () => new Float32Array(block)); const seen = [0, 0, 0, 0]; let n = 0;
  for (let i = 0; i < w.total; i += block) { e.bed.time = i / sr; e.process(l, r, block, w.out[0].subarray(i, i + block), w.out[1].subarray(i, i + block)); e.stems.forEach((s, k) => t[k].set(s, i)); t[8].set(l, i); t[9].set(r, i); if (i > 5 * sr) { n++; e.bed.pieces.level.forEach((v, k) => { seen[k] += v; }); } }
  return { t, seen: seen.map((v) => v / n), delay: e.bed.pieces.delay, cuts: [...e.bed.pieces.cuts] };
}
function loud(l0: Float32Array, r0: Float32Array, from = 6): number { const l = weighted(l0, sr), r = weighted(r0, sr); let s = 0, n = 0; for (let i = from * sr; i < l.length; i++) { s += l[i] ** 2 + r[i] ** 2; n++; } return -.691 + 10 * Math.log10(s / n + 1e-12); }
const db = (x: number) => (x < -80 ? 'off' : x.toFixed(1)).padStart(6);
const songs = withReal(JSON.parse(execFileSync('cat', ['public/beds/beds.json'], { encoding: 'utf8', maxBuffer: 1 << 28 })).songs);
for (const r of realOf(place).filter((x) => !pick || x.id === pick)) {
  const w = laid(songs[r.id].reel!.tracks[0].pieces), { t, seen, delay, cuts } = play(r.id, w);
  // How much of the song comes out as it went in: what is left after taking the song itself away, in dB below it.
  let xy = 0, xx = 0, yy = 0; for (let i = 8 * sr; i < w.total; i++) { const x = w.out[0][i - delay], y = t[0][i]; xy += x * y; xx += x * x; yy += y * y; }
  const rest = 10 * Math.log10(Math.max(1e-12, 1 - xy * xy / (xx * yy))); let peak = 0; for (const c of [t[8], t[9]]) for (const v of c) peak = Math.max(peak, Math.abs(v));
  console.log(`${r.name}\n  song ${db(loud(t[0], t[1]))}  added notes ${db(loud(t[2], t[3]))}  nature ${db(loud(t[4], t[5]))}  out ${db(loud(t[8], t[9]))}  peak ${peak.toFixed(2)}  changed ${db(rest)}  animals move ${seen.map((v) => v.toFixed(2)).join(' ')}  cuts ${cuts.map((c) => Math.round(c)).join(' ')} Hz`);
  if (process.env.WAV) for (let c = 0; c < 2; c++) writeFileSync(`${process.env.WAV}/${r.id}-${c}.f32`, Buffer.from(t[8 + c].buffer));
  if (!process.env.QUICK) for (const [k, name] of ['deep', 'warm', 'melody', 'bright'].entries()) {
    const lv = (v: number) => [0, 1, 2, 3].map((i) => i === k ? v : 1), off = play(r.id, w, lv(0)).t, up = play(r.id, w, lv(2)).t, gone = off[0].map((v, i) => t[0][i] - v), goneR = off[1].map((v, i) => t[1][i] - v);
    console.log(`  ${name.padEnd(7)} its part ${db(loud(gone, goneR))}   off: song ${db(loud(off[0], off[1]))}   up: song ${db(loud(up[0], up[1]))}`);
  }
}
