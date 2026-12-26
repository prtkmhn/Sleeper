// Snoring, heard and covered. Three small things that know nothing of a microphone or a page:
// `Bands` boils sound down to two numbers twenty times a second, `Ear` hears snoring in them, `Cover` says how much soft noise lies over it.
// No sound is ever kept: a twentieth of a second becomes two levels, and the sound itself is gone.

/** Seconds between two looks. */
export const LOOK = .05;

/** A filter with two poles, low or high: enough to tell a snore from a hiss. */
class Pole2 {
  private a = 0; private b = 0; private readonly k: number;
  constructor(hz: number, sr: number, private readonly high = false) { this.k = 1 - Math.exp(-2 * Math.PI * hz / sr); }
  tick(x: number): number {
    this.a += this.k * (x - this.a); const y = this.high ? x - this.a : this.a;
    this.b += this.k * (y - this.b); return this.high ? y - this.b : this.b;
  }
}
/** How strong the sound is down where snoring lies (70 to 600 Hz), and up where words and hiss are (over 1500 Hz). */
export class Bands {
  private readonly from: Pole2; private readonly to: Pole2; private readonly up: Pole2; private readonly many: number; private low = 0; private high = 0; private n = 0;
  constructor(sr: number, private readonly told: (low: number, high: number) => void) { this.from = new Pole2(70, sr, true); this.to = new Pole2(600, sr); this.up = new Pole2(1500, sr, true); this.many = Math.round(sr * LOOK); }
  push(sound: ArrayLike<number>): void {
    for (let i = 0; i < sound.length; i++) {
      const x = sound[i], l = this.to.tick(this.from.tick(x)), h = this.up.tick(x);
      this.low += l * l; this.high += h * h;
      if (++this.n < this.many) continue;
      this.told(Math.sqrt(this.low / this.n), Math.sqrt(this.high / this.n)); this.low = this.high = this.n = 0;
    }
  }
}

const db = (v: number) => 20 * Math.log10(v + 1e-7);
/** Breaths in a row that sound alike before it is called snoring, and how long it then stays quiet about it. */
export const BREATHS = 4, QUIET = 30;
interface Breath { at: number; loud: number }

/** Hears snoring: low rough breaths, each up to three seconds long and quick to come, one like the other, every two to eight seconds.
 *  Words stumble, music swells or beats, waves come slowly: none of them does all of that. */
export class Ear {
  private t = 0; private floor = NaN; private env = -120; private told = -1e9;
  private on = 0; private loud = -120; private low = 0; private all = 0; private dips = 0; private hole = 0;
  /** The shape of the sound that is going on, look by look. */
  private readonly shape = new Float32Array(84); private n = 0;
  private breaths: Breath[] = [];
  // The last sixteen seconds of what the microphone hears and of what we play ourselves: does one follow the other?
  private readonly mic = new Float32Array(320).fill(NaN); private readonly own = new Float32Array(320).fill(NaN); private i = 0;

  /** One look at the room. `own`: how loud our own music is now. True when it is snoring. */
  push(low: number, high: number, own = 0): boolean {
    const now = this.t += LOOK, l = db(low);
    this.env += (l - this.env) * .45;
    this.mic[this.i] = low; this.own[this.i] = own; this.i = (this.i + 1) % 320;
    if (Number.isNaN(this.floor)) this.env = this.floor = l;
    // The quiet between two breaths: it falls fast and comes up slowly.
    this.floor += this.env < this.floor ? (this.env - this.floor) * .3 : Math.min(.04, this.env - this.floor);
    const over = this.env - this.floor;
    if (!this.on) {
      if (over > 9 && this.env > -72) { this.on = now; this.loud = this.hole = this.env; this.low = this.all = this.dips = this.n = 0; }
      return false;
    }
    this.shape[this.n++] = this.env;
    // A hole inside the sound that fills again is the end of a syllable.
    if (this.env >= this.loud) { if (this.hole < this.loud - 5) this.dips++; this.loud = this.hole = this.env; }
    else if (this.env < this.hole) this.hole = this.env; else if (this.env > this.hole + 5) { this.dips++; this.hole = this.env; }
    this.low += low * low; this.all += low * low + high * high;
    if (over > 4.5 && now - this.on < 4) return false;
    const at = this.on, long = now - at, fast = this.shape.findIndex((v) => v > this.loud - 5) * LOOK; this.on = 0;
    // A knock or a creak says nothing.
    if (long < .3) return false;
    if (long > 3 || fast > .6 || this.dips > 1 || this.low < this.all * .78) { this.breaths = []; return false; }
    this.breaths = [...this.breaths, { at, loud: this.loud }].slice(-BREATHS);
    if (this.breaths.length < BREATHS || !this.even() || this.ours() > .6 || now - this.told < QUIET) return false;
    this.told = now; return true;
  }
  private even(): boolean {
    const b = this.breaths, gaps = b.slice(1).map((q, i) => q.at - b[i].at), mid = [...gaps].sort((x, y) => x - y)[gaps.length >> 1], loud = b.map((q) => q.loud);
    return gaps.every((g) => g > 2 && g < 8.5 && Math.abs(g / mid - 1) < .35) && Math.max(...loud) - Math.min(...loud) < 10;
  }
  /** -1..1: how much the room goes up and down with our own music. Near 1 it is only our own speaker. */
  private ours(): number {
    let n = 0, a = 0, b = 0, aa = 0, bb = 0, ab = 0;
    for (let i = 0; i < 320; i++) { const x = this.mic[i], y = this.own[i]; if (Number.isNaN(x)) continue; n++; a += x; b += y; aa += x * x; bb += y * y; ab += x * y; }
    const va = aa / n - (a / n) ** 2, vb = bb / n - (b / n) ** 2;
    return va > 1e-14 && vb > 1e-8 ? (ab / n - a * b / n / n) / Math.sqrt(va * vb) : 0;
  }
}

/** Seconds: the noise comes up, stays for ten minutes after the last snore, and lets go. */
export const RISE = 45, STAY = 600, FALL = 150;
/** The soft noise over a snoring neighbour. It never jumps, and while it is up more snoring only keeps it there. */
export class Cover {
  private k = 0; private last = NaN; private until = -1e9;
  /** How often it came up. */
  times = 0;
  heard(now: number): void { if (now > this.until) this.times++; this.until = now + STAY; }
  /** 0 nothing .. 1 all of it. `now` in seconds. */
  at(now: number): number {
    // A page that was asleep for a while goes on where it was, it does not catch up at once.
    const dt = Math.min(2, Math.max(0, now - (Number.isNaN(this.last) ? now : this.last))); this.last = now;
    this.k = Math.min(1, Math.max(0, this.k + (now < this.until ? dt / RISE : -dt / FALL)));
    return this.k * this.k * (3 - 2 * this.k);
  }
  get active(): boolean { return this.k > 0 || this.last < this.until; }
  /** The music has stopped: nothing is left to cover. */
  drop(): void { this.k = 0; this.until = -1e9; }
}
