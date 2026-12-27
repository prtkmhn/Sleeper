// What you can do with the animals, besides touching them: lead one with your finger, bring two of them together, teach one a rhythm, let one go.
// Here is what it looks like, at once and under the finger; what it sounds like is told to whoever plays the music (dsp/friends.ts, figure).
// All of it ends by itself: nobody has to undo anything.
import type { V3 } from '../math';
import { clamp } from '../ride/sky';
import { LASTS, type Animal, type Life } from './life';

/** What is to be heard. `slot`: the part it plays. */
export interface Tune { slot: number; taps?: readonly number[]; with?: number; seconds?: number; up?: number | null }
/** So long two of them play, and so long nobody of a family comes after you have let one go. */
export const TOGETHER = 16, ALONE = 40;
/** Seconds of a last look, before it swims off. */
const LOOK = 1.1;

export class Play {
  /** The one a finger leads, and where on the glass. */
  led: Animal | undefined; x = 0; y = 0; private told = 9;
  private lessons: { a: Animal; at: number[]; t: number }[] = []; private going: { a: Animal; t: number }[] = [];
  constructor(private life: Life, private tell: (t: Tune) => void) {}
  /** Somebody with a part, who is here to stay. */
  private of(who: number): Animal | undefined { const a = this.life.of(who); return a && !a.leaving && !this.going.some((g) => g.a === a) && a.kind.way !== 'stand' ? a : undefined; }

  /** The finger is at x, y (-1..1); null: it lets go, and the animal swims on from where it is. */
  tow(who: number, x: number | null, y = 0): void {
    const a = this.of(who);
    if (x === null || !a) { if (this.led && (!a || a === this.led)) { this.led.hand = null; if (!this.led.guest) this.tell({ slot: this.led.band, up: null }); this.led = undefined; } return; }
    if (this.led !== a) { if (this.led) this.led.hand = null; this.led = a; this.told = 9; a.mate = -1; a.glow = 1; if (a.hit >= 0) a.hit = LASTS[a.kind.answer]; }
    this.x = clamp(x, -1.1, 1.1); this.y = clamp(y, -1, 1); if (!a.guest && Math.abs(this.y - this.told) > .03) this.tell({ slot: a.band, up: (this.told = this.y) * 1.15 });
  }
  /** They find each other, swim round each other and take turns. False: they cannot. */
  pair(one: number, other: number): boolean {
    const a = this.of(one), b = this.of(other); if (!a || !b || a === b) return false;
    this.tow(a.id, null); for (const q of [a, b]) { if (q.mate >= 0) { const was = this.life.of(q.mate); if (was) was.mate = -1; } if (q.hit >= 0) q.hit = LASTS[q.kind.answer]; q.glow = 1; q.light = 0; }
    this.life.circle(a, b, TOGETHER); if (!a.guest && !b.guest) this.tell({ slot: a.band, with: b.band, seconds: TOGETHER }); return true;
  }
  /** It comes close, and shows with its whole body what it has learned while it plays it back. */
  teach(who: number, taps: readonly number[]): void {
    const a = this.of(who); if (!a || taps.length < 2) return;
    this.lessons = this.lessons.filter((l) => l.a !== a); this.lessons.push({ a, at: taps.slice(0, 12).map((t) => t - taps[0]), t: 0 }); this.life.call(a); if (!a.guest) this.tell({ slot: a.band, taps });
  }
  /** One last look, and it is off. */
  free(who: number): void { const a = this.of(who); if (!a) return; this.tow(who, null); a.mate = -1; a.hit = -9; a.glow = 1; a.looks = LOOK; this.going.push({ a, t: LOOK }); }

  /** `point`: where the finger is in the water, at the depth the animal swims at, seen from you. */
  step(dt: number, point: (a: Animal, x: number, y: number) => V3): void {
    if (this.led) { if (this.led.leaving || !this.life.all.includes(this.led)) { this.led.hand = null; this.led = undefined; } else this.led.hand = point(this.led, this.x, this.y); }
    for (const l of this.lessons) { const was = l.t; l.t += dt; for (const t of l.at) if (t >= was && t < l.t) { l.a.glow = 1; l.a.light = 0; l.a.effort = 1.6; l.a.nudge = 1; } }
    if (this.lessons.length) this.lessons = this.lessons.filter((l) => l.t < l.at[l.at.length - 1] + .1);
    for (const g of this.going) if ((g.t -= dt) <= 0) this.life.letGo(g.a, ALONE); if (this.going.length) this.going = this.going.filter((g) => g.t > 0);
  }
}
