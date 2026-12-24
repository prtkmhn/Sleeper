import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { attach } from '../src/ui/conductor/controls';
import type { Ensemble } from '../src/ui/conductor/players';
import { closeMoves, CLOSE, EXTRA, SEA, seaMoves } from '../src/ui/guide/lessons';

const { conduct, state } = vi.hoisted(() => ({ conduct: vi.fn(), state: { touch: 2 } }));
vi.mock('../src/audio/player', () => ({ player: { conduct, pluck: vi.fn(), telemetry: { hits: [], beats: 0 }, setLives: vi.fn() } }));
vi.mock('../src/state/session', () => ({ getSession: () => ({ modeId: 'sleep', playing: true }), soundingModeId: () => 'sleep', setPart: vi.fn(), freePart: vi.fn(), setVolume: vi.fn() }));
vi.mock('../src/state/store', () => ({ settings: { get: () => ({ volume: .5, touch: state.touch }) } }));
vi.mock('../src/ui/conductor/light', () => ({ feedback: () => ({ flash: vi.fn(), clear: vi.fn(), draw: vi.fn() }) }));

function sea(close = -1, map = false) {
  let reach = 0;
  const world = {
    stage: 'sleep', groups: [{ id: 'spermWhale', voice: 'bells', part: 'bass' }, { id: 'angler', voice: 'bells' }], close,
    groupAt: vi.fn((_x: number): number => -1), focus: vi.fn((i: number) => { world.close = i; }), hold: vi.fn(), hover: vi.fn(), hero: vi.fn(), attend: vi.fn(), mute: vi.fn(), dim: vi.fn(), lead: vi.fn(), touch: vi.fn(),
    gather: vi.fn((g: number[]) => g), release: vi.fn(), zoom: vi.fn(), mapHit: vi.fn(() => 'kelp'), mapHover: vi.fn(),
    greet: vi.fn(), nearer: vi.fn(), guide: vi.fn(), perform: vi.fn(),
    reach: vi.fn((to?: number) => { if (to !== undefined) reach = Math.max(-1, Math.min(1, to)); return reach; }),
    groupScreen: vi.fn((i: number) => ({ x: i ? .5 : -.5, y: 0, r: .1 })),
  };
  const canvas = Object.assign(new EventTarget(), { clientWidth: 390, clientHeight: 844, style: {}, setPointerCapture: vi.fn() });
  const actions = { map: vi.fn(), back: vi.fn(), dive: vi.fn(), tools: vi.fn(), update: vi.fn(), step: vi.fn(), did: vi.fn(), peek: vi.fn() };
  const control = attach(canvas as unknown as HTMLCanvasElement, { replaceChildren: vi.fn() } as unknown as HTMLElement, world as unknown as Ensemble, map, actions);
  const send = (type: string, x: number, y: number, id = 1, at = 0) => {
    const e = Object.assign(new Event(type), { clientX: x, clientY: y, pointerId: id, button: 0, pointerType: 'touch' });
    Object.defineProperty(e, 'timeStamp', { value: at });
    canvas.dispatchEvent(e);
  };
  /** Two fingers from one gap to another round the middle, in small steps, then lifted. */
  const fingers = (from: number, to: number, y = 400) => {
    send('pointerdown', 195 - from / 2, y, 1); send('pointerdown', 195 + from / 2, y, 2);
    for (let k = 1; k <= 10; k++) { const g = from + (to - from) * k / 10; send('pointermove', 195 - g / 2, y, 1, k * 16); send('pointermove', 195 + g / 2, y, 2, k * 16); }
    send('pointerup', 195 - to / 2, y, 1, 200); send('pointerup', 195 + to / 2, y, 2, 200);
  };
  return { world, actions, control, send, fingers, at: () => reach };
}
beforeEach(() => {
  state.touch = 2;
  vi.useFakeTimers();
  vi.stubGlobal('requestAnimationFrame', vi.fn());
  vi.stubGlobal('cancelAnimationFrame', vi.fn());
  vi.stubGlobal('window', Object.assign(new EventTarget(), { setTimeout }));
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.clearAllMocks(); });

