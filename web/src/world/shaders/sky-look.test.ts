import { afterEach, describe, expect, it, vi } from 'vitest';
import { STAGES, STAGE_IDS } from '../../core/stage';
import { hex } from '../frame';
import type { GL, Program } from '../gl';
import { setBackdrop } from './backdrop';
import { setStageSky } from './sky-look';

function capture() {
  const uniforms: Record<string, number[] | number> = {};
  const vector = (key: string, data: Float32Array, offset: number, length: number) => {
    uniforms[key] = Array.from(data.subarray(offset, offset + length));
  };
  const gl = {
    uniform3fv: vector,
    uniform4fv: vector,
    uniform1f: (key: string, value: number) => { uniforms[key] = value; },
  } as unknown as GL;
  const p = { u: Object.fromEntries(['uStagePalette', 'uStageLight', 'uStageSurface', 'uStageDetail', 'uStageMood', 'uSunriseAge']
    .map(key => [key, key])) } as unknown as Program;
  const backdrop = (id: string, realm: string) => setBackdrop(gl, p, {
    realm, stage: id, sky: 1, dawn: 0.5, time: 0, beat: 0, breath: 0,
  });
  return { uniforms, draw: (id: string) => setStageSky(gl, p, id), backdrop };
}

afterEach(() => vi.restoreAllMocks());

describe('stage backdrop inputs', () => {
  it('uploads each contract palette in linear light and uses the stage ray and rain values', () => {
    const palettes = new Set<string>();
    for (const id of STAGE_IDS) {
      const { uniforms, draw } = capture();
      draw(id);
      const { look, ambience } = STAGES[id];
      expect(uniforms.uStagePalette).toEqual(Array.from(new Float32Array(look.palette.flatMap(hex))));
      expect((uniforms.uStageLight as number[])[2]).toBeCloseTo(look.rays);
      expect((uniforms.uStageSurface as number[])[1]).toBeCloseTo(ambience.rain ?? 0);
      palettes.add(JSON.stringify(uniforms.uStagePalette));
    }
    expect(palettes.size).toBe(16);
  });

  it('retargets from the visible blend and settles at two seconds', () => {
    const clock = vi.spyOn(performance, 'now').mockReturnValue(0);
    const { uniforms, draw } = capture();
    draw('sleep');
    const sleep = uniforms.uStagePalette;
    draw('focus');
    expect(uniforms.uStagePalette).toEqual(sleep);
    clock.mockReturnValue(1000);
    draw('focus');
    const mix = uniforms.uStagePalette;
    const focus = STAGES.focus.look.palette.flatMap(hex);
    (mix as number[]).forEach((value, i) => expect(value).toBeCloseTo(((sleep as number[])[i] + focus[i]) * 0.5));
    draw('study');
    expect(uniforms.uStagePalette).toEqual(mix);
    clock.mockReturnValue(3000);
    draw('study');
    expect(uniforms.uStagePalette).toEqual(Array.from(new Float32Array(STAGES.study.look.palette.flatMap(hex))));
  });

  it('keeps an existing sunrise lit during a crossfade and restarts after it has cleared', () => {
    const clock = vi.spyOn(performance, 'now').mockReturnValue(0);
    const { uniforms, draw } = capture();
    draw('wake');
    clock.mockReturnValue(60000);
    draw('ocean');
    expect(uniforms.uSunriseAge).toBe(60);
    clock.mockReturnValue(62000);
    draw('ocean');
    expect((uniforms.uStageSurface as number[])[3]).toBe(0);
    draw('wake');
    expect(uniforms.uSunriseAge).toBe(0);
    draw('wake');
    clock.mockReturnValue(65000);
    draw('wake');
    draw('journey-era');
    clock.mockReturnValue(67500);
    draw('journey-era');
    draw('wake');
    expect(uniforms.uSunriseAge).toBe(0);
  });

  it('keeps Journey of Life skies when their music reuses a stage ID', () => {
    for (const [realm, id] of [['dawn', 'hibernation'], ['devonian', 'relax'], ['surface', 'wake']]) {
      const { uniforms, backdrop } = capture();
      backdrop(id, realm);
      expect((uniforms.uStageLight as number[])[3]).toBe(0);
    }
    const { uniforms, backdrop } = capture();
    backdrop('wake', 'coral');
    expect((uniforms.uStageLight as number[])[3]).toBe(1);
  });

  it('fades into the realm path and fades up the stage palette when returning', () => {
    const clock = vi.spyOn(performance, 'now').mockReturnValue(0);
    const { uniforms, draw } = capture();
    draw('lullaby');
    draw('journey-era');
    clock.mockReturnValue(2000);
    draw('journey-era');
    expect((uniforms.uStageLight as number[])[3]).toBe(0);
    draw('wake');
    expect((uniforms.uStageLight as number[])[3]).toBe(0);
    expect(uniforms.uStagePalette).toEqual(Array.from(new Float32Array(STAGES.wake.look.palette.flatMap(hex))));
    clock.mockReturnValue(4000);
    draw('wake');
    expect((uniforms.uStageLight as number[])[3]).toBe(1);
  });
});
