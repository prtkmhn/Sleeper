import { describe, expect, it } from 'vitest';
import { Turn } from './turn';

/** Plays a steady picture for a while. */
function play(t: Turn, blocks: number, l: number, r: number) {
  const out: [number, number][] = [];
  for (let b = 0; b < blocks; b++) { t.begin(128); for (let i = 0; i < 128; i++) { if (t.on) { t.tick(l, r); out.push([t.left, t.right]); } else out.push([l, r]); } }
  return out;
}
describe('the picture turns with your head', () => {
  it('leaves the sound alone while the head is straight', () => {
    const t = new Turn(); expect(play(t, 4, .3, .5).at(-1)).toEqual([.3, .5]); expect(t.on).toBe(false);
  });
  it('turns the head left and the middle goes right, as loud as before', () => {
    const t = new Turn(); t.target = .35; const [l, r] = play(t, 400, .5, .5).at(-1)!;
    expect(l).toBeCloseTo(.5 * (Math.cos(.35) - Math.sin(.35)), 3); expect(r).toBeCloseTo(.5 * (Math.cos(.35) + Math.sin(.35)), 3);
    expect(Math.hypot(l, r)).toBeCloseTo(Math.hypot(.5, .5), 3);
  });
  it('glides without a step, and comes to rest', () => {
    const t = new Turn(); t.target = -.35; const there = play(t, 200, .5, .2); t.target = 0; const all = there.concat(play(t, 1200, .5, .2));
    for (let i = 1; i < all.length; i++) expect(Math.abs(all[i][0] - all[i - 1][0])).toBeLessThan(.002);
    expect(all.at(-1)).toEqual([.5, .2]); expect(t.on).toBe(false);
  });
});
