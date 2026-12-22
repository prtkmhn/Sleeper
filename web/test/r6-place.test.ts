import { describe, expect, it } from 'vitest';
import { Place, Rotation } from '../src/dsp/rotation';

describe('placing a section', () => {
  it('never loses the sound while a section drifts back to the middle', () => {
    const sr = 44100, place = new Place(sr);
    for (let i = 0; i < sr * 4; i++) place.tick(0.3, 0.3, 0.6, 1);
    let bad = 0;
    // The pan glides towards zero without ever reaching it: a minute covers the tiniest fractions.
    for (let i = 0; i < sr * 60; i++) { place.tick(0.3, 0.3, 0, 1); if (!Number.isFinite(place.left + place.right)) bad++; }
    expect(bad).toBe(0);
    expect(place.left).toBeCloseTo(0.3, 2);
    expect(place.right).toBeCloseTo(0.3, 2);
  });
  it('keeps the circling sound whole at the very front', () => {
    const ring = new Rotation(44100, 0);
    (ring as unknown as { pan: number }).pan = 1e-18;
    for (let i = 0; i < 200; i++) ring.tick(0.3);
    expect(Number.isFinite(ring.left + ring.right)).toBe(true);
  });
});
