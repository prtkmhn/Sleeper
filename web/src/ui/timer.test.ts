import { afterEach, expect, it, vi } from 'vitest';

const audio = vi.hoisted(() => ({
  ready: true, modeId: '',
  start: vi.fn(async () => {}),
  setMode: vi.fn(), setWorld: vi.fn(), setParams: vi.fn(),
  setVolume: vi.fn(), setTrims: vi.fn(), setParts: vi.fn(), setHush: vi.fn(), setNoiseColor: vi.fn(),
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

it('stops after the capped fade and shares its length with animal departures', async () => {
  setup();
  const session = await import('../state/session');
  session.boot();
  for (const [id, minutes, seconds] of [
    ['sleep', 5, 100], ['lullaby', 10, 200], ['hibernation', 15, 300],
    ['sleep', 30, 300], ['focus', 5, 60], ['move', 1, 20],
  ] as const) {
    await session.play(id);
    session.setTimer('fixed', minutes);
    vi.advanceTimersByTime(minutes * 60_000);
    expect(session.ENDING_MS).toBe(seconds * 1000);
    vi.advanceTimersByTime(seconds * 1000 - 1);
    expect(session.getSession().playing).toBe(true);
    vi.advanceTimersByTime(1);
    expect(session.getSession().playing).toBe(false);
  }
});

it('starts Wake Up twenty minutes early and alternates work and break without a fade', async () => {
  setup();
  const session = await import('../state/session');
  const { settings } = await import('../state/store');
  session.boot();
  await session.play('sleep');
  session.setAlarm({ on: true, hour: 7, minute: 0 });
  await vi.advanceTimersByTimeAsync(5000);
  expect(session.getSession()).toMatchObject({ sessionId: 'wakeup', playing: true });
  session.setAlarm({ on: false, hour: 7, minute: 0 });
  await session.play('focus');
  session.setTimer('intervals');
  vi.advanceTimersByTime(settings.get().focusWork * 60_000);
  expect(session.getSession()).toMatchObject({ onBreak: true, endingAt: 0 });
  vi.advanceTimersByTime(settings.get().focusBreak * 60_000);
  expect(session.getSession()).toMatchObject({ onBreak: false, playing: true, endingAt: 0 });
});
