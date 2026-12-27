import { afterEach, describe, expect, it, vi } from 'vitest';
import { DAY, holdFor, NIGHT, screen, type Swim } from './awake';

const swim: Swim = { on: true, ocean: true, visible: true, asleep: false, ending: false, sleepy: false, still: 0 };
describe('the screen', () => {
  it('stays on while you swim, for a few minutes after the last touch', () => {
    expect(holdFor(swim)).toBe(DAY); expect(holdFor({ ...swim, still: 100 })).toBe(DAY - 100); expect(holdFor({ ...swim, still: DAY + 1 })).toBe(0);
  });
  it('goes dark soon with a song to sleep, and at once when the timer has ended', () => {
    expect(holdFor({ ...swim, sleepy: true, still: NIGHT })).toBe(0);
    for (const no of [{ ending: true }, { asleep: true }, { visible: false }, { on: false }, { ocean: false }]) expect(holdFor({ ...swim, ...no })).toBe(0);
  });
});
describe('the wake lock', () => {
  afterEach(() => { vi.unstubAllGlobals(); });
  const settle = () => new Promise((f) => setTimeout(f, 2));
  it('is asked for once, let go, and asked for again after the browser took it', async () => {
    const locks: { released: boolean; release(): Promise<void> }[] = [];
    vi.stubGlobal('navigator', { wakeLock: { request: async () => { const l = { released: false, release: async () => { l.released = true; }, addEventListener() {} }; locks.push(l); return l; } } });
    const hold = screen(); hold(true); hold(true); await settle(); hold(true); await settle(); expect(locks).toHaveLength(1);
    locks[0].released = true; hold(true); await settle(); expect(locks).toHaveLength(2);
    hold(false); await settle(); expect(locks[1].released).toBe(true);
    // Let go before the browser has answered: it is not held afterwards.
    hold(true); hold(false); await settle(); expect(locks.every((l) => l.released)).toBe(true);
  });
  it('does no harm where there is none', () => { vi.stubGlobal('navigator', {}); expect(() => screen()(true)).not.toThrow(); });
});
