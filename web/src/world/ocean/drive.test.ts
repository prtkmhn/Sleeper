import { describe, expect, it } from 'vitest';
import { Drive } from './drive';
import { BED, CLOUDS, DEEP_FROM, layerAt, PLACES, SKY_FROM, songAt, UP, wayTo } from './layers';

const flat = { land: () => -3 }, o = { stick: null, cruise: 1.6, size: 3, beat: 1.2, song: 'focus', floor: flat, pillars: [], still: 1 } as const;
const run = (d: Drive, seconds: number, more: object = {}) => { for (let t = 0; t < seconds; t += .05) d.step(.05, { ...o, ...more }); return d; };
const at = (song = 'focus') => { const d = new Drive(); d.settle(song, flat); return d; };

describe('swimming where you like', () => {
  it('turns to both sides, all the way round, and back again', () => {
    const r = at(), l = at(); run(r, 2, { stick: { x: 1, y: 0 } }); run(l, 2, { stick: { x: -1, y: 0 } });
    expect(r.way).toBeGreaterThan(.4); expect(l.way).toBeCloseTo(-r.way, 5);
    let round = 0, was = r.way; for (let t = 0; t < 12; t += .05) { r.step(.05, { ...o, stick: { x: 1, y: 0 } }); let d = r.way - was; if (d < -3) d += 2 * Math.PI; round += d; was = r.way; }
    expect(round).toBeGreaterThan(2 * Math.PI);
  });
  it('dives to the sand and does not touch it, and a hand that only steers stays under the light', () => {
    const d = at(); run(d, 14, { stick: { x: 0, y: -1 } }); expect(d.y).toBeGreaterThan(-2.2); expect(d.y).toBeLessThan(-1.2);
    let high = -9; for (let t = 0; t < 40; t += .05) { d.step(.05, { ...o, stick: { x: .8, y: .2 } }); high = Math.max(high, d.y); }
    expect(high).toBeGreaterThan(UP - 2.5); expect(high).toBeLessThan(UP - .5);
  });
  it('rises in time where the floor rises', () => {
    const hill = { land: (_: number, z: number) => -3 + 5 * Math.max(0, Math.min(1, (-z - 20) / 12)) }, d = new Drive(); d.settle('focus', hill); d.z = 0; d.y = -1.6; let least = 9;
    for (let t = 0; t < 30; t += .05) { d.step(.05, { ...o, floor: hill, stick: { x: 0, y: 0 }, cruise: 3 }); least = Math.min(least, d.y - hill.land(d.x, d.z)); }
    expect(d.z).toBeLessThan(-40); expect(least).toBeGreaterThan(.6);
  });
  it('goes around what stands in its way', () => {
    const d = at(); let least = 99; const p = { x: d.x + .2, z: d.z - 15, r: 1.5, top: 4 };
    for (let t = 0; t < 14; t += .05) { d.step(.05, { ...o, stick: { x: 0, y: 0 }, pillars: [p] }); least = Math.min(least, Math.hypot(d.x - p.x, d.z - p.z)); }
    expect(least).toBeGreaterThan(1.5); expect(d.z).toBeLessThan(p.z - 2);
  });
  it('left alone it stays in the place of its song, and sees more than one corner of it', () => {
    const d = at(); let far = 0; const seen = new Set<string>(); let low = 9, high = -9;
    for (let t = 0; t < 600; t += .05) { d.step(.05, o); far = Math.max(far, Math.hypot(...wayTo('focus', d.x, d.z))); seen.add(Math.round(d.x / 10) + ',' + Math.round(d.z / 10)); low = Math.min(low, d.y); high = Math.max(high, d.y); }
    expect(far).toBeLessThan(36); expect(seen.size).toBeGreaterThan(14); expect(high - low).toBeGreaterThan(3);
  });
  it('swims to the place of another song, and the hand can always take over', () => {
    const d = at('study'); d.go('focus'); let t = 0; while (d.going && t < 90) { d.step(.05, { ...o, song: 'study' }); t += .05; }
    expect(t).toBeLessThan(45); expect(songAt(d.x, d.z, 'study')).toBe('focus');
    d.go('study'); d.step(.05, { ...o, stick: { x: .3, y: 0 } }); expect(d.going).toBeNull();
  });
  it('never jumps, whatever the hand does', () => {
    const d = at(); let was = [d.x, d.y, d.z, d.way], most = 0, turn = 0;
    for (let i = 0; i < 1200; i++) { d.step(.033, { ...o, stick: i % 40 < 20 ? { x: i % 80 < 40 ? 1 : -1, y: i % 60 < 30 ? 1 : -1 } : null }); const now = [d.x, d.y, d.z, d.way]; most = Math.max(most, Math.hypot(now[0] - was[0], now[1] - was[1], now[2] - was[2])); let a = Math.abs(now[3] - was[3]); if (a > 3) a = 2 * Math.PI - a; turn = Math.max(turn, a); was = now; }
    expect(most).toBeLessThan(.3); expect(turn).toBeLessThan(.045);
  });
});
/** The long canyon between forest and reef, as steep as it can get. */
const canyon = { land: (x: number) => { const d = Math.abs(x - 250 * Math.round(x / 250)), t = Math.max(0, Math.min(1, (d - 12) / 14)); return -48 + 45 * t * t * (3 - 2 * t); } };
const film = (d: Drive, seconds: number, more: object = {}) => { const all: { y: number; climb: number; step: number }[] = []; for (let t = 0; t < seconds; t += .033) { const was = [d.x, d.y, d.z]; d.step(.033, { ...o, ...more }); all.push({ y: d.y, climb: d.climb, step: Math.hypot(d.x - was[0], d.y - was[1], d.z - was[2]) }); } return all; };
const upto = (d: Drive, done: () => boolean, more: object, most = 40) => { let t = 0; while (!done() && t < most) { d.step(.033, { ...o, ...more }); t += .033; } return t; };
describe('through the skin of the sea', () => {
  const up = { stick: { x: 0, y: 1 } }, down = { stick: { x: 0, y: -1 } };
  it('up goes on up: out of the water and to the clouds, without a stop on the way', () => {
    const d = at(); let slow = 9; const t = upto(d, () => { if (d.y > UP - 1 && d.y < CLOUDS - 4) slow = Math.min(slow, d.speed * Math.sin(d.climb)); return d.y > CLOUDS - 1; }, up);
    expect(t).toBeLessThan(11); expect(slow).toBeGreaterThan(2.5); expect(d.aloft).toBe(true);
    // And there is no wall at the top either: it only gets level, softly.
    const high = film(d, 30, up); expect(Math.max(...high.map((q) => q.y))).toBeLessThan(CLOUDS + 14); expect(Math.abs(d.climb)).toBeLessThan(.1);
  });
  it('left alone in the sky it glides on over the clouds of that song', () => {
    const d = at(); upto(d, () => d.y > SKY_FROM + 3, up); const all = film(d, 60, { song: 'ocean' });
    expect(all.at(-1)!.y).toBeGreaterThan(CLOUDS - 2); expect(all.at(-1)!.y).toBeLessThan(CLOUDS + 4); expect(Math.min(...all.map((q) => q.y))).toBeGreaterThan(SKY_FROM);
    const far = Math.hypot(...wayTo('ocean', d.x, d.z)); film(d, 90, { song: 'ocean' }); expect(Math.hypot(...wayTo('ocean', d.x, d.z))).toBeLessThan(Math.max(45, far));
  });
  it('who lets go in the leap falls back in an arc, and swims on', () => {
    const d = at(); upto(d, () => d.y > UP + .3, up); const all = film(d, 6), top = Math.max(...all.map((q) => q.y)), out = all.findIndex((q) => q.y < UP), turns = all.slice(0, out).map((q, i, a) => i ? q.climb - a[i - 1].climb : 0);
    expect(top).toBeGreaterThan(UP + 1.6); expect(top).toBeLessThan(SKY_FROM); expect(out * .033).toBeGreaterThan(1.1); expect(out * .033).toBeLessThan(4);
    // Its nose goes over evenly, from up to down.
    expect(Math.max(...turns)).toBeLessThan(.001); expect(Math.min(...turns)).toBeGreaterThan(-.06); expect(all[out].climb).toBeLessThan(-.4); expect(all.at(-1)!.y).toBeLessThan(UP - .8); expect(d.aloft).toBe(false);
  });
  it('a flick is the same leap, from wherever you are over the shelf', () => {
    for (const y of [-1.8, 1, 5]) { const d = at(); d.y = y; d.leap(); const all = film(d, 9); expect(Math.max(...all.map((q) => q.y))).toBeGreaterThan(UP + 1.2); expect(Math.max(...all.map((q) => q.y))).toBeLessThan(SKY_FROM); expect(all.at(-1)!.y).toBeLessThan(UP); }
    const deep = at(); deep.y = -30; deep.step(.05, { ...o, floor: { land: () => BED } }); deep.leap(); expect(Math.max(...film(deep, 5, { floor: { land: () => BED } }).map((q) => q.y))).toBeLessThan(DEEP_FROM + 6);
  });
  it('down dives back into the sea from wherever you are in the sky, also when the finger lifts on the way', () => {
    for (const hold of [9, 1.9]) { const d = at('ocean'); expect(d.aloft).toBe(true); film(d, hold, { ...down, song: 'ocean' }); const all = film(d, 6, { song: 'ocean' }); expect(all.at(-1)!.y).toBeLessThan(UP - .8); }
    // A little lower is only a little lower.
    const d = at('ocean'); film(d, 12, { stick: { x: .3, y: -.2 }, song: 'ocean' }); expect(d.y).toBeGreaterThan(CLOUDS - 3);
  });
  it('nothing ever jumps, in any layer and through all of them', () => {
    const d = at(); let most = 0, bend = 0, was = d.climb; const rnd = (n: number) => { const v = Math.sin(n * 91.7) * 43758.5; return v - Math.floor(v); };
    for (let i = 0; i < 200; i++) for (const q of film(d, 1.1, { floor: canyon, stick: rnd(i) < .2 ? null : { x: rnd(i + .3) * 2 - 1, y: Math.sign(rnd(i / 9 | 0) - .5) * rnd(i + .7) } })) { most = Math.max(most, q.step); bend = Math.max(bend, Math.abs(q.climb - was)); was = q.climb; }
    expect(most).toBeLessThan(.31); expect(bend).toBeLessThan(.09);
  });
});
describe('from layer to layer', () => {
  const go = (from: string, to: string) => { const d = new Drive(); d.settle(from, canyon); d.go(to); let song = from; const t = upto(d, () => { song = songAt(d.x, d.z, song, d.y); return !d.going; }, { song: from, floor: canyon }, 120); return { d, t, song: songAt(d.x, d.z, song, d.y) }; };
  it('finds its way to every song, up, down and across', () => {
    for (const [a, b] of [['focus', 'ocean'], ['ocean', 'focus'], ['nature', 'wake'], ['study', 'lullaby'], ['lullaby', 'deeperfocus'], ['sleep', 'move'], ['skipping', 'odyssey'], ['recovery', 'ice'], ['uplift', 'fire']]) { const { d, t, song } = go(a, b); expect([a, b, d.going]).toEqual([a, b, null]); expect(t).toBeLessThan(75); expect([a, song]).toEqual([a, b]); }
  });
  it('down over the sand leads to where the sea goes on down', () => {
    for (const from of ['focus', 'study', 'uplift']) { const d = new Drive(); d.settle(from, canyon); d.way = 2; const t = upto(d, () => layerAt(d.y) === 'deep', { floor: canyon, stick: { x: 0, y: -1 } }, 60); expect(t).toBeLessThan(45); }
  });
  it('left alone in the deep it stays there, and never swims into its walls', () => {
    const d = new Drive(); d.settle('lullaby', canyon); let high = -99, low = 9; for (let t = 0; t < 400; t += .05) { d.step(.05, { ...o, song: 'lullaby', floor: canyon }); high = Math.max(high, d.y); low = Math.min(low, d.y - canyon.land(d.x)); }
    expect(high).toBeLessThan(DEEP_FROM); expect(low).toBeGreaterThan(.5);
  });
});
describe('whose place it is', () => {
  it('knows every song at home, and does not flicker at the border', () => {
    for (const id in PLACES) expect(songAt(PLACES[id].x, PLACES[id].z, undefined, PLACES[id].y)).toBe(id);
    const x = (PLACES.study.x + PLACES.focus.x) / 2, z = (PLACES.study.z + PLACES.focus.z) / 2;
    expect(songAt(x + 2, z, 'study')).toBe('study'); expect(songAt(x - 2, z, 'focus')).toBe('focus');
    expect(songAt(PLACES.study.x + 500, PLACES.study.z + 250)).toBe('study');
  });
});
