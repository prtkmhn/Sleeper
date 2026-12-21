import { describe, expect, it } from 'vitest';
import { STAGES, STAGE_IDS } from '../src/core/stage';
import { environmentFor } from '../src/world/parts/env-layout';
import { sceneryPlayer } from '../src/world/parts/env-notes';

describe('Round 5 scenery layouts', () => {
  it('has a world- and prop-matched layout for every stage', () => {
    expect(STAGE_IDS).toHaveLength(16);
    for (const id of STAGE_IDS) {
      const stage = STAGES[id];
      expect(environmentFor(stage)?.world, id).toBe(stage.world);
      expect(environmentFor({ ...stage, look: { ...stage.look, props: [] } })).toBeUndefined();
    }
  });

  it('keeps the open-water stages floorless and delegates Surface dressing', () => {
    for (const id of ['lullaby', 'odyssey', 'move', 'wake', 'ocean', 'skipping']) {
      const layout = environmentFor(STAGES[id])!;
      expect(layout.floor, id).toBeUndefined();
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
      for (const [x] of layout.coral ?? []) expect(Math.abs(x), stage.id).toBeGreaterThanOrEqual(13);
    }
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
