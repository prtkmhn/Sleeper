// Writes the recorded pieces of the two places far out, the Ice Cave and the Fire Vents: composed here, played by the real
// strings, piano, flute and clarinet of public/samples, in a large quiet room. Nothing in them is higher than D5.
// Usage: npx tsx scripts/far-songs.ts <folder> [piece]   ->  <folder>/ice-1.m4a … and what beds.json has to know about each.
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Rng } from '../src/core/rng';
import { FdnReverb } from '../src/dsp/primitives';
import { type InstrumentName, SamplerVoice, type Zone } from '../src/dsp/sampler';
import { loadNodeBank } from './node-bank';

type Chord = [seconds: number, notes: number[]];
/** A tune: when after the start of a chord, note, how long, how strong. One list for each chord. */
type Line = [at: number, midi: number, hold: number, vel: number][];
interface Piece { id: string; key: number; chords: Chord[]; lines: Partial<Record<Exclude<InstrumentName, 'strings'>, Line[]>>; /** How loud the held strings stand. */ pad: number }

// Chords by name, low to high. All of them lie in one key, so any piece may follow any other.
const G = [43, 50, 57, 59, 62], Em = [40, 47, 55, 59, 62], C = [48, 55, 59, 62, 64], D = [38, 50, 57, 62, 64], Bm = [47, 54, 57, 62], Am = [45, 52, 55, 60, 64], GB = [47, 50, 55, 62], CE = [40, 48, 55, 59], Dl = [38, 45, 52, 55], El = [40, 47, 52, 55], Al = [45, 52, 55, 60], Bl = [47, 50, 54, 57];

