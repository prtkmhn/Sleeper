import { describe, expect, it } from 'vitest';
import { agility, Helm, spring } from './helm';

const run = (h: Helm, seconds: number, hand: number | null, quick = 1, dt = 1 / 60, see: (t: number) => void = () => {}) => { for (let t = dt; t < seconds + 1e-6; t += dt) { h.step(dt, hand, quick); see(t); } };

describe('the helm', () => {
  it('answers in the very next picture, the head first', () => {
    const h = new Helm(); h.step(1 / 60, 1, 1);
    expect(h.head).toBeGreaterThan(.15);
    run(h, .15, 1);
    expect(h.head).toBeGreaterThan(h.yaw); expect(h.yaw).toBeGreaterThan(h.bank); expect(h.bank).toBeGreaterThan(h.side); expect(h.side).toBeGreaterThan(h.tail); expect(h.tail).toBeGreaterThan(h.view);
  });
  it('never swings over, and settles softly when the hand lifts', () => {
    const h = new Helm(); let most = 0, least = 0;
    run(h, 3, 1, 1.5, 1 / 60, () => { most = Math.max(most, h.side, h.bank, h.yaw); });
    expect(most).toBeLessThanOrEqual(1.0001); expect(h.side).toBeGreaterThan(.98);
    run(h, .2, null); expect(h.side).toBeGreaterThan(.8);
    run(h, 5, null, 1, 1 / 60, () => { least = Math.min(least, h.side, h.bank, h.yaw, h.view); });
    expect(least).toBeGreaterThan(-.05); expect(h.moving).toBe(false);
  });
  it('is the same at 24 pictures a second as at 60', () => {
    const a = new Helm(), b = new Helm();
    run(a, .5, -.8); run(b, .5, -.8, 1, 1 / 24);
    expect(b.side).toBeCloseTo(a.side, 1); expect(b.bank).toBeCloseTo(a.bank, 1);
    const s: [number, number] = [0, 0]; spring(s, 1, 30, 2); expect(s[0]).toBeCloseTo(1, 6);
  });
  it('turns a small quick animal sooner than a whale', () => {
    expect(agility(5, .75)).toBeLessThan(.8); expect(agility(3.1, 1.9)).toBeGreaterThan(1.2); expect(agility(3.7, 1.15)).toBeCloseTo(1);
    const whale = new Helm(), dolphin = new Helm();
    run(whale, .3, 1, agility(5, .75)); run(dolphin, .3, 1, agility(3.1, 1.9));
    expect(dolphin.side).toBeGreaterThan(whale.side * 1.4);
  });
  it('leans into a new song for a moment, the same way', () => {
    const h = new Helm(); let most = 0; h.nudge(-3);
    run(h, 1.4, null, 1, 1 / 60, () => { most = Math.min(most, h.side); });
    expect(most).toBeLessThan(-.4); expect(most).toBeGreaterThan(-1);
    run(h, 5, null); expect(Math.abs(h.side)).toBeLessThan(.01);
  });
});
