import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { nearby, steps, Wheel } from './wheel';

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

const list = Array.from({ length: 31 }, (_, i) => 'song-' + i);
const setup = (prepare = async (_: string, current: () => boolean) => current()) => {
  const output = { click: vi.fn(), choose: vi.fn(), quiet: vi.fn(), show: vi.fn(), waiting: vi.fn(), failed: vi.fn(), prepare: vi.fn(prepare) };
  return { wheel: new Wheel(list, 0, output), output };
};

it('prepares two neighbours either way over the end', () => {
  expect(nearby(list, 0)).toEqual(['song-30', 'song-1', 'song-29', 'song-2']);
  expect(nearby(list.slice(0, 2), 0)).toEqual(['song-1']);
});

it('twenty quick swipes give twenty ticks and one selection after half a second', async () => {
  const { wheel, output } = setup();
  for (let i = 0; i < 20; i++) { wheel.turn(steps(.36, 4)); await vi.advanceTimersByTimeAsync(80); }
  expect(output.click).toHaveBeenCalledTimes(20);
  await vi.advanceTimersByTimeAsync(419);
  expect(output.choose).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(output.choose.mock.calls).toEqual([['song-20']]);
  expect(output.quiet.mock.calls).toEqual([[true], [false]]);
});

it('a long flick coasts one tick per name and can be interrupted', async () => {
  const { wheel, output } = setup();
  wheel.turn(steps(.68, 7.5));
  await vi.advanceTimersByTimeAsync(110);
  expect(output.click).toHaveBeenCalledTimes(2);
  wheel.turn(-1);
  await vi.advanceTimersByTimeAsync(1000);
  expect(output.choose.mock.calls).toEqual([['song-1']]);
});

it('restores the old song while waiting and ignores a late result after closing', async () => {
  let resolve!: (ok: boolean) => void;
  const { wheel, output } = setup(() => new Promise<boolean>(done => { resolve = done; }));
  wheel.turn(-1);
  await vi.advanceTimersByTimeAsync(670);
  expect(output.waiting).toHaveBeenLastCalledWith(true);
  expect(output.quiet).toHaveBeenLastCalledWith(false);
  wheel.close();
  resolve(true);
  await vi.advanceTimersByTimeAsync(1000);
  expect(output.choose).not.toHaveBeenCalled();
});

it('distinguishes a diagonal lift, short swipe and stationary press', async () => {
  const { axis } = await import('./wheel');
  expect(axis(5, 4)).toBeUndefined();
  expect(axis(9, 10)).toBeUndefined();
  expect(axis(-6, 19)).toBe('y');
  expect(axis(19, -6)).toBe('x');
  expect(steps(24 / 390, .3)).toBe(1);
  expect(steps(-12 / 390, -2)).toBe(0);
});

it('a direct library choice cancels momentum and coalesces with a later choice', async () => {
  const { wheel, output } = setup();
  wheel.turn(4);
  wheel.pick('song-13');
  await vi.advanceTimersByTimeAsync(200);
  wheel.pick('song-8');
  expect(wheel.pending).toBe(true);
  await vi.advanceTimersByTimeAsync(500);
  expect(wheel.pending).toBe(false);
  expect(output.choose.mock.calls).toEqual([['song-8']]);
  expect(output.click).toHaveBeenCalledTimes(3);
});

it('never lets an old decoder start a song after a new destination', async () => {
  let valid = true, resolve!: (ok: boolean) => void;
  const { output } = setup(() => new Promise<boolean>(done => { resolve = done; }));
  const wheel = new Wheel(list, 0, { ...output, valid: () => valid });
  wheel.pick('song-8');
  await vi.advanceTimersByTimeAsync(520);
  valid = false;
  resolve(true);
  await vi.advanceTimersByTimeAsync(600);
  expect(wheel.pending).toBe(false);
  expect(output.choose).not.toHaveBeenCalled();
  expect(output.quiet).toHaveBeenLastCalledWith(false);
});

it('a short drag can stop a coast without losing the clicked name', async () => {
  const { wheel, output } = setup();
  wheel.begin();
  wheel.release(0);
  await vi.advanceTimersByTimeAsync(550);
  expect(output.choose).not.toHaveBeenCalled();
  wheel.turn(4);
  await vi.advanceTimersByTimeAsync(110);
  wheel.begin();
  await vi.advanceTimersByTimeAsync(700);
  expect(output.choose).not.toHaveBeenCalled();
  wheel.release(0);
  await vi.advanceTimersByTimeAsync(500);
  expect(output.click).toHaveBeenCalledTimes(2);
  expect(output.choose.mock.calls).toEqual([['song-2']]);
});

it('a superseded slow fetch cannot leave the new song muted', async () => {
  let active = true;
  const { output } = setup(() => new Promise<boolean>(() => {}));
  const wheel = new Wheel(list, 0, { ...output, valid: () => active });
  wheel.turn(1);
  await vi.advanceTimersByTimeAsync(510);
  active = false;
  await vi.advanceTimersByTimeAsync(140);
  expect(output.quiet).toHaveBeenLastCalledWith(false);
  expect(output.waiting).not.toHaveBeenCalledWith(true);
  wheel.close();
});
