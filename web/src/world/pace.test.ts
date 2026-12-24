import { describe, expect, it } from 'vitest';
import { FramePace } from './pace';

/** One input tick per display refresh. Includes ticks skipped by the renderer. */
function display(tier = 1, fixed = false) {
  const pace = new FramePace(tier, fixed);
  let now = 0;
  const tick = (ms: number, active: boolean, loading = false) => pace.due(now += ms, active, 30, loading);
  const run = (hz: number, seconds: number, active = true, loading = false) => {
    let draws = 0;
    for (let i = 0; i < hz * seconds; i++) if (tick(1000 / hz, active, loading)) draws++;
    return draws;
  };
  return { pace, tick, run };
}

describe('frame pacing', () => {
  it.each([60, 90, 120, 144])('keeps 60 active and 30 idle on a %i Hz display', hz => {
    const { run, pace } = display();
    expect(run(hz, 12)).toBe(720);
    expect(run(hz, 12, false)).toBe(360);
    expect(pace.tier).toBe(1);
  });

  it('stays at the requested idle rate for twenty minutes and wakes on the very next refresh', () => {
    const { run, pace, tick } = display();
    expect(run(120, 1200, false)).toBe(36_000);
    expect(pace.tier).toBe(1);
    expect(tick(1000 / 120, false)).toBe(true);
    expect(tick(1000 / 120, true)).toBe(true);
    expect(pace.fps).toBe(60);
    expect(pace.frameMs).toBeCloseTo(1000 / 60);
  });

  it('does not catch up missed deadlines or penalize a suspended tab', () => {
    const { tick, pace } = display();
    expect(tick(16, true)).toBe(true);
    expect(tick(100, true)).toBe(true);
    expect(tick(8, true)).toBe(false);
    expect(tick(10_000, true)).toBe(true);
    expect(tick(8, true)).toBe(false);
    expect(pace.tier).toBe(1);
    expect(pace.frameMs).toBeCloseTo(1000 / 60);
    pace.restart();
    expect(tick(1, true)).toBe(true);
  });

  it('keeps the incoming terrain detail fixed during slow dives', () => {
    const { run, pace } = display();
    run(20, 10, true, true);
    expect(pace.tier).toBe(1);
    run(60, 5);
    expect(pace.fps).toBe(60);
    expect(pace.tier).toBe(1);
  });

  it('uses cheaper detail before lowering cadence and retries cadence before detail', () => {
    const { run, pace } = display();
    run(40, 2);
    expect([pace.tier, pace.fps]).toEqual([2, 60]);
    run(40, 2);
    expect([pace.tier, pace.fps]).toEqual([3, 60]);
    run(40, 2);
    expect([pace.tier, pace.fps]).toEqual([3, 30]);
    // Each consecutive failure doubles the retry delay, here to 180 s.
    run(60, 175);
    expect([pace.tier, pace.fps]).toEqual([3, 30]);
    run(60, 6);
    expect([pace.tier, pace.fps]).toEqual([3, 60]);
    run(60, 30);
    expect([pace.tier, pace.fps]).toEqual([1, 60]);
  });

  it('honours explicit detail overrides even under sustained load', () => {
    const { run, pace } = display(0, true);
    run(20, 60);
    expect([pace.tier, pace.fps]).toEqual([0, 60]);
    expect(pace.frameMs).toBeCloseTo(50);
  });

  it('gets sharper on a phone that keeps up, and proves each step at 60 before a finger meets it', () => {
    const pace = new FramePace(1, false, 2);
    let now = 0, trials = 0;
    const run = (seconds: number, active = false) => { for (let i = 0; i < 120 * seconds; i++) if (pace.due(now += 1000 / 120, active, 30) && !active && pace.fps === 60) trials++; };
    run(9);
    expect(pace.crisp).toBe(1);
    run(30);
    expect([pace.crisp, pace.tier, pace.fps]).toEqual([2, 1, 30]);
    expect(trials).toBeGreaterThan(200);
    expect(trials).toBeLessThan(360);
    run(60);
    expect(pace.crisp).toBe(2);
  });

  it('gives a step back within half a second when it costs frames, and leaves it alone after that', () => {
    const pace = new FramePace(1, false, 2);
    let now = 0;
    // This screen carries one step. The second one takes 25 ms a frame.
    const run = (seconds: number) => { for (const end = now + seconds * 1000; now < end;) pace.due(now += pace.crisp > 1 ? 25 : 1000 / 60, false, 30); };
    run(300);
    expect([pace.crisp, pace.tier]).toEqual([1, 1]);
    const at = now;
    while (now < at + 600_000) { pace.due(now += 1000 / 60, false, 30); expect(pace.crisp).toBe(1); }
  });
});
