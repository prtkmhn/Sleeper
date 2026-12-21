import { describe, expect, it } from 'vitest';
import { STAGE_IDS, STAGE_WORLDS, stagesIn } from '../src/core/stage';
import { smartPick } from '../src/core/smartpick';
import { publicStage, savedStages, stageFromSearch } from '../src/ui/sounds';

const dropped = ['binaural', 'asmr', 'solfeggio', 'tinnitus', 'orbit', 'noise', 'winddown', 'fireside'];

describe('public stage catalog', () => {
  it('has four worlds of four stages with no duplicate IDs', () => {
    expect(STAGE_WORLDS.map((world) => stagesIn(world).length)).toEqual([4, 4, 4, 4]);
    expect(STAGE_WORLDS.flatMap(stagesIn).sort()).toEqual([...STAGE_IDS].sort());
  });

  it.each([...dropped, 'drift', 'ember', 'journey', 'constructor', '__proto__'])('rejects %s as a mode and deep link', (id) => {
    expect(publicStage(id)).toBeNull();
    expect(stageFromSearch(`?mode=${id}`)).toBeNull();
  });

  it('resolves only stage links and quietly skips old saved favourites', () => {
    expect(stageFromSearch('?debug&mode=deeperfocus')?.id).toBe('deeperfocus');
    expect(stageFromSearch('?debug')).toBeNull();
    const keys = [...dropped.map((id) => `m:${id}`), 's:journey', 'm:sleep', 'm:rain', 'm:sleep', 'm:toString'];
    expect(savedStages(keys).map((stage) => stage.id)).toEqual(['sleep', 'rain']);
  });

  it('suggests only stages across times, sensor conditions, and weather', () => {
    for (let hour = 0; hour < 24; hour += 0.5) {
      for (const weather of ['clear', 'rain', 'storm'] as const) {
        for (const sensors of [{}, { cadence: 120 }, { heartRate: 105 }, { sleptMinutes: 200 }, { stepsToday: 12000 }]) {
          expect(publicStage(smartPick({ hour, daylight: 0.4, weather, ...sensors }).mode)).not.toBeNull();
        }
      }
    }
    expect(smartPick({ hour: 19, daylight: 0.2, weather: 'storm' }).mode).toBe('rain');
    expect(smartPick({ hour: 21, daylight: 0 }).mode).toBe('lullaby');
  });
});
