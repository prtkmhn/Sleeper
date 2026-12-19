import { describe, expect, it } from 'vitest';
import { computeSoundParams } from '../src/core/context';
import { modeById, registerMode } from '../src/core/modes';
import { realmOf, bandOf } from '../src/core/garden';
import { RECIPE_SCALES, recipeToMode, sketchRecipe } from '../src/core/recipe';
import { LullEngine } from '../src/dsp/engine';

const PROMPTS = [
  'rain on a tin roof in kyoto at 2am, a little lonely',
  'floating through a nebula',
  'cozy cabin, snow outside, fire crackling',
  'sunny cafe with a record playing',
  'desert temple at dusk',
  'running in the forest at sunrise',
  'whimsical fairy garden',
  'stormy night at sea',
  '',
  'something',
];

describe('composed soundscapes', () => {
  it('sketches are deterministic and steered by the words', () => {
    expect(sketchRecipe('floating through a nebula')).toEqual(sketchRecipe('floating through a nebula'));
    const k = sketchRecipe('rain on a tin roof in kyoto at 2am');
    expect(k.layers.rain).toBeGreaterThan(0);
    expect(['in sen', 'dorian', 'minor pentatonic']).toContain(k.scale);
    expect(sketchRecipe('floating through a nebula').scale).toBe('lydian');
    expect(sketchRecipe('cozy cabin, snow outside').layers.fire).toBeGreaterThan(0);
    expect(sketchRecipe('running workout').tempo).toBeGreaterThan(100);
  });

  it('every sketch becomes a valid, playable mode', () => {
    for (const p of PROMPTS) {
      const { mode } = recipeToMode(sketchRecipe(p));
      expect(mode.id.startsWith('ai-')).toBe(true);
      expect(Object.values(RECIPE_SCALES).map((s) => s.join())).toContain(mode.scale.join());
      expect(mode.progression.every((d) => d >= 0 && d < mode.scale.length)).toBe(true);
      expect(mode.tempo.min).toBeLessThanOrEqual(mode.tempo.base);
      expect(mode.tempo.max).toBeGreaterThanOrEqual(mode.tempo.base);
      expect(mode.tone).toBeUndefined();
    }
  });

  it('a nonsense answer from a model still plays safely', () => {
    const { mode, realm } = recipeToMode({
      name: 'x'.repeat(200), base: 'binaural', scale: 'banana', key: 'H', tempo: 9999, chordSeconds: -3,
      brightness: Number.NaN, density: 7, melody: 'kazoo', sparkle: 'none', layers: { rain: 5, pulse: 1, thunder: -2 },
      realm: 'moon', palette: ['red', '#000000', '#ffffff'],
    } as never);
    expect(mode.name.length).toBeLessThanOrEqual(28);
    expect(mode.tempo.base).toBe(140);
    expect(mode.chordSeconds).toBe(5);
    expect(mode.density.base).toBe(0.9);
    expect(mode.layers.rain).toBe(0.6);
    expect(mode.layers.pulse).toBe(0.35);
    expect(mode.layers.thunder).toBe(0);
    expect(mode.group === 'music' || mode.group === 'nature').toBe(true);
    expect(realm).toBe('lagoon');
    expect(mode.palette).toEqual(modeById('relax').palette);
  });

  it('a registered soundscape lives in its realm and plays cleanly', () => {
    const c = recipeToMode(sketchRecipe('floating through a nebula'));
    registerMode(c);
    expect(modeById(c.mode.id)).toBe(c.mode);
    expect(realmOf(c.mode.id)).toBe('abyss');
    expect(bandOf(c.mode.id)).toBe(bandOf(c.base));
    const e = new LullEngine(48000, 3);
    e.setMode(c.mode, computeSoundParams(c.mode, { hour: 22 }));
    e.play();
    const L = new Float32Array(128); const R = new Float32Array(128);
    let peak = 0; let sum = 0; let n = 0;
    for (let i = 0; i < 48000 * 6; i += 128) {
      e.process(L, R, 128);
      for (let k = 0; k < 128; k++) { expect(Number.isFinite(L[k])).toBe(true); peak = Math.max(peak, Math.abs(L[k]), Math.abs(R[k])); if (i > 48000 * 3) { sum += L[k] * L[k]; n++; } }
    }
    expect(peak).toBeLessThanOrEqual(1);
    expect(Math.sqrt(sum / n)).toBeGreaterThan(0.003);
  });
});

export { PROMPTS };
