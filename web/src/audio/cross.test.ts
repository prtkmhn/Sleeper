import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { BedPlan } from '../dsp/bed';
import { Beds, type BedFile, type BedHost, type BedPiece } from './beds';
import { clashOf, crossing, makeup } from './cross';

const db = (x: number) => 20 * Math.log10(x);

describe('two songs at once', () => {
  it('stay equally loud together, and never have two bright halves', () => {
    for (const clash of [0, .5, 1]) for (let x = 0; x <= 1.0001; x += .01) {
      const [a, b] = crossing(x, clash);
      expect(a.level ** 2 + b.level ** 2).toBeCloseTo(1, 6);
      expect(Math.min(a.cut, b.cut)).toBeLessThan(500);
      // It is the same way back.
      const [c, d] = crossing(1 - x, clash);
      expect([c.level, c.cut, d.level, d.cut].map((v) => +v.toFixed(3))).toEqual([b.level, b.cut, a.level, a.cut].map((v) => +v.toFixed(3)));
    }
    expect(crossing(0, 1)[0]).toEqual({ level: 1, cut: 24000 });
  });
  it('hardly overlap where they do not fit', () => {
    const both = (clash: number) => { let n = 0; for (let x = 0; x <= 1; x += .001) { const [a, b] = crossing(x, clash); if (Math.min(a.level, b.level) > .3) n++; } return n / 1000; };
    expect(both(0)).toBeGreaterThan(.55);
    expect(both(1)).toBeLessThan(.25);
  });
  it('lifts a darkened recording by what it lost, and an open one not at all', () => {
    expect(makeup([8, 4, 1, .2], 24000)).toBe(1);
    expect(db(makeup([8, 4, 1, .2], 320))).toBeCloseTo(8, 6);
    expect(db(makeup([8, 4, 1, .2], 640))).toBeCloseTo(4, 6);
    expect(makeup(undefined, 320)).toBe(1);
  });
  it('knows notes and beats that fight', () => {
    const p = (notes: number[], bpm?: number): BedPiece => ({ file: 'x', start: 0, end: 60, notes: Array.from({ length: 30 }, () => notes), beat: bpm ? { bpm, first: 0 } : null });
    expect(clashOf(p([0, 4, 7]), 0, 0, p([0, 4, 7]), 0, 0)).toBe(0);
    expect(clashOf(p([0, 4, 7]), 0, 0, p([0, 4, 7]), 1, 0)).toBe(1);
    expect(clashOf(p([0, 4, 7], 80), 0, 0, p([0, 4, 7], 100), 0, 0)).toBe(.25);
  });
});

