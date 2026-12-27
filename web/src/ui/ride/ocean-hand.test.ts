import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ConductCmd } from '../../core/stage';
import type { OceanView, Thing } from '../../world/ocean/view';
import type { Touched } from '../../world/ride';
import type { OceanActs } from './ocean-hand';

const sent: ConductCmd[] = [], tides: number[] = [], session = { playing: true, starting: false, modeId: 'focus' }, play = vi.fn(), selectMode = vi.fn();
vi.mock('../../audio/player', () => ({ player: { conduct: (c: ConductCmd) => { sent.push(c); }, setTide: (v: number) => { tides.push(v); } } }));
vi.mock('../../state/session', () => ({ getSession: () => session, play: (...a: unknown[]) => { play(...a); session.playing = true; }, selectMode }));

/** A 400 by 800 screen. You sit in its middle, a little below. */
class Pad extends EventTarget { clientWidth = 400; clientHeight = 800; setPointerCapture() {} }
let pad: Pad, lamp: Pad, off: () => void, reach = 0, calls: [string, ...unknown[]][] = [], pulls: [number | null, number, number, number?][] = [], flows: (number | null)[] = [], did: string[] = [], taps = 0, spot: Touched, pickAt: ((x: number, y: number) => Touched) | undefined, things: Thing[] = [], told: [string, ...unknown[]][] = [];
let settings: typeof import('../../state/store')['settings'];
const touch = (type: string, id: number, x: number, y: number, t: number, on: Pad = pad) => { const e = new Event(type); for (const [k, v] of Object.entries({ pointerId: id, button: 0, clientX: x, clientY: y, timeStamp: t })) Object.defineProperty(e, k, { value: v }); on.dispatchEvent(e); };
const stroke = (x: number, y: number, X: number, Y: number, ms: number, on: Pad = pad, lift = true) => { touch('pointerdown', 1, x, y, 1000, on); for (let i = 1; i <= 10; i++) touch('pointermove', 1, x + (X - x) * i / 10, y + (Y - y) * i / 10, 1000 + ms * i / 10, on); if (lift) touch('pointerup', 1, X, Y, 1005 + ms, on); };
const names = () => calls.map((c) => c[0]), last = (name: string) => calls.filter((c) => c[0] === name).pop();

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  const store = new Map<string, string>(); vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); } });
  vi.stubGlobal('window', Object.assign(new EventTarget(), { setTimeout: (f: () => void, ms: number) => setTimeout(f, ms) })); vi.stubGlobal('navigator', {});
  settings = (await import('../../state/store')).settings; settings.set({ tide: .5 });
  const { oceanHand } = await import('./ocean-hand');
  pad = new Pad(); lamp = new Pad(); reach = 0; calls = []; pulls = []; flows = []; did = []; taps = 0; sent.length = tides.length = 0; session.playing = true; play.mockClear(); selectMode.mockClear(); spot = { on: 'sky', band: 3 }; pickAt = undefined; things = []; told = [];
  const log = (name: string) => (...a: unknown[]) => { calls.push([name, ...a]); return true; };
  const ride = { pick: (x: number, y: number) => pickAt?.((x + 1) * 200, (1 - y) * 400) ?? spot, bandOf: (who: number) => who === 9 ? 1 : 2, get things() { return things; }, lantern: { x: 0, y: -.25, r: .1 }, ...Object.fromEntries(['touched', 'finger', 'height', 'lead', 'lure', 'breach', 'gather', 'scatter', 'settle', 'join', 'tow', 'pair', 'teach', 'free', 'pullThing'].map((n) => [n, log(n)])) } as unknown as OceanView;
  const acts: OceanActs = { did: (m) => { did.push(m); }, tap: () => { taps++; }, flow: (v) => { flows.push(v); }, level: () => 1, pull: (...a) => { pulls.push(a); }, dragged() {}, paired: (...a) => { told.push(['paired', ...a]); }, freed: (...a) => { told.push(['freed', ...a]); }, taught: (...a) => { told.push(['taught', ...a]); }, thing: (...a) => { told.push(['thing', ...a]); } };
  off = oceanHand(pad as unknown as HTMLElement, lamp as unknown as HTMLElement, ride, (to) => { if (to !== undefined) reach = Math.max(-1, Math.min(1, to)); return reach; }, acts);
});
afterEach(() => { off(); vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('the hand in the ocean', () => {
  it('a drag on the water leads you there, and lets go when the finger lifts', () => {
    stroke(200, 400, 320, 280, 600, pad, false); const [, to] = last('lead') as [string, { x: number; y: number }]; expect(to.x).toBeGreaterThan(.9); expect(to.y).toBeGreaterThan(.9);
    touch('pointerup', 1, 320, 280, 1700); expect(last('lead')![1]).toBeNull(); expect(did).toContain('ocean-swim');
  });
  it('no swipe, quick or slow, to any side, ever picks another song', () => {
    for (const ms of [60, 140, 400, 1200]) for (const [X, Y] of [[20, 400], [380, 400], [200, 60], [200, 760], [30, 90]]) stroke(200, 400, X, Y, ms);
    expect(selectMode).not.toHaveBeenCalled(); expect(play).not.toHaveBeenCalled();
  });
  it('pulled to you an animal gets louder, pushed away softer', () => {
    spot = { on: 'calf', band: 2, who: 7 };
    stroke(100, 260, 180, 440, 600); const up = pulls.filter((p) => p[0] === 7).pop()!; expect(up[1]).toBe(2); expect(up[2]).toBeGreaterThan(1.4); expect(pulls.pop()![0]).toBeNull(); expect(last('lure')).toEqual(['lure', 2, 0]);
    stroke(180, 440, 60, 180, 600); expect(pulls.filter((p) => p[0] === 7).pop()![2]).toBeLessThan(.4); expect(names()).not.toContain('lead');
  });
  it('your own animal pushed up makes the stream strong, and it is kept', () => {
    spot = { on: 'whale', band: 1 }; stroke(200, 600, 200, 470, 700); expect(settings.get().tide).toBeGreaterThan(.9); expect(flows.pop()).toBeNull(); expect(tides.pop()).toBeGreaterThan(.9);
    stroke(200, 500, 200, 760, 700); expect(settings.get().tide).toBeLessThan(.1);
  });
  it('a flick on it is one burst, and changes nothing else', () => { spot = { on: 'whale', band: 1 }; stroke(200, 600, 205, 420, 120); expect(names()).toContain('breach'); expect(settings.get().tide).toBe(.5); });
  it('a tap on an animal lets it answer, a tap on the water brings the words', () => {
    spot = { on: 'calf', band: 2, who: 7 }; stroke(100, 260, 101, 261, 80); expect(last('join')![1]).toBe(spot); expect(taps).toBe(0);
    spot = { on: 'sky', band: 3 }; stroke(200, 260, 201, 261, 80); expect(taps).toBe(1);
  });
  it('held, an animal plays alone until the finger lifts; held water calls everybody', () => {
    spot = { on: 'calf', band: 2, who: 7 }; touch('pointerdown', 1, 100, 260, 1000); vi.advanceTimersByTime(600); expect(sent.some((c) => c.kind === 'strand' && c.alone && c.band === 2)).toBe(true); touch('pointerup', 1, 100, 260, 1700); expect(sent.pop()).toMatchObject({ kind: 'strand', amount: 0, hold: true }); expect(names()).not.toContain('join');
    spot = { on: 'sky', band: 3 }; touch('pointerdown', 1, 200, 260, 3000); vi.advanceTimersByTime(600); expect(names()).toContain('gather'); touch('pointerup', 1, 200, 260, 3700); expect(taps).toBe(0);
  });
  it('two fingers together show all of the ocean, apart bring you back, and leave the water alone', () => {
    touch('pointerdown', 1, 100, 400, 1000); touch('pointerdown', 2, 300, 400, 1010); touch('pointermove', 1, 180, 400, 1200); touch('pointermove', 2, 220, 400, 1210); expect(reach).toBeGreaterThan(.6);
    touch('pointermove', 1, 60, 400, 1300); touch('pointermove', 2, 340, 400, 1310); expect(reach).toBeLessThan(0); touch('pointerup', 1, 60, 400, 1400); touch('pointerup', 2, 340, 400, 1410); expect(did).toContain('ocean-far'); expect(names()).not.toContain('lead');
  });
  it('the first touch only begins the music, as the finger lifts', () => { session.playing = false; touch('pointerdown', 1, 200, 300, 1000); expect(play).not.toHaveBeenCalled(); touch('pointerup', 1, 200, 300, 1080); expect(play).toHaveBeenCalledTimes(1); expect(taps).toBe(0); });
  it('a drag that begins the music swims already, and the music still waits for the finger to lift', () => { session.playing = false; stroke(200, 400, 320, 400, 400, pad, false); expect((last('lead')![1] as { x: number }).x).toBeGreaterThan(.9); expect(play).not.toHaveBeenCalled(); touch('pointerup', 1, 320, 400, 1420); expect(play).toHaveBeenCalledTimes(1); });
  it('answers the first millimetres: the water leads, an animal comes along under the finger', () => {
    touch('pointerdown', 1, 200, 400, 1000); touch('pointermove', 1, 205, 400, 1016); expect((last('lead')![1] as { x: number }).x).toBeGreaterThan(0); touch('pointerup', 1, 205, 400, 1080); expect(last('lead')![1]).toBeNull(); expect(taps).toBe(1);
    spot = { on: 'calf', band: 2, who: 7 }; touch('pointerdown', 1, 100, 260, 3000); touch('pointermove', 1, 105, 262, 3016); expect(last('tow')!.slice(0, 2)).toEqual(['tow', 7]); touch('pointerup', 1, 105, 262, 3080); expect(last('tow')).toEqual(['tow', 7, null]);
  });
  it('the light is a button, and a drag that starts on it swims like everywhere else', () => { stroke(200, 760, 201, 761, 80, lamp); expect(taps).toBe(0); expect(names()).not.toContain('lead'); stroke(200, 760, 320, 700, 500, lamp); expect(names()).toContain('lead'); });
});

/** Animal 7 swims at 100, 300 and comes along; animal 9 rests at 300, 320. */
const two = (moving: () => { x: number; y: number }) => { pickAt = (x, y) => Math.hypot(x - 300, y - 320) < 34 ? { on: 'calf', band: 1, who: 9 } : Math.hypot(x - moving().x, y - moving().y) < 26 ? { on: 'calf', band: 2, who: 7 } : { on: 'sky', band: 3 }; };
describe('one animal and another', () => {
  let hand = { x: 100, y: 300 };
  const lead = (X: number, Y: number, ms: number, x = 100, y = 300) => { hand = { x, y }; two(() => hand); touch('pointerdown', 1, x, y, 1000); for (let i = 1; i <= 12; i++) { hand = { x: x + (X - x) * i / 12, y: y + (Y - y) * i / 12 }; touch('pointermove', 1, hand.x, hand.y, 1000 + ms * i / 12); } touch('pointerup', 1, X, Y, 1010 + ms); };
  it('led sideways onto another one they pair, and no part gets louder or softer', () => {
    lead(300, 320, 700); expect(last('pair')).toEqual(['pair', 7, 9]); expect(told).toContainEqual(['paired', 7, 9]); expect(did).toContain('ocean-pair');
    expect(pulls.some((p) => p[3] === 9)).toBe(true); expect(pulls.filter((p) => p[0] === 7).pop()![2]).toBe(1); expect(pulls.pop()![0]).toBeNull(); expect(calls.some((c) => c[0] === 'touched' && (c[1] as Touched).who === 9)).toBe(true);
  });
  it('let go on open water they stay alone, and the level is what the pull made of it', () => { lead(200, 460, 700); expect(names()).not.toContain('pair'); expect(pulls.filter((p) => p[0] === 7).pop()![2]).toBeGreaterThan(1.3); });
  it('pulled down to you past another one it only gets louder', () => { lead(290, 700, 700, 270, 200); expect(names()).not.toContain('pair'); expect(pulls.filter((p) => p[0] === 7).pop()![2]).toBeGreaterThan(1.8); });
  it('from above it pairs only when the finger rests there', () => {
    lead(300, 320, 500, 290, 140); expect(names()).not.toContain('pair');
    hand = { x: 290, y: 140 }; two(() => hand); touch('pointerdown', 1, 290, 140, 5000); for (let i = 1; i <= 20; i++) { hand = { x: 290 + Math.min(10, i), y: 140 + Math.min(180, i * 18) }; touch('pointermove', 1, hand.x, hand.y, 5000 + i * 60); } touch('pointerup', 1, 300, 320, 6300); expect(last('pair')).toEqual(['pair', 7, 9]);
  });
  it('one of the shoal that swam beside it from the start is no meeting', () => { pickAt = (x, y) => Math.hypot(x - 100, y - 300) < 26 ? { on: 'calf', band: 2, who: 7 } : { on: 'calf', band: 2, who: 8 }; touch('pointerdown', 1, 100, 300, 1000); for (let i = 1; i <= 12; i++) touch('pointermove', 1, 100 + i * 10, 300, 1000 + i * 60); touch('pointerup', 1, 220, 300, 1800); expect(names()).not.toContain('pair'); });
  it('thrown off to the side it swims free, and its part stays as loud as it was', () => {
    spot = { on: 'calf', band: 2, who: 7 }; stroke(200, 300, 380, 310, 130); expect(last('free')).toEqual(['free', 7]); expect(told).toContainEqual(['freed', 7, 2]); expect(pulls.filter((p) => p[0] === 7).pop()![2]).toBe(1);
  });
  it('neither a slow way to the side nor a quick pull down throws it', () => { spot = { on: 'calf', band: 2, who: 7 }; stroke(200, 300, 380, 310, 900); stroke(200, 300, 230, 520, 130); stroke(200, 300, 100, 180, 160); expect(names()).not.toContain('free'); });
});
describe('a rhythm on an animal', () => {
  const tap = (t: number, x = 100, y = 260) => { touch('pointerdown', 1, x, y, t); touch('pointerup', 1, x, y, t + 60); };
  beforeEach(() => { spot = { on: 'calf', band: 2, who: 7 }; });
  it('three taps or more are learned, in the time they were tapped, once they are over', () => {
    tap(1000); tap(1300, 104); spot = { on: 'sky', band: 3 } /* it swam on a little */; tap(1900, 112); expect(names()).not.toContain('teach'); vi.advanceTimersByTime(900);
    expect(last('teach')).toEqual(['teach', 7, [0, .3, .9]]); expect(told).toContainEqual(['taught', 7, 2, 3]); expect(names().filter((n) => n === 'join')).toHaveLength(1); expect(taps).toBe(0);
  });
  it('one or two taps are only a hello', () => { tap(1000); tap(1300); vi.advanceTimersByTime(900); expect(names()).not.toContain('teach'); });
  it('taps with long rests, or far from each other, are no rhythm', () => { for (let i = 0; i < 4; i++) { tap(1000 + i * 1500); vi.advanceTimersByTime(900); } tap(9000, 60); tap(9300, 200); tap(9600, 340); vi.advanceTimersByTime(900); expect(names()).not.toContain('teach'); });
});
describe('the things of the sea', () => {
  beforeEach(() => { things = [{ id: 'rain', name: 'Rain', x: 0, y: .5, r: .1, on: true, level: 1 }]; });
  it('pulled down there is more of it, up less, and you do not swim', () => {
    stroke(205, 205, 210, 330, 500); expect(last('pullThing')![2]).toBeGreaterThan(1.7); expect(told.pop()).toEqual(['thing', null, 0]); expect(names()).not.toContain('lead');
    stroke(205, 205, 200, 60, 500); expect(last('pullThing')![2]).toBeLessThan(.2);
  });
  it('to the side you swim, also from there; and one out of sight is not there', () => { stroke(205, 205, 330, 220, 500); expect(names()).not.toContain('pullThing'); expect(names()).toContain('lead'); things[0].on = false; stroke(205, 205, 210, 330, 500); expect(names()).not.toContain('pullThing'); });
});
describe('while what others build is not here yet', () => {
  it('every old move works, and the new ones do nothing', async () => {
    off(); const { oceanHand } = await import('./ocean-hand'), log = (name: string) => (...a: unknown[]) => { calls.push([name, ...a]); return true; };
    const ride = { pick: () => spot, bandOf: () => 2, lantern: { x: 0, y: -.25, r: .1 }, ...Object.fromEntries(['touched', 'finger', 'height', 'lead', 'lure', 'breach', 'gather', 'scatter', 'settle', 'join'].map((n) => [n, log(n)])) } as unknown as OceanView;
    off = oceanHand(pad as unknown as HTMLElement, null, ride, () => 0, { did() {}, tap() {}, flow() {}, level: () => 1, pull: (...a) => { pulls.push(a); }, dragged() {} });
    spot = { on: 'calf', band: 2, who: 7 }; stroke(200, 300, 380, 310, 130); stroke(100, 260, 180, 440, 600); expect(pulls.filter((p) => p[0] === 7).pop()![2]).toBeGreaterThan(1.4); expect(names()).toContain('lure');
  });
});
it('keeps the names of the places a thumb apart, and near where they belong', async () => {
  const { apart } = await import('./ocean-hand'), at = [[100, 300], [130, 310], [120, 330], [340, 305], [110, 700]].map(([x, y], i) => ({ x, y, i })), out = apart(at, 128, 42), small = apart(at.map((p) => ({ ...p, x: p.x / 200, y: p.y / 400 })), 128 / 200, 42 / 400);
  small.forEach((p, i) => expect(p.y * 400).toBeCloseTo(out[i].y, 1));
  for (const a of out) for (const b of out) if (a.i < b.i && Math.abs(a.x - b.x) < 128) expect(Math.abs(a.y - b.y)).toBeGreaterThan(41);
  for (const p of out) { expect(p.x).toBe(at[p.i].x); expect(Math.abs(p.y - at[p.i].y)).toBeLessThan(45); } expect(out.find((p) => p.i === 3)!.y).toBe(305); expect(out.find((p) => p.i === 4)!.y).toBe(700);
});
it('says every move in the words of the place', async () => {
  const { OCEAN_MOVES } = await import('./ocean-hand'), { say } = await import('./hand');
  for (const m of OCEAN_MOVES) for (const text of [m.text, m.move, m.does]) expect(say(text, { name: 'manta', ground: 'the sand' })).not.toMatch(/[{}]/);
});

describe('upright mixer on the ride and Sound page', () => {
  async function mixer() {
    off();
    const { oceanHand } = await import('./ocean-hand');
    const log = (name: string) => (...args: unknown[]) => { calls.push([name, ...args]); return true; };
    const ride = {
      pick: (x: number) => x < -.9 ? spot : { on: 'calf', band: 1, who: x < -.4 ? 2 : x < .3 ? 3 : 4 },
      touched: log('touch'), lead: log('lead'), lure: log('lure'), tow: log('tow'), pair: log('pair'),
      height: log('height'), bandOf: (who: number) => who === 1 ? 0 : 1,
      lantern: { x: 0, y: -.25, r: .1 },
    } as unknown as OceanView;
    spot = { on: 'calf', who: 1, band: 0 };
    off = oceanHand(pad as unknown as HTMLElement, null, ride, () => 0, {
      preview: log('preview'), level: () => 1, pull: (...a) => pulls.push(a), flow: v => flows.push(v),
      did() {}, tap() {}, dragged() {},
    });
  }
  it('crosses three others without pairing, towing, steering or changing their levels', async () => {
    await mixer();
    stroke(12, 410, 360, 330, 800);
    expect(pulls.length).toBeGreaterThan(3);
    expect(pulls.filter(([who]) => who !== null).every(([who, band, level]) => who === 1 && band === 0 && level > 1)).toBe(true);
    for (const action of ['pair', 'tow', 'lead']) expect(names()).not.toContain(action);
    stroke(12, 410, 360, 490, 800);
    expect(pulls[pulls.length - 2][2]).toBeLessThan(1);
  });
  it('arms a duet only after one second of solo, and releases the hold', async () => {
    await mixer();
    touch('pointerdown', 1, 12, 410, 0);
    vi.advanceTimersByTime(999);
    expect(sent).toHaveLength(0);
    vi.advanceTimersByTime(1);
    expect(sent[0]).toMatchObject({ alone: true, band: 0 });
    touch('pointermove', 1, 340, 410, 1800);
    touch('pointerup', 1, 340, 410, 2000);
    expect(last('pair')).toEqual(['pair', 1, 4]);
    expect(sent[sent.length - 1]).toMatchObject({ amount: 0 });
  });
  it('keeps intermediate tide settings and both endpoints without steering', async () => {
    await mixer();
    spot = { on: 'whale', band: 1 };
    for (const value of [0, .18, .43, .78, 1, .5]) {
      stroke(12, 440, 135, 440 - (value - settings.get().tide) * 208, 700);
      expect(settings.get().tide).toBeCloseTo(value);
      expect(tides[tides.length - 1]).toBeCloseTo(value);
    }
    expect(names()).not.toContain('lead');
  });
});
