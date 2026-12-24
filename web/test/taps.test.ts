import { expect, it } from 'vitest';
import { within } from '../src/ui/taps';

it('a tap counts anywhere on its button and just around it, not beyond', () => {
  const r = { left: 100, right: 178, top: 600, bottom: 678 };
  expect(within(r, 139, 639)).toBe(true);
  expect(within(r, 170, 670)).toBe(true);
  expect(within(r, 186, 639)).toBe(true);
  expect(within(r, 200, 639)).toBe(false);
  expect(within(r, 139, 580)).toBe(false);
});
