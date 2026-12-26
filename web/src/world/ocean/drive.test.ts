import { describe, expect, it } from 'vitest';
import { Drive } from './drive';
import { PLACES, songAt, UP, wayTo } from './ground';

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
  it('dives to the sand and rises to the light, and touches neither', () => {
    const d = at(); run(d, 14, { stick: { x: 0, y: -1 } }); expect(d.y).toBeGreaterThan(-2.2); expect(d.y).toBeLessThan(-1.2);
    run(d, 16, { stick: { x: 0, y: 1 } }); expect(d.y).toBeGreaterThan(UP - 1.4); expect(d.y).toBeLessThan(UP - .5);
  });
  it('rises in time where the floor rises', () => {
    const hill = { land: (_: number, z: number) => -3 + 5 * Math.max(0, Math.min(1, (-z - 20) / 12)) }, d = new Drive(); d.settle('focus', hill); d.y = -1.6; let least = 9;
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
describe('whose place it is', () => {
  it('knows every song at home, and does not flicker at the border', () => {
    for (const id in PLACES) expect(songAt(PLACES[id].x, PLACES[id].z, undefined, PLACES[id].y)).toBe(id);
    const x = (PLACES.study.x + PLACES.focus.x) / 2, z = (PLACES.study.z + PLACES.focus.z) / 2;
    expect(songAt(x + 2, z, 'study')).toBe('study'); expect(songAt(x - 2, z, 'focus')).toBe('focus');
    expect(songAt(PLACES.study.x + 500, PLACES.study.z + 250)).toBe('study');
  });
});
