import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { carryMix, songMix } from '../../core/mix';
import { OCEAN_SONGS } from '../../core/stage';
import { effects, skyWorld } from './ensemble';
import { seaMix } from './heard';
import { CLOUDS } from './layers';
import { type Around, dress, Life, seen } from './life';
import { Play } from './play';
import { extent, foresee, NUDGE } from './room';

// The same chances every time, so that a test never fails only now and then.
let n = 7; beforeEach(() => { n = 7; vi.spyOn(Math, 'random').mockImplementation(() => (n = n * 16807 % 2147483647) / 2147483647); });
afterEach(() => vi.restoreAllMocks());
const DT = 1 / 30;
/** As in the app: with the animals of the nature sounds, in long bends. */
function world(song: string, more: Partial<Around> = {}) {
  const sky = skyWorld(song), life = new Life(), first = carryMix(song, { ocean: .5, ambience: .25, mixes: {} }); life.sounds = effects(sky, 'white', seaMix(song, songMix(first.mix), first.trims)).filter((f) => f.level > 0); life.play(song);
  const o: Around = { x: 0, y: sky ? CLOUDS + 4 : 0, z: 0, way: 0, climb: 0, speed: 2, turn: 0, wide: .319, levels: [1, 1, 1, 1], notes: [0, 0, 0, 0], full: .5, rest: 0, still: 1, floor: { land: () => -8 }, sky, ...more }; let t = 0;
  const swim = (seconds: number, each?: () => void) => { for (let i = 0; i < seconds / DT; i++) { t += DT; const by = .10 * Math.sin(t * .21) + .06 * Math.sin(t * .47); o.turn = by; o.way += by * DT; o.x += Math.sin(o.way) * o.speed * DT; o.z -= Math.cos(o.way) * o.speed * DT; life.step(DT, o); each?.(); } };
  return { life, o, swim };
}
const mine = (life: Life) => life.all.filter((a) => !a.sound && !a.guest && !a.leaving);