export const PIECES: Piece[] = [
  // Three notes down, and the last one is left hanging like a drop.
  { id: 'ice-1', key: 7, pad: .8, chords: [[11, G], [11, Em], [11, C], [10, D], [11, G], [10, Bm], [11, C], [10, GB], [12, Em], [11, C], [13, G]],
    lines: { piano: [
      [[3, 74, 3, .5], [5.6, 71, 3, .42], [8.1, 69, 3, .36]], [[2, 67, 4, .42]], [[2.6, 71, 3, .48], [5.2, 69, 3, .4], [7.8, 67, 3, .36]], [[2.4, 64, 4, .4], [7.2, 62, 3, .32]],
      [[2.6, 74, 3, .48], [5, 71, 3, .4], [7.6, 67, 3, .36]], [[3, 66, 4, .38]], [[1.8, 67, 3, .42], [4.4, 71, 3, .46], [7.2, 74, 3, .42]], [[2.6, 71, 3, .4], [6.4, 69, 3, .34]],
      [[2.4, 67, 4, .4], [7.4, 64, 3, .32]], [[2.8, 71, 3, .42], [6, 67, 3, .36]], [[2.6, 69, 4, .36], [6.8, 67, 4, .3]] ] } },
  // A flute far off in the blue. Long breaths, and rests as long as they are.
  { id: 'ice-2', key: 7, pad: .9, chords: [[12, C], [12, G], [11, Am], [12, Em], [12, C], [11, D], [12, G], [12, Bm], [12, C], [13, G]],
    lines: { flute: [
      [[2.4, 67, 3.4, .42], [6.4, 71, 4.2, .46]], [[2.6, 69, 5.5, .42]], [[2.4, 64, 3, .4], [6, 67, 4, .42]], [[2.2, 71, 5.5, .44]],
      [[2.6, 74, 3.2, .44], [6.4, 71, 4, .42]], [[2.4, 69, 5.5, .4]], [[2.6, 67, 3, .4], [6.2, 62, 4.2, .38]], [[3, 66, 5, .38]], [[2.4, 67, 3, .4], [6, 64, 4.2, .38]], [[2.6, 62, 6, .34]] ],
    piano: [[[.6, 48, 5, .34]], [[.6, 50, 5, .32]], [[.6, 52, 5, .32]], [[.6, 47, 5, .32]], [[.6, 48, 5, .34]], [[.6, 50, 5, .32]], [[.6, 50, 5, .32]], [[.6, 47, 5, .3]], [[.6, 48, 5, .32]], [[.6, 50, 5, .3]]] } },
  // Water dripping in the back of the cave: broken chords, slow and uneven.
  { id: 'ice-3', key: 7, pad: .72, chords: [[10, G], [10, C], [10, Em], [10, D], [10, G], [10, C], [10, Am], [10, GB], [10, C], [10, Em], [12, G]],
    lines: { piano: [
      [[.8, 50, 4, .36], [2.4, 59, 4, .34], [4.1, 62, 4, .38], [6.6, 69, 3, .36]], [[.8, 48, 4, .36], [2.6, 59, 4, .34], [4.2, 64, 4, .38], [7, 67, 3, .34]],
      [[.8, 52, 4, .34], [2.3, 59, 4, .34], [4, 62, 4, .36], [6.4, 67, 3, .36]], [[.8, 50, 4, .34], [2.5, 57, 4, .34], [4.4, 64, 4, .36]],
      [[.8, 50, 4, .36], [2.3, 57, 4, .32], [3.9, 62, 4, .38], [6.2, 71, 3, .38]], [[.8, 48, 4, .34], [2.5, 55, 4, .34], [4.1, 64, 4, .36], [6.8, 71, 3, .36]],
      [[.8, 52, 4, .34], [2.4, 60, 4, .34], [4.3, 64, 4, .36], [6.9, 67, 3, .34]], [[.8, 50, 4, .34], [2.6, 59, 4, .32], [4.6, 62, 4, .34]],
      [[.8, 48, 4, .34], [2.4, 59, 4, .32], [4.2, 62, 4, .34], [6.8, 67, 3, .32]], [[.8, 52, 4, .32], [2.6, 59, 4, .32], [4.8, 62, 4, .32]], [[.8, 50, 5, .32], [2.8, 57, 5, .3], [5, 59, 5, .3]] ] } },
  // Only the strings, turning one voice at a time.
  { id: 'ice-4', key: 7, pad: 1, chords: [[13, G], [13, [43, 50, 55, 59, 64]], [13, C], [13, [48, 55, 57, 62, 64]], [13, Em], [13, [40, 47, 55, 57, 62]], [13, D], [13, GB], [15, G]], lines: {} },
  // Two notes that lean on each other, on a clarinet, over a glow.
  { id: 'fire-1', key: 4, pad: .85, chords: [[12, El], [11, CE], [12, Al], [11, El], [11, Bl], [12, CE], [11, Dl], [12, El], [13, El]],
    lines: { clarinet: [
      [[2.6, 59, 3.4, .44], [6.4, 55, 4.4, .42]], [[2.4, 60, 3, .42], [5.8, 59, 4, .42]], [[2.4, 64, 3.2, .42], [6, 60, 4.6, .42]], [[2.6, 59, 5, .42]],
      [[2.4, 62, 3, .42], [5.8, 57, 4, .4]], [[2.4, 55, 3.2, .42], [6, 59, 4.6, .4]], [[2.6, 57, 3, .4], [6, 55, 4, .4]], [[2.6, 52, 6, .4]], [[3, 55, 3, .36], [6.4, 52, 5, .34]] ] } },
  // A piano left alone by the embers.
  { id: 'fire-2', key: 4, pad: .74, chords: [[11, El], [11, Al], [11, CE], [11, Bl], [11, El], [11, CE], [11, Al], [11, Dl], [11, El], [12, El]],
    lines: { piano: [
      [[1, 47, 5, .4], [4, 59, 4, .42], [6.8, 55, 4, .36]], [[1, 45, 5, .38], [4.2, 60, 4, .42], [7, 64, 3, .4]], [[1, 48, 5, .38], [4, 64, 4, .42], [6.6, 59, 4, .38]], [[1, 47, 5, .36], [4.4, 62, 4, .4]],
      [[1, 40, 5, .4], [4, 59, 4, .4], [6.8, 64, 4, .4]], [[1, 48, 5, .38], [4.2, 67, 3, .42], [7, 64, 3, .36]], [[1, 45, 5, .38], [4.2, 60, 4, .38], [7.2, 59, 3, .34]], [[1, 50, 5, .36], [4.4, 57, 4, .38]],
      [[1, 47, 5, .38], [4.2, 55, 4, .38], [7.2, 59, 3, .34]], [[1.4, 52, 6, .34], [5.4, 55, 5, .3]] ] } },
  // The rock itself, breathing out.
  { id: 'fire-3', key: 4, pad: 1, chords: [[14, El], [13, [40, 47, 54, 59]], [14, CE], [13, [45, 52, 55, 59]], [14, Al], [13, [38, 45, 50, 57]], [14, El], [16, El]], lines: {} },
  // Clarinet and piano, each waiting for the other.
  { id: 'fire-4', key: 4, pad: .76, chords: [[12, Al], [11, El], [12, CE], [11, GB], [12, Al], [11, Bl], [12, CE], [11, El], [13, El]],
    lines: { piano: [
      [[1, 45, 5, .38], [3.4, 60, 4, .4]], [[1, 47, 5, .36], [3.4, 59, 4, .38]], [[1, 48, 5, .38], [3.6, 64, 4, .4]], [[1, 47, 5, .36], [3.6, 62, 4, .38]],
      [[1, 45, 5, .38], [3.4, 64, 4, .4]], [[1, 47, 5, .36], [3.6, 57, 4, .36]], [[1, 48, 5, .36], [3.6, 59, 4, .38]], [[1, 40, 5, .38], [3.8, 55, 4, .34]], [[1.4, 47, 6, .34]] ],
    clarinet: [[[6, 57, 4.8, .4]], [[5.8, 55, 4, .4]], [[6, 60, 2.4, .4], [8.8, 59, 3, .4]], [[5.8, 57, 4, .38]], [[6, 60, 4.8, .4]], [[5.8, 62, 2.4, .38], [8.4, 59, 2.6, .36]], [[6, 55, 4.8, .38]], [[6, 52, 4, .36]], [[4.6, 55, 3, .32], [8, 52, 4, .3]]] } },
];

