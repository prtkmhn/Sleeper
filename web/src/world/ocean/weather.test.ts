import { describe, expect, it } from 'vitest';
import { DEFAULT_MIX, NATURE_NAMES } from '../../core/mix';
import { palette } from '../ride/sky';
import { realm as REEF } from '../ride/realms/reef';
import { type SeaMix, seaMix, SOUND_IDS, type SoundId, toFader, toThing } from './heard';
import { BODIES, type Brush, paintRain, paintWeather } from './bodies';
import { type Box, chosen, FREE, layOut, MOST, Names, rained, rollOf, ROOM, spotOf, waveOf, Weather } from './weather';
import { SHADERS } from './water';

const QUIET = { music: [0, 0, 0, 0], calm: 0, breath: 0 };
const only = (level: Partial<Record<SoundId, number>>, more: Partial<SeaMix> = {}): SeaMix => ({ rest: {}, level: { ...Object.fromEntries(SOUND_IDS.map((id) => [id, 0])), ...level } as SeaMix['level'], nature: 1, music: 1, warmth: .5, ...more });
const run = (w: Weather, seconds: number, now = QUIET) => { for (let t = 0; t < seconds - 1e-6; t += 1 / 60) w.step(1 / 60, now); };
/** A brush that only counts how often something is drawn. */
const brush = (over: Partial<Brush> = {}) => { let n = 0; const gl = new Proxy({}, { get: (_, k) => String(k).startsWith('draw') ? () => { n++; } : typeof k === 'string' && /^[A-Z_]+$/.test(k) ? 1 : () => {} }) as Brush['gl']; const o: Brush = { gl, paint: new Proxy({}, { get: () => ({}) }) as Brush['paint'], use() {}, none: {} as Brush['none'], com: {}, cam: [0, 2, 5], high: false, crowd: 1, tall: 844, focus: 5, asp: .46, y: 1.6, floor: -1, lamp: [0, 2, 0], P: palette(.5, REEF.stops), night: 0, time: 9, ...over }; return { o, drawn: () => n }; };

