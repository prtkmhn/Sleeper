import { describe, expect, it } from 'vitest';
import {
  cadenceTempo, circadianPhase, computeSoundParams, daylightAt,
} from '../src/core/context';
import { MODES, NOISE_COLORS, modeById } from '../src/core/modes';
import { chordNotes, midiToHz, nextChordIndex, nextMelodyStep, scaleNote } from '../src/core/music';
import { Rng } from '../src/core/rng';
import { dayOfYear, sunTimes } from '../src/core/solar';
import { LAYER_NAMES } from '../src/core/types';

describe('modes spec', () => {
  it('has 24 well-formed modes in known groups', () => {
    expect(MODES).toHaveLength(24);
    const ids = new Set(MODES.map((m) => m.id));
    expect(ids.size).toBe(MODES.length);
    for (const m of MODES) {
      expect(['music', 'nature', 'tones', 'artist']).toContain(m.group);
      expect(m.palette).toHaveLength(3);
      for (const c of m.palette) expect(c).toMatch(/^#[0-9a-fA-F]{6}$/);
      expect(m.tempo.min).toBeLessThanOrEqual(m.tempo.base);
      expect(m.tempo.base).toBeLessThanOrEqual(m.tempo.max);
      expect(m.brightness.min).toBeLessThanOrEqual(m.brightness.max);
      expect(NOISE_COLORS).toContain(m.noiseColor);
      for (const k of LAYER_NAMES) {
        expect(m.layers[k]).toBeGreaterThanOrEqual(0);
        expect(m.layers[k]).toBeLessThanOrEqual(1);
      }
      for (const d of m.progression) expect(Number.isInteger(d)).toBe(true);
    }
  });
  it('falls back to the first mode for unknown ids', () => {
    expect(modeById('nope').id).toBe(MODES[0].id);
  });
});

describe('rng', () => {
  it('is deterministic per seed and in [0,1)', () => {
    const a = new Rng(9); const b = new Rng(9); const c = new Rng(10);
    const sa = Array.from({ length: 50 }, () => a.next());
    const sb = Array.from({ length: 50 }, () => b.next());
    const sc = Array.from({ length: 50 }, () => c.next());
    expect(sa).toEqual(sb);
    expect(sa).not.toEqual(sc);
    for (const v of sa) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThan(1); }
  });
  it('int stays in range', () => {
    const r = new Rng(1);
    for (let i = 0; i < 1000; i++) { const v = r.int(5); expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThan(5); }
  });
});

describe('music', () => {
  it('converts midi to hz', () => {
    expect(midiToHz(69)).toBeCloseTo(440);
    expect(midiToHz(57)).toBeCloseTo(220);
  });
  it('walks scales across octaves', () => {
    const maj = [0, 2, 4, 5, 7, 9, 11];
    expect(scaleNote(60, maj, 0)).toBe(60);
    expect(scaleNote(60, maj, 7)).toBe(72);
    expect(scaleNote(60, maj, -1)).toBe(59);
    expect(chordNotes(60, maj, 0, 3)).toEqual([60, 64, 67]);
  });
  it('never repeats a chord', () => {
    const r = new Rng(3);
    let c = 0;
    for (let i = 0; i < 500; i++) { const n = nextChordIndex(c, 4, r); expect(n).not.toBe(c); c = n; }
  });
  it('keeps melody inside its range', () => {
    const r = new Rng(4);
    let s = 5;
    for (let i = 0; i < 500; i++) { s = nextMelodyStep(s, 2, 10, r); expect(s).toBeGreaterThanOrEqual(2); expect(s).toBeLessThanOrEqual(10); }
  });
});

describe('solar', () => {
  it('gives sensible Redmond winter and summer times', () => {
    const w = sunTimes(47.674, -122.121, 351, -8)!;
    expect(w.sunrise).toBeGreaterThan(7.6); expect(w.sunrise).toBeLessThan(8.1);
    expect(w.sunset).toBeGreaterThan(16.0); expect(w.sunset).toBeLessThan(16.5);
    const s = sunTimes(47.674, -122.121, 172, -7)!;
    expect(s.sunrise).toBeGreaterThan(5.0); expect(s.sunrise).toBeLessThan(5.4);
    expect(s.sunset).toBeGreaterThan(21.0); expect(s.sunset).toBeLessThan(21.3);
  });
  it('returns null in polar night', () => {
    expect(sunTimes(78.2, 15.6, 355, 1)).toBeNull();
  });
  it('counts day of year', () => {
    expect(dayOfYear(new Date(2026, 0, 1))).toBe(1);
    expect(dayOfYear(new Date(2026, 11, 31))).toBe(365);
  });
});

