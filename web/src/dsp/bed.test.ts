import { describe, expect, it } from 'vitest';
import { computeSoundParams } from '../core/context';
import { modeById } from '../core/modes';
import '../core/guests';
import { oceanMode } from '../core/worlds';
import { Bed, LIMITS, TOP, type BedPlan } from './bed';
import { LullEngine } from './engine';
import { StageNote } from './stage-note';
import { scoreFor } from './score';
import { STAGE_IDS, stageFor } from '../core/stage';
import type { Parts } from '../core/voices';
import type { Part } from '../core/types';

const SR = 16000, N = 128, chords = [[7, 11, 2], [4, 7, 11]];
const plan = (seconds: number): BedPlan => ({ tempo: 80, wait: 0, cues: [{ zero: 0, from: 0, to: seconds, beat: null, notes: Array.from({ length: seconds / 2 }, (_, i) => chords[(i >> 2) % 2]) }] });

/** A song over a steady tone. `each` runs every block, before it is rendered. */
function play(id: string, seconds: number, tide: number, bed: BedPlan | null, each: (e: LullEngine, t: number) => void = () => {}) {
  const e = new LullEngine(SR, 5), mode = modeById(id), l = new Float32Array(N), r = new Float32Array(N), inL = new Float32Array(N), inR = new Float32Array(N), out: number[] = [];
  e.setMode(mode, computeSoundParams(mode, { hour: 14 }));
  if (bed) e.setBed(bed);
  e.conduct({ kind: 'tide', amount: tide });
  e.play();
  for (let i = 0; i < seconds * SR / N; i++) {
    const t = i * N / SR;
    for (let k = 0; k < N; k++) inL[k] = inR[k] = bed?.cues.length ? 0.1 * Math.sin(2 * Math.PI * 196 * (t + k / SR)) : 0;
    e.bed.time = t;
    each(e, t);
    e.process(l, r, N, inL, inR);
    out.push(...l);
  }
  return { e, out };
}
/** Every note the animals start, with its time and softest attack. */
function listen<T>(run: (now: (t: number) => void) => T) {
  const notes: { t: number; inst: string; midi: number; soft: number; hold: number }[] = [], start = StageNote.prototype.start;
  let at = 0;
  StageNote.prototype.start = function (this: StageNote, ...a: Parameters<typeof start>) { notes.push({ t: at, inst: a[1], midi: a[2], soft: a[9] ?? 0, hold: a[6] }); return start.apply(this, a); };
  try { return { result: run((t) => { at = t; }), notes }; } finally { StageNote.prototype.start = start; }
}

it('goes on with the song as it is written when no more recording comes, however long nobody answers', () => {
  // The page may be asleep in a pocket: it schedules nothing any more, and the engine is alone.
  const e = new LullEngine(SR, 5), mode = oceanMode(modeById('g-stillwater-1')), l = new Float32Array(N), r = new Float32Array(N), tone = new Float32Array(N), off = new Float32Array(N), tens: number[] = [];
  e.conduct({ kind: 'carry', on: true }); e.setBends(true); e.setMode(mode, computeSoundParams(mode, { hour: 2, sessionMinutes: 0 })); e.setBed(plan(20)); e.play();
  for (let i = 0, s = 0; i < 150 * SR / N; i++) {
    const t = i * N / SR; for (let k = 0; k < N; k++) tone[k] = .1 * Math.sin(2 * Math.PI * 196 * (t + k / SR));
    e.bed.time = t; e.process(l, r, N, t < 20 ? tone : off, t < 20 ? tone : off); for (const v of l) s += v * v;
    if ((i + 1) % (10 * SR / N) === 0) { tens.push(10 * Math.log10(s / 10 / SR + 1e-12)); s = 0; }
  }
  expect(tens).toHaveLength(15); expect(Math.min(...tens.slice(4))).toBeGreaterThan(-42);
});