describe('how loud a sound is, and how much of it you see', () => {
  it('every sound of nature and three of the music have a level, as the mix has it', () => {
    const m = seaMix('focus', { ...DEFAULT_MIX, bass: .3 }, { rain: .7 }, () => .5); expect(m.level.rain).toBe(.7); expect(m.rest.rain).toBe(.5); expect(seaMix('focus', { ...DEFAULT_MIX, ambience: 0 }, { rain: .7 }).level.rain).toBe(0); expect(m.level.bass).toBe(.3); expect(m.level.rhythm).toBe(1);
    for (const n of NATURE_NAMES) expect(SOUND_IDS).toContain(n);
  });
  it('the first mix is simply there, the next one comes smoothly and never beyond', () => {
    const w = new Weather(); w.set(only({ rain: .4 })); expect(w.seen('rain')).toBe(.4);
    w.set(only({ rain: 0, wind: 1 })); let rain = .4, wind = 0;
    for (let i = 0; i < 600; i++) { w.step(1 / 60, QUIET); expect(rain - w.v.rain).toBeLessThan(.04); expect(w.v.rain).toBeLessThanOrEqual(rain); expect(w.v.wind).toBeGreaterThanOrEqual(wind); rain = w.v.rain; wind = w.v.wind; }
    expect(rain).toBe(0); expect(wind).toBe(1.6);
  });
  it('a finger sees a third to a half of the way in a tenth of a second, also while the old mix still comes in', () => {
    const w = new Weather(); w.set(only({ rain: 0 })); w.pull('rain', 2); w.set(only({ rain: 0 })); run(w, .1); expect(w.v.rain / 1.6).toBeGreaterThan(.3); expect(w.v.rain / 1.6).toBeLessThan(.5);
    w.set(only({ rain: 1 })); run(w, 3); expect(w.v.rain).toBe(1.6); expect(w.at('rain')).toBe(2);
  });
  it('with nature or the music turned down nothing of them is left', () => {
    const w = new Weather(); w.set(only({ rain: 1, melody: 1 }, { nature: 0 })); expect(w.v.rain).toBe(0); expect(w.v.melody).toBe(1); w.set(only({ rain: 1, melody: 1 }, { music: 0 })); run(w, 5); expect(w.v.rain).toBe(1.6); expect(w.v.melody).toBe(0);
  });
  it('the weather outside comes slowly, and the louder of the two is seen', () => {
    const w = new Weather(); w.set(only({ rain: .2 })); w.outside('rain', 0); run(w, .5); expect(w.seen('rain')).toBeLessThan(.4); run(w, 12); expect(w.seen('rain')).toBeCloseTo(.75, 1); w.outside('clear', 0); run(w, 14); expect(w.seen('rain')).toBeCloseTo(.2, 2);
  });
  it('the picture and the page have one measure, there and back', () => { for (const rest of [.4, .8]) for (const v of [0, .3, 1, 1.6, 2]) expect(toThing(toFader(v, rest), rest)).toBeCloseTo(v); for (const id of ['melody', 'bass', 'rhythm'] as const) expect(DEFAULT_MIX).toHaveProperty(id); });
  it('waves are as ever where every song starts', () => { expect(waveOf(.4)).toBeCloseTo(1); expect(waveOf(0)).toBeLessThan(.7); expect(waveOf(2)).toBeGreaterThan(1.8); });
  it('thunder is a slow light and never a flash', () => { let was = 0; for (let t = 0; t < 8; t += 1 / 60) { const now = rollOf(t); expect(Math.abs(now - was)).toBeLessThan(.03); was = now; } expect(rollOf(7.1)).toBe(0); expect(rollOf(1.2)).toBeGreaterThan(.8); });
  it('a breath opens the light and closes it again, less in the sky', () => {
    const w = new Weather(), P = palette(.5, REEF.stops); w.set(only({})); const plain = w.light(P).lit[1]; run(w, .1, { ...QUIET, calm: 1, breath: 1 }); const full = w.light(P).lit[1]; expect(full).toBeGreaterThan(plain * 1.2); expect(w.light(P, 1).lit[1]).toBeLessThan(full); run(w, .1, { ...QUIET, calm: 1, breath: 0 }); expect(w.light(P).lit[1]).toBeLessThan(plain * .8);
  });
});

describe('what is drawn', () => {
  it('nothing at all when everything is at 0, wherever you are', () => { const w = new Weather(); w.set(only({})); run(w, 2); for (const over of [{}, { high: true, y: 30 }, { y: -43 }]) { const b = brush(over); paintWeather(w, b.o); paintRain(w, b.o); expect(b.drawn()).toBe(0); } });
  it('something for every sound that has a body of its own', () => { for (const id of SOUND_IDS) { if (id === 'waves' || id === 'wind' || id === 'bass' || id === 'thunder') continue; const w = new Weather(), b = brush(); w.set(only({ [id]: 1 })); run(w, 1); paintWeather(w, b.o); paintRain(w, b.o); expect(b.drawn(), id).toBeGreaterThan(0); } });
  it('wind, waves, bass and the fire are told to the water itself', () => { const w = new Weather(); w.set(only({ wind: 1, waves: 1, bass: 1, fire: 1 })); run(w, 2); const { wx, wy, wz } = w.told(); expect(wx[1]).toBe(1.6); expect(wx[2]).toBeGreaterThan(1.6); expect(wy[1]).toBeGreaterThan(.05); expect(wz[0]).toBeGreaterThan(.5); });
  it('every line of the sea that is changed here is still there', () => { expect(() => rained(SHADERS)).not.toThrow(); expect(rained(SHADERS).sky[1]).toContain('rainOn(w,t)'); for (const [, fs] of Object.values(BODIES)) expect(fs).toContain('void main'); });
});

