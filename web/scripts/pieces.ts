// What every slider does to the sound that leaves the engine, on the same passage of a song. Run from web:
//   node --import tsx scripts/pieces.ts lullaby ice ai-1mebrp6
//   node --import tsx scripts/pieces.ts --shares            each animal muted, for every recording's first piece and all live songs
//   WAV=/some/folder node --import tsx scripts/pieces.ts lullaby   also writes the passages to listen to
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { computeSoundParams } from '../src/core/context';
import type { BedSong } from '../src/audio/beds';
import { GUEST_SONGS } from '../src/core/guests';
import { BANDS, bandOf } from '../src/core/garden';
import { carryMix, mixFor, natureFrom, type SongMix } from '../src/core/mix';
import { modeById } from '../src/core/modes';
import { OCEAN_SONGS } from '../src/core/stage';
import type { LayerTrims } from '../src/core/types';
import { oceanMode, worldSongs } from '../src/core/worlds';
import { LullEngine } from '../src/dsp/engine';
import { heardAt } from '../src/ui/ride/heard-at';
import { loadNodeBank } from './node-bank';
import { weighted } from './measure';

const listed = JSON.parse(readFileSync('public/beds/beds.json', 'utf8')), files = { songs: { ...listed.songs, ...GUEST_SONGS } as Record<string, BedSong> }, bank = loadNodeBank('public/samples');
const sr = Number(process.env.RATE ?? 24000), block = 256, seconds = Number(process.env.SECONDS ?? 24), total = Math.floor(sr * seconds / block) * block, FROM = Number(process.env.FROM ?? 6);
const WHO = ['strings', 'clarinet', 'piano', 'flute'] as const, KEY = ['bass', 'pad', 'bells', 'arp'] as const;
const saved = { ocean: .5, ambience: .25, mixes: {} };
interface Ask { mix?: Partial<SongMix>; noise?: number; levels?: number[]; alone?: number; keep?: boolean }
function loud(l0: Float32Array, r0: Float32Array): number {
  const l = weighted(l0, sr), r = weighted(r0, sr); let s = 0, n = 0;
  for (let i = FROM * sr; i < l.length; i++) { s += l[i] ** 2 + r[i] ** 2; n++; }
  return -.691 + 10 * Math.log10(s / n + 1e-12);
}
const decoded = new Map<string, Float32Array[]>();
function recording(id: string) {
  const piece = files.songs[id]?.pieces[0]; if (!piece) return undefined;
  if (!decoded.has(id)) {
    const raw = execFileSync('ffmpeg', ['-v', 'error', '-ss', String(piece.start), '-i', 'public/beds/' + piece.file, '-t', String(seconds), '-ac', '2', '-ar', String(sr), '-f', 'f32le', '-'], { maxBuffer: 1 << 28 });
    const pcm = new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4), out = [new Float32Array(total), new Float32Array(total)];
    for (let i = 0; i < Math.min(pcm.length, total * 2); i++) out[i % 2][i >> 1] = pcm[i] * (piece.gain ?? 1);
    decoded.set(id, out);
  }
  return { piece, tempo: files.songs[id].tempo, pcm: decoded.get(id)! };
}
export function render(id: string, ask: Ask = {}) {
  const e = new LullEngine(sr, 9), mode = oceanMode(modeById(id)), stage = mode.home ?? id, base = carryMix(id, saved);
  const mix = { ...mixFor(id, saved), ...base.mix, ...ask.mix } as SongMix, trims = { ...base.trims } as LayerTrims & { monitorPlayer?: number }, levels = ask.levels ?? [1, 1, 1, 1];
  KEY.forEach((k, i) => { trims[k] = ask.alone === undefined ? levels[i] : i === ask.alone ? 1 : 0; });
  if (ask.alone !== undefined) { trims.monitorPlayer = ask.alone; mix.ambience = 0; }
  e.setBank(bank); e.conduct({ kind: 'carry', on: true }); e.setBends(true); e.setMode(mode, computeSoundParams(mode, { hour: 13 }));
  e.setAmbience(.25); e.setOcean({ amount: .5, depth: BANDS.indexOf(bandOf(mode.recorded ? stage : id)) / (BANDS.length - 1), animals: [], stage });
  e.setTrims(trims, mix); e.setHush(ask.noise ?? 0, 'pink'); e.setVolume(.8);
  WHO.forEach((voice, slot) => e.conduct({ kind: 'friend', slot, voice, pan: [-.5, .5, -.3, .3][slot], level: mix.animals ? heardAt(.74, levels[slot]) : 0 }));
  const rec = recording(id);
  if (rec) e.setBed({ cues: [{ ...rec.piece, beat: rec.piece.beat ?? null, zero: -rec.piece.start, from: 0, to: rec.piece.end - rec.piece.start }], tempo: rec.tempo, wait: 0 });
  e.play();
  const t = Array.from({ length: 10 }, () => new Float32Array(total)), l = new Float32Array(block), r = new Float32Array(block); e.stems = Array.from({ length: 8 }, () => new Float32Array(block));
  for (let i = 0; i < total; i += block) {
    e.bed.time = i / sr; e.process(l, r, block, rec?.pcm[0].subarray(i, i + block), rec?.pcm[1].subarray(i, i + block));
    e.stems.forEach((s, k) => t[k].set(s, i)); t[8].set(l, i); t[9].set(r, i);
  }
  return { music: loud(t[0], t[1]), animals: loud(t[2], t[3]), nature: loud(t[4], t[5]), noise: loud(t[6], t[7]), out: loud(t[8], t[9]), sound: [t[8], t[9]], song: [t[0], t[1]], cuts: e.bed.pieces.cuts.map(Math.round) };
}
type Heard = ReturnType<typeof render>;
/** How far the song itself is apart in two renders, as an ear weighs it: at 0 dB the difference is as loud as the song. Without the
 * animals' own notes: those fall at other moments in every render and would count as a change where there is none. */
