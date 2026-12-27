import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ANCIENT, GUESTS } from './kinds';
import { amount, type Animal, type Around, CAST, KIND, LASTS, Life, pose, seen } from './life';

// The same chances every time, so that a test never fails only now and then.
beforeEach(() => { let n = 7; vi.spyOn(Math, 'random').mockImplementation(() => (n = n * 16807 % 2147483647) / 2147483647); });
afterEach(() => vi.restoreAllMocks());
const floor = { land: () => -3 };
const o = (more: Partial<Around> = {}): Around => ({ x: 0, y: -.4, z: 0, way: 0, climb: 0, speed: 1.6, wide: .285, levels: [1, 1, 1, 1], notes: [0, 0, 0, 0], full: .5, rest: 0, still: 1, floor, ...more });
/** Swims along with you, and calls `each` with every animal, before and after. */
const run = (life: Life, seconds: number, env: Around, each?: (a: Animal, was: Animal | undefined) => void) => {
  for (let t = 0; t < seconds; t += .033) {
    const flat = Math.cos(env.climb) * env.speed * .033; env.x += Math.sin(env.way) * flat; env.z -= Math.cos(env.way) * flat; env.y += Math.sin(env.climb) * env.speed * .033;
    const was = each && new Map(life.all.map((a) => [a.id, { ...a, p: [...a.p] as Animal['p'] }])); life.step(.033, env); if (each) for (const a of life.all) each(a, was!.get(a.id));
  }
  return env;
};
const many = (life: Life, band: number) => life.all.filter((a) => a.band === band && !a.leaving && !a.guest).length;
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
const swims = (a: Animal) => a.kind.way !== 'drift' && a.kind.way !== 'stand';
describe('they swim, nobody pulls them on a string', () => {
  it('goes where it looks through the stream that carries you too, never jumps, and turns no faster than it can', () => {
    const { life, env } = start(); let turn = 0, jump = 0, sideways = 0;
    run(life, 40, env, (a, w) => {
      if (!w || !swims(a)) return; const dx = a.p[0] - w.p[0], dz = a.p[2] - w.p[2], across = Math.cos(env.way) * dx + Math.sin(env.way) * dz;
      jump = Math.max(jump, Math.hypot(dx, dz) - (a.speed + env.speed) * .033); const at = seen(a.p, env); if (a.hit < 0 && !a.leaving && a.mate < 0 && Math.abs(at[0]) < .28 * (4.6 - at[2]) && at[2] < .7) sideways = Math.max(sideways, Math.abs(across - Math.sin(a.way - env.way) * Math.cos(a.climb + a.loop) * a.speed * .033));
      let d = Math.abs(a.way - w.way); if (d > 3) d = 2 * Math.PI - d; turn = Math.max(turn, d / .033 / a.kind.agile);
    });
    expect(jump).toBeLessThan(.002); expect(sideways).toBeLessThan(.002); expect(turn).toBeLessThan(2.9);
  });
  it('nobody is ever gone from the picture while its part plays, in no place', () => {
    for (const song of Object.keys(CAST)) {
      const env = o({ y: song === 'ocean' ? 30 : -.4, sky: song === 'ocean' }), { life } = start(song, env), gone = [0, 0, 0, 0]; let longest = 0;
      for (let t = 0; t < 60; t += .25) { run(life, .24, env); for (let b = 0; b < 4; b++) { const in_ = life.all.some((a) => { if (a.band !== b || a.guest) return false; const [x, , z] = seen(a.p, env); return z < 3 && z > -16 && Math.abs(x) < .285 * (4.7 - z) + .4 * a.kind.size; }); gone[b] = in_ ? 0 : gone[b] + .25; longest = Math.max(longest, gone[b]); } }
      expect(longest, song).toBeLessThan(1.6);
    }
  });
  it('stays with you when you turn, and in the picture', () => {
    const { life, env } = start(); let in_ = 0, all = 0;
    env.turn = .22; const go = (s: number, each?: (a: Animal) => void) => { for (let t = 0; t < s; t += .1) { env.way += .022; run(life, .099, env, each); } };
    go(14); go(12, (a) => { if (a.leaving || a.guest) return; const [x, , z] = seen(a.p, env); all++; if (z < 3 && Math.abs(x) < .285 * (5.2 - z) + .3) in_++; });
    expect(in_ / all).toBeGreaterThan(.8);
  });
  it('keeps out of the sand and of each other', () => {
    const { life, env } = start('relax', o({ y: -1.7 })); let low = 9; run(life, 40, env, (a) => { low = Math.min(low, a.p[1]); }); expect(low).toBeGreaterThan(-3);
    let hit = 0, n = 0; run(life, 20, env, (a) => { for (const b of life.all) if (b !== a) { n++; if (Math.hypot(a.p[0] - b.p[0], a.p[1] - b.p[1], a.p[2] - b.p[2]) < .16 * (a.kind.size + b.kind.size)) hit++; } }); expect(hit / n).toBeLessThan(.02);
  });
  it('stays in the open water beside a wall of rock, where you can see it', () => {
    // A canyon: rock to the right of you, and a wall across far ahead that comes nearer.
    const env = o({ y: -44, floor: { land: (x, z) => x > 2.6 || z < -70 ? -20 : -47 } }), { life } = start('fire', env); let inside = 0, all = 0, seen_ = 0;
    run(life, 30, env, (a) => { if (a.leaving || a.guest) return; all++; const [x, , z] = seen(a.p, env); if (env.floor.land(a.p[0], a.p[2]) > a.p[1] + 1) inside++; else if (z < 3 && Math.abs(x) < .285 * (4.7 - z) + .4 * a.kind.size) seen_++; });
    expect(inside / all).toBeLessThan(.06); expect(seen_ / all).toBeGreaterThan(.8);
  });
  it('comes along up a steep way and down again', () => {
    for (const climb of [.7, -.6]) {
      const env = o({ y: climb > 0 ? -60 : -20, climb, speed: 2.4, floor: { land: () => -90 } }), { life } = start('focus', env); let near = 0, all = 0;
      run(life, 14, env, (a) => { if (a.leaving || a.guest) return; const [x, y, z] = seen(a.p, env), up = y - env.y + z * Math.tan(climb) * .7; all++; if (Math.abs(up) < 3.4 && z < 3 && Math.abs(x) < .285 * (4.7 - z) + .4 * a.kind.size) near++; }); expect(near / all, String(climb)).toBeGreaterThan(.85);
    }
  });
  it('sometimes works and sometimes glides', () => { const { life, env } = start(); const e: number[] = []; run(life, 30, env, (a) => { if (a.band === 1) e.push(a.effort); }); expect(Math.min(...e)).toBeLessThan(.35); expect(Math.max(...e)).toBeGreaterThan(.55); });
  it('shows its side as well as its back', () => { const { life, env } = start('ice'); let most = 0; run(life, 40, env, (a) => { if (a.band === 0 && !a.guest) most = Math.max(most, Math.abs(Math.sin(a.way - env.way))); }); expect(most).toBeGreaterThan(.5); });
});
describe('a touch', () => {
  it('is answered by every kind in its own way, and it always comes back', () => {
    const path = new Map<string, string>();
    for (const song of Object.keys(CAST)) for (let b = 0; b < 4; b++) {
      const { life, env } = start(song), a = life.all.find((q) => q.band === b && !q.leaving && !q.guest)!, { answer } = a.kind, T = LASTS[answer], m = a.m; let roll = 0, loop = 0, moved = 0, still = true;
      expect(life.touch(a.id)).toBe(a); expect(a.glow).toBe(1); const was = [...m.act, ...m.K];
      run(life, .5, env, (q) => { if (q === a && (Math.abs(q.loop) + Math.abs(q.roll) + Math.abs(q.rate) > .02 || q.light < 1 || m.act.some((v, i) => Math.abs(v - was[i]) > .02))) still = false; }); expect(still, a.kind.id).toBe(false);
      run(life, T, env, (q) => { if (q !== a) return; roll = Math.max(roll, Math.abs(q.roll)); loop = Math.max(loop, Math.abs(q.loop)); moved = Math.max(moved, q.speed); });
      // Whoever turns about itself, and whoever stands on end, does it because that is its way: nobody else does.
      const rolls = ['spin', 'back', 'tilt', 'breach'].includes(answer); if (a.mate < 0) { expect(roll > 1, a.kind.id).toBe(rolls); expect(loop > .7, a.kind.id).toBe(['loop', 'breach', 'spyhop'].includes(answer)); } path.set(a.kind.id, answer);
      run(life, 9, env); const back = seen(a.p, env); expect(Math.hypot(back[0], back[2]), a.kind.id).toBeLessThan(15); if (a.mate < 0) expect(Math.abs(a.roll), a.kind.id).toBeLessThan(.2);
    }
    expect(new Set(path.values()).size).toBeGreaterThan(12);
  });
  it('turns a whole school', () => { const { life, env } = start('deeperfocus'), a = life.all.find((q) => q.kind.id === 'tang')!; life.touch(a.id); run(life, 1, env); for (const b of life.all) if (b.kind === a.kind) expect(b.hit).toBeGreaterThan(0); });
});
describe('who passes by', () => {
  it('answers a touch where you can see it, every kind there is', () => {
    for (const id of Object.keys(KIND)) {
      if (KIND[id].way === 'stand') continue;
      const { life, env } = start('focus', o({ has: () => true })); life.guests([id]); let g: Animal | undefined;
      for (let t = 0; t < 90 && !g; t += .1) { run(life, .1, env); g = life.all.find((a) => a.guest && !a.leaving); } if (!g) { expect(CAST.focus.map((c) => c.kind)).toContain(id); continue; }
      run(life, 10, env); expect(life.touch(g.id), id).toBe(g); let gone = 0;
      for (let t = 0; t < LASTS[KIND[id].answer]; t += .1) { run(life, .1, env); const [x, , z] = seen(g.p, env); if (z > 3 || z < -16 || Math.abs(x) > .285 * (4.7 - z) + .3 * g.kind.size) gone += .1; } expect(gone, id).toBeLessThan(1.3);
    }
  });
  it('comes one after the other, never without a body, and swims off again', () => {
    const { life, env } = start('focus'), met: string[] = []; let most = 0; env.has = () => false; run(life, 60, env, (a) => { if (a.guest) met.push(a.kind.id); }); expect(met).toEqual([]);
    env.has = () => true; run(life, 240, env, () => { const now = new Set(life.all.filter((a) => a.guest && !a.leaving).map((a) => a.kind.id)); most = Math.max(most, now.size); for (const id of now) if (!met.includes(id)) met.push(id); });
    expect(most).toBe(1); expect(met.length).toBeGreaterThan(3); expect(met.every((id) => GUESTS.focus.includes(id))).toBe(true); expect(life.all.length).toBeLessThan(30);
  });
  it('those of deep time come only when an age calls them', () => {
    for (const list of Object.values(GUESTS)) for (const id of list) { expect(KIND[id], id).toBeTruthy(); expect((ANCIENT as readonly string[]).includes(id), id).toBe(false); }
    const { life, env } = start('focus'), met = new Set<string>(); life.guests(['ammonite', 'plesiosaur']); run(life, 90, env, (a) => { if (a.guest && !a.leaving) met.add(a.kind.id); }); expect([...met].sort()).toEqual(['ammonite', 'plesiosaur']);
    life.guests(null); run(life, 90, env); expect(GUESTS.focus).toContain(life.coming);
  });
});
it('looks where it goes', () => { const m = pose(Math.PI / 2, 0, 0); expect(m[0]).toBeCloseTo(1); expect(m[2]).toBeCloseTo(0); const u = pose(1, .5, 0); expect(u[1]).toBeCloseTo(Math.sin(.5)); });
