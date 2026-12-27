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
