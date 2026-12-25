import { describe, expect, it } from 'vitest';
import { Company, SLOTS } from './company';
import { beatsFor, Pace, speedOf } from './pace';
import type { Friend } from './realm';

const fish = (id: string): Friend => ({ id, name: id, size: .8, swim: [.2, 0, 4, .1], voice: 'flute' });
const world = { pool: [fish('a'), fish('b'), fish('c')], wide: .46 / 1.62, fast: .4, near: 0, away: 0, lean: 0, low: 0, open: true, still: 1 };
const run = (c: Company, seconds: number, more = {}) => { for (let t = 0; t < seconds; t += 1 / 30) c.step(1 / 30, { ...world, ...more }); };

describe('the animals you meet', () => {
  it('somebody is there from the first moment, and always somebody to touch', () => {
    const c = new Company();
    c.step(1 / 30, world);
    expect(c.pals).toHaveLength(1);
    for (let s = 0; s < 120; s++) { run(c, 1); if (s > 12) expect(c.pals.some((p) => p.going === 'near')).toBe(true); }
  });
  it('nobody jumps: every step is a swim', () => {
    const c = new Company();
    let most = 0;
    for (let i = 0; i < 3000; i++) {
      const was = new Map(c.pals.map((p) => [p.id, [...p.at]]));
      c.step(1 / 30, world);
      if (i % 400 === 200 && c.pals[0]) c.touch(c.pals[0].id);
      for (const p of c.pals) { const a = was.get(p.id); if (a) most = Math.max(most, Math.hypot(p.at[0] - a[0], p.at[1] - a[1], p.at[2] - a[2])); }
    }
    expect(most).toBeLessThan(5.1 / 30);
  });
  it('joins when touched, stays for good, and leaves when touched again', () => {
    const c = new Company();
    run(c, 5);
    const id = c.pals[0].id, took = c.touch(id)!;
    expect(took.joined).toBe(true);
    run(c, 300);
    const p = c.pals.find((q) => q.id === id)!;
    expect(p.going).toBe('with');
    // On a narrow phone it is still wholly on the glass.
    expect(Math.abs(p.at[0])).toBeLessThan(world.wide * (5.1 - p.at[2]) - .2);
    const left = c.touch(id)!;
    expect(left).toMatchObject({ joined: false, slot: took.slot });
    run(c, 16);
    expect(c.pals.some((q) => q.id === id)).toBe(false);
  });
  it('five make the full chord, each with its own place, and a sixth is not taken', () => {
    const c = new Company();
    for (let i = 0; i < 400 && c.with.length < 5; i++) { run(c, .5); const p = c.pals.find((q) => q.going === 'near'); if (p) c.touch(p.id); }
    expect(new Set(c.with.map((p) => p.slot)).size).toBe(SLOTS.length);
    run(c, 30);
    expect(c.pals).toHaveLength(5);
  });
});

describe('the pace', () => {
  const swim = (bpm: number, energy = .5, own = 1.2, seconds = 40) => { const p = new Pace(); let far = 0; for (let t = 0; t < seconds; t += 1 / 60) { p.step(1 / 60, { bpm, beat: t * bpm / 60, energy }, own); if (t > 20) far += p.speed / 60; } return { p, mean: far / (seconds - 20) }; };
  it('a fast song is several times as fast as a slow one', () => {
    expect(speedOf(120) / speedOf(44)).toBeGreaterThan(6);
    expect(swim(100).mean / swim(52).mean).toBeGreaterThan(2.4);
    expect(swim(80, .9).mean).toBeGreaterThan(swim(80, .2).mean * 1.5);
  });
  it('the tail falls in with the beat', () => {
    for (const bpm of [44, 58, 80, 100, 120]) {
      const { p } = swim(bpm, .5, 1.2, 60), beats = beatsFor(bpm, 1.2 * (.6 + .95 * p.fast)), off = p.stroke / (2 * Math.PI) - 60 * bpm / 60 / beats;
      expect(Math.abs(off - Math.round(off))).toBeLessThan(.04);
    }
  });
  it('never swims backwards, whatever the clock does', () => {
    const p = new Pace(); let was = 0;
    for (let i = 0; i < 4000; i++) { p.step(1 / 60, i % 700 < 500 ? { bpm: 60 + (i * 7) % 60, beat: (i * 13.7) % 90, energy: (i % 100) / 100 } : undefined, 1.4); expect(p.speed).toBeGreaterThan(.2); if (p.stroke > was - 100) expect(p.stroke).toBeGreaterThanOrEqual(was); was = p.stroke; }
  });
});
