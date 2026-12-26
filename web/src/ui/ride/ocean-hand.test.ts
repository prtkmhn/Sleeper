import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ConductCmd } from '../../core/stage';
import type { OceanView } from '../../world/ocean/view';
import type { Touched } from '../../world/ride';
import type { OceanActs } from './ocean-hand';

const sent: ConductCmd[] = [], tides: number[] = [], session = { playing: true, starting: false, modeId: 'focus' }, play = vi.fn(), selectMode = vi.fn();
vi.mock('../../audio/player', () => ({ player: { conduct: (c: ConductCmd) => { sent.push(c); }, setTide: (v: number) => { tides.push(v); } } }));
vi.mock('../../state/session', () => ({ getSession: () => session, play: (...a: unknown[]) => { play(...a); session.playing = true; }, selectMode }));

/** A 400 by 800 screen. You sit in its middle, a little below. */
class Pad extends EventTarget { clientWidth = 400; clientHeight = 800; setPointerCapture() {} }
let pad: Pad, lamp: Pad, off: () => void, reach = 0, calls: [string, ...unknown[]][] = [], pulls: [number | null, number, number][] = [], flows: (number | null)[] = [], did: string[] = [], taps = 0, spot: Touched;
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
  pad = new Pad(); lamp = new Pad(); reach = 0; calls = []; pulls = []; flows = []; did = []; taps = 0; sent.length = tides.length = 0; session.playing = true; play.mockClear(); selectMode.mockClear(); spot = { on: 'sky', band: 3 };
  const log = (name: string) => (...a: unknown[]) => { calls.push([name, ...a]); return true; };
  const ride = { pick: () => spot, bandOf: () => 2, lantern: { x: 0, y: -.25, r: .1 }, ...Object.fromEntries(['touched', 'finger', 'height', 'lead', 'lure', 'breach', 'gather', 'scatter', 'settle', 'join'].map((n) => [n, log(n)])) } as unknown as OceanView;
  const acts: OceanActs = { did: (m) => { did.push(m); }, tap: () => { taps++; }, flow: (v) => { flows.push(v); }, level: () => 1, pull: (...a) => { pulls.push(a); }, dragged() {} };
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
  it('a tap on an animal lets it answer, a tap on the water opens the strand', () => {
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