describe('animals over recorded music', () => {
  it('plays only fitting notes, softly, below C6 and never more than the song allows', () => {
    for (const [id, tide] of [['sleep', 0.6], ['focus', 1], ['move', 1]] as const) {
      const { notes } = listen(now => play(id, 150, tide, plan(150), (_, t) => now(t))), tune = notes.filter(n => n.inst !== 'beat');
      expect(tune.length).toBeGreaterThan(4);
      for (const n of tune) {
        expect(n.midi).toBeLessThanOrEqual(TOP);
        expect(n.soft).toBeGreaterThanOrEqual(0.06);
        // Only a short passing note may leave the chord, and even that one stays in the song's own scale.
        const { root, scale } = scoreFor(stageFor(id)!), fits = chords[(Math.floor(n.t / 2) >> 2) % 2];
        if (n.hold > .7) expect(fits).toContain(n.midi % 12);
        else expect([...fits, ...scale.map(d => (root + d) % 12)]).toContain(n.midi % 12);
        expect(tune.filter(o => o.t >= n.t && o.t < n.t + 60).length).toBeLessThanOrEqual(LIMITS[id]);
      }
      const passing = tune.filter(n => !chords[(Math.floor(n.t / 2) >> 2) % 2].includes(n.midi % 12));
      expect(passing.length).toBeLessThan(tune.length * .2);
    }
  });

  it('adds layers from calm to full', () => {
    const at = (id: string, tide: number) => play(id, 12, tide, plan(12)).e.telemetry.layers;
    expect(at('focus', 0.1)).toBe('bed');
    expect(at('focus', 0.5)).toBe('bed fish');
    expect(at('focus', 1)).toBe('bed fish bass');
    expect(at('study', 1)).toBe('bed fish bass beat');
    expect(listen(() => play('focus', 40, 0.1, plan(40))).notes).toEqual([]);
  });

  it('answers a tap at once, then lets the animal come forward and go back slowly', () => {
    const gains: number[][] = [];
    const { notes } = listen(now => play('focus', 60, 0.1, plan(60), (e, t) => {
      now(t);
      if (Math.abs(t - 20) < N / SR / 2) e.conduct({ kind: 'feature', part: 'bells' });
      if (Math.abs(t - 24) < N / SR / 2) e.conduct({ kind: 'feature', part: 'arp' });
      const band = e.band as unknown as { seats: { part: string; front: number }[] };
      gains.push([...band.seats.map(s => s.front), 10 ** (Math.min(0, (e.band as unknown as { bedLift: number }).bedLift) / 20)]);
    }));
    expect(notes[0].t).toBeGreaterThanOrEqual(19.9);
    expect(notes[0].t).toBeLessThan(20.02);
    const db = gains.map(g => g.map(x => 20 * Math.log10(x))), step = N / SR;
    const when = (t: number) => db[Math.round(t / step)];
    // Forward and back within a fifth of a second, never in one jump; home again slowly.
    for (let i = 1; i < db.length; i++) db[i].forEach((x, k) => expect(Math.abs(x - db[i - 1][k])).toBeLessThan(25 * step));
    expect(Math.abs(when(34).at(-1)! - when(33).at(-1)!)).toBeLessThan(1);
    expect(Math.min(...db[Math.round(20.25 / step)])).toBeCloseTo(-4, 1);
    expect(Math.max(...when(23))).toBeGreaterThan(2.5);
    expect(Math.min(...when(23))).toBeGreaterThan(-4.01);
    expect(when(23).at(-1)).toBeCloseTo(-4, 1);
    for (const x of when(59)) expect(x).toBeCloseTo(0, 1);
  });

  it('steps the music and the water back while a finger leads an animal, and brings them back after', () => {
    const behind: number[] = [];
    play('ocean', 30, 0.5, plan(30), (e, t) => {
      const on = (s: number) => Math.abs(t - s) < N / SR / 2, band = e.band!;
      if (on(5)) e.conduct({ kind: 'lead', part: band.score.order[0], x: 0, y: 0, strength: 1 });
      if (on(9)) e.conduct({ kind: 'endLead', part: band.score.order[0] });
      if (on(4.9) || on(5.3) || on(8) || on(20)) behind.push(20 * Math.log10(band.behind));
    });
    expect(behind[0]).toBeGreaterThan(-.8);
    expect(behind[1]).toBeCloseTo(-2, 1);
    expect(behind[2]).toBeCloseTo(-2, 1);
    expect(behind[3]).toBeGreaterThan(-.8);
  });

  it('keeps two animals in front, and a held one until it is let go', () => {
    const seen: string[] = [];
    play('focus', 40, 0.5, plan(40), (e, t) => {
      const on = (s: number) => Math.abs(t - s) < N / SR / 2, band = e.band as unknown as { features: { seat: { part: string } }[] };
      if (on(5)) e.conduct({ kind: 'feature', part: 'bells' });
      if (on(6)) e.conduct({ kind: 'feature', part: 'arp' });
      if (on(7)) e.conduct({ kind: 'feature', part: 'pad' });
      if (on(8) || on(32) || on(39)) seen.push(band.features.map(f => f.seat.part).join(' '));
      if (on(24)) e.conduct({ kind: 'solo', part: 'bells' });
      if (on(36)) e.conduct({ kind: 'solo', part: null });
    });
    expect(seen[0]).toBe('arp pad');
    expect(seen[1]).toContain('bells');
    expect(seen[2]).not.toContain('bells');
  });

  it('leaves a song without a recording exactly as it is written', () => {
    const plain = play('focus', 12, 0.5, null), empty = play('focus', 12, 0.5, { cues: [], tempo: 0, wait: 0 });
    expect(empty.out).toEqual(plain.out);
    expect(plain.e.telemetry.layers).toBeUndefined();
  });

  it('snaps to the nearest note that fits both pieces of a join', () => {
    const bed = new Bed(SR);
    bed.plan({ tempo: 80, wait: 0, cues: [{ zero: 0, from: 0, to: 20, beat: null, notes: Array(10).fill([7, 11, 2]) }, { zero: 10, from: 10, to: 60, beat: null, notes: Array(25).fill([4, 7, 11]) }] });
    bed.time = 12;
    expect(bed.fit()).toEqual([7, 11]);
    expect(bed.snap(74) % 12).toBe(11);
    expect(bed.snap(99)).toBeLessThanOrEqual(TOP);
  });
});

