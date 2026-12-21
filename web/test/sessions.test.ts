import { describe, expect, it } from 'vitest';
import { energyAt, energyTrend, parsePrompt, SESSIONS, sessionShape } from '../src/core/sessions';
import { MODES, modeById } from '../src/core/modes';
import { isStage } from '../src/core/stage';
import { computeSoundParams } from '../src/core/context';
import { LullEngine } from '../src/dsp/engine';

describe('sessions', () => {
  it('has 17 sessions pointing at real modes', () => {
    expect(SESSIONS.length).toBe(17);
    const ids = new Set(MODES.map((m) => m.id));
    for (const s of SESSIONS) {
      expect(ids.has(s.mode)).toBe(true);
      if (s.outroMode) expect(ids.has(s.outroMode)).toBe(true);
      expect(s.minMinutes).toBeGreaterThanOrEqual(5);
      expect(s.maxMinutes).toBeLessThanOrEqual(240);
    }
  });
  it('eases in, holds, eases out', () => {
    const s = SESSIONS.find((x) => x.id === 'deepwork')!;
    const T = 60 * 60;
    const a = sessionShape(s, 0, T), b = sessionShape(s, T / 2, T), c = sessionShape(s, T, T);
    expect(a.phase).toBe('intro');
    expect(b.phase).toBe('body');
    expect(c.phase).toBe('done');
    expect(b.level).toBeCloseTo(s.arc.body, 6);
  });
  it('reads lengths and picks sessions from words', () => {
    expect(parsePrompt('deep work for 2 hours')).toMatchObject({ sessionId: 'deepwork', minutes: 120 });
    expect(parsePrompt('nap 999 min').minutes).toBe(240);
    expect(parsePrompt('').label).toBe('Your session');
  });
  it.each([
    ['tinnitus', 'tinnitus', 'ocean'],
    ['binaural', 'gamma40', 'deeperfocus'],
    ['orbit', 'brainmassage', 'odyssey'],
    ['asmr', 'asmr', 'relax'],
  ])('keeps the saved session ID for %s and plays %s on %s', (prompt, sessionId, modeId) => {
    expect(parsePrompt(prompt)).toMatchObject({ sessionId, modeId });
    expect(isStage(modeId)).toBe(true);
  });
  it('energy curve stays in range and has a trend', () => {
    for (let h = 0; h < 24; h += 0.25) {
      const e = energyAt(h);
      expect(e).toBeGreaterThanOrEqual(0);
      expect(e).toBeLessThanOrEqual(1);
    }
    expect(['rising', 'falling', 'steady']).toContain(energyTrend(9));
  });
});

describe('new sounds', () => {
  const rms = async (id: string) => {
    const e = new LullEngine(48000, 3);
    const mode = modeById(id);
    e.setMode(mode, computeSoundParams(mode, { hour: 10 }));
    e.play();
    const L = new Float32Array(48000 * 3), R = new Float32Array(48000 * 3);
    for (let i = 0; i < L.length; i += 128) {
      e.process(L.subarray(i, i + 128), R.subarray(i, i + 128), 128);
      // Let the test runner breathe on slow machines.
      if (i % 24000 === 0) await new Promise((r) => setTimeout(r, 0));
    }
    let s = 0, side = 0, bad = 0;
    for (let i = 0; i < L.length; i++) {
      if (!Number.isFinite(L[i]) || Math.abs(L[i]) > 1) bad++;
      s += L[i] * L[i] + R[i] * R[i];
      side += (L[i] - R[i]) ** 2;
    }
    return { rms: Math.sqrt(s / (2 * L.length)), side: Math.sqrt(side / L.length), bad };
  };
  for (const id of ['nature', 'odyssey', 'orbit', 'solfeggio', 'tinnitus', 'binaural', 'hibernation', 'lullaby', 'deeperfocus', 'wake', 'asmr', 'winddown']) {
    it(`${id} is audible, finite and not too loud`, async () => {
      const r = await rms(id);
      expect(r.bad).toBe(0);
      expect(r.rms).toBeGreaterThan(0.005);
      expect(r.rms).toBeLessThan(0.2);
    });
  }
  it('8D Odyssey moves between the ears', async () => {
    expect((await rms('odyssey')).side).toBeGreaterThan(0.01);
  });
});
