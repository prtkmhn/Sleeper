import { afterEach, expect, it, vi } from 'vitest';

const audio = vi.hoisted(() => ({
  ready: true, modeId: '',
  start: vi.fn(async () => {}),
  setMode: vi.fn(), setWorld: vi.fn(), setParams: vi.fn(),
  setBed: vi.fn(), setVolume: vi.fn(), setTrims: vi.fn(), setParts: vi.fn(), setHush: vi.fn(), setNoiseColor: vi.fn(),
  play: vi.fn(), pause: vi.fn(), chime: vi.fn(),
}));
vi.mock('../audio/player', () => ({ player: audio }));

function setup() {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 22, 6, 39, 55));
  vi.stubGlobal('window', globalThis);
  vi.stubGlobal('navigator', {});
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: vi.fn() });
  vi.stubGlobal('addEventListener', vi.fn());
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.resetModules();
  vi.clearAllMocks();
});

it('keeps manual controls with the sounding song during a break and resets only that song', async () => {
  setup();
  const session = await import('./session');
  const { settings } = await import('./store');
  session.boot();
  await session.play('focus');
  session.setMixLevel('music', .58);
  session.setTrim('bells', .3);
  session.setTimer('intervals');
  vi.advanceTimersByTime(settings.get().focusWork * 60_000);
  expect(session.soundingModeId()).toBe('relax');
  session.setMixLevel('music', .4);
  session.setMixLevel('adaptation', 0);
  session.setPart('pad', { busy: .4 });
  session.setTrim('bells', 0);
  session.setTune(.42);
  expect(settings.get().mixes.relax).toMatchObject({ music: .4, adaptation: 0 });
  expect(settings.get().parts.relax.pad?.busy).toBe(.4);
  expect(settings.get().tune.relax).toBe(.42);
  expect(settings.get().trims.relax.bells).toBe(0);
  session.resetTrims();
  expect(settings.get().mixes.relax).toBeUndefined();
  expect(settings.get().parts.relax).toBeUndefined();
  expect(settings.get().trims.relax).toBeUndefined();
  expect(settings.get().tune.relax).toBeUndefined();
  vi.advanceTimersByTime(settings.get().focusBreak * 60_000);
  expect(audio.setTrims).toHaveBeenLastCalledWith({ bells: .3 }, expect.objectContaining({ music: .58 }));
});

it('the Journey is one song with one mix, and life joins it era by era', async () => {
  setup();
  const session = await import('./session');
  const { settings } = await import('./store');
  session.boot();
  await session.startSession('journey', 35);
  expect(session.soundingModeId()).toBe('journey');
  session.setMixLevel('rhythm', .35);
  session.setTrim('bass', .5);
  expect(audio.setTrims.mock.lastCall![0]).toMatchObject({ pad: 1, arp: 0, pulse: 0, bells: 0, bass: 0 });
  expect(audio.setBed).toHaveBeenLastCalledWith('hibernation');
  const minutes = session.getSession().sessionMinutes;
  vi.advanceTimersByTime(minutes * 60_000 * .8);
  expect(session.soundingModeId()).toBe('journey');
  // The whale is there now, at half her level because her fader says so.
  expect(audio.setTrims.mock.lastCall![0]).toMatchObject({ bass: .6 });
  expect(audio.setTrims.mock.lastCall![0].pulse).toBeGreaterThan(.5);
  expect(audio.setBed).toHaveBeenLastCalledWith('wake');
  expect(settings.get().mixes.journey.rhythm).toBe(.35);
});

it('updates the live snapshot throughout a drag and stores the final value once', async () => {
  setup();
  const { createStore } = await import('./store');
  const control = createStore('mix-test', { tide: .5 });
  const update = vi.fn();
  control.subscribe(update);
  vi.mocked(localStorage.setItem).mockClear();
  for (let n = 1; n <= 100; n++) control.set({ tide: n / 100 }, true);
  expect(update).toHaveBeenCalledTimes(100);
  expect(control.get().tide).toBe(1);
  expect(localStorage.setItem).not.toHaveBeenCalled();
  control.flush();
  vi.advanceTimersByTime(500);
  expect(localStorage.setItem).toHaveBeenCalledTimes(1);
  expect(localStorage.setItem).toHaveBeenCalledWith('mix-test', JSON.stringify({ tide: 1 }));
});

it('hearing one sound alone saves nothing and gives the mix back; a kept mix survives starting over', async () => {
  setup();
  const session = await import('./session');
  const { settings } = await import('./store');
  session.boot();
  await session.play('sleep');
  session.setNature('rain', 1.4);
  session.setTrim('bass', .5);
  const mine = structuredClone([settings.get().mixes.sleep, settings.get().trims.sleep]);
  session.keepMix();
  session.hearOnly({ mix: { music: 0 }, trims: { rain: 1 } });
  expect(audio.setTrims).toHaveBeenLastCalledWith({ rain: 1 }, expect.objectContaining({ music: 0 }));
  expect([settings.get().mixes.sleep, settings.get().trims.sleep]).toEqual(mine);
  session.hearOnly(null);
  expect(audio.setTrims).toHaveBeenLastCalledWith(expect.objectContaining({ rain: 1.4, bass: .5 }), expect.anything());
  session.resetTrims();
  expect(settings.get().trims.sleep).toBeUndefined();
  session.chooseMix(settings.get().kept.sleep!);
  expect([settings.get().mixes.sleep, settings.get().trims.sleep]).toEqual(mine);
});
