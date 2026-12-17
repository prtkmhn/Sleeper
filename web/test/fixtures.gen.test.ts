// Generates shared/fixtures/*.json, the contract the Swift port is tested against.
// Run with: GEN_FIXTURES=1 npx vitest run test/fixtures.gen.test.ts
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { computeSoundParams } from '../src/core/context';
import { MODES, modeById } from '../src/core/modes';
import { Rng } from '../src/core/rng';
import { sunTimes } from '../src/core/solar';
import type { ContextInputs, WeatherCondition } from '../src/core/types';
import { LullEngine } from '../src/dsp/engine';
import { testBank } from '../src/dsp/testbank';

const dir = join(__dirname, '..', '..', 'shared', 'fixtures');
const gen = process.env.GEN_FIXTURES === '1';

export function contextCases(): { mode: string; input: ContextInputs }[] {
  const rng = new Rng(2024);
  const conds: (WeatherCondition | undefined)[] = [undefined, 'clear', 'cloudy', 'rain', 'snow', 'fog', 'storm'];
  const cases: { mode: string; input: ContextInputs }[] = [];
  for (const m of MODES) {
    for (let i = 0; i < 14; i++) {
      const input: ContextInputs = { hour: Math.round(rng.range(0, 24) * 100) / 100 };
      if (rng.chance(0.6)) { input.sunrise = 5 + rng.int(4); input.sunset = 16 + rng.int(5); }
      if (rng.chance(0.5)) { input.heartRate = 50 + rng.int(80); input.restingHeartRate = 50 + rng.int(20); }
      if (rng.chance(0.4)) input.cadence = 60 + rng.int(140);
      if (rng.chance(0.6)) input.temperatureC = -10 + rng.int(45);
      const c = conds[rng.int(conds.length)];
      if (c) input.condition = c;
      if (rng.chance(0.5)) input.sessionMinutes = rng.int(90);
      cases.push({ mode: m.id, input });
    }
  }
  return cases;
}

describe('fixtures', () => {
  it('context mapping fixture', () => {
    const out = contextCases().map((c) => ({ ...c, expected: computeSoundParams(modeById(c.mode), c.input) }));
    expect(out.length).toBeGreaterThan(100);
    if (gen) writeFileSync(join(dir, 'context-cases.json'), JSON.stringify(out, null, 1));
  });

  it('rng fixture', () => {
    const r = new Rng(12345);
    const seq = Array.from({ length: 32 }, () => r.next());
    if (gen) writeFileSync(join(dir, 'rng.json'), JSON.stringify({ seed: 12345, values: seq }, null, 1));
    expect(seq[0]).toBeGreaterThanOrEqual(0);
  });

  it('solar fixture', () => {
    const cases = [
      { name: 'Redmond Dec 17', lat: 47.674, lon: -122.121, day: 351, utc: -8 },
      { name: 'Redmond Jun 21', lat: 47.674, lon: -122.121, day: 172, utc: -7 },
      { name: 'Bengaluru Mar 1', lat: 12.97, lon: 77.59, day: 60, utc: 5.5 },
      { name: 'Tromso Dec 21', lat: 69.65, lon: 18.96, day: 355, utc: 1 },
      { name: 'Sydney Jan 10', lat: -33.87, lon: 151.21, day: 10, utc: 11 },
    ].map((c) => ({ ...c, expected: sunTimes(c.lat, c.lon, c.day, c.utc) }));
    if (gen) writeFileSync(join(dir, 'solar.json'), JSON.stringify(cases, null, 1));
    expect(cases[3].expected).toBeNull();
  });

  it('engine golden samples', () => {
    const sr = 48000;
    const golden = ['focus', 'sleep', 'move', 'rain', 'fireside', 'noise'].map((id) => {
      const mode = modeById(id);
      const e = new LullEngine(sr, 3);
      e.setMode(mode, computeSoundParams(mode, { hour: 10, heartRate: 72, restingHeartRate: 60, cadence: 140 }));
      e.play();
      const L = new Float32Array(sr * 2);
      const R = new Float32Array(sr * 2);
      for (let i = 0; i < L.length; i += 128) e.process(L.subarray(i, i + 128), R.subarray(i, i + 128), 128);
      const idx = [100, 1000, 4800, 12000, 24000, 47999, 60000, 95999];
      return {
        mode: id, seed: 3, sampleRate: sr, hour: 10, heartRate: 72, restingHeartRate: 60, cadence: 140,
        samples: idx.map((i) => ({ index: i, left: L[i], right: R[i] })),
        notes: e.telemetry.notes,
        beats: e.telemetry.beats,
        // RMS per 250 ms window: the Swift port must match these within a few percent.
        windowRms: Array.from({ length: 8 }, (_, w) => {
          let acc = 0; const n = sr / 4;
          for (let i = w * n; i < (w + 1) * n; i++) acc += L[i] * L[i] + R[i] * R[i];
          return Math.sqrt(acc / (2 * n));
        }),
      };
    });
    if (gen) writeFileSync(join(dir, 'engine-golden.json'), JSON.stringify(golden, null, 1));
    expect(golden.length).toBe(6);
  });

  it('engine golden with the test sample bank', () => {
    const sr = 48000;
    const seconds = 6;
    const golden = ['focus', 'relax', 'move', 'sleep'].map((id) => {
      const mode = modeById(id);
      const e = new LullEngine(sr, 5);
      e.setBank(testBank());
      e.setMode(mode, computeSoundParams(mode, { hour: 10, heartRate: 72, restingHeartRate: 60, cadence: 140 }));
      e.play();
      const L = new Float32Array(sr * seconds);
      const R = new Float32Array(sr * seconds);
      for (let i = 0; i < L.length; i += 128) e.process(L.subarray(i, i + 128), R.subarray(i, i + 128), 128);
      const n = sr / 2;
      return {
        mode: id, seed: 5, sampleRate: sr, seconds, hour: 10, heartRate: 72, restingHeartRate: 60, cadence: 140,
        notes: e.telemetry.notes,
        beats: e.telemetry.beats,
        windowRms: Array.from({ length: seconds * 2 }, (_, w) => {
          let acc = 0;
          for (let i = w * n; i < (w + 1) * n; i++) acc += L[i] * L[i] + R[i] * R[i];
          return Math.sqrt(acc / (2 * n));
        }),
      };
    });
    if (gen) writeFileSync(join(dir, 'engine-sampled.json'), JSON.stringify(golden, null, 1));
    expect(golden.every((g) => g.windowRms[11] > 1e-4)).toBe(true);
  });
});
