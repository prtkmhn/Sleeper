import { describe, expect, it } from 'vitest';
import { STAGES } from '../../core/stage';
import { formOf } from './forms';
import { sculpt } from './sculpt';
import { SCHOOLS, SPECIES } from './species';

/** Bodies of glass and jelly keep their own painter. */
const SOFT = ['jelly', 'combJelly', 'siphonophore', 'anemone', 'fireflySquid'];
const players = [...new Set(Object.values(STAGES).flatMap((s) => s.cast.filter((c) => SPECIES[c.species] ?? SCHOOLS[c.species]).map((c) => c.species)))];

function check(id: string, detail: number) {
  const form = formOf(id)!, c = sculpt(form, detail), points = c.pos.length / 3;
  for (const list of [c.pos, c.nrm, c.uv, c.skin, c.fin, c.ao]) for (const n of list) if (!Number.isFinite(n)) throw new Error(`${id}: a broken number`);
  for (const i of c.idx) if (i >= points) throw new Error(`${id}: a triangle without a corner`);
  for (let i = 0; i < c.skin.length; i += 3) if (c.skin[i] < 0 || c.skin[i] > 1 || c.skin[i + 1] < 0 || c.skin[i + 1] > 1) throw new Error(`${id}: paint off the sheet`);
  let odd = 0; for (let i = 0; i < c.nrm.length; i += 3) if (Math.abs(Math.hypot(c.nrm[i], c.nrm[i + 1], c.nrm[i + 2]) - 1) > .02) odd++;
  expect(odd / points, id).toBeLessThan(.01);
  return { triangles: c.idx.length / 3, reach: c.reach };
}

describe('modelled animals', () => {
  it('every animal that plays has a modelled body, unless it is made of glass', () => {
    for (const id of players) expect(!!formOf(id) || SOFT.includes(id), id).toBe(true);
  });
  // The otter that dives is only met on the ride, so no cast names it.
  it.each([...players.filter((id) => !SOFT.includes(id)), 'divingOtter'])('%s is whole, close by and far away', (id) => {
    const near = check(id, .58), far = check(id, .08);
    expect(near.triangles).toBeGreaterThan(3000); expect(near.triangles).toBeLessThan(26000);
    expect(far.triangles).toBeLessThan(6500); expect(near.reach).toBeLessThan(1.35);
  });
  it('the shoals are built of very few triangles', () => {
    let n = 0;
    for (const id of Object.keys(SCHOOLS)) if (formOf(id)) { n++; expect(check(id, .06).triangles, id).toBeLessThan(620); }
    expect(n).toBeGreaterThan(40);
  });
});
