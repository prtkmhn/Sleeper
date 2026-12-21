import { describe, expect, it } from 'vitest';
import { computeSoundParams } from '../src/core/context';
import { MODES, NOISE_COLORS } from '../src/core/modes';
import { LullEngine, blendParams } from '../src/dsp/engine';

const SR = 48000;
function render(id: string, seconds: number, setup?: (e: LullEngine) => void) {
  const mode = MODES.find((m) => m.id === id)!;
  const e = new LullEngine(SR, 11);
  e.setMode(mode, computeSoundParams(mode, { hour: 11, heartRate: 70, restingHeartRate: 62, cadence: 150 }));
  setup?.(e);
  e.play();
  const n = Math.floor(SR * seconds);
  const L = new Float32Array(n); const R = new Float32Array(n);
  for (let i = 0; i < n; i += 128) { const k = Math.min(128, n - i); e.process(L.subarray(i, i + k), R.subarray(i, i + k), k); }
  return { e, L, R };
}
const stats = (x: Float32Array, from = 0) => {
  let s = 0; let peak = 0; let nan = 0;
  for (let i = from; i < x.length; i++) { const v = x[i]; if (!Number.isFinite(v)) nan++; s += v * v; peak = Math.max(peak, Math.abs(v)); }
  return { rms: Math.sqrt(s / (x.length - from)), peak, nan };
};

describe('engine', () => {
  for (const m of MODES) {
    it(`${m.id}: plays, no NaN, no clipping, sane level`, () => {
      const { L, R, e } = render(m.id, 8);
      const l = stats(L, SR * 3); const r = stats(R, SR * 3);
      expect(l.nan + r.nan).toBe(0);
      expect(Math.max(l.peak, r.peak)).toBeLessThanOrEqual(1);
      const db = 20 * Math.log10((l.rms + r.rms) / 2);
      expect(db).toBeGreaterThan(-40);
      expect(db).toBeLessThan(-12);
      expect(e.telemetry.level).toBeGreaterThan(0);
    });
  }
  for (const [id, animals, depth] of [['focus', ['humpback', 'dolphin'], 0.3], ['sleep', ['spermWhale', 'blueWhale'], 1]] as const) {
    it(`ocean layer in ${id}: sea calls join the mix, no NaN, no clipping`, () => {
      const on = render(id, 20, (e) => e.setOcean({ amount: 1, depth, animals: [...animals] }));
      const off = render(id, 20);
      const l = stats(on.L, SR * 3); const r = stats(on.R, SR * 3);
      expect(l.nan + r.nan).toBe(0);
      expect(Math.max(l.peak, r.peak)).toBeLessThanOrEqual(1);
      let diff = 0;
      for (let i = SR * 3; i < on.L.length; i++) diff += Math.abs(on.L[i] - off.L[i]);
      expect(diff / (on.L.length - SR * 3)).toBeGreaterThan(1e-4);
      const db = 20 * Math.log10((l.rms + r.rms) / 2);
      expect(db).toBeGreaterThan(-45);
      expect(db).toBeLessThan(-10);
    });
  }
  it('a finger on the water plucks a note in the soundscape\'s scale', () => {
    const { e } = render('focus', 1);
    const before = e.telemetry.notes;
    e.pluck(0.2, 0.5);
    const L = new Float32Array(256); const R = new Float32Array(256);
    e.process(L, R, 256);
    expect(e.telemetry.notes).toBe(before + 1);
  });
  it('moves to a neighbouring key after a long stretch, and stays near home', () => {
    const base = MODES.find((m) => m.id === 'focus')!;
    const mode = { ...base, id: 'composed-focus', chordSeconds: 0.25 };
    const e = new LullEngine(SR, 4);
    e.setMode(mode, computeSoundParams(mode, { hour: 11 }));
    e.play();
    const L = new Float32Array(128); const R = new Float32Array(128);
    const keys = new Set<number>();
    for (let i = 0; i < SR * 60; i += 128) { e.process(L, R, 128); keys.add(e.telemetry.key); }
    expect(keys.size).toBeGreaterThan(1);
    for (const k of keys) expect(Math.abs(k)).toBeLessThanOrEqual(7);
  });

  it('a settled sleep session keeps its key', () => {
    const base = MODES.find((m) => m.id === 'sleep')!;
    const mode = { ...base, chordSeconds: 0.25 };
    const e = new LullEngine(SR, 4);
    e.setMode(mode, computeSoundParams(mode, { hour: 23, sessionMinutes: 60 }));
    e.play();
    const L = new Float32Array(128); const R = new Float32Array(128);
    for (let i = 0; i < SR * 40; i += 128) { e.process(L, R, 128); expect(e.telemetry.key).toBe(0); }
  });

  it('is deterministic for the same seed', () => {
    const a = render('focus', 2); const b = render('focus', 2);
    expect(a.L).toEqual(b.L);
  });
  it('is silent when paused', () => {
    const { L } = render('relax', 1, (e) => { e.play(); });
    expect(stats(L).rms).toBeGreaterThan(0);
    const mode = MODES[0];
    const e = new LullEngine(SR, 1);
    e.setMode(mode, computeSoundParams(mode, { hour: 12 }));
    const out = new Float32Array(SR); const o2 = new Float32Array(SR);
    for (let i = 0; i < SR; i += 128) e.process(out.subarray(i, i + 128), o2.subarray(i, i + 128), 128);
    expect(stats(out).peak).toBe(0);
  });
  it('switches noise colours without blowing up', () => {
    for (const c of NOISE_COLORS) {
      const { L } = render('noise', 1.5, (e) => e.setNoiseColor(c));
      const s = stats(L, SR / 2);
      expect(s.nan).toBe(0);
      expect(s.rms).toBeGreaterThan(0.001);
      expect(s.peak).toBeLessThanOrEqual(1);
    }
  });
  it('volume 0 makes it silent after the ramp', () => {
    const { L } = render('focus', 2, (e) => e.setVolume(0));
    expect(stats(L, SR).peak).toBeLessThan(1e-3);
  });
});

