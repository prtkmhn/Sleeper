import { expect, it } from 'vitest';
import { mixFor } from '../core/mix';
import { stageFor } from '../core/stage';
import { Bed } from './bed';
import { Ocean } from './ocean';

const SR = 8000, st = { mixes: {}, ocean: .5, ambience: .25 };
const params = (stage: string) => ({ amount: .35, depth: .3, animals: [], stage });
/** What each sound of nature really adds, whatever it is made of inside. */
function heard(o: Ocean): Record<string, number> {
  const x = o as unknown as { stageBed: { slots: { name: string; gain: number; level: number }[] }; amountS: number; bedGain: number; foreground: number }, all = Math.min(1.6, x.amountS * x.bedGain * x.foreground);
  return Object.fromEntries(x.stageBed.slots.map((s) => [s.name, s.gain * s.level * all]));
}
it.each([['rain', 'nature'], ['ocean', 'move'], ['relax', 'rain'], ['sleep', 'fire'], ['ice', 'uplift'], ['ocean', 'rain']])('the water of %s becomes the water of %s without a step', (a, b) => {
  const o = new Ocean(SR, 3), out = new Float64Array(2), run = (s: number) => { for (let i = 0; i < s * SR; i++) o.tick(out); };
  o.setMix(mixFor(a, st), {}); o.set(params(a)); run(40);
  const alone = heard(o);
  let last = alone, most = 0;
  const go = (s: number) => { for (let t = 0; t < s; t += .05) { run(.05); const now = heard(o); for (const k in now) most = Math.max(most, Math.abs(now[k] - last[k])); last = now; } };
  for (let x = .04; x <= .5; x += .04) { o.between(b, x, mixFor(b, st), {}); go(.36); }
  // As in the app: first the shares and the mix change their names, a moment later the place.
  o.between(a, .5, mixFor(a, st), {}); o.setMix(mixFor(b, st), {}); go(.05); o.set(params(b));
  for (let x = .5; x >= 0; x -= .04) { o.between(a, x, mixFor(a, st), {}); go(.36); }
  o.between('', 0); go(5);
  const end = heard(o), fresh = new Ocean(SR, 3);
  fresh.setMix(mixFor(b, st), {}); fresh.set(params(b)); for (let i = 0; i < 40 * SR; i++) fresh.tick(out);
  const want = heard(fresh), top = Math.max(...Object.values(alone), ...Object.values(want));
  if (process.env.SHOW) console.log(a, b, 'largest change in 50 ms', (most / top).toFixed(3));
  for (const k in want) expect(end[k], k).toBeCloseTo(want[k], 2);
  expect(most / top).toBeLessThan(.12);
});

it('animals between two places keep to the notes both songs have', () => {
  const bed = new Bed(48000), cue = (notes: number[], guest?: boolean) => ({ zero: 0, from: 0, to: 100, notes: Array.from({ length: 50 }, () => notes), beat: null, ...(guest && { guest }) });
  bed.time = 10;
  bed.plan({ cues: [cue([0, 4, 7]), cue([7, 11, 2], true)], tempo: 60, wait: 0 });
  expect(bed.fit()).toEqual([0, 4, 7]);
  bed.lean = .4; expect(bed.fit()).toEqual([7]);
  bed.lean = .6; expect(bed.fit()).toEqual([7]);
  bed.lean = 1; expect(bed.fit()).toEqual([7, 11, 2]);
  expect(stageFor('ice')!.key).toBe('G');
});
