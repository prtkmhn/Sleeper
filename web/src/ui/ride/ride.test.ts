import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ConductCmd } from '../../core/stage';
import type { RideView, Touched } from '../../world/ride';
import { heightOf, minutesAt, palette, restAt, sayMinutes } from '../../world/ride/sky';

const sent: ConductCmd[] = [];
const session = { playing: true, starting: false, modeId: 'ocean' };
vi.mock('../../audio/player', () => ({ player: { conduct: (c: ConductCmd) => { sent.push(c); }, setTide: vi.fn() } }));
vi.mock('../../state/session', () => ({ getSession: () => session, play: vi.fn(() => { session.playing = true; }), selectMode: vi.fn((id: string) => { session.modeId = id; }) }));

/** Just enough of a page: a 400 by 800 screen with a lantern on it. */
class Pad extends EventTarget { clientWidth = 400; clientHeight = 800; setPointerCapture() {} }
let pad: Pad, lamp: Pad, off: () => void, reach = 0, step: number[] = [], did: string[] = [], dragged = false, calls: string[] = [], steered: (number | null)[] = [], aimed: number | null = null;
const spot: { now: Touched } = { now: { on: 'whale', band: 1 } };
const touchAs = (type: string, id: number, x: number, y: number, t: number, on: Pad = pad) => {
  const e = new Event(type);
  for (const [k, v] of Object.entries({ pointerId: id, button: 0, clientX: x, clientY: y, timeStamp: t })) Object.defineProperty(e, k, { value: v });
  on.dispatchEvent(e);
};
const stroke = (x: number, y: number, X: number, Y: number, ms: number, on: Pad = pad, n = 10, t = 1000) => {
  touchAs('pointerdown', 1, x, y, t, on);
  for (let i = 1; i <= n; i++) touchAs('pointermove', 1, x + (X - x) * i / n, y + (Y - y) * i / n, t + ms * i / n, on);
  touchAs('pointerup', 1, X, Y, t + ms + 5, on);
};
let settings: typeof import('../../state/store')['settings'];

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  const store = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); } });
  vi.stubGlobal('window', Object.assign(new EventTarget(), { setTimeout: (f: () => void, ms: number) => setTimeout(f, ms) }));
  // Older versions of Node have no navigator of their own.
  vi.stubGlobal('navigator', {});
  settings = (await import('../../state/store')).settings;
  settings.set({ tide: .5, look: 'sea' });
  const { hold } = await import('./hand');
  pad = new Pad(); lamp = new Pad(); reach = 0; step = []; did = []; calls = []; steered = []; aimed = null; dragged = false; sent.length = 0; session.playing = true; session.modeId = 'ocean';
  spot.now = { on: 'whale', band: 1 };
  const log = (name: string) => () => { calls.push(name); };
  const ride = { pick: () => spot.now, touched: log('touched'), finger: (x: number | null) => { calls.push(x === null ? 'finger off' : 'finger'); }, height: log('height'), bank: log('bank'), breach: log('breach'), join: () => { calls.push('join'); return true; }, gather: log('gather'), scatter: log('scatter'), settle: log('settle'), steer: (v: number | null) => { steered.push(v); } } as unknown as RideView;
  off = hold(pad as unknown as HTMLElement, lamp as unknown as HTMLElement, ride, (to) => { if (to !== undefined) reach = Math.max(-1, Math.min(1, to)); return reach; }, { step: (d) => { step.push(d); }, did: (m) => { did.push(m); }, height() {}, steer(v) { aimed = v; }, dragged(v) { dragged = v; } });
});
afterEach(() => { off(); vi.useRealTimers(); vi.unstubAllGlobals(); });
const strands = () => sent.filter((c): c is Extract<ConductCmd, { kind: 'strand' }> => c.kind === 'strand');