describe('context mapping', () => {
  const focus = modeById('focus');
  it('daylight ramps and phases', () => {
    expect(daylightAt(2)).toBe(0);
    expect(daylightAt(13)).toBe(1);
    expect(daylightAt(7)).toBeGreaterThan(0);
    expect(daylightAt(7)).toBeLessThan(1);
    expect(circadianPhase(6)).toBe('rise');
    expect(circadianPhase(14)).toBe('dip');
    expect(circadianPhase(23)).toBe('night');
  });
  it('is brighter by day than at night', () => {
    const day = computeSoundParams(focus, { hour: 12 });
    const night = computeSoundParams(focus, { hour: 23 });
    expect(day.brightness).toBeGreaterThan(night.brightness);
    expect(day.intensity).toBeGreaterThanOrEqual(night.intensity);
  });
  it('follows heart rate', () => {
    const calm = computeSoundParams(focus, { hour: 10, heartRate: 60, restingHeartRate: 60 });
    const up = computeSoundParams(focus, { hour: 10, heartRate: 110, restingHeartRate: 60 });
    expect(up.tempo).toBeGreaterThan(calm.tempo);
    expect(up.tempo).toBeLessThanOrEqual(focus.tempo.max);
    expect(up.leading).toBe('heartRate');
  });
  it('move follows steps per minute, folded into range', () => {
    const move = modeById('move');
    expect(cadenceTempo(300, 90, 176)).toBe(150);
    expect(cadenceTempo(50, 90, 176)).toBe(100);
    const p = computeSoundParams(move, { hour: 10, cadence: 164 });
    expect(p.tempo).toBe(164);
    expect(p.leading).toBe('steps');
  });
  it('rain adds rain texture in modes that want weather', () => {
    const m = MODES.find((x) => x.weatherTexture)!;
    const dry = computeSoundParams(m, { hour: 12 });
    const wet = computeSoundParams(m, { hour: 12, condition: 'rain' });
    expect(wet.layers.rain).toBeGreaterThan(dry.layers.rain);
  });
  it('calming modes meet a racing heart, then lead it down', () => {
    const relax = modeById('relax');
    const early = computeSoundParams(relax, { hour: 21, heartRate: 92, restingHeartRate: 62, sessionMinutes: 0 });
    const later = computeSoundParams(relax, { hour: 21, heartRate: 92, restingHeartRate: 62, sessionMinutes: 20 });
    expect(early.tempo).toBeGreaterThan(relax.tempo.base);
    expect(later.tempo).toBeLessThan(relax.tempo.base);
    expect(later.tempo).toBeGreaterThanOrEqual(relax.tempo.min);
    // focus has no entrainment: it still follows
    const focus = modeById('focus');
    const f = computeSoundParams(focus, { hour: 10, heartRate: 92, restingHeartRate: 62, sessionMinutes: 20 });
    expect(f.tempo).toBeGreaterThan(focus.tempo.base);
  });

  it('sleep settles: slower, darker, sparser as the session goes on', () => {
    const sleep = modeById('sleep');
    const a = computeSoundParams(sleep, { hour: 23, sessionMinutes: 0 });
    const b = computeSoundParams(sleep, { hour: 23, sessionMinutes: sleep.intensity.sleepFadeMinutes });
    expect(a.settle).toBe(0);
    expect(b.settle).toBeCloseTo(1);
    expect(b.tempo).toBeLessThan(a.tempo);
    expect(b.brightness).toBeLessThanOrEqual(a.brightness);
    expect(b.density).toBeLessThan(a.density);
    expect(computeSoundParams(modeById('focus'), { hour: 10, sessionMinutes: 90 }).settle).toBe(0);
  });

  it('sleep fades down to its floor', () => {
    const s = modeById('sleep');
    const a = computeSoundParams(s, { hour: 23, sessionMinutes: 0 });
    const b = computeSoundParams(s, { hour: 23, sessionMinutes: 120 });
    expect(b.intensity).toBeCloseTo(a.intensity * s.intensity.sleepFloor, 6);
  });
  it('always stays inside the mode ranges', () => {
    const r = new Rng(77);
    for (const m of MODES) for (let i = 0; i < 200; i++) {
      const p = computeSoundParams(m, {
        hour: r.range(-5, 30), heartRate: r.range(30, 200), cadence: r.range(0, 220),
        temperatureC: r.range(-40, 50), sessionMinutes: r.range(0, 600),
        condition: r.pick(['clear', 'cloudy', 'rain', 'snow', 'fog', 'storm'] as const),
      });
      expect(p.tempo).toBeGreaterThanOrEqual(m.tempo.min);
      expect(p.tempo).toBeLessThanOrEqual(m.tempo.max);
      expect(p.brightness).toBeGreaterThanOrEqual(m.brightness.min);
      expect(p.brightness).toBeLessThanOrEqual(m.brightness.max);
      for (const k of LAYER_NAMES) { expect(p.layers[k]).toBeGreaterThanOrEqual(0); expect(p.layers[k]).toBeLessThanOrEqual(1); }
      expect(Number.isFinite(p.intensity)).toBe(true);
    }
  });
});