const SR = 48000, ROOM = 6, RATE = 24000;
/** How loud a zone was recorded, where it is held, so that every note stands the same. */
const heights = new Map<Zone, number>();
function height(z: Zone, plucked: boolean) {
  let h = heights.get(z);
  if (h === undefined) {
    const a = plucked ? 0 : z.loopStart ?? 0, b = plucked ? .5 * z.rate : z.loopEnd ?? z.data.length;
    let s = 0; for (let i = a | 0; i < b; i++) s += z.data[i] ** 2;
    heights.set(z, h = Math.max(.02, Math.sqrt(s / (b - a))));
  }
  return h;
}

export function compose(p: Piece, bank: ReturnType<typeof loadNodeBank>) {
  const rng = new Rng([...p.id].reduce((h, c) => h * 31 + c.charCodeAt(0) | 0, 7) >>> 0), seconds = p.chords.reduce((s, c) => s + c[0], 0), n = Math.round((seconds + ROOM) * SR), L = new Float64Array(n), R = new Float64Array(n);
  const say = (inst: InstrumentName, zone: Zone, midi: number, at: number, hold: number, attack: number, release: number, gain: number, vel: number, pan: number, bright: number) => {
    const v = new SamplerVoice(SR), i0 = Math.round(at * SR), g = gain / height(zone, inst === 'piano');
    v.start(inst, zone, midi, vel, attack, hold, release, pan, bright, 9, 0);
    if (inst !== 'piano') v.skip(inst === 'strings' ? .25 : .08);
    for (let i = i0; i < n && v.active; i++) { v.tick(); L[i] += v.outL * g; R[i] += v.outR * g; }
  };
  let at = 0, before: number[] = [];
  const held = new Map<number, number>();
  p.chords.forEach(([long, notes], k) => {
    notes.forEach((midi, i) => {
      // A voice two chords share goes on; only the others change, one after the other.
      if (before.includes(midi) && k) return;
      let until = at + long; for (let j = k + 1; j < p.chords.length && p.chords[j][1].includes(midi); j++) until += p.chords[j][0];
      const wait = k ? i * .35 + rng.range(0, .3) : i * .12, from = at + wait, pan = (i / Math.max(1, notes.length - 1) - .5) * 1.2, near = [...bank.strings!].sort((a, b) => Math.abs(a.midi - midi) - Math.abs(b.midi - midi));
      // Two players on each voice, on two different recordings.
      for (const [q, z] of near.slice(0, 2).entries()) say('strings', z, midi + (q ? .04 : -.03), from + q * .13, until - from + 1.6, k ? 3.2 : 1.3, 6, .05 * p.pad * (midi < 45 ? .8 : 1), .6, Math.max(-1, Math.min(1, pan + (q ? .25 : -.25))), .5);
      held.set(midi, until);
    });
    before = notes;
    for (const [inst, all] of Object.entries(p.lines) as [InstrumentName, Line[]][]) for (const [t, midi, hold, vel] of all[k] ?? []) {
      const zones = [...bank[inst]!].sort((a, b) => Math.abs(a.midi - midi) - Math.abs(b.midi - midi)), piano = inst === 'piano', soft = .5 + vel;
      say(inst, zones[0], midi, at + t + rng.range(-.07, .07), hold, piano ? .07 : .55, piano ? 2.6 : 1.8, (piano ? .115 : .075) * soft, .5 + .4 * vel, piano ? (midi - 60) / 40 : inst === 'flute' ? .25 : -.2, .42);
    }
    at += long;
  });
  // The room: large, dark and slow.
  const room = new FdnReverb(SR), wet = new Float64Array(2); room.feedback = .93; room.setDamping(2400);
  for (let i = 0; i < n; i++) { room.tick((L[i] + R[i]) * .5, wet); L[i] = L[i] * .72 + wet[0] * .62; R[i] = R[i] * .72 + wet[1] * .62; }
  // What sounds, two seconds at a time: the held chord from its root, then the tune.
  const notes: number[][] = []; at = 0;
  for (let t = 0; t < seconds; t += 2) {
    let k = 0, s = 0; while (k < p.chords.length - 1 && t + 1 >= s + p.chords[k][0]) s += p.chords[k++][0];
    const chord = p.chords[k][1], sung = Object.values(p.lines).flatMap((all) => (all![k] ?? []).filter(([a, , hold]) => s + a < t + 2 && s + a + hold > t).map(([, m]) => m));
    notes.push([...new Set([...chord, ...sung].map((m) => ((m - p.key) % 12 + 12) % 12))]);
  }
  return { L, R, seconds, notes };
}