describe('the hand on the ride', () => {
  it('lifts the part you touch as the finger lands, before anything else is known', () => {
    touchAs('pointerdown', 1, 200, 600, 1000);
    expect(strands()).toMatchObject([{ band: 1, amount: 1 }]);
    expect(calls).toContain('touched');
    touchAs('pointerup', 1, 200, 600, 1080);
    expect(did).toEqual(['ride-touch']);
    expect(settings.get().tide).toBe(.5);
  });
  it('starts the music as the first touch lifts, once, and not when a call takes the touch away', () => {
    session.playing = false;
    touchAs('pointerdown', 1, 200, 600, 1000);
    expect(session.playing).toBe(false);
    touchAs('pointercancel', 1, 200, 600, 1050);
    expect(session.playing).toBe(false);
    stroke(200, 600, 200, 600, 60, pad, 10, 2000);
    expect(session.playing).toBe(true);
  });
  it('plays a held part alone, and gives everything back', () => {
    touchAs('pointerdown', 1, 200, 600, 1000); vi.advanceTimersByTime(700);
    expect(strands().at(-1)).toMatchObject({ band: 1, hold: true, alone: true });
    touchAs('pointerup', 1, 200, 600, 2000);
    expect(strands().at(-1)).toMatchObject({ amount: 0, hold: true });
    expect(did).toEqual(['ride-hold']);
  });
  it('keeps the height you lift her to', () => {
    stroke(200, 600, 200, 500, 700);
    expect(settings.get().tide).toBeGreaterThan(.8);
    stroke(200, 500, 200, 640, 700);
    expect(settings.get().tide).toBeLessThan(.45);
    expect(step).toEqual([]);
  });
  it('tells a flick up, a swipe and a slash apart', () => {
    stroke(200, 640, 204, 480, 150);
    expect(calls).toContain('breach');
    expect(settings.get().tide).toBe(.5);
    stroke(320, 600, 90, 606, 170); stroke(90, 600, 320, 606, 170);
    expect(step).toEqual([1, -1]);
    spot.now = { on: 'cloud', band: 2 };
    stroke(100, 420, 106, 640, 170);
    expect(calls).toContain('scatter');
    expect(did).toEqual(['ride-leap', 'ride-swipe', 'ride-swipe', 'ride-scatter']);
  });
  it('steers with a slow slide on the animal, as far as you slide, and lets go with the finger', () => {
    touchAs('pointerdown', 1, 200, 600, 1000);
    for (let i = 1; i <= 10; i++) touchAs('pointermove', 1, 200 + i * 13.6, 600, 1000 + i * 60);
    expect(steered.length).toBeGreaterThan(4);
    expect(aimed).toBeCloseTo(1, 1);
    expect([...steered].sort((a, b) => a! - b!)).toEqual(steered);
    touchAs('pointerup', 1, 336, 600, 1620);
    expect(steered.at(-1)).toBeNull(); expect(aimed).toBeNull();
    expect(did).toContain('ride-steer');
    // The song changes when you reach the ring, not when you lift the finger. Fuller or calmer it stays as it was.
    expect(step).toEqual([]); expect(settings.get().tide).toBe(.5);
  });
  it('steers and lifts also when the finger rested first', () => {
    touchAs('pointerdown', 1, 200, 600, 1000); vi.advanceTimersByTime(900);
    expect(did).toContain('ride-hold');
    for (let i = 1; i <= 8; i++) touchAs('pointermove', 1, 200 + i * 10, 600, 1900 + i * 60);
    expect(aimed).toBeGreaterThan(.3);
    touchAs('pointerup', 1, 280, 600, 2400);
    expect(aimed).toBeNull();
  });
  it('still takes a quick swipe on the animal as the next song', () => {
    stroke(300, 600, 120, 604, 130);
    expect(step).toEqual([1]); expect(steered.filter((v) => v !== null)).toEqual([]);
  });
  it('lets the song follow a slow line, from deep below to bright above', () => {
    spot.now = { on: 'sky', band: 3 };
    stroke(60, 620, 340, 90, 1500, pad, 30);
    const line = strands();
    expect(line.length).toBeGreaterThan(10);
    expect(line[0].band).toBeLessThan(line[line.length - 2].band);
    expect(line.at(-1)).toMatchObject({ amount: 0, hold: true });
    expect(calls.at(-1)).toBe('finger off');
  });
  it('calls everyone when a finger rests on the sky', () => {
    spot.now = { on: 'sky', band: 3 };
    touchAs('pointerdown', 1, 200, 100, 1000); vi.advanceTimersByTime(700); touchAs('pointerup', 1, 200, 100, 1800);
    expect(calls).toContain('gather');
    expect(new Set(strands().map((c) => c.band)).size).toBe(4);
  });
  it('names the animal and the ground of the place you are in', async () => {
    const { MOVES, say } = await import('./hand');
    for (const m of MOVES) for (const text of [m.text, m.move, m.does]) expect(say(text, { name: 'manta', ground: 'the sand' })).not.toMatch(/[{}]|whale|cloud/);
    expect(say('Touch the {animal} to begin', { name: 'manta', ground: '' })).toBe('Touch the manta to begin');
  });
  it('asks an animal you tap to join you, and only then', () => {
    spot.now = { on: 'calf', band: 2, who: 7 };
    stroke(300, 400, 301, 401, 80);
    expect(calls).toEqual(['touched', 'join']);
    expect(did).toEqual(['ride-calf']);
    calls.length = 0;
    stroke(320, 400, 90, 406, 170);
    expect(calls).not.toContain('join');
  });
  it('zooms with two fingers, and hushes when they rest', () => {
    touchAs('pointerdown', 1, 150, 400, 1000); touchAs('pointerdown', 2, 250, 400, 1010);
    touchAs('pointermove', 2, 350, 400, 1100);
    expect(reach).toBeLessThan(-.4);
    touchAs('pointerup', 1, 150, 400, 1200); touchAs('pointerup', 2, 350, 400, 1210);
    expect(sent.some((c) => c.kind === 'hush')).toBe(false);
    touchAs('pointerdown', 1, 150, 400, 3000); touchAs('pointerdown', 2, 250, 400, 3010); vi.advanceTimersByTime(500);
    expect(sent.some((c) => c.kind === 'hush')).toBe(true);
    expect(did).toEqual(['ride-zoom', 'ride-calm']);
  });
  it('leaves a tap on the lantern to its button, and reads any other move there as one on the whale', () => {
    stroke(200, 540, 201, 541, 90, lamp);
    expect(dragged).toBe(false);
    expect(strands()).toEqual([]);
    stroke(200, 540, 200, 440, 700, lamp);
    expect(dragged).toBe(true);
    expect(settings.get().tide).toBeGreaterThan(.8);
  });
  it('never leaves a part sounding alone when a call or another app takes the touch away', () => {
    touchAs('pointerdown', 1, 200, 600, 1000); vi.advanceTimersByTime(700);
    touchAs('pointercancel', 1, 200, 600, 1900);
    expect(strands().at(-1)).toMatchObject({ amount: 0, hold: true });
  });
});