describe('where the names lie', () => {
  const homes = ['kelp', 'reef', 'sky', 'deep', 'ice', 'fire'] as const, sizes = [[390, 844], [375, 667], [430, 932], [844, 390], [1280, 800]] as const;
  const boxes = (w: number, h: number): Box[] => [[w * .5, h * .52, 24, 60], [w * .3, h * .16, 26, 26]];
  const good = (at: Iterable<readonly [number, number]>, w: number, h: number) => { const all = [...at]; all.forEach(([x, y], i) => { expect(y - ROOM[1] / 2).toBeGreaterThanOrEqual(FREE.top); expect(y + ROOM[1] / 2).toBeLessThanOrEqual(h - FREE.low); expect(x).toBeGreaterThan(0); expect(x).toBeLessThan(w); for (const [a, b] of all.slice(i + 1)) expect(Math.abs(a - x) >= 130 || Math.abs(b - y) >= 60).toBe(true); for (const b of boxes(w, h)) expect(Math.abs(x - b[0]) < ROOM[0] / 2 + b[2] && Math.abs(y - b[1]) < ROOM[1] / 2 + b[3]).toBe(false); }); };
  it('never on each other, on you, on the sun, or where the buttons are', () => {
    for (const home of homes) for (const [w, h] of sizes) for (const loud of [{}, { fire: 1, vinyl: 1, stream: 2, birds: .5 }]) { const ids = chosen(home, (id) => (loud as Record<string, number>)[id] ?? 0), at = layOut(ids, w, h, boxes(w, h)); good(at.values(), w, h); if (h > 800 && w < 500) expect(at.size, home).toBeGreaterThanOrEqual(6); }
  });
  it('those of the place first, then what is turned up, never more than eight', () => { const ids = chosen('reef', (id) => id === 'fire' ? 1 : id === 'vinyl' ? .2 : id === 'birds' ? .6 : id === 'stream' ? .3 : 0); expect(ids.slice(0, 3)).toEqual(['waves', 'rain', 'melody']); expect(ids).toContain('fire'); expect(ids).toContain('birds'); expect(ids.length).toBe(MOST); });
  it('a new one takes a free place, and nobody else has to move for it', () => { const a = chosen('reef', () => 0), one = layOut(a, 390, 844, boxes(390, 844)), two = layOut([...a, 'fire'], 390, 844, boxes(390, 844), one); for (const id of a) expect(two.get(id)).toEqual(one.get(id)); expect(two.has('fire')).toBe(true); });
  it('they glide when you or the sun come near, and keep still when you only sway', () => {
    const n = new Names(), w = new Weather(); w.set(only({})); const step = (sun: number) => { n.step(1 / 60, w, 'reef', [390, 844], [[195, 440, 24, 60], [sun, 140, 26, 26]]); return new Map(n.list.map((t) => [t.id, [(1 + t.x) * 195, (1 - t.y) * 422]])); };
    let was = step(60); for (let i = 0; i < 240; i++) { const now = step(60 + i * 1.2); for (const [id, p] of now) expect(Math.hypot(p[0] - was.get(id)![0], p[1] - was.get(id)![1])).toBeLessThan(24); was = now; }
    const still = step(348); for (let i = 0; i < 90; i++) step(348 + 4 * Math.sin(i)); const later = step(348); for (const [id, p] of later) expect(Math.abs(p[1] - still.get(id)![1])).toBeLessThan(40);
  });
  it('every sound has a spot, and a level a page can read', () => { for (const id of SOUND_IDS) expect(spotOf(id)).toHaveLength(2); const n = new Names(), w = new Weather(); w.set(only({ rain: .5, bass: .7 }, { rest: { rain: .5 } })); n.step(.1, w, 'reef', [390, 844], []); expect(n.list.find((t) => t.id === 'rain')).toMatchObject({ name: 'Rain', on: true, level: 1 }); expect(n.list.find((t) => t.id === 'bass')!.level).toBe(.7); });
});