// ---- the player, on a clock of its own
class Param {
  value = 1; aims: { v: number; t: number; c: number }[] = []; curves: { c: Float32Array; t: number; d: number }[] = []; lines: { from: number; to: number; t: number; d: number }[] = []; private last = { v: 1, t: 0 };
  setValueAtTime(v: number, t: number) { this.last = { v, t }; this.lines.push({ from: v, to: v, t, d: 1e-9 }); }
  linearRampToValueAtTime(v: number, t: number) { this.lines.push({ from: this.last.v, to: v, t: this.last.t, d: t - this.last.t }); }
  setTargetAtTime(v: number, t: number, c: number) { this.aims.push({ v, t, c }); }
  cancelScheduledValues(t: number) { this.curves = this.curves.filter((e) => e.t < t); }
  setValueCurveAtTime(c: Float32Array, t: number, d: number) { this.curves.push({ c, t, d }); }
  at(t: number) {
    let v = this.value;
    for (let i = 0; i < this.aims.length; i++) { const a = this.aims[i]; if (a.t > t) break; const until = Math.min(t, this.aims[i + 1]?.t ?? t); v = a.v + (v - a.v) * Math.exp(-(until - a.t) / a.c); }
    for (const e of [...this.curves].sort((a, b) => a.t - b.t)) if (t >= e.t) v = e.c[Math.round(Math.min(1, (t - e.t) / e.d) * (e.c.length - 1))];
    for (const l of this.lines) if (t >= l.t) v = l.from + (l.to - l.from) * Math.min(1, (t - l.t) / l.d);
    return v;
  }
}
class Node { gain = new Param(); frequency = new Param(); Q = new Param(); type = ''; next?: Node; constructor(public context: Clock) {} connect(n: Node) { this.next = n; } /** What has been played stays to be looked at. */ disconnect() {} }
class Clock {
  currentTime = 0; sampleRate = 48000; played: { file: string; at: number; offset: number; until: number; out?: Node }[] = [];
  createGain() { return new Node(this); }
  createBiquadFilter() { return new Node(this); }
  createBufferSource() {
    let mine: Clock['played'][number] | undefined, out: Node | undefined;
    const s = { buffer: undefined as { file: string } | null | undefined, connect: (n: Node) => { out = n; }, disconnect() {},
      start: (at: number, offset: number) => { this.played.push(mine = { file: s.buffer!.file, at, offset, until: Infinity, out }); }, stop: (t = this.currentTime) => { if (mine) mine.until = Math.min(mine.until, Math.max(t, this.currentTime)); } };
    return s;
  }
}
const real = JSON.parse(readFileSync('public/beds/beds.json', 'utf8')) as BedFile;
async function ocean(song = 'focus', slow = 0) {
  const clock = new Clock(), plans: BedPlan[] = [], leans: [string, number][] = [];
  const host: BedHost = { list: async () => real, fetch: async (p) => { if (slow) await new Promise<void>((done) => { waits.push({ at: clock.currentTime + slow, done }); }); return p.file as unknown as ArrayBuffer; },
    decode: async (file, rate) => ({ file, length: 60 * rate, numberOfChannels: 2, sampleRate: rate, getChannelData: () => new Float32Array(0) }) as unknown as AudioBuffer };
  const waits: { at: number; done(): void }[] = [], beds = new Beds((p) => plans.push(p), host, () => .5, () => undefined);
  beds.onLean = (id, share) => leans.push([id, share]);
  beds.blend(true);
  let most = 0;
  const run = async (seconds: number, each?: () => void) => {
    for (const end = clock.currentTime + seconds; clock.currentTime < end - 1e-9; clock.currentTime += .05) {
      for (const w of waits.splice(0)) if (w.at <= clock.currentTime) w.done(); else waits.push(w);
      each?.(); beds.tick(); for (let i = 0; i < 12; i++) await Promise.resolve();
      most = Math.max(most, beds.status.decoded);
    }
  };
  await beds.load(); beds.attach(clock as unknown as BaseAudioContext, {} as AudioNode); beds.choose(song); beds.play();
  await run(12);
  /** How loud each song is at a time, as power, without what the darkening is lifted by. */
  const loud = (t: number) => {
    const by: Record<string, number> = {};
    for (const p of clock.played) if (t >= p.at && t < p.until) {
      let v = 1; for (let n: Node | undefined = p.out; n; n = n.next) if (!n.type) v *= n.gain?.at(t) ?? 1;
      const name = p.file.replace(/-\d+\.m4a/, ''), tone = p.out!.next!.next!.next;
      if (tone?.type) { const piece = real.songs[name].pieces.find((q) => q.file === p.file)!; v /= makeup(piece.dark, tone.frequency.at(t)); }
      by[name] = (by[name] ?? 0) + v * v;
    }
    return by;
  };
  return { clock, beds, plans, leans, run, loud, most: () => most };
}
const sum = (by: Record<string, number>) => Object.values(by).reduce((a, b) => a + b, 0);

