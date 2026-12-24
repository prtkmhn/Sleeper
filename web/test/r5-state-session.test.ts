import { afterEach, describe, expect, it, vi } from 'vitest';
import { STAGES, STAGE_WORLDS, stagesIn } from '../src/core/stage';
import { nextInWorld, sceneFor, worldOf } from '../src/core/garden';

const audio = vi.hoisted(() => ({
  ready: true, modeId: '',
  start: vi.fn(async () => {}),
  setMode: vi.fn(), setWorld: vi.fn(), setParams: vi.fn(),
  setVolume: vi.fn(), setTrims: vi.fn(), setBed: vi.fn(), setParts: vi.fn(), setHush: vi.fn(), setNoiseColor: vi.fn(),
  play: vi.fn(), pause: vi.fn(), chime: vi.fn(),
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
    expect(session.soundingModeId()).toBe('journey');
    expect(scene()).toMatchObject({ realm: 'dawn', species: ['cell'] });
    vi.advanceTimersByTime(65_000);
    expect(session.soundingModeId()).toBe('journey');
    expect(scene()).toMatchObject({ realm: 'ediacara', species: ['jelly'] });
    const progress = session.getSession().sessionProgress;
    session.pause();
    vi.advanceTimersByTime(25_000);
    expect(session.getSession().sessionProgress).toBe(progress);
    expect(session.soundingModeId()).toBe('journey');
    await session.play(session.getSession().modeId, true);
    expect(session.soundingModeId()).toBe('journey');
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

  it('starts a guided arc when its audio begins, even after a slow connection', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-21T12:00:00Z'));
    browserState();
    audio.start.mockImplementationOnce(async () => { vi.setSystemTime(Date.now() + 45_000); });
    const session = await import('../src/state/session');
    await session.startSession('gamma40', 25);
    const s = session.getSession();
    expect(s.sessionStartedAt).toBe(s.startedAt);
    expect(s.sessionProgress).toBe(0);
    expect(s.timerEndsAt - s.startedAt).toBe(25 * 60_000);
  });

  it('records the guided session ID when a different sound takes over', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-21T12:00:00Z'));
    browserState();
    const session = await import('../src/state/session');
    const { stats } = await import('../src/state/store');
    await session.startSession('gamma40', 25);
    vi.advanceTimersByTime(120_000);
    await session.play('study');
    expect(stats.get().sessions).toMatchObject([{ mode: 'deeperfocus', session: 'gamma40', minutes: 2 }]);
  });

  it('keeps your own Journey levels on top of what each era has alive', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-21T12:00:00Z'));
    browserState({
      trims: { journey: { pad: 0.4 }, recovery: { pad: 0.75 } },
      mixes: { journey: { bass: 0.6 }, recovery: { bass: 1.1 } },
    });
    const session = await import('../src/state/session');
    session.boot();
    const { journeyMusic } = await import('../src/core/garden');
    const heard = () => {
      const { bed, sings } = journeyMusic(session.getSession().sessionProgress), [trims, mix] = audio.setTrims.mock.lastCall as unknown as [Record<string, number>, object];
      expect(audio.setBed).toHaveBeenLastCalledWith(bed);
      expect(trims.pad).toBeCloseTo(.4 * (sings.pad ?? 0), 1);
      expect(mix).toMatchObject({ bass: 0.6 });
      return trims;
    };
    await session.startSession('journey', 7);
    const first = heard();
    vi.advanceTimersByTime(95_000);
    expect(heard()).not.toEqual(first);
  });

  it('returns to the earlier sound in both live and saved state when the Journey ends', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-21T12:00:00Z'));
    browserState({ lastMode: 'study' });
    const session = await import('../src/state/session');
    const { settings } = await import('../src/state/store');
    session.boot();
    await session.startSession('journey', 7);
    vi.advanceTimersByTime(450_000);
    expect(session.getSession()).toMatchObject({ playing: false, sessionId: null, modeId: 'study' });
    expect(settings.get().lastMode).toBe('study');
  });

  it('leaves a paused Journey when the user picks a regular sound', async () => {
    browserState({ lastMode: 'study' });
    const session = await import('../src/state/session');
    await session.startSession('journey', 7);
    session.pause();
    session.selectMode('wake');
    expect(session.getSession()).toMatchObject({
      modeId: 'wake', sessionId: null, sessionPhase: null, sessionProgress: 0, timerKind: 'none', timerEndsAt: 0,
    });
  });

  it('leaves a running Journey even when the selected stage was its starting sound', async () => {
    browserState({ lastMode: 'study' });
    const session = await import('../src/state/session');
    await session.startSession('journey', 7);
    session.selectMode('hibernation');
    await vi.waitFor(() => expect(session.getSession()).toMatchObject({
      modeId: 'hibernation', playing: true, sessionId: null, timerKind: 'none',
    }));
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

  it('falls back to healthy list defaults when old storage contains malformed entries', async () => {
    browserState({ lastMode: 'winddown', favorites: null, recents: ['m:noise', 4, {}] });
    const session = await import('../src/state/session');
    const { settings } = await import('../src/state/store');
    expect(session.getSession().modeId).toBe('lullaby');
    expect(settings.get()).toMatchObject({ favorites: [], recents: ['m:rain'] });
  });

  it('keeps a saved composition playable while it moves out of a retired realm', async () => {
    browserState();
    const session = await import('../src/state/session');
    const { modeById, registerMode } = await import('../src/core/modes');
    const garden = await import('../src/core/garden');
    const mode = { ...modeById('relax'), id: 'ai-kept' };
    registerMode({ mode, base: 'relax', realm: 'ember' });
    session.selectMode(mode.id);
    await session.play();
    expect(session.soundingModeId()).toBe(mode.id);
    expect(garden.realmOf(mode.id)).toBe('kelp');
    expect(garden.nextInWorld(mode.id, -1)).toBe('nature');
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
