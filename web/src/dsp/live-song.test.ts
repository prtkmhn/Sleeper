import { afterEach, describe, expect, it, vi } from 'vitest';
import { alike, measure } from '../../scripts/measure';
import { computeSoundParams } from '../core/context';
import { DEFAULT_MIX } from '../core/mix';
import { modeById } from '../core/modes';
import { recipeToMode, sketchRecipe } from '../core/recipe';
import { OCEAN_SONGS, stageFor } from '../core/stage';
import { oceanMode, worldSongs } from '../core/worlds';
import { LullEngine } from './engine';
import { SamplerVoice } from './sampler';
import { testBank } from './testbank';

const SR = 16000, BLOCK = 160, bank = testBank(), songs = worldSongs().flatMap((w) => w.songs);
const song = (id: string) => oceanMode(modeById(id)), params = (id: string) => computeSoundParams(song(id), { hour: 14 }), byName = (name: string) => songs.find((s) => s.name === name)!.id;
/** The ocean's engine, without water. `play` it in seconds; `at` says what happens when. */
function ocean() {
  const e = new LullEngine(SR, 3), out: number[][] = [[], []]; let i = 0;
  e.setBank(bank); e.conduct({ kind: 'carry', on: true }); e.setTrims({ sea: 0 }, DEFAULT_MIX);
  const run = (seconds: number, bed?: (t: number) => number) => {
    const L = new Float32Array(BLOCK), R = new Float32Array(BLOCK), from = out[0].length;
    for (const end = i + seconds * SR; i < end; i += BLOCK) { e.bed.time = i / SR; const rec = bed && Float32Array.from({ length: BLOCK }, (_, k) => bed((i + k) / SR)); e.process(L, R, BLOCK, rec, rec); out[0].push(...L); out[1].push(...R); }
    return [Float32Array.from(out[0].slice(from)), Float32Array.from(out[1].slice(from))] as const;
  };
  return { e, run, start: (id: string) => { e.setMode(song(id), params(id)); e.play(); }, get now() { return i / SR; } };
}
const loud = (x: Float32Array, from: number, to: number) => { let s = 0; for (let i = Math.round(from * SR); i < to * SR; i++) s += x[i] * x[i]; return 10 * Math.log10(s / ((to - from) * SR) + 1e-12); };
afterEach(() => { vi.restoreAllMocks(); });

describe('the 85 songs of the worlds', () => {
  it('are all there, by place, each with a name, a reason and a water of its own', () => {
    expect(worldSongs().map((w) => [w.name, w.songs.length])).toEqual([['Reef', 9], ['Surface', 9], ['Forest', 9], ['Deep', 7], ['Ice Cave', 9], ['Fire Vents', 9], ['Open Ocean', 11], ['First Seas', 11], ['Quiet Garden', 11]]);
    expect(new Set(songs.map((s) => s.id)).size).toBe(85); expect(new Set(songs.map((s) => s.name)).size).toBe(85);
    for (const s of songs) { expect(s.why.length, s.name).toBeGreaterThan(8); expect(s.why).not.toMatch(/\b(bells?|harp|glockenspiel|marimba|chimes?)\b/i); expect(OCEAN_SONGS).toContain(song(s.id).home); }
  });
  it('are played by piano, strings, flute and clarinet, never above E5, and every one begins within three seconds', () => {
    const start = vi.spyOn(SamplerVoice.prototype, 'start');
    for (const s of songs) {
      start.mockClear(); const o = ocean(); o.start(s.id); const [l, r] = o.run(4), { orchestra } = song(s.id);
      expect(['piano', 'strings', 'flute', 'clarinet']).toContain(orchestra.melody); expect(orchestra).toMatchObject({ pad: 'strings', padBlend: 0 });
      for (const [inst, , midi, , attack] of start.mock.calls) { expect(['piano', 'strings', 'flute', 'clarinet'], s.name).toContain(inst); expect(midi, s.name).toBeLessThanOrEqual(76); expect(attack, s.name).toBeGreaterThanOrEqual(.12); }
      expect(start.mock.calls.length, s.name).toBeGreaterThan(0); expect(loud(l, 1, 4), s.name).toBeGreaterThan(-45); expect([l, r].some((x) => x.some((v) => Math.abs(v) > .85)), s.name).toBe(false);
    }
  }, 60_000);
  it('stand as loud as the recordings, without holes, clicks or anything sharp (all 85 for 40 s: scripts/world-songs.ts)', () => {
    const prints: number[][] = [];
    for (const name of ['Coral Clock', 'Woodland Tide', 'Desert Vent', 'Midnight Zone', 'Cabin Storm', 'Swell Breath']) {
      const o = ocean(); o.start(byName(name)); const m = measure(...o.run(20), SR); prints.push(m.print);
      expect(m.lufs, name).toBeGreaterThan(-25); expect(m.lufs, name).toBeLessThan(-13); expect(m.peak, name).toBeLessThan(.8); expect(m.high, name).toBeLessThan(-25); expect(m.rise, name).toBeLessThan(10); expect(m.hole, name).toBeLessThan(.5); expect(m.click, name).toBeLessThan(3.5);
    }
    prints.forEach((a, i) => prints.slice(i + 1).forEach((b) => expect(alike(a, b)).toBeLessThan(.97)));
  }, 60_000);
});

