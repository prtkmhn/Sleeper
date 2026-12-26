import { describe, expect, it } from 'vitest';
import { formOf } from './forms';
import { type Cast, sculpt } from './sculpt';

const corners = (id: string, detail: number, most?: number) => sculpt(formOf(id)!, detail, most ? { most, along: .65, below: .5 } : undefined);
const whole = (c: Cast) => {
  for (const v of [c.pos, c.nrm, c.skin]) for (let i = 0; i < v.length; i++) if (!Number.isFinite(v[i])) return false;
  for (let i = 0; i < c.idx.length; i++) if (c.idx[i] >= c.pos.length / 3) return false;
  for (let i = 0; i < c.skin.length; i += 3) if (c.skin[i] < 0 || c.skin[i] > 1 || c.skin[i + 1] < 0 || c.skin[i + 1] > 1) return false;
  return true;
};

describe('what a phone has to carry', () => {
  it('the one who rides is made of 25 to 35 thousand corners, and every point of them has paint', () => {
    const c = corners('rider', 1);
    expect(c.idx.length).toBeLessThan(35_000); expect(c.idx.length).toBeGreaterThan(25_000); expect(whole(c)).toBe(true);
    expect(c.sheet.w * c.sheet.h).toBeLessThan(5);
  });
  it.each(['humpback', 'turtle', 'manta', 'whaleShark', 'babyHumpback', 'seal'])('a %s to ride on stays under 45 thousand, a rough one under 15', (id) => {
    const c = corners(id, .6, 45_000), r = corners(id, .3, 9000);
    expect(c.idx.length).toBeLessThanOrEqual(45_000); expect(r.idx.length).toBeLessThan(15_000); expect(whole(c)).toBe(true); expect(whole(r)).toBe(true);
    // The rough one is the same animal: the seat on its back does not move when the fine one comes.
    const top = (x: Cast) => { let t = -9; for (let i = 0; i < x.pos.length; i += 3) if (Math.abs(x.pos[i + 2]) < .045 && x.pos[i] > .1 && x.pos[i] < .15) t = Math.max(t, x.pos[i + 1]); return t; };
    expect(Math.abs(top(c) - top(r))).toBeLessThan(.008);
  });
});
