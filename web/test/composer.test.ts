import { describe, expect, it } from 'vitest';
import { computeSoundParams } from '../src/core/context';
import { modeById } from '../src/core/modes';
import { modesInRealm, worldMusicFor } from '../src/core/garden';
import { Composer } from '../src/dsp/composer';
import { LullEngine } from '../src/dsp/engine';

const ctx = { hour: 14, heartRate: 70, restingHeartRate: 62, cadence: 0, temperatureC: 12, condition: 'clear' as const, sessionMinutes: 0 };

describe('each world gives the music its own voice', () => {
  const realms = ['lagoon', 'coral', 'kelp', 'drift', 'ember', 'abyss', 'whales', 'cambrian', 'ediacara'];

  it('every world has music, and they differ', () => {
    const ws = realms.map((r) => worldMusicFor(r));
    for (const w of ws) expect(w).not.toBeNull();
    expect(new Set(ws.map((w) => `${w!.lead}/${w!.bedKind}`)).size).toBe(realms.length);
  });

  it('states a motif, answers it and keeps playing, with rests between', () => {
    const c = new Composer(3);
    c.setWorld(worldMusicFor('kelp'));
    let notes = 0, gaps = 0, last = -1;
    for (let t = 0; t < 120; t += 0.01) {
      c.step(0.01, 60);
      if (c.out.length) { notes += c.out.length; if (last >= 0 && t - last > 2) gaps++; last = t; }
    }
    expect(notes).toBeGreaterThan(20);
    expect(gaps).toBeGreaterThan(3);
  });

  it('plays back what you drew on the water', () => {
    const c = new Composer(5);
    c.setWorld(worldMusicFor('lagoon'));
    for (let t = 0; t < 3; t += 0.01) c.step(0.01, 72);
    for (const d of [7, 5, 3, 1]) c.hear(d);
    let back: number[] = [];
    for (let t = 0; t < 5; t += 0.01) { c.step(0.01, 72); if (t > 3.4 && !back.length) back = c.out.filter((n) => !n.chord && n.hold > 0.3).map((n) => n.deg); }
    expect(back).toEqual([7, 5, 3, 1]);
  });

  it('marks each note of your melody as it comes back, so the garden can light it', () => {
    const c = new Composer(5);
    c.setWorld(worldMusicFor('lagoon'));
    for (let t = 0; t < 3; t += 0.01) c.step(0.01, 72);
    for (const d of [7, 5, 3, 1]) c.hear(d);
    let echo: (number | undefined)[] = [];
    for (let t = 0; t < 5; t += 0.01) { c.step(0.01, 72); if (!echo.length) echo = c.out.filter((n) => n.echo !== undefined).map((n) => n.echo); }
    expect(echo).toEqual([0, 1, 2, 3]);
  });

  it('the engine counts the drawn notes as they sound', () => {
    const m = modeById('focus');
    const e = new LullEngine(48000, 9);
    e.setMode(m, computeSoundParams(m, ctx));
    e.setWorld(worldMusicFor('lagoon'));
    e.play();
    const L = new Float32Array(128), R = new Float32Array(128);
    for (let i = 0; i < 48000 * 2; i += 128) e.process(L, R, 128);
    for (const y of [0.8, 0.4, 0, -0.4]) e.pluck(0, y);
    for (let i = 0; i < 48000 * 12; i += 128) e.process(L, R, 128);
    expect(e.telemetry.echoes).toBe(4);
    expect(e.telemetry.echoAt).toBe(3);
  });

  it('renders cleanly in every world', () => {
    for (const r of realms) {
      const m = modeById(modesInRealm(r)[0]);
      const e = new LullEngine(48000, 9);
      e.setMode(m, computeSoundParams(m, ctx));
      e.setWorld(worldMusicFor(r));
      e.setTexture(0.9);
      e.play();
      const n = 48000 * 20, L = new Float32Array(n), R = new Float32Array(n);
      for (let i = 0; i < n; i += 128) e.process(L.subarray(i, i + 128), R.subarray(i, i + 128), 128);
      let peak = 0, finite = true;
      for (let i = 0; i < n; i++) { if (!Number.isFinite(L[i]) || !Number.isFinite(R[i])) finite = false; peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i])); }
      expect(finite).toBe(true);
      expect(peak).toBeLessThanOrEqual(1);
      expect(peak).toBeGreaterThan(0.01);
    }
  }, 60000);
});
