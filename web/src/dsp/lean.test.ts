import { describe, expect, it } from 'vitest';
import { computeSoundParams } from '../core/context';
import { leanOf } from '../core/lean';
import { modeById } from '../core/modes';
import { STAGE_IDS } from '../core/stage';
import type { SoundParams } from '../core/types';
import { LullEngine } from './engine';

const written = (id: string): SoundParams => {
  const m = modeById(id);
  return { ...computeSoundParams(m, { hour: 12 }), tempo: m.tempo.base, density: m.density.base,
    brightness: m.brightness.base, intensity: m.intensity.base, settle: 0 };
};

describe('what the moment asks of a song', () => {
  it.each(STAGE_IDS)('%s is left as written when nothing leans on it', (id) => {
    const l = leanOf(modeById(id), written(id));
    expect(l.tempo).toBeCloseTo(1); expect(l.energy).toBeCloseTo(0);
    expect(l.light).toBeCloseTo(0); expect(l.level).toBeCloseTo(1);
  });

  it('gets darker at night, and slows with a calm heart', () => {
    const m = modeById('relax');
    const noon = leanOf(m, computeSoundParams(m, { hour: 13, sunrise: 7, sunset: 17 }));
    const night = leanOf(m, computeSoundParams(m, { hour: 1, sunrise: 7, sunset: 17 }));
    expect(night.light).toBeLessThan(noon.light);
    const calm = leanOf(m, computeSoundParams(m, { hour: 13, heartRate: 55, restingHeartRate: 62 }));
    const busy = leanOf(m, computeSoundParams(m, { hour: 13, heartRate: 100, restingHeartRate: 62 }));
    expect(calm.tempo).not.toBeCloseTo(busy.tempo, 2);
  });

  it('does not fade a sleep song twice', () => {
    const m = modeById('sleep');
    const early = leanOf(m, computeSoundParams(m, { hour: 23, sessionMinutes: 0 }));
    const late = leanOf(m, computeSoundParams(m, { hour: 23, sessionMinutes: 60 }));
    expect(late.level).toBeCloseTo(early.level, 1);
    expect(late.tempo).toBeCloseTo(early.tempo, 1);
  });
});

describe('noise that covers the room', () => {
  const loud = (hush: number) => {
    const rate = 24000, m = modeById('focus'), e = new LullEngine(rate, 5);
    e.setMode(m, computeSoundParams(m, { hour: 14 }));
    e.setHush(hush, 'brown');
    e.play();
    const l = new Float32Array(2400), r = new Float32Array(2400);
    let sum = 0, peak = 0;
    for (let i = 0; i < 80; i++) {
      e.process(l, r, 2400);
      if (i >= 60) for (const v of l) { sum += v * v; peak = Math.max(peak, Math.abs(v)); }
    }
    return { rms: Math.sqrt(sum / 48000), peak };
  };
  it('is silent when off, covers the music when full and never clips', () => {
    const off = loud(0), full = loud(1);
    expect(full.rms).toBeGreaterThan(off.rms * 2);
    expect(full.peak).toBeLessThan(0.9);
  });
});
