import { expect, it } from 'vitest';
import { worldMusicFor } from '../src/core/garden';
import { STAGES } from '../src/core/stage';
import { Composer } from '../src/dsp/composer';
import { LullEngine } from '../src/dsp/engine';
import { StageBand } from '../src/dsp/stage-band';

it('a fast stroke cannot delay the next melody or replay the wrong point', () => {
  const sr = 12000;
  const { telemetry } = new LullEngine(sr);
  const band = new StageBand(STAGES.focus, sr, telemetry);
  const advance = (ms: number) => {
    for (let n = 0; n < ms * sr / 1000; n++) band.tickAudio(true);
  };
  for (let i = 0; i < 200; i++) {
    band.conduct({ kind: 'accent', x: 0, y: i / 200 }, true);
    advance(48);
  }
  advance(5000);
  const count = telemetry.echoes;
  expect(count).toBeGreaterThan(0);
  band.conduct({ kind: 'accent', x: -.75, y: .25 }, true);
  advance(1900);
  expect(telemetry.echoes).toBe(count);
  advance(200);
  expect(telemetry.echoes).toBe(count + 1);
  expect(telemetry.echoAt).toBe(0);
  expect(telemetry.echoPoint).toEqual([-.75, .25]);
});

it('the composer keeps positions paired with the last eight scale steps', () => {
  const composer = new Composer(5);
  composer.setWorld(worldMusicFor('lagoon'));
  for (let i = 0; i < 10; i++) composer.hear(i, [i / 10, -i / 10]);
  composer.step(4, 72);
  const echoes = composer.out.filter(n => n.echo !== undefined);
  expect(echoes).toHaveLength(8);
  echoes.forEach(({ deg, echoPoint }, i) => {
    expect(deg).toBe(i + 2);
    expect(echoPoint).toEqual([deg / 10, -deg / 10]);
  });
});

it('quick taps on the animals stay close to the level of slow ones', () => {
  const sr = 12000;
  const level = (id: string, gap: number, taps: number) => {
    const stage = STAGES[id], band = new StageBand(stage, sr, new LullEngine(sr).telemetry);
    let sum = 0, n = 0;
    for (let i = 0; i < taps; i++) {
      band.conduct({ kind: 'feature', part: stage.cast[i % stage.cast.length].part }, true);
      for (let k = 0; k < gap * sr; k++, n++) { band.tickAudio(true); sum += (band.left ** 2 + band.right ** 2) / 2; }
    }
    return 10 * Math.log10(sum / n);
  };
  for (const id of ['relax', 'sleep', 'hibernation']) expect(level(id, .06, 40) - level(id, 1.2, 4)).toBeLessThan(4);
});
