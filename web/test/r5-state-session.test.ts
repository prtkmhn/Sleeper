import { afterEach, describe, expect, it, vi } from 'vitest';
import { STAGES, STAGE_WORLDS, stagesIn } from '../src/core/stage';
import { nextInWorld, sceneFor, worldOf } from '../src/core/garden';

const audio = vi.hoisted(() => ({
  ready: true, modeId: '',
  start: vi.fn(async () => {}),
  setMode: vi.fn(), setWorld: vi.fn(), setParams: vi.fn(),
  setVolume: vi.fn(), setTrims: vi.fn(), setParts: vi.fn(), setNoiseColor: vi.fn(),
  play: vi.fn(), pause: vi.fn(),
}));
vi.mock('../src/audio/player', () => ({ player: audio }));

const replacements = [
  ['binaural', 'deeperfocus'], ['noise', 'rain'], ['asmr', 'relax'], ['winddown', 'lullaby'],
  ['fireside', 'rain'], ['solfeggio', 'recovery'], ['tinnitus', 'ocean'], ['orbit', 'odyssey'],
] as const;

function browserState(saved?: object) {
  const values = new Map<string, string>();
  if (saved) values.set('lull.settings', JSON.stringify(saved));
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
  });
  vi.stubGlobal('window', globalThis);
  vi.stubGlobal('navigator', {});
  vi.stubGlobal('addEventListener', vi.fn());
  return values;
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.resetModules();
  vi.clearAllMocks();
});

describe('guided playback', () => {
  it('advances the Journey to its second era and keeps its place across a pause', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-21T12:00:00Z'));
    browserState();
    const session = await import('../src/state/session');
    const { journeyScene } = await import('../src/core/garden');
    session.boot();
    await session.startSession('journey', 7);
    const scene = () => journeyScene(session.getSession().sessionProgress, { date: new Date(), daylight: 1 });
    expect(session.soundingModeId()).toBe('hibernation');
    expect(scene()).toMatchObject({ realm: 'dawn', species: ['cell'] });
    vi.advanceTimersByTime(65_000);
    expect(session.soundingModeId()).toBe('recovery');
    expect(scene()).toMatchObject({ realm: 'ediacara', species: ['jelly'] });
    const progress = session.getSession().sessionProgress;
    session.pause();
    vi.advanceTimersByTime(25_000);
    expect(session.getSession().sessionProgress).toBe(progress);
    await session.play(session.getSession().modeId, true);
    expect(session.soundingModeId()).toBe('recovery');
    expect(session.getSession().sessionProgress).toBeCloseTo(progress, 5);
  });

  it('gives a newly selected timed session its own deadline', async () => {
    browserState();
    const session = await import('../src/state/session');
    await session.startSession('gamma40', 25);
    expect(session.getSession().modeId).toBe('deeperfocus');
    await session.startSession('brainmassage', 10);
    expect(session.getSession()).toMatchObject({ modeId: 'odyssey', sessionMinutes: 10, timerMinutes: 10 });
    expect(session.getSession().timerEndsAt - Date.now()).toBeGreaterThan(599_000);
    expect(session.getSession().timerEndsAt - Date.now()).toBeLessThanOrEqual(600_000);
  });
});

describe('stage selection', () => {
  it.each(replacements)('upgrades %s to %s during hydration and selection', async (old, replacement) => {
    const storage = browserState({
      lastMode: old,
      favorites: [`m:${old}`, `m:${replacement}`, 's:journey'],
      recents: [`m:${old}`],
    });
    const session = await import('../src/state/session');
    const { settings } = await import('../src/state/store');
    expect(session.getSession().modeId).toBe(replacement);
    expect(settings.get()).toMatchObject({
      lastMode: replacement, favorites: [`m:${replacement}`, 's:journey'], recents: [`m:${replacement}`],
    });
    session.selectMode('focus');
    session.selectMode(old);
    expect(session.getSession().modeId).toBe(replacement);
    expect(JSON.parse(storage.get('lull.settings')!).lastMode).toBe(replacement);
    await session.play(old);
    expect(session.soundingModeId()).toBe(replacement);
    expect(audio.setMode.mock.lastCall?.[0]).toMatchObject({ id: replacement });
  });

  it('sends the selected mode to audio across world changes without a world override', async () => {
    browserState();
    const session = await import('../src/state/session');
    const date = new Date();
    session.selectMode('sleep');
    expect(sceneFor(session.getSession().modeId, { date, daylight: 0 }).realm).toBe('abyss');
    audio.setMode.mockClear();
    await session.play();
    await session.play('lullaby');
    session.selectMode('study');
    await vi.waitFor(() => expect(session.getSession().modeId).toBe('study'));
    expect(sceneFor(session.getSession().modeId, { date, daylight: 0 }).realm).toBe('kelp');
    expect(audio.setMode.mock.calls.map(([mode]) => mode.id)).toEqual(['sleep', 'lullaby', 'study']);
    expect(audio.setWorld).not.toHaveBeenCalled();
  });
});

describe('world sweep', () => {
  it.each(STAGE_WORLDS)('wraps both ways in %s', (world) => {
    const ids = stagesIn(world);
    ids.forEach((id, i) => {
      expect(worldOf(id)).toBe(world);
      expect(STAGES[id].world).toBe(world);
      expect(nextInWorld(id, 1)).toBe(ids[(i + 1) % ids.length]);
      expect(nextInWorld(id, -1)).toBe(ids[(i + ids.length - 1) % ids.length]);
    });
  });

  it('starts from the mapped stage when called with a retired ID', () => {
    expect(worldOf('orbit')).toBe('abyss');
    expect(nextInWorld('orbit', 1)).toBe('sleep');
  });
});
