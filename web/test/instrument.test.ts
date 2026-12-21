import { describe, expect, it } from 'vitest';
import { computeSoundParams } from '../src/core/context';
import { JOURNEY, WORLDS, modesInRealm, worldMusicFor } from '../src/core/garden';
import { modeById } from '../src/core/modes';
import { assignParts, PARTS } from '../src/core/voices';
import { openingMotif } from '../src/dsp/composer';
import { LullEngine } from '../src/dsp/engine';
import { entrance } from '../src/dsp/entrance';
import { Formation } from '../src/world/parts/creatures';

describe('playing the reef', () => {
  it('covers every seat, including tone and sea, even with repeated animal roles', () => {
    const ids = [...WORLDS.flatMap(modesInRealm), ...JOURNEY.map(e => e.mode)];
    for (const id of ids) {
      const mode = modeById(id), p = computeSoundParams(mode, { hour: 14, condition: 'storm' });
      const active = PARTS.filter(k => k === 'sea' || (k === 'tone' ? !!mode.tone : p.layers[k] > 0));
      const cast = assignParts(['bells', 'bass', 'bass', 'arp'], active);
      expect(cast[0]).toBe(active[0]);
      expect(cast.slice().sort()).toEqual(entrance(mode, p, true).sort());
    }
  });

  it('keeps a pickable ghost and reverses a fade without resetting the swim clock', () => {
    const f = new Formation(40);
    const swim = (level: number, busy = 1, pitch = 0, waiting = false) => {
      for (let i = 0; i < 120; i++) f.advance(1 / 60, level, busy, pitch, waiting);
    };
    swim(1, 1, 0, true);
    expect(f.visible).toBe(0);
    swim(1);
    expect(f.visible).toBe(20);
    swim(2, 2, 1);
    expect(f.visible).toBe(40);
    const fast = f.time, tight = f.spread;
    expect(f.pitch).toBeCloseTo(1);
    f.advance(0.2, 0, 1, 0, false);
    expect(f.visible).toBe(40);
    swim(0, 0.25, -1);
    expect(f.time - fast).toBeGreaterThan(0);
    expect(f.time - fast).toBeLessThan(1);
    expect(f.spread).toBeGreaterThan(tight);
    expect(f.visible).toBe(1);
    expect(f.alpha[0]).toBeCloseTo(0.48);
    expect(f.pitch).toBeCloseTo(-1);
    swim(1);
    expect(f.visible).toBe(20);
  });

  it('opens with a distinct legacy theme for each listed world and cues the lead first', () => {
    const themes = new Set<string>();
    for (const w of WORLDS) {
      const music = worldMusicFor(w)!;
      const theme = openingMotif(music);
      themes.add(JSON.stringify([music.lead, theme]));
      const mode = { ...modeById(modesInRealm(w)[0]), id: 'journey-' + w };
      const engine = new LullEngine(16000, 4);
      engine.setWorld(music);
      engine.setMode(mode, computeSoundParams(mode, { hour: 12 }));
      engine.play();
      const a = new Float32Array(800), b = new Float32Array(800);
      for (let i = 0; i < 100; i++) {
        engine.process(a, b, a.length);
        if (engine.telemetry.joining !== 'bells') break;
      }
      expect(engine.telemetry.hits[0]).toBeGreaterThanOrEqual(theme.deg.length);
      expect(engine.telemetry.joining).not.toBe('bells');
    }
    expect(themes.size).toBe(WORLDS.length);
  });

  it.each(['noise', 'sea'] as const)('auditions %s through a closed master, then falls silent', k => {
    const mode = modeById('noise'), engine = new LullEngine(16000, 8);
    engine.setMode(mode, computeSoundParams(mode, { hour: 12 }));
    engine.setAmbience(0);
    engine.setOcean({ amount: 0, depth: 1, animals: [] });
    engine.setTrims(Object.fromEntries(PARTS.map(v => [v, 0])));
    engine.play();
    const a = new Float32Array(16000), b = new Float32Array(16000);
    engine.process(a, b, a.length);
    expect(a.every(v => v === 0)).toBe(true);
    engine.phrase(k);
    engine.process(a, b, a.length);
    expect(a.some(v => Math.abs(v) > 0.001)).toBe(true);
    expect(engine.telemetry.hits[PARTS.indexOf(k)]).toBe(3);
    for (let i = 0; i < 5; i++) engine.process(a, b, a.length);
    expect(a.every(v => Math.abs(v) < 0.0001)).toBe(true);
  });

  it('hands the opening phrase to another audible part when the melody is muted', () => {
    const mode = { ...modeById('move'), id: 'journey-move' }, engine = new LullEngine(16000, 9);
    engine.setWorld(worldMusicFor('coral'));
    engine.setMode(mode, computeSoundParams(mode, { hour: 12 }));
    engine.play();
    engine.setTrims({ bells: 0 });
    engine.process(new Float32Array(32000), new Float32Array(32000), 32000);
    expect(engine.telemetry.hits[0]).toBe(0);
    expect(engine.telemetry.hits[PARTS.indexOf('pad')]).toBeGreaterThan(1);
  });

  it('auditions muted fish without unmuting the mix or draining a backlog', () => {
    const mode = modeById('move');
    const engine = new LullEngine(16000, 8);
    engine.setMode(mode, computeSoundParams(mode, { hour: 12 }));
    engine.setTrims(Object.fromEntries(PARTS.map(k => [k, 0])));
    engine.play();
    const a = new Float32Array(16000), b = new Float32Array(16000);
    engine.process(a, b, a.length);
    expect(engine.telemetry.hits[0]).toBe(0);
    engine.phrase('bells');
    engine.process(a, b, a.length);
    expect(a.some(v => Math.abs(v) > 0.001)).toBe(true);
    expect(engine.telemetry.hits[0]).toBe(3);
    engine.process(a, b, a.length);
    expect(engine.telemetry.hits[0]).toBe(3);
  });
});
