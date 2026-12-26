import { describe, expect, it } from 'vitest';
import { amount, type Animal, type Around, CAST, KIND, LASTS, Life, pose, seen } from './life';

const floor = { land: () => -3 };
const o = (more: Partial<Around> = {}): Around => ({ x: 0, y: -.4, z: 0, way: 0, climb: 0, speed: 1.6, wide: .285, levels: [1, 1, 1, 1], notes: [0, 0, 0, 0], full: .5, rest: 0, still: 1, floor, ...more });
/** Swims along with you, and calls `each` with every animal, before and after. */
const run = (life: Life, seconds: number, env: Around, each?: (a: Animal, was: Animal | undefined) => void) => {
  for (let t = 0; t < seconds; t += .033) {
    env.x += Math.sin(env.way) * env.speed * .033; env.z -= Math.cos(env.way) * env.speed * .033;
    const was = each && new Map(life.all.map((a) => [a.id, { ...a, p: [...a.p] as Animal['p'] }])); life.step(.033, env); if (each) for (const a of life.all) each(a, was!.get(a.id));
  }
  return env;
};
const many = (life: Life, band: number) => life.all.filter((a) => a.band === band && !a.leaving).length;
const start = (song = 'study', env = o()) => { const life = new Life(); life.play(song); run(life, 12, env); return { life, env }; };

describe('louder is more of them', () => {
  it('grows with the level, and one always stays', () => {
    for (const k of Object.values(KIND)) { const n = [0, .5, 1, 1.5, 2].map((l) => amount(l, k.many)); expect(n[0]).toBe(1); expect(n[4]).toBeGreaterThan(n[2]); n.forEach((v, i) => { if (i) expect(v).toBeGreaterThanOrEqual(n[i - 1]); }); }
  });
  it('they swim in when a part is turned up, and off when it is turned down', () => {
    const { life, env } = start(), was = many(life, 3); env.levels = [1, 1, 1, 2]; run(life, 14, env); expect(many(life, 3)).toBeGreaterThan(was * 1.5); const near = life.close[3];
    env.levels = [1, 1, 1, 0]; run(life, 16, env); expect(many(life, 3)).toBe(1); expect(life.close[3]).toBeLessThan(near - .5); expect(many(life, 2)).toBe(1);
  });
  it('every song has a kind and a voice of its own for each part', () => { for (const cast of Object.values(CAST)) { expect(new Set(cast.map((c) => c.kind)).size).toBe(4); expect(new Set(cast.map((c) => c.voice)).size).toBe(4); for (const c of cast) expect(KIND[c.kind]).toBeTruthy(); } });
});
describe('they swim, nobody carries them', () => {
  it('goes where it looks, never jumps, and turns no faster than it can', () => {
    const { life, env } = start(); let turn = 0, jump = 0;
    run(life, 40, env, (a, w) => { if (!w) return; jump = Math.max(jump, Math.hypot(a.p[0] - w.p[0], a.p[2] - w.p[2]) - a.speed * .033); let d = Math.abs(a.way - w.way); if (d > 3) d = 2 * Math.PI - d; turn = Math.max(turn, d / .033 / a.kind.agile); });
    expect(jump).toBeLessThan(.002); expect(turn).toBeLessThan(2.4);
  });
  it('stays with you when you turn, and in the picture', () => {
    const { life, env } = start(); let in_ = 0, all = 0;
    env.turn = .22; const go = (s: number, each?: (a: Animal) => void) => { for (let t = 0; t < s; t += .1) { env.way += .022; run(life, .099, env, each); } };
    go(14); go(12, (a) => { if (a.leaving) return; const [x, , z] = seen(a.p, env); all++; if (z < 3 && Math.abs(x) < .285 * (5.2 - z) + .3) in_++; });
    expect(in_ / all).toBeGreaterThan(.8);
  });
  it('keeps out of the sand and of each other', () => {
    const { life, env } = start('relax', o({ y: -1.7 })); let low = 9; run(life, 40, env, (a) => { low = Math.min(low, a.p[1]); }); expect(low).toBeGreaterThan(-3);
    let hit = 0, n = 0; run(life, 20, env, (a) => { for (const b of life.all) if (b !== a) { n++; if (Math.hypot(a.p[0] - b.p[0], a.p[1] - b.p[1], a.p[2] - b.p[2]) < .16 * (a.kind.size + b.kind.size)) hit++; } }); expect(hit / n).toBeLessThan(.02);
  });
  it('sometimes works and sometimes glides', () => { const { life, env } = start(); const e: number[] = []; run(life, 30, env, (a) => { if (a.band === 1) e.push(a.effort); }); expect(Math.min(...e)).toBeLessThan(.35); expect(Math.max(...e)).toBeGreaterThan(.55); });
});
describe('a touch', () => {
  it('is answered by every kind in its own way, and it always comes back', () => {
    const path = new Map<string, string>();
    for (const song of Object.keys(CAST)) for (let b = 0; b < 4; b++) {
      const { life, env } = start(song), a = life.all.find((q) => q.band === b && !q.leaving)!, from = seen(a.p, env), T = LASTS[a.kind.answer]; let roll = 0, loop = 0, far = 0;
      expect(life.touch(a.id)).toBe(a);
      run(life, T + .2, env, (q) => { if (q !== a) return; roll = Math.max(roll, Math.abs(q.roll)); loop = Math.max(loop, q.loop); const n = seen(q.p, env); far = Math.max(far, Math.hypot(n[0] - from[0], n[1] - from[1], n[2] - from[2])); });
      if (a.kind.answer !== 'pass') expect(far, a.kind.id).toBeGreaterThan(.35);
      // Only seals and otters turn about themselves, and only mantas loop.
      expect(roll > 1.2, a.kind.id).toBe(['spin', 'back'].includes(a.kind.answer)); expect(loop > 1).toBe(a.kind.answer === 'loop'); path.set(a.kind.id, a.kind.answer);
      run(life, 9, env); const back = seen(a.p, env); expect(Math.hypot(back[0], back[2]), a.kind.id).toBeLessThan(13); expect(Math.abs(a.roll)).toBeLessThan(.2);
    }
    expect(new Set(path.values()).size).toBe(8);
  });
});
it('looks where it goes', () => { const m = pose(Math.PI / 2, 0, 0); expect(m[0]).toBeCloseTo(1); expect(m[2]).toBeCloseTo(0); const u = pose(1, .5, 0); expect(u[1]).toBeCloseTo(Math.sin(.5)); });