/** How loud it is as people hear it (BS.1770, without its gate). */
function lufs(x: Float64Array[], sr: number) {
  const bq = (b: number[], a: number[]) => (y: Float64Array) => { const o = new Float64Array(y.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < y.length; i++) { const v = b[0] * y[i] + b[1] * x1 + b[2] * x2 - a[0] * y1 - a[1] * y2; x2 = x1; x1 = y[i]; y2 = y1; y1 = v; o[i] = v; } return o; };
  if (sr !== 48000) throw new Error('48 kHz only');
  const shelf = bq([1.53512485958697, -2.69169618940638, 1.19839281085285], [-1.69065929318241, .73248077421585]), high = bq([1, -2, 1], [-1.99004745483398, .99007225036621]);
  return -.691 + 10 * Math.log10(x.reduce((s, c) => { const y = high(shelf(c)); return s + y.reduce((a, b) => a + b * b, 0) / y.length; }, 0));
}

/** Warmer: a little more below, a little less above. The vents are darker than the ice. */
const TONE = { ice: 'bass=g=2.5:f=170,treble=g=-4:f=2400', fire: 'bass=g=3:f=150,treble=g=-7:f=2000' };
const pcm = (n: number, at: (i: number, c: number) => number) => { const b = Buffer.alloc(n * 8); for (let i = 0; i < n; i++) { b.writeFloatLE(at(i, 0), i * 8); b.writeFloatLE(at(i, 1), i * 8 + 4); } return b; };
const ff = (input: Buffer, args: string[]) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'f32le', '-ar', String(SR), '-ac', '2', '-i', '-', ...args], { input, maxBuffer: 1 << 30 });

if (process.argv[1]?.endsWith('far-songs.ts')) {
  const out = process.argv[2], only = process.argv[3], bank = loadNodeBank(new URL('../public/samples', import.meta.url).pathname);
  for (const p of PIECES.filter((q) => !only || q.id === only)) {
    const { L, R, seconds, notes } = compose(p, bank), n = Math.round(seconds * SR), all = n + SR;
    const raw = ff(pcm(all, (i, c) => (c ? R : L)[i]), ['-af', TONE[p.id.startsWith('ice') ? 'ice' : 'fire'], '-f', 'f32le', '-']), at = (i: number, c: number) => raw.readFloatLE(i * 8 + c * 4);
    const g = 10 ** ((-20 - lufs([0, 1].map((c) => Float64Array.from({ length: n }, (_, i) => at(i, c))), SR)) / 20);
    let peak = 0;
    // Its last second goes out; the player never lets anybody hear so far.
    const fade = (i: number) => Math.min(1, i / (SR * .02), (all - i) / SR);
    ff(pcm(all, (i, c) => { const v = at(i, c) * g * fade(i); peak = Math.max(peak, Math.abs(v)); return v; }), ['-ar', String(RATE), '-c:a', 'aac', '-b:a', '80k', join(out, `${p.id}.m4a`)]);
    writeFileSync(join(out, `${p.id}.json`), JSON.stringify({ file: `${p.id}.m4a`, seconds: seconds + 1, start: .4, end: seconds, gain: 1, rate: RATE, beat: null, notes, from: 'Composed for Lull (web/scripts/far-songs.ts), played by the CC0 instruments of VSCO-2', source: 'https://github.com/sgossner/VSCO-2-CE' }));
    console.log(p.id, `${seconds} s`, `peak ${peak.toFixed(2)}`, `gain ${(20 * Math.log10(g)).toFixed(1)} dB`);
  }
}