describe('the sun is the timer', () => {
  it('stands for the same time when it is let go and picked up again', () => {
    for (let h = 0; h <= .95; h += .01) { const m = minutesAt(h); expect(m).toBeGreaterThanOrEqual(5); expect(minutesAt(heightOf(m))).toBe(m); }
    expect(minutesAt(1)).toBe(0);
    expect(minutesAt(.95)).toBe(480);
    let last = 0;
    for (let h = 0; h <= .95; h += .005) { const m = minutesAt(h); expect(m).toBeGreaterThanOrEqual(last); last = m; }
  });
  it('says the time the way people do', () => {
    expect([0, 15, 60, 90, 120, 480].map(sayMinutes)).toEqual(['No end', '15 minutes', '1 hour', '1 and a half hours', '2 hours', '8 hours']);
  });
  it('gets darker all the way down, and rests lower at night', () => {
    const bright = (l: number) => palette(l).lit.reduce((s, v) => s + v, 0);
    for (let l = .05; l <= 1; l += .05) expect(bright(l)).toBeGreaterThanOrEqual(bright(l - .05));
    expect(restAt(23)).toBeLessThan(restAt(15));
  });
});

describe('the way up and back', () => {
  const at = (search: string) => { const history = { replaceState: vi.fn() }; Object.assign(window, { history }); return { go: { search, pathname: '/', hash: '' } as Location, history }; };
  it('goes to the ride from a link, once, and leaves the sea as it was', async () => {
    const { enter } = await import('./enter');
    session.modeId = 'rainy';
    let { go, history } = at('?ride&debug'); enter(go);
    expect(settings.get().look).toBe('ride'); expect(settings.get().onboarded).toBe(true);
    // Every song has a place up there, so yours goes on.
    expect(session.modeId).toBe('rainy');
    expect(history.replaceState).toHaveBeenCalledWith(null, '', '/?debug');
    session.modeId = 'sleep'; ({ go, history } = at('')); enter(go);
    expect(settings.get().look).toBe('ride'); expect(session.modeId).toBe('sleep');
    ({ go } = at('?sea')); enter(go);
    expect(settings.get().look).toBe('sea');
    // The iPhone app's first start leaves the choice between ride and ocean as it is.
    for (const whole of [true, false]) { settings.set({ whole, look: 'sea' }); ({ go, history } = at('?app')); enter(go); expect([settings.get().look, settings.get().whole]).toEqual(['ride', whole]); expect(history.replaceState).toHaveBeenCalledWith(null, '', '/'); }
  });
});