describe('depth blend', () => {
  it('glides from one soundscape into its neighbour instead of switching', () => {
    const { e } = render('study', 1);
    const sleep = MODES.find((m) => m.id === 'sleep')!;
    e.setMode(sleep, computeSoundParams(sleep, { hour: 23 }));
    expect(e.blending).toBeCloseTo(6, 3);
    const L = new Float32Array(128); const R = new Float32Array(128);
    for (let i = 0; i < SR * 3; i += 128) e.process(L, R, 128);
    expect(e.blending).toBeGreaterThan(2.5);
    expect(e.blending).toBeLessThan(3.5);
    for (let i = 0; i < SR * 4; i += 128) e.process(L, R, 128);
    expect(e.blending).toBe(0);
  });

  it('blendParams eases between the two ends', () => {
    const a = computeSoundParams(MODES.find((m) => m.id === 'study')!, { hour: 11 });
    const b = computeSoundParams(MODES.find((m) => m.id === 'sleep')!, { hour: 23 });
    expect(blendParams(a, b, 0).tempo).toBe(a.tempo);
    expect(blendParams(a, b, 1).tempo).toBe(b.tempo);
    expect(blendParams(a, b, 0.5).tempo).toBeCloseTo((a.tempo + b.tempo) / 2, 6);
    expect(blendParams(a, b, 0.5).layers.pad).toBeCloseTo((a.layers.pad + b.layers.pad) / 2, 6);
  });
});

describe('parts led by the animals', () => {
  const ARP = 4, PULSE = 3, MELODY = 0;
  it('counts each part\'s notes, so the animals can light up with them', () => {
    const { e } = render('move', 20);
    expect(e.telemetry.hits[ARP]).toBeGreaterThan(0);
    expect(e.telemetry.hits[PULSE]).toBeGreaterThan(0);
    expect(e.telemetry.hits[MELODY]).toBeGreaterThan(0);
    expect(e.telemetry.hits[2]).toBe(0); // Move has no pad.
  });
  it('a calm part plays fewer notes, a busy one more', () => {
    const base = render('move', 20).e.telemetry.hits;
    const calm = render('move', 20, (e) => e.setParts({ arp: { busy: 0.25 }, pulse: { busy: 0.5 } })).e.telemetry.hits;
    const busy = render('move', 20, (e) => e.setParts({ pulse: { busy: 2 } })).e.telemetry.hits;
    expect(calm[ARP]).toBeLessThan(base[ARP] * 0.6);
    expect(calm[PULSE]).toBeLessThan(base[PULSE]);
    expect(busy[PULSE]).toBeGreaterThanOrEqual(base[PULSE]);
  });
  it('higher or lower parts stay clean: no NaN, no clipping', () => {
    const { L, R } = render('move', 12, (e) => e.setParts({ bells: { pitch: 1, busy: 2 }, pad: { pitch: -1, busy: 2 }, bass: { pitch: 1 }, arp: { pitch: 1 } }));
    const l = stats(L, SR * 3), r = stats(R, SR * 3);
    expect(l.nan + r.nan).toBe(0);
    expect(Math.max(l.peak, r.peak)).toBeLessThanOrEqual(1);
  });
  it('animals never change how busy a part plays, only nudge it, and their place moves the sound', () => {
    const base = render('move', 20).e.telemetry.hits;
    const rest = render('move', 20, (e) => e.setLives({ arp: { lift: 0.6, pan: 0 } })).e.telemetry.hits;
    expect(rest[ARP]).toBe(base[ARP]);
    const left = render('move', 12, (e) => e.setLives({ arp: { lift: 1.3, pan: -1 }, pad: { lift: 1.3, pan: -1 }, bells: { lift: 1.3, pan: -1 } }));
    const l = stats(left.L, SR * 3), r = stats(left.R, SR * 3);
    expect(l.nan + r.nan).toBe(0);
    expect(l.rms).toBeGreaterThan(r.rms);
  });
});
