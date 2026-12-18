import { describe, expect, it } from 'vitest';
import { computeSoundParams } from '../src/core/context';
import { MODES, modeById } from '../src/core/modes';
import { LullEngine, voiceLead } from '../src/dsp/engine';
import { SamplerVoice, pickZone } from '../src/dsp/sampler';
import { testBank } from '../src/dsp/testbank';

const sr = 48000;

function render(e: LullEngine, seconds: number): [Float32Array, Float32Array] {
  const L = new Float32Array(sr * seconds);
  const R = new Float32Array(sr * seconds);
  for (let i = 0; i < L.length; i += 128) e.process(L.subarray(i, i + 128), R.subarray(i, i + 128), 128);
  return [L, R];
}

describe('sampler', () => {
  it('picks the nearest recorded note', () => {
    const zones = testBank().piano!;
    expect(pickZone(zones, 50).midi).toBe(48);
    expect(pickZone(zones, 66).midi).toBe(60);
    expect(pickZone(zones, 90).midi).toBe(72);
  });

  it('plays a looped note past the end of the recording without a click', () => {
    const zone = testBank().strings![1];
    const v = new SamplerVoice(sr);
    v.start('strings', zone, 60, 0.8, 0.01, Infinity, 0.5, 0, 0.6, 0, 0);
    let maxStep = 0;
    let prev = 0;
    let peakLate = 0;
    for (let i = 0; i < sr * 3; i++) {
      v.tick();
      if (i > 1000) maxStep = Math.max(maxStep, Math.abs(v.outL - prev));
      if (i > sr * 2) peakLate = Math.max(peakLate, Math.abs(v.outL));
      prev = v.outL;
    }
    expect(v.active).toBe(true);
    expect(peakLate).toBeGreaterThan(0.1);
    expect(maxStep).toBeLessThan(0.05);
  });

  it('a one-shot note ends by itself', () => {
    const v = new SamplerVoice(sr);
    v.start('piano', testBank().piano![1], 62, 0.7, 0.002, Infinity, 1, 0, 0.5, 4, 0);
    for (let i = 0; i < sr * 1.5; i++) v.tick();
    expect(v.active).toBe(false);
  });

  it('pitch shifts by the right ratio', () => {
    const zone = testBank().flute![1]; // 261.6 Hz
    const v = new SamplerVoice(sr);
    v.start('flute', zone, 72, 1, 0.001, Infinity, 0.5, 0, 1, 0, 0);
    let crossings = 0;
    let prev = 0;
    for (let i = 0; i < sr; i++) {
      v.tick();
      if (i > sr / 2 && prev <= 0 && v.outL > 0) crossings++;
      prev = v.outL;
    }
    expect(crossings * 2).toBeGreaterThan(515);
    expect(crossings * 2).toBeLessThan(532);
  });
});

describe('voice leading', () => {
  it('moves each voice a short way', () => {
    const a = voiceLead([], [62, 65, 69, 72], 55, 81);
    const b = voiceLead(a, [67, 71, 74, 77], 55, 81);
    let move = 0;
    for (let i = 0; i < 4; i++) move += Math.abs(a[i] - b[i]);
    expect(move).toBeLessThanOrEqual(10);
    expect(new Set(b.map((x) => x % 12))).toEqual(new Set([7, 11, 2, 5]));
    for (const x of b) {
      expect(x).toBeGreaterThanOrEqual(55);
      expect(x).toBeLessThanOrEqual(81);
    }
  });
});

describe('engine with samples', () => {
  for (const m of MODES) {
    it(`${m.id}: clean and audible with the sample bank`, () => {
      const e = new LullEngine(sr, 11);
      e.setBank(testBank());
      e.setMode(m, computeSoundParams(m, { hour: 11, heartRate: 70, restingHeartRate: 62, cadence: 150 }));
      e.play();
      const [L, R] = render(e, 8);
      let acc = 0;
      let peak = 0;
      let bad = 0;
      for (let i = sr * 3; i < L.length; i++) {
        if (!Number.isFinite(L[i]) || !Number.isFinite(R[i])) bad++;
        acc += L[i] * L[i] + R[i] * R[i];
        peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
      }
      const db = 20 * Math.log10(Math.sqrt(acc / (2 * (L.length - sr * 3))));
      expect(bad).toBe(0);
      expect(peak).toBeLessThanOrEqual(1);
      expect(db).toBeGreaterThan(-45);
      expect(db).toBeLessThan(-10);
    });
  }

  it('melody loops play notes in melodic modes', () => {
    const m = modeById('focus');
    const e = new LullEngine(sr, 2);
    e.setBank(testBank());
    e.setMode(m, computeSoundParams(m, { hour: 10 }));
    e.play();
    render(e, 30);
    expect(e.telemetry.notes).toBeGreaterThan(4);
  });

  it('a bank arriving mid-play keeps playing smoothly', () => {
    const m = modeById('relax');
    const e = new LullEngine(sr, 4);
    e.setMode(m, computeSoundParams(m, { hour: 10 }));
    e.play();
    render(e, 3);
    e.setBank(testBank());
    const [L] = render(e, 20);
    expect(L.every(Number.isFinite)).toBe(true);
    expect(e.hasSamples).toBe(true);
  });
});
