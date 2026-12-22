import { describe, expect, it, vi } from 'vitest';
import { STAGES, STAGE_IDS } from '../src/core/stage';
import { environmentFor } from '../src/world/parts/env-layout';
import { sceneryPlayer } from '../src/world/parts/env-notes';
import { Scenery, type RealmLook } from '../src/world/parts/scenery';
import { mesh, type GL } from '../src/world/gl';

vi.mock('../src/world/gl', () => ({
  draw: vi.fn(), freeMesh: vi.fn(),
  mesh: vi.fn(() => ({ vao: {}, count: 3, index: {}, buffers: { 0: {} } })),
  program: () => ({ prog: {}, u: {} }),
}));

describe('Round 5 scenery layouts', () => {
  it('has a world- and prop-matched layout for every stage', () => {
    expect(STAGE_IDS).toHaveLength(16);
    for (const id of STAGE_IDS) {
      const stage = STAGES[id];
      expect(environmentFor(stage)?.world, id).toBe(stage.world);
      expect(environmentFor({ ...stage, look: { ...stage.look, props: [] } })).toBeUndefined();
    }
  });

  it('keeps the deep open-water stages floorless, gives Surface a seabed, and delegates Surface dressing', () => {
    for (const id of ['lullaby', 'odyssey', 'move', 'wake', 'ocean', 'skipping']) {
      const layout = environmentFor(STAGES[id])!;
      if (['lullaby', 'odyssey'].includes(id)) expect(layout.floor, id).toBeUndefined();
      else expect(layout.floor, id).toBeDefined();
      expect(layout.rocks, id).toBeUndefined();
      expect(layout.coral, id).toBeUndefined();
    }
    expect(environmentFor(STAGES.lullaby)?.surface).toBe('moon');
    expect(environmentFor(STAGES.ocean)?.surface).toBe('swell');
    expect(environmentFor(STAGES.sleep)?.sponges).toHaveLength(3);
    expect(environmentFor(STAGES.recovery)?.coral).toBeUndefined();
    expect(environmentFor(STAGES.deeperfocus)?.reefWall).toBe(true);
  });

  it('limits foreground props and leaves the central lane available for the cast', () => {
    for (const stage of Object.values(STAGES)) {
      const layout = environmentFor(stage)!;
      expect(layout.rocks?.length ?? 0, stage.id).toBeLessThanOrEqual(6);
      expect(layout.coral?.length ?? 0, stage.id).toBeLessThanOrEqual(4);
      for (const [x, , , layer] of layout.kelp ?? []) {
        if (layer === 'near') expect(Math.abs(x), stage.id).toBeGreaterThanOrEqual(13);
      }
      for (const [x] of layout.coral ?? []) expect(Math.abs(x), stage.id).toBeGreaterThanOrEqual(8.8);
    }
  });

  it('reuses a stage batch and rebuilds when the stage or its band changes', () => {
    const gl = {
      createVertexArray: () => ({}), createBuffer: () => ({}),
      bindVertexArray: vi.fn(), bindBuffer: vi.fn(), bufferData: vi.fn(),
      enableVertexAttribArray: vi.fn(), vertexAttribPointer: vi.fn(), vertexAttribDivisor: vi.fn(),
      deleteVertexArray: vi.fn(), deleteBuffer: vi.fn(), deleteProgram: vi.fn(),
    };
    // Each build of the study or rain stage makes one crowd of plants, in three shapes.
    const builds = () => vi.mocked(mesh).mock.calls.filter(([, attrs]) => attrs.some(a => a.loc === 6 && a.dynamic)).length / 3;
    const scenery = new Scenery(gl as unknown as GL);
    const kelp: RealmLook = {
      islands: 0, islandStyle: 'rock', kelp: 0, coral: 0, anemone: 0, accent: '#ffffff', realm: 'kelp',
    };
    scenery.setStage(STAGES.study);
    scenery.build(kelp, -22, 1, 0.75);
    expect(builds()).toBe(1);
    scenery.setStage(STAGES.study);
    scenery.build(kelp, -22, 2, 0.5);
    expect(builds()).toBe(1);
    scenery.setStage(STAGES.rain);
    expect(builds()).toBe(2);
    scenery.build(kelp, -18, 2, 0.5);
    expect(builds()).toBe(3);
    scenery.destroy();
  });
});

describe('Round 5 scenery instruments', () => {
  it('routes only the notes matching an active scenery cast member', () => {
    expect(sceneryPlayer(STAGES.relax, 'arp')).toBe('kelpStalks');
    expect(sceneryPlayer(STAGES.rain, 'pad')).toBe('kelpStalks');
    expect(sceneryPlayer(STAGES.deeperfocus, 'pulse')).toBe('reefPulse');
    expect(sceneryPlayer(STAGES.skipping, 'pulse')).toBe('stones');
    expect(sceneryPlayer(STAGES.study, 'arp')).toBeUndefined();
    expect(sceneryPlayer(STAGES.relax, 'pad')).toBeUndefined();
    expect(sceneryPlayer(STAGES.skipping, 'arp')).toBeUndefined();
    expect(sceneryPlayer(null, 'pulse')).toBeUndefined();
  });
});