describe('how a song that is composed live comes and goes', () => {
  const tone = (from: number, to: number) => (t: number) => t < from || t > to ? 0 : .13 * Math.min(1, (t - from) / 2, (to - t) / 3) * Math.sin(2 * Math.PI * 220 * t);
  it('takes over from a recording and gives back to one without a hole or a jump', () => {
    const o = ocean(), id = byName('Swell Breath'), focus = computeSoundParams(modeById('focus'), { hour: 14 }), cue = (zero: number, to: number) => ({ zero, from: zero, to, notes: [[0, 4, 7]], beat: null });
    o.e.setBed({ cues: [cue(0, 13)], tempo: 60, wait: 0 }); o.e.setMode(modeById('focus'), focus); o.e.play(); const a = o.run(10, tone(-9, 13))[0];
    o.start(id); o.e.setBed({ cues: [], tempo: 0, wait: 0 }); const b = o.run(14, tone(-9, 13))[0];
    // The next recording needs four seconds to come.
    o.e.setMode(modeById('focus'), focus); o.e.setBed({ cues: [], tempo: 60, wait: 40 }); const c = o.run(4)[0];
    o.e.setBed({ cues: [cue(28, 99)], tempo: 60, wait: 0 }); const d = o.run(10, tone(28, 99))[0]; expect(o.e.bed.live).toBeUndefined();
    const x = Float32Array.from([...a, ...b, ...c, ...d]), steps = Array.from({ length: 36 }, (_, k) => loud(x, k + 1, k + 2)), usual = [...steps].sort((p, q) => p - q)[18];
    expect(Math.min(...steps)).toBeGreaterThan(usual - 11); expect(Math.max(...steps)).toBeLessThan(usual + 8); expect(measure(x, x, SR).click).toBeLessThan(3.5);
  }, 60_000);
  it('gives the animals its chord, and its beat where it has one', () => {
    const o = ocean(), id = byName('Coral Clock'); o.start(id); o.run(6);
    const cue = o.e.bed.live!, root = song(id).rootMidi, scale = song(id).scale.map((n) => (n + root) % 12);
    expect(o.e.bed.on).toBe(true); expect(cue.notes[0].length).toBeGreaterThan(1); for (const n of cue.notes.flat()) expect(scale).toContain(n);
    expect(cue.beat!.bpm).toBeCloseTo(params(id).tempo, 0); const before = o.e.bed.beats!; o.run(10); expect(o.e.bed.beats! - before).toBeCloseTo(10 * cue.beat!.bpm / 60, 0); expect(o.e.bed.piece).toBe(cue.from);
    o.start(byName('Swell Breath')); o.run(1); expect(o.e.bed.live!.beat).toBeNull();
  });
  it('waits while nothing plays, and says no farewell to somebody who does not listen', () => {
    const o = ocean(); o.start(byName('Frost Light')); o.run(6); const notes = o.e.bed.live; o.e.pause(); o.run(8); expect(o.e.isSilent).toBe(true); expect(loud(o.run(2)[0], 0, 2)).toBeLessThan(-80); expect(o.e.bed.live!.from).toBe(notes!.from);
    o.e.play(); expect(loud(o.run(4)[0], 2, 4)).toBeGreaterThan(-45); o.e.pause(); o.run(8);
    o.e.setMode(modeById('focus'), computeSoundParams(modeById('focus'), { hour: 14 })); o.run(1); expect(o.e.bed.live).toBeUndefined();
  });
  it('plays a song made from words the same way', () => {
    const { mode, realm, base } = recipeToMode(sketchRecipe('rain on a tin roof in kyoto')); void realm; void base;
    const live = { ...mode, home: 'rain', orchestra: { ...mode.orchestra, pad: 'strings' as const, padBlend: 0 } }, o = ocean(); o.e.setMode(live, computeSoundParams(live, { hour: 22 })); o.e.play(); const m = measure(...o.run(15), SR);
    expect(m.lufs).toBeGreaterThan(-26); expect(m.lufs).toBeLessThan(-14); expect(m.peak).toBeLessThan(.85); expect(stageFor(live.home)).toBeTruthy();
  });
});

