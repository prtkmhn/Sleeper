// Run from web with npx tsx scripts/balance.ts. Reads only the shipped bank and beds.
// Stereo gated loudness at the mixer, before the common tone, limiter and output volume.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { computeSoundParams } from '../src/core/context';
import { BANDS, bandOf } from '../src/core/garden';
import { carryMix, mixFor, NATURE_NAMES, type NatureName } from '../src/core/mix';
import { modeById, NOISE_COLORS } from '../src/core/modes';
import { OCEAN_SONGS } from '../src/core/stage';
import type { NoiseColor } from '../src/core/types';
import { oceanMode, worldSongs } from '../src/core/worlds';
import { LullEngine } from '../src/dsp/engine';
import type { BedFile } from '../src/audio/beds';
import { loadNodeBank } from './node-bank';
import { weighted } from './measure';

const files: BedFile = JSON.parse(readFileSync('public/beds/beds.json', 'utf8'));
const bank = loadNodeBank('public/samples');
const args = process.argv.slice(2);
const sr = Number(process.env.RATE ?? 24000), block = 256;
const seconds = Number(process.env.SECONDS_PER_SONG ?? 36);
const mean = (a: number[]) => a.reduce((sum, p) => sum + p, 0) / Math.max(1, a.length);
function loud(left: Float32Array, right: Float32Array) {
  const l = weighted(left, sr), r = weighted(right, sr), power = [], windows = [], hop = Math.round(sr / 10);
  for (let i = 4 * sr; i + hop <= l.length; i += hop) {
    let sum = 0;
    for (let j = i; j < i + hop; j++) sum += l[j] ** 2 + r[j] ** 2;
    power.push(sum / hop);
    if (power.length >= 4) windows.push(mean(power.slice(-4)));
  }
  const absolute = windows.filter(v => v > 1.172e-7);
  const relative = mean(absolute) * .1;
  return +(-.691 + 10 * Math.log10(1e-12 + mean(absolute.filter(v => v >= relative)))).toFixed(2);
}
function render(id: string, nature?: NatureName, color?: NoiseColor, amount = 1) {
  const e = new LullEngine(sr, 9), mode = oceanMode(modeById(id)), stage = mode.home ?? id;
  const mix = mixFor(id, { ocean: .5, ambience: .25, mixes: {} });
  const single = !!(nature || color), total = sr * (color ? 8 : seconds);
  e.setBank(bank);
  e.conduct({ kind: 'carry', on: true });
  e.setBends(true);
  e.setMode(mode, computeSoundParams(mode, { hour: 13 }));
  e.setAmbience(.25);
  e.setOcean({ amount: .5, depth: BANDS.indexOf(bandOf(id)) / (BANDS.length - 1), animals: [], stage });
  if (single) {
    e.setTrims(Object.fromEntries(NATURE_NAMES.map(key => [key, key === nature ? amount : 0])),
      { ...mix, music: 0, sea: 1, weather: 1 });
    if (color) e.setHush(amount, color);
  } else {
    if (args.includes('carried')) {
      const initial = carryMix(id, { ocean: .5, ambience: .25, mixes: {} });
      e.setTrims(initial.trims, { ...mix, ...initial.mix });
    } else e.setTrims({}, mix);
    (['strings', 'clarinet', 'piano', 'flute'] as const).forEach((voice, slot) =>
      e.conduct({ kind: 'friend', slot, voice, pan: [-.5, .5, -.3, .3][slot], level: .4 + 2.7 * .74 }));
  }
  const spec = files.songs[id], piece = spec?.pieces[0];
  const rec = [new Float32Array(total), new Float32Array(total)];
  if (piece && !single) {
    const raw = execFileSync('ffmpeg', ['-v','error','-ss', String(piece.start), '-i', 'public/beds/' + piece.file,
      '-t', String(seconds), '-ac','2','-ar', String(sr), '-f', 'f32le', '-'], { maxBuffer: 1 << 27 });
    const pcm = new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4);
    for (let i = 0; i < pcm.length; i++) rec[i % 2][i >> 1] = pcm[i] * (piece.gain ?? 1);
    e.setBed({ cues: [{ ...piece, beat: piece.beat ?? null, zero: -piece.start, from: 0, to: piece.end - piece.start }], tempo: spec.tempo, wait: 0 });
  }
  e.play();
  const tracks = Array.from({length: 8}, () => new Float32Array(total));
  const l = new Float32Array(block), r = new Float32Array(block);
  e.stems = tracks.map(() => new Float32Array(block));
  for (let i = 0; i < total; i += block) {
    const n = Math.min(block, total - i);
    e.bed.time = i / sr;
    e.process(l, r, n, rec[0].subarray(i, i+n), rec[1].subarray(i, i+n));
    for (let j = 0; j < 8; j++) tracks[j].set(e.stems[j].subarray(0, n), i);
  }
  if (single) return { source: nature ?? color, amount, lufs: color ? loud(tracks[6], tracks[7]) : loud(tracks[4], tracks[5]) };
  const music = loud(tracks[0], tracks[1]), animals = loud(tracks[2], tracks[3]), water = loud(tracks[4], tracks[5]);
  return { id, stage, music, animals, water, animalsDb: +(animals-music).toFixed(2), natureDb: +(water-music).toFixed(2) };
}
const failures: object[] = [];
function report(row: ReturnType<typeof render>) {
  console.log(JSON.stringify(row));
  if (row.id) {
    if (!(row.animalsDb >= -8 && row.animalsDb <= -6 && row.natureDb >= -18 && row.natureDb <= -12)) failures.push(row);
  } else if (row.source && NOISE_COLORS.includes(row.source as NoiseColor)) {
    const target = -19.65 + 40 * Math.log10(row.amount!);
    if (!(Math.abs(row.lufs! - target) < .45 && row.lufs! <= -19.2)) failures.push(row);
  } else if (!(row.lufs! >= -25.2 && row.lufs! <= -19.2)) failures.push(row);
}
if (!args.length || args.includes('noise')) for (const color of NOISE_COLORS) {
  for (const amount of [1, .5, .25]) report(render('focus', undefined, color, amount));
}
if (!args.length || args.includes('nature')) for (const name of NATURE_NAMES) report(render('focus', name));
if (!args.length || args.includes('songs')) for (const id of OCEAN_SONGS) report(render(id));
if (!args.length || args.includes('live')) for (const w of worldSongs()) for (const song of w.songs) if (!process.env.GROUPS_TO_RENDER || process.env.GROUPS_TO_RENDER.split(',').includes(w.world)) report(render(song.id));

if (failures.length) {
  console.error(failures.length, 'measurements outside the listening ranges');
  process.exitCode = 1;
}
