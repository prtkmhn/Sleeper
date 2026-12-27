import { expect, it } from 'vitest';
import { aside, swimLane, tidePosition, type Sun } from './aside';

const sun = (x: number, y: number, time = 0): Sun => ({ x, y, r: 40, time });
it('the name of the song stands on top, and goes below the sun and its time when the sun is there', () => {
  expect(aside(56, 280, 52, 390, sun(330, 400), 56)).toBe(56);
  expect(aside(56, 280, 52, 390, sun(80, 120), 56)).toBe(166); expect(aside(56, 280, 52, 390, sun(80, 120, 26), 56)).toBe(192);
  expect(aside(56, 120, 52, 390, sun(20, 90), 56)).toBe(56);   // a short name beside it
});
it('never over the sun, wherever that hangs', () => {
  for (let x = 0; x <= 390; x += 13) for (let y = 60; y < 420; y += 9) for (const time of [0, 26]) { const at = aside(56, 300, 52, 390, sun(x, y, time), 56), away = Math.abs(x - 195) >= 150 + 40; expect(away || at >= y + 40 + time || at + 52 <= y - 40).toBe(true); }
});
it('does not hop when the sun drifts along its edge', () => { let at = 56, moves = 0; for (let i = 0; i < 200; i++) { const next = aside(56, 200, 52, 390, sun(195 + 144 + 4 * Math.sin(i), 100), at); if (next !== at) moves++; at = next; } expect(moves).toBeLessThan(2); });

it('shows steering clear of the animal in the middle and the sun', () => {
  const w = 375, h = 667;
  const lane = swimLane(w, h, [{x:0, y:.22, r:.08}], sun(170, 207));
  expect(lane.y).toBeGreaterThan(300);
  expect(lane.y).toBeLessThan(h*.56);
  expect(lane.x - 68).toBeGreaterThan(0);
  expect(lane.x + 68).toBeLessThan(w);
});

it('reserves both ends of the thread on a short screen and keeps its side through a turn', () => {
  for (const [w, h, right] of [[320,568,320], [390,844,390], [667,375,550], [844,390,723]]) {
    let left = false;
    for (const x of [0, .4, .15, 0, -.2, -.4]) {
      const pos = tidePosition(w, h, right, { x, y: -.4 }, left);
      left = pos.left;
      expect(pos.y - pos.half).toBeGreaterThan(0);
      expect(pos.y + pos.half).toBeLessThan(h);
      expect(pos.x - 30).toBeGreaterThan(0);
      expect(pos.x + 30).toBeLessThan(right);
      if (x === .4 || x === -.2) expect(left).toBe(true);
      if (x === -.4) expect(left).toBe(false);
    }
  }
});