it('hardly ever needs the last resort, and then nobody could see it', () => {
  for (const song of OCEAN_SONGS) {
    const { life, swim } = world(song); swim(5); let all = 0, eased = 0, most = 0; swim(60, () => { all++; if (life.shoved > .02) eased++; most = Math.max(most, life.shoved); });
    expect(most, song).toBeLessThanOrEqual(NUDGE + 1e-6); expect(eased / all, song).toBeLessThan(.12);
  }
});
it('sees somebody coming a second before they meet, and gives way across the way and not back along it', () => {
  const { life, swim } = world('focus'); swim(1); const [a, b] = mine(life).filter((q) => q.kind.way === 'swim').slice(0, 2), out: [number, number, number] = [0, 0, 0], S = a.u.S + b.u.S;
  const meet = (d: number, speed: number) => { a.p = [0, 0, 0]; b.p = [.15, .1, -d]; a.v = [0, 0, -speed]; b.v = [0, 0, speed]; a.way = 0; b.way = Math.PI; return foresee(a, [a, b], out); };
  expect(meet(S * .5 + 2, 1)).toBeGreaterThan(0); expect(Math.hypot(out[0], out[1])).toBeGreaterThan(Math.abs(out[2]));
  const early = Math.hypot(...out); meet(S * .5 + .5, 1); expect(Math.hypot(...out)).toBeGreaterThan(early);
  // Two that swim apart leave each other alone.
  expect(meet(S + 1, -1)).toBe(0); expect(Math.hypot(...out)).toBe(0);
});
it('never jumps, never jerks: nobody changes its speed faster than an animal can', () => {
  for (const song of ['lullaby', 'focus', 'ice', 'ocean']) {
    const { life, swim } = world(song); swim(5); const was = new Map<number, number[]>(), old = new Map<number, number[]>(); let step = 0; const jerks: number[] = [];
    swim(50, () => { for (const a of life.all) { const w = old.get(a.id), v = w && a.p.map((x, i) => (x - w[i]) / DT), u = was.get(a.id); if (v) { step = Math.max(step, Math.hypot(...v)); if (u && !a.leaving) jerks.push(Math.hypot(...v.map((x, i) => x - u[i])) / DT); was.set(a.id, v); } old.set(a.id, [...a.p]); } });
    jerks.sort((p, q) => p - q); expect(step, song).toBeLessThan(9); expect(jerks[Math.floor(jerks.length * .99)], song).toBeLessThan(5);
  }
});
it('strokes make it faster, and a glide loses that again', () => {
  for (const song of ['focus', 'lullaby', 'ocean']) {
    const { life, swim } = world(song); swim(5); let up = 0, ups = 0, down = 0, downs = 0; const was = new Map<number, number>();
    swim(60, () => { for (const a of mine(life)) { if (a.kind.way === 'drift') continue; const v = was.get(a.id); if (v !== undefined) { if (a.effort > .62) { up += a.speed - v; ups++; } else if (a.effort < .30) { down += a.speed - v; downs++; } } was.set(a.id, a.speed); } });
    expect(ups, song).toBeGreaterThan(200); expect(downs, song).toBeGreaterThan(200); expect(up / ups / DT, song).toBeGreaterThan(.02); expect(down / downs / DT, song).toBeLessThan(-.02);
  }
});
it('feels a finger in the very next picture, before anybody knows what the finger wants', () => {
  const { life, o, swim } = world('lullaby'); swim(8); const a = mine(life).find((q) => q.kind.id === 'beluga')!, lit = () => Math.max(...(dress(a, o, .16).lift as number[])), before = lit(), head = (a.u.arc as number[])[0], eye = (a.u.turnHead as number[])[0];
  life.notice(a); swim(DT); expect(lit()).toBeGreaterThan(before + .25); expect(Math.abs((a.u.arc as number[])[0] - head) + Math.abs((a.u.turnHead as number[])[0] - eye)).toBeGreaterThan(.01);
});
it('gathers itself, answers, and swims on; let go by a finger it goes on from where it is', () => {
  const { life, o, swim } = world('focus'); swim(8); const a = mine(life).find((q) => q.kind.id === 'turtle')!; life.touch(a.id); swim(.1); expect(a.coil).toBeGreaterThan(.2); swim(9); expect(a.hit).toBeLessThan(0); expect(a.coil).toBeLessThan(.05);
  const play = new Play(life, () => {}); play.tow(a.id, 0, 0); const point = () => [.4, 1.4, -4] as [number, number, number]; swim(3, () => play.step(DT, point)); expect(Math.hypot(...seen(a.p, o).map((v, i) => v - (i === 1 ? o.y : 0) - point()[i]))).toBeLessThan(1);
  let most = 0, was = [...a.p], had: number[] | undefined; play.tow(a.id, null); swim(3, () => { const v = a.p.map((x, i) => (x - was[i]) / DT); if (had) most = Math.max(most, Math.hypot(...v.map((x, i) => x - had![i]))); had = v; was = [...a.p]; }); expect(most).toBeLessThan(.35);
});
it('one sees the four who play most of the time, each in the open water beside or before you', () => {
  for (const song of OCEAN_SONGS) {
    const { life, o, swim } = world(song); swim(5); const there = [0, 0, 0, 0]; let all = 0, four = 0;
    swim(80, () => { all++; let m = 0; for (let b = 0; b < 4; b++) if (mine(life).some((a) => { if (a.band !== b) return false; const [x, , z] = seen(a.p, o); return z < 1 && z > -9 && Math.abs(x) < .319 * (5 - z) && Math.hypot(x, z) > .8; })) { there[b]++; m++; } if (m === 4) four++; });
    expect(Math.min(...there) / all, song).toBeGreaterThan(.7); expect(four / all, song).toBeGreaterThan(.6);
  }
});
it('no two of a kind beat their fins in one time', () => {
  const { life, swim } = world('focus'); swim(20); const of = (id: string) => mine(life).filter((a) => a.kind.id === id); for (const q of [of('parrotfish')]) { expect(q.length).toBeGreaterThan(1); let same = 0, all = 0; swim(10, () => { for (const a of q) for (const b of q) if (a.id < b.id) { all++; if (Math.cos(a.m.ph - b.m.ph) > .97) same++; } }); expect(same / all).toBeLessThan(.4); }
});
it('plays now and then, and leaves you in peace when everything rests', () => {
  // A pair that circles, and somebody who comes to look at you, counted when it begins.
  const count = (more: Partial<Around>) => { n = 7; const { life, swim } = world('focus', more), had = new Set<number>(); let events = 0, seen_ = -1; swim(5); swim(300, () => { for (const a of mine(life)) { if (a.mate >= 0 && !had.has(a.id)) { events += .5; had.add(a.id); } else if (a.mate < 0) had.delete(a.id); } const v = life.visitor?.id ?? -1; if (v >= 0 && v !== seen_) events++; seen_ = v; }); return events; };
  const awake = count({}), asleep = count({ rest: .9, full: .1 }); expect(awake).toBeGreaterThan(6); expect(asleep).toBeLessThan(awake * .75);
});
it('nobody swims through anybody, also when the great ones change places, whatever the chances', () => {
  // How long and how broad they are along the line between them, 1: they just touch.
  for (const song of ['lullaby', 'ice', 'odyssey', 'fire', 'hibernation', 'focus']) for (const from of [101, 1078, 3032]) {
    n = from; const { life, swim } = world(song); let least = 9, who = '';
    swim(60, () => { for (const a of life.all) for (const b of life.all) if (b.id < a.id) { const x = a.p[0] - b.p[0], z = a.p[2] - b.p[2], flat = Math.hypot(x, z) || 1, d = Math.hypot(x, a.p[1] - b.p[1], z) / (a.u.S * extent(a, x / flat, z / flat) + b.u.S * extent(b, x / flat, z / flat)); if (d < least) { least = d; who = `${a.kind.id}${a.nth} ${b.kind.id}${b.nth}`; } } });
    expect(least, `${song} ${from} ${who}`).toBeGreaterThan(.72);
  }
});
it('the wings of a ray that carries you beat in open water', () => {
  const inside = (span: number) => { let hit = 0, all = 0; for (const from of [101, 1078, 3032]) { n = from; const { life, o, swim } = world('focus', { span }); swim(6); swim(60, () => { all++; if (life.all.some((a) => { const [x, y, z] = seen(a.p, o); return Math.abs(x) < 1.65 + .25 * a.u.S && Math.abs(z) < .5 + .35 * a.u.S && Math.abs(y - o.y) < .35 + .1 * a.u.S; })) hit++; }); } return hit / all; };
  expect(inside(1.65)).toBeLessThan(.08);
});
it('its own note shows in it softly: no flash, and it is over again before long', () => {
  const { life, o, swim } = world('lullaby'); swim(8); for (const id of ['beluga', 'jelly']) {
    const a = mine(life).find((q) => q.kind.id === id && !q.nth)!, lit = () => Math.max(...(dress(a, o, 0).lift as number[])), rest = lit(); let step = 0, most = 0, was = rest;
    const notes = [0, 0, 0, 0]; o.notes = notes; swim(DT); notes[a.band] = .3; swim(1.2, () => { const now = lit(); step = Math.max(step, now - was); most = Math.max(most, now); was = now; }); expect(most, id).toBeGreaterThan(rest + .2); expect(step, id).toBeLessThan(.10);
    o.notes = [0, 0, 0, 0]; swim(5); expect(lit(), id).toBeLessThan(rest + .1);
  }
});
