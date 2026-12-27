// The breath as the page shows it: which of the four parts, and which number.
import { Breath, type Pace } from '../../../core/breath';
import { partOf } from '../../ride/pages/Breathe';

export const WORDS = ['Breathe in', 'Hold', 'Breathe out', 'Rest'] as const;
/** Minutes until it ends by itself. 0: until you stop. */
export const LASTS = [3, 5, 10, 0];

export interface Beat { /** 0 empty .. 1 full. */ full: number; /** Of WORDS. */ part: number; /** Counts down when the sea leads, up when your thumb does. */ count: number; breaths: number; /** The minutes are over and the last breath is out. */ done: boolean }
/** Goes on by `dt` seconds. It never stops in the middle of a breath: the last one is breathed out first. */
export function breathing(pace: Pace, minutes: number, full = 0) {
  const b = new Breath(pace, full), long = [pace.in, pace.hold, pace.out, pace.rest]; let gone = 0, part = 0, since = 0, done = false;
  return {
    press: () => b.press(), release: () => b.release(),
    step(dt: number): Beat {
      if (!done) { b.step(dt); gone += dt; since += dt; }
      const p = partOf(b); if (p !== part) { part = p; since = 0; }
      done ||= minutes > 0 && gone >= minutes * 60 && part === 3;
      return { full: b.b, part, count: b.yours ? Math.floor(since) + 1 : Math.max(1, Math.ceil(long[part] - since - 1e-6)), breaths: b.count, done };
    },
  };
}
