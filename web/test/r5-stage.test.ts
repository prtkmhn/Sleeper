import { describe, expect, it } from 'vitest';
import { STAGES, STAGE_WORLDS, stagesIn } from '../src/core/stage';
import { JOURNEY } from '../src/core/garden';
import { resolveStage, players, stock, type Ensemble } from '../src/world/stage/cast';
import { lighting, particles } from '../src/world/stage/look';
import { Spring, Dolly } from '../src/world/stage/camera';
import { MAP_LAYOUT } from '../src/world/map';

describe('stage directions', () => {
  it('covers the four map destinations only', () => {
    expect(Object.keys(MAP_LAYOUT)).toEqual(STAGE_WORLDS);
    for (const world of STAGE_WORLDS) expect(stagesIn(world)).toHaveLength(4);
  });
  it('keeps the journey separate even for borrowed songs', () => {
    for (const era of JOURNEY) expect(resolveStage(era.mode,era.realm)).toBeNull();
  });
  it('bounds malformed casts without modifying the data', () => {
    const fish = STAGES.sleep.cast.find(a=>a.role === 'school')!;
    const many = {...fish, count:100};
    const other = {...STAGES.sleep.cast[0],count:6};
    const result = players([many,many,other,other,other,other]);
    expect(result.map(a=>a.count)).toEqual([100,100,6,6,6]);
    expect(many.count).toBe(100);
  });
  it('hands off the cast once and forwards subsequent mix changes', () => {
    for (const stage of Object.values(STAGES)) {
      const calls: unknown[][] = [];
      const ensemble = {
        populateCast(...args: unknown[]) { calls.push(args); },
        setMix(...args: unknown[]) { calls.push(args); },
      } as unknown as Ensemble;
      const mix = { layers:{ bells:1 }, trims:{ bells:.7 }, parts:{} };
      const sync = stock(ensemble,stage,[0,-8,0],25,.75,mix);
      sync(mix);
      expect(calls).toEqual([
        [stage.cast.filter(a=>a.role !== 'scenery'),[0,-8,0],25,.75],
        [mix.layers,mix.trims,mix.parts],
      ]);
    }
  });
  it('resolves all directions to distinct compositions', () => {
    const shots = new Set<string>();
    for (const stage of Object.values(STAGES)) {
      const d = new Dolly();
      d.step(stage.look.camera,10,.01);
      shots.add(JSON.stringify(d));
      const light = lighting(stage);
      expect(light.light).toBe(stage.look.light);
      expect(light.rays).toBe(stage.look.rays);
      const fx = particles(stage);
      expect(fx.rings || fx.snow+fx.sparks+fx.plankton+fx.bubbles > 0).toBeTruthy();
      expect(players(stage.cast)).toEqual(stage.cast.filter(a=>a.role !== 'scenery'));
    }
    expect(shots.size).toBe(16);
  });
  it('settles the camera without overshoot across frame rates', () => {
    const spring = new Spring();
    for (let i=0;i<60;i++) expect(spring.step(1,1/30)).toBeLessThan(1);
    expect(spring.value).toBeCloseTo(new Spring().step(1,2),10);
    expect(spring.value).toBeGreaterThan(.999);
    expect(spring.step(0,2)).toBeLessThan(.001);
  });
});