describe('version 2: two fingers', () => {
  it('spread goes closer and pinch sees more, and neither ever opens the map', () => {
    const s = sea();
    s.fingers(80, 300); expect(s.at()).toBeLessThan(-.6);
    s.fingers(340, 40); expect(s.at()).toBeGreaterThan(.2);
    s.fingers(340, 40); s.fingers(40, 380); s.fingers(40, 380);
    expect(s.actions.map).not.toHaveBeenCalled(); expect(s.world.zoom).not.toHaveBeenCalled(); expect(s.world.focus).not.toHaveBeenCalled();
    s.control.dispose();
  });
  it('version 1 still opens the map with a spread', () => {
    state.touch = 1;
    const s = sea();
    s.fingers(80, 340); expect(s.actions.map).toHaveBeenCalled();
    s.control.dispose();
  });
  it('a wide spread on an animal brings that animal, and the sea stays where it was', () => {
    const s = sea(); s.world.groupAt.mockReturnValue(1);
    s.fingers(80, 120); expect(s.world.focus).not.toHaveBeenCalled();
    const before = s.at();
    s.fingers(80, 300); expect(s.world.focus).toHaveBeenCalledWith(1); expect(s.at()).toBe(before);
    s.control.dispose();
  });
  it('two fingers that rest before they spread still zoom', () => {
    const s = sea();
    s.send('pointerdown', 150, 400, 1); s.send('pointerdown', 240, 400, 2); vi.advanceTimersByTime(900);
    s.send('pointermove', 40, 400, 1); s.send('pointermove', 350, 400, 2);
    expect(s.at()).toBeLessThan(-.6);
    s.control.dispose();
  });
  it('in the map a pinch does nothing and a spread dives into the sea under the fingers', () => {
    const s = sea(-1, true);
    s.fingers(300, 80); expect(s.actions.back).not.toHaveBeenCalled(); expect(s.actions.dive).not.toHaveBeenCalled();
    s.fingers(80, 300); expect(s.actions.dive).toHaveBeenCalledTimes(1);
    s.control.dispose();
  });
  it('up close a small slip of two fingers changes nothing, a real pinch goes back', () => {
    const s = sea(0);
    s.fingers(200, 160); expect(s.world.focus).not.toHaveBeenCalled();
    s.fingers(260, 90); expect(s.world.focus).toHaveBeenCalledWith(-1);
    s.control.dispose();
  });
});

describe('version 2: animals answer at once', () => {
  it('lights up on touch and follows from the first small move, before the music joins', () => {
    const s = sea(); s.world.groupAt.mockReturnValue(0);
    s.send('pointerdown', 90, 400); expect(s.world.greet).toHaveBeenCalledWith(0, false);
    s.send('pointermove', 100, 402, 1, 30); expect(s.world.gather).toHaveBeenCalled();
    expect(conduct).not.toHaveBeenCalledWith(expect.objectContaining({ kind: 'lead' }));
    s.control.dispose();
  });
  it('version 1 waits as it always did', () => {
    state.touch = 1;
    const s = sea(); s.world.groupAt.mockReturnValue(0);
    s.send('pointerdown', 90, 400); s.send('pointermove', 100, 402, 1, 30);
    expect(s.world.greet).not.toHaveBeenCalled(); expect(s.world.gather).not.toHaveBeenCalled();
    s.control.dispose();
  });
  it('a quick swipe that starts on an animal still changes the song and lets the animal go', () => {
    const s = sea(); s.world.groupAt.mockReturnValue(0);
    s.send('pointerdown', 300, 400);
    for (let k = 1; k <= 6; k++) s.send('pointermove', 300 - k * 35, 400, 1, k * 16);
    s.send('pointerup', 80, 400, 1, 110);
    expect(s.actions.step).toHaveBeenCalledWith(1); expect(s.world.release).toHaveBeenCalled();
    s.control.dispose();
  });
  it('up close a slow start is a swim, and only a hold draws a tune', () => {
    const s = sea(0);
    s.send('pointerdown', 190, 400);
    s.send('pointermove', 215, 380, 1, 350); s.send('pointermove', 260, 340, 1, 420); s.send('pointerup', 262, 338, 1, 450);
    expect(conduct).toHaveBeenCalledWith(expect.objectContaining({ kind: 'lead' }));
    expect(conduct).not.toHaveBeenCalledWith(expect.objectContaining({ kind: 'tune' }));
    s.control.dispose();
  });
  it('up close a hold calls it right up to you until you let go', () => {
    const s = sea(0);
    s.send('pointerdown', 190, 400); vi.advanceTimersByTime(520);
    expect(s.world.nearer).toHaveBeenLastCalledWith(1);
    s.send('pointerup', 190, 400, 1, 600); expect(s.world.nearer).toHaveBeenLastCalledWith(0);
    s.control.dispose();
  });
});

describe('version 2: the guide', () => {
  it('teaches the new zoom, keeps every close lesson and puts the rare ones last', () => {
    expect(seaMoves(1)).toBe(SEA); expect(closeMoves(1)).toBe(CLOSE);
    const ids = seaMoves(2).map((l) => l.id);
    expect(ids).toContain('closer'); expect(ids).toContain('wide'); expect(ids).not.toContain('map');
    const close = closeMoves(2).map((l) => l.id);
    expect([...close].sort()).toEqual(CLOSE.map((l) => l.id).sort());
    expect(close.slice(-EXTRA.length).sort()).toEqual([...EXTRA].sort());
  });
});