export const apart = (a: Heard, b: Heard) => loud(a.song[0].map((x, i) => x - b.song[0][i]), a.song[1].map((x, i) => x - b.song[1][i])) - a.music;
const f = (x: number) => (x < -90 ? ' off' : x.toFixed(1)).padStart(6);
function wav(name: string, h: Heard) {
  if (!process.env.WAV) return;
  const pcm = Buffer.alloc(total * 4); for (let i = 0; i < total; i++) for (let c = 0; c < 2; c++) pcm.writeInt16LE(Math.round(Math.max(-1, Math.min(1, h.sound[c][i])) * 32767), i * 4 + c * 2);
  const head = Buffer.alloc(44); head.write('RIFF', 0); head.writeUInt32LE(36 + pcm.length, 4); head.write('WAVEfmt ', 8); head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(2, 22); head.writeUInt32LE(sr, 24); head.writeUInt32LE(sr * 4, 28); head.writeUInt16LE(4, 32); head.writeUInt16LE(16, 34); head.write('data', 36); head.writeUInt32LE(pcm.length, 40);
  writeFileSync(`${process.env.WAV}/${name}.wav`, Buffer.concat([head, pcm]));
}
const args = process.argv.slice(2);
if (args[0] === '--shares') {
  const [part = 0, of = 1] = (args[1] ?? '').split('/').filter(Boolean).map(Number), all = [...OCEAN_SONGS, ...worldSongs().flatMap((w) => w.songs.map((s) => s.id)), ...Object.keys(GUEST_SONGS)].filter((id) => !process.env.ONLY || id.startsWith(process.env.ONLY)).filter((_, i) => i % of === part);
  for (const id of all) {
    const whole = render(id), rows = [0, 1, 2, 3].map((k) => { const lv = (v: number) => [0, 1, 2, 3].map((i) => i === k ? v : 1), off = render(id, { levels: lv(0) }), up = render(id, { levels: lv(2) }); return { off: +apart(whole, off).toFixed(1), up: +apart(whole, up).toFixed(1), louder: +(up.out - whole.out).toFixed(1) }; });
    console.log(JSON.stringify({ id, out: +whole.out.toFixed(1), off: rows.map((x) => x.off), up: rows.map((x) => x.up), louder: rows.map((x) => x.louder), cuts: whole.cuts }));
  }
} else for (const id of args) {
  const whole = render(id); wav(`${id}-original`, whole); console.log(`\n### ${id}  music${f(whole.music)} animals${f(whole.animals)} nature${f(whole.nature)} OUT${f(whole.out)}  cuts ${whole.cuts}`);
  const steps = [0, .25, .5, .75, 1];
  for (const [name, ask, own] of [['Music', (v: number) => ({ mix: { recording: v * 2 } }), 'music'], ['Animals', (v: number) => ({ mix: { animals: v * 2 } }), 'animals'], ['Nature', (v: number) => ({ mix: { ambience: natureFrom(v) } }), 'nature'], ['Noise', (v: number) => ({ noise: v }), 'noise']] as const)
    { const got = steps.map((v) => render(id, ask(v))); console.log(name.padEnd(9), 'itself', got.map((g) => f(g[own])).join(' '), '  all', got.map((g) => f(g.out)).join(' ')); }
  WHO.forEach((who, k) => {
    const got = steps.map((v) => render(id, { levels: [0, 1, 2, 3].map((i) => i === k ? v * 2 : 1) })), alone = render(id, { alone: k });
    console.log(who.padEnd(9), 'changed', got.map((g, i) => f(i === 2 ? -99 : apart(whole, g))).join(' '), '  all', got.map((g) => f(g.out)).join(' '), '  alone', f(alone.out));
    wav(`${id}-${who}-off`, got[0]); wav(`${id}-${who}-up`, got[4]); wav(`${id}-${who}-alone`, alone);
  });
}
