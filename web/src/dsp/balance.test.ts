import { expect, it } from 'vitest';
import { weighted } from '../../scripts/measure';
import { computeSoundParams } from '../core/context';
import { NATURE_NAMES } from '../core/mix';
import { modeById } from '../core/modes';
import { OCEAN_SONGS, stageFor } from '../core/stage';
import { natureGain, sourceGain } from './balance';
import { LullEngine } from './engine';

for (const sr of [24000, 48000]) it('matches noise colours through the ocean player at ' + sr + ' Hz', () => {
  const rows = (['white', 'pink', 'brown'] as const).map(color => {
    const engine = new LullEngine(sr, 77), mode = modeById('lullaby');
    engine.setMode(mode, computeSoundParams(mode, { hour: 14 }));
    engine.setBends(true);
    engine.play();
    const n = sr * 2, out = new Float32Array(n);
    engine.stems = Array.from({length: 8}, () => new Float32Array(n));
    return [.2, .4, .6, .8, 1, 0].map(level => {
      engine.setHush(level, color);
      engine.process(out, new Float32Array(n), n);
      let power = 0;
      for (const track of engine.stems!.slice(6)) {
        const y = weighted(track, sr);
        for (let j = sr; j < n; j++) power += y[j] ** 2;
        track.fill(0);
      }
      return -.691 + 10 * Math.log10(power / sr + 1e-15);
    });
  });
  for (let i = 0; i < 5; i++) {
    const levels = rows.map(row => row[i]);
    expect(Math.max(...levels) - Math.min(...levels)).toBeLessThan(.65);
    expect(Math.max(...levels)).toBeLessThan(-19.2);
    expect(Math.min(...levels)).toBeGreaterThan(-20.25 + 40 * Math.log10((i + 1) / 5));
  }
  for (const row of rows) expect(row[5]).toBeLessThan(-90);
});

it('keeps all fifteen faders continuous, independently silent and equally reachable from every home', () => {
  for (const id of OCEAN_SONGS) {
    const written = stageFor(id)!.ambience;
    for (const name of NATURE_NAMES) {
      let previous = natureGain(name, 0, written);
      expect(previous).toBe(0);
      for (let i = 1; i <= 100; i++) {
        const next = natureGain(name, i / 100, written);
        expect(next).toBeGreaterThan(previous);
        expect(next - previous).toBeLessThan(.018 * sourceGain[name]);
        previous = next;
      }
      expect(previous).toBeCloseTo(sourceGain[name], 6);
    }
  }
});