describe('swimming from place to place', () => {
  it('knows of every recording how much quieter it gets without its bright half', () => {
    for (const { pieces } of Object.values(real.songs)) for (const p of pieces) { expect(p.dark).toHaveLength(4); for (let i = 0; i < 3; i++) expect(p.dark![i]).toBeGreaterThanOrEqual(p.dark![i + 1]); }
  });
  it('lets the next song in slowly, makes it the song that plays, and is never louder, softer or sudden', async () => {
    const o = await ocean(), from = o.clock.currentTime;
    let share = 0;
    await o.run(16, () => { share = Math.min(.5, share + .004); o.beds.near('uplift', share); });
    o.beds.choose('uplift');
    await o.run(16, () => { share = Math.min(1, share + .004); o.beds.near('focus', 1 - share); });
    const at = (t: number) => o.loud(t);
    let before = at(from);
    for (let t = from + .05; t < from + 32; t += .05) {
      const now = at(t);
      expect(Math.abs(10 * Math.log10(sum(now)))).toBeLessThan(.8);
      for (const k of ['focus', 'uplift']) expect(Math.abs(Math.sqrt(now[k] ?? 0) - Math.sqrt(before[k] ?? 0))).toBeLessThan(.06);
      before = now;
    }
    expect(at(from + 1).uplift ?? 0).toBeLessThan(.05);
    expect(at(o.clock.currentTime).uplift).toBeGreaterThan(.95);
    expect(o.beds.status.song).toBe('uplift');
    expect(o.leans.length).toBeLessThan(80);
  });
  it('goes back without starting again, also after you were all the way out', async () => {
    const o = await ocean(), files = () => o.clock.played.filter((p) => p.file.startsWith('focus')).length, n = files();
    await o.run(8, () => o.beds.near('uplift', .4));
    await o.run(14, () => o.beds.near('uplift', 0));
    expect(files()).toBe(n);
    expect(o.beds.status.beside).toBeUndefined();
    const left = o.clock.played.find((p) => p.file.startsWith('uplift'))!, second = o.clock.currentTime - left.at + left.offset;
    await o.run(3, () => o.beds.near('uplift', .3));
    const again = o.clock.played.filter((p) => p.file.startsWith('uplift') && p.at <= o.clock.currentTime).at(-1)!;
    expect(again.file).toBe(left.file);
    expect(again.offset).toBeGreaterThan(5);
    expect(again.offset).toBeLessThan(second);
  });
  it('holds three recordings at most, and two again when the border is behind you', async () => {
    const o = await ocean();
    for (const [a, b] of [['uplift', 'focus'], ['recovery', 'uplift'], ['deeperfocus', 'recovery'], ['ice', 'deeperfocus'], ['fire', 'ice']]) {
      await o.run(20, () => o.beds.near(a, .5)); o.beds.choose(a); await o.run(20, () => o.beds.near(b, .2)); await o.run(25, () => o.beds.near('', 0));
      expect(o.beds.status.decoded).toBeLessThanOrEqual(2);
    }
    expect(o.most()).toBeLessThanOrEqual(3);
  });
  it('waits with the old song when the next one is slow to come', async () => {
    const o = await ocean('sleep', 7), t0 = o.clock.currentTime;
    o.beds.choose('rain');
    await o.run(30);
    for (let t = t0; t < t0 + 30; t += .1) expect(sum(o.loud(t))).toBeGreaterThan(.8);
    expect(o.loud(t0 + 5).sleep).toBeGreaterThan(.98);
    expect(o.loud(t0 + 29).rain).toBeGreaterThan(.98);
  });
  it('takes many quick wishes without a jump, and ends with the last one', async () => {
    const o = await ocean('wake', 1);
    for (const id of ['move', 'skipping', 'ocean', 'study', 'relax', 'ice']) { o.beds.choose(id); await o.run(1.3); }
    await o.run(25);
    expect(o.beds.status.song).toBe('ice');
    expect(o.loud(o.clock.currentTime).ice).toBeGreaterThan(.98);
    expect(o.most()).toBeLessThanOrEqual(5);
    for (let t = 12.2; t < o.clock.currentTime; t += .05) for (const k of ['wake', 'move', 'skipping', 'ocean', 'study', 'relax', 'ice']) expect(Math.abs(Math.sqrt(o.loud(t)[k] ?? 0) - Math.sqrt(o.loud(t - .05)[k] ?? 0))).toBeLessThan(.2);
  });
  it('tells the engine which notes belong to which song', async () => {
    const o = await ocean();
    await o.run(8, () => o.beds.near('uplift', .4));
    const cues = o.plans.at(-1)!.cues;
    expect(cues.some((c) => c.guest)).toBe(true);
    expect(cues.some((c) => !c.guest)).toBe(true);
    expect(o.leans.at(-1)![0]).toBe('uplift');
  });
  it('picks up both songs after a pause', async () => {
    const o = await ocean();
    await o.run(12, () => o.beds.near('uplift', .4));
    o.beds.hold(); o.clock.currentTime += 60; o.beds.play(); await o.run(4, () => o.beds.near('uplift', .4));
    const now = o.loud(o.clock.currentTime);
    expect(sum(now)).toBeGreaterThan(.85); expect(now.uplift).toBeGreaterThan(.2);
  });
});