describe('the nine places', () => {
  /** Who sings when, with some animals left at a place. */
  function round(id: string, parts: Parts, seconds: number, tide: number) {
    const heard: { t: number; part: Part; midi: number; hold: number }[] = [];
    let now = 0;
    const { e } = play(id, .1, tide, plan(seconds + 20));
    // The places are there when the song opens, as they are after a reload.
    e.setParts(parts);
    const inner = e.band! as unknown as { sounds: unknown[]; free: number; turnCount: number; seats: { turns: number }[] };
    inner.sounds = []; inner.free = inner.turnCount = 0; inner.seats.forEach(s => { s.turns = 0; });
    const band = e.band! as unknown as { voiced(s: { part: Part }, ...a: unknown[]): void }, voiced = band.voiced;
    band.voiced = function (s, ...a) { heard.push({ t: now, part: s.part, midi: a[1] as number, hold: a[4] as number }); return voiced.call(this, s, ...a); };
    const l = new Float32Array(N), r = new Float32Array(N), bed = new Float32Array(N).fill(.05);
    for (let i = 0; i < seconds * SR / N; i++) { now = e.bed.time = i * N / SR; e.process(l, r, N, bed, bed); }
    return heard;
  }
  const at = (pan: number, pitch: number) => ({ pan, pitch });
  const first = (h: { t: number; part: Part }[], part: Part) => h.find(n => n.part === part)!.t;

  it('lets the left lead, the middle play along and the right answer', () => {
    const h = round('focus', { bells: at(-.7, 0), pad: at(0, 0), arp: at(.7, 0) }, 40, .5);
    expect(first(h, 'bells')).toBeLessThan(first(h, 'arp') - 1);
    expect(first(h, 'pad')).toBeLessThan(first(h, 'arp'));
    expect(Math.abs(first(h, 'pad') - first(h, 'bells'))).toBeLessThan(.1);
    const swapped = round('focus', { bells: at(.7, 0), pad: at(0, 0), arp: at(-.7, 0) }, 40, .5);
    expect(first(swapped, 'arp')).toBeLessThan(first(swapped, 'bells') - 1);
  });

  it('sings the tune of a new place at once', () => {
    const { notes } = listen(now => play('focus', 14, .1, plan(14), (e, t) => {
      now(t);
      if (Math.abs(t - 6) < N / SR / 2) e.setParts({ bells: at(.7, .7) });
      if (Math.abs(t - 10) < N / SR / 2) e.setParts({ bells: at(.7, -.7) });
    }));
    const high = notes.filter(n => n.t > 5.9 && n.t < 9.5), low = notes.filter(n => n.t > 9.9);
    expect(high[0].t).toBeLessThan(6.05);
    expect(low[0].t).toBeLessThan(10.05);
    expect(Math.min(...high.map(n => n.midi))).toBeGreaterThan(Math.min(...low.map(n => n.midi)));
  });

  it.each(STAGE_IDS)('sings higher at the top, deeper at the bottom, in %s', id => {
    const { order } = scoreFor(stageFor(id)!), part = order.find(p => p !== 'pulse')!;
    const mean = (pitch: number) => { const h = round(id, { [part]: at(-.7, pitch) }, 60, .5).filter(n => n.part === part); expect(h.length, `${id} ${pitch}`).toBeGreaterThan(0); return h.reduce((s, n) => s + n.midi, 0) / h.length; };
    const high = mean(.7), middle = mean(0), low = mean(-.7);
    expect(high - middle, id).toBeGreaterThan(1.5);
    expect(middle - low, id).toBeGreaterThan(1.5);
  }, 60000);

  it('keeps a placed animal singing even when the song is calm', () => {
    for (const id of ['sleep', 'focus', 'ocean']) {
      const part = scoreFor(stageFor(id)!).order[0];
      expect(round(id, { [part]: at(0, 0) }, 100, 0).filter(n => n.part === part).length).toBeGreaterThan(3);
    }
  });

  it.each(STAGE_IDS)('gives everyone in %s a turn while nobody is placed', id => {
    const h = round(id, {}, 150, .7), stage = stageFor(id)!;
    for (const c of stage.cast) if (c.role !== 'scenery' && c.role !== 'garden' && c.part) expect(h.some(n => n.part === c.part), `${id} ${c.part}`).toBe(true);
  }, 60000);

  it('sings a gathered chord and a scatter at once', () => {
    for (const cmd of [{ kind: 'gather' } as const, { kind: 'scatter', part: 'bells' as Part } as const]) {
      const { notes } = listen(now => play('focus', 12, .1, plan(12), (e, t) => { now(t); if (Math.abs(t - 5) < N / SR / 2) e.conduct(cmd); }));
      const now = notes.filter(n => n.t >= 4.99 && n.t < 6);
      expect(now[0].t).toBeLessThan(5.02);
      expect(now.length).toBeGreaterThanOrEqual(3);
    }
  });

  it('counts a big moment when the slider goes to full, not for every small push', () => {
    const seen: number[] = [], rise: number[] = [];
    play('focus', 30, .3, plan(30), (e, t) => {
      if (Math.abs(t - 10) < N / SR / 2) e.conduct({ kind: 'tide', amount: 1 });
      if (Math.abs(t - 20) < N / SR / 2) e.conduct({ kind: 'tide', amount: .1 });
      seen.push(e.telemetry.peaks ?? 0); rise.push(e.telemetry.rise ?? 0);
    });
    const i = (t: number) => Math.round(t * SR / N);
    expect(seen[i(11)] - seen[i(9)]).toBe(1);
    expect(seen[i(29)] - seen[i(12)]).toBe(0);
    expect(rise[i(12)]).toBeGreaterThan(.4);
    expect(rise[i(22)]).toBeLessThan(-.4);
  });
});
