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
  return values;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
  vi.clearAllMocks();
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