describe('animals inside a live score, without any accompanying animals', () => {
  for (const [instrument, key] of [['strings','bass'], ['clarinet','pad'], ['piano','bells'], ['flute','arp']] as const) {
    it('removes only the original ' + instrument + ' samples', () => {
      const id = songs.find(s => song(s.id).orchestra.melody === instrument)!.id;
      const render = (mute: boolean, blank: boolean) => {
        const o = ocean(), samples = testBank();
        if (blank) for (const z of samples[instrument]!) z.data.fill(0);
        o.e.setBank(samples);
        o.e.setBends(true);
        o.e.setTrims({ sea: 0, [key]: mute ? 0 : 1 }, DEFAULT_MIX);
        o.start(id);
        return o.run(10)[0];
      };
      const original = render(false, false), muted = render(true, false), absent = render(false, true);
      // Compare waveform shape independently of the song's slow loudness matching.
      const similarity = (a: Float32Array, b: Float32Array) => {
        let xy = 0, xx = 0, yy = 0;
        for (let i = SR * 3; i < a.length; i++) {
          xy += a[i]*b[i]; xx += a[i]**2; yy += b[i]**2;
        }
        return xy / Math.sqrt(xx * yy);
      };
      expect(loud(Float32Array.from(original, (x,i) => x - muted[i]), 3, 10)).toBeGreaterThan(-65);
      expect(similarity(muted, absent)).toBeGreaterThan(.98);
    }, 30000);
  }
});

it('holds the live strings alone, restores the rest and leaves headroom for a boost', () => {
  const id = songs.find(s => song(s.id).orchestra.melody === 'strings')!.id;
  const render = (blank: boolean, boost: boolean) => {
    const o = ocean(), samples = testBank();
    if (blank) for (const z of samples.strings!) z.data.fill(0);
    o.e.setBank(samples);
    o.e.setBends(true);
    const solo = { bass: 1, pad: 0, bells: 0, arp: 0, sea: 0, monitorPlayer: 0 };
    o.e.setTrims(boost ? { bass: 2, sea: 0 } : solo, { ...DEFAULT_MIX, recording: 1, ambience: 0 });
    o.start(id);
    const held = o.run(7)[0];
    o.e.setTrims({ sea: 0 }, DEFAULT_MIX);
    const released = o.run(5)[0];
    return { held: loud(held, 3, 7), released: loud(released, 2, 5) };
  };
  const live = render(false, false), silent = render(true, false);
  expect(live.held).toBeGreaterThan(-55);
  expect(silent.held).toBeLessThan(-80);
  expect(silent.released).toBeGreaterThan(-65);
  const raised = render(false, true);
  expect(raised.held).toBeGreaterThan(live.held);
  expect(raised.held - live.held).toBeLessThan(6);
}, 60000);
