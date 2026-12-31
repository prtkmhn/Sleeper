// The song itself in four pieces, one for each animal: deep, warm, melody and bright. It works on whatever comes in, a
// recording or a song composed live, and nobody has to prepare it. The pieces are complementary: they are cut with gains
// that always add up to one, so with every slider where it rests the sum is the song again, only a moment later.
// They are registers of the finished music. A recording does not hold its instruments apart, and nothing here claims so.

/** The share of what is heard that lies below each cut. The bright piece is the smallest, and still a real part of the song. */
const SHARES = [.34, .62, .85];
const START = [240, 480, 950];
/** Octaves: the least a piece spans, and how wide it hands over to the next. */
const SPAN = .45, BLEND = .1;
/** Octaves: how far a cut looks for a gap between two notes, and how wide that gap should be to each side. */
const REACH = .4, EDGE = .1;
const LOW = 90, HIGH = 5200;
/** dB a piece rises at the top of its slider, and how much of the extra power the whole song gives back. */
const UP = 9, GIVE = .6;

/** How loud a slider of 0..2 makes its piece: off, as written at 1, well in front at 2. */
export const pieceGain = (v: number) => v <= 0 ? 0 : v <= 1 ? v ** 1.3 : 10 ** (UP * (Math.min(2, v) - 1) / 20);

/** In place, radix 2. The inverse is the same with the two parts changed over. */
class Fft {
  private cos: Float64Array; private sin: Float64Array; private flip: Uint32Array;
  constructor(readonly n: number) {
    this.cos = Float64Array.from({ length: n / 2 }, (_, i) => Math.cos(2 * Math.PI * i / n));
    this.sin = Float64Array.from({ length: n / 2 }, (_, i) => -Math.sin(2 * Math.PI * i / n));
    this.flip = new Uint32Array(n);
    for (let i = 0; i < n; i++) this.flip[i] = (this.flip[i >> 1] >> 1) | (i & 1 ? n >> 1 : 0);
  }
  run(re: Float64Array, im: Float64Array) {
    const { n, cos, sin, flip } = this;
    for (let i = 0; i < n; i++) { const j = flip[i]; if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
    for (let size = 2; size <= n; size *= 2) {
      const half = size / 2, step = n / size;
      for (let from = 0; from < n; from += size) for (let k = 0; k < half; k++) {
        const c = cos[k * step], s = sin[k * step], a = from + k, b = a + half;
        const x = re[b] * c - im[b] * s, y = re[b] * s + im[b] * c;
        re[b] = re[a] - x; im[b] = im[a] - y; re[a] += x; im[a] += y;
      }
    }
  }
}

export class Pieces {
  /** 0..2 for each piece, deep to bright: what the listener asks for. */
  readonly faders = [1, 1, 1, 1];
  /** Where the song is cut now, in Hz. */
  readonly cuts = [...START];
  /** The share of the song's heard power in each piece. */
  readonly share = [.34, .28, .23, .15];
  /** Samples from what comes in to what goes out. */
  readonly delay: number;
  left = 0; right = 0;
  /** The song as it came in, at the same moment. */
  dryL = 0; dryR = 0;
  private readonly fft: Fft;
  private readonly hop: number;
  private readonly window: Float64Array;
  private readonly inL: Float64Array; private readonly inR: Float64Array;
  private readonly outL: Float64Array; private readonly outR: Float64Array;
  private readonly re: Float64Array; private readonly im: Float64Array;
  /** Power by frequency over the last while, as an ear weighs it. */
  private readonly heard: Float64Array;
  private readonly below: Float64Array;
  private readonly weight: Float64Array;
  private readonly octave: Float64Array;
  private readonly gain = [1, 1, 1, 1];
  /** The power of each piece just now: one that rests asks nobody for room. */
  private readonly now = [0, 0, 0, 0];
  private readonly quick = [0, 0, 0, 0];
  private make = 1;
  /** How far each frequency is over each of the cuts, 0..1; drawn again when a cut has moved. */
  private readonly past: Float64Array[];
  private readonly drawn = [0, 0, 0];
  private at = 0; private due: number; private age = 0; private turn = 0;

  constructor(private sr: number) {
    let n = 256; while (n < sr * .07) n *= 2;
    this.fft = new Fft(n); this.delay = n; this.hop = this.due = n / 4;
    // Its square, laid over itself four times, is even.
    this.window = Float64Array.from({ length: n }, (_, i) => Math.sin(Math.PI * i / n) / Math.SQRT2);
    [this.inL, this.inR, this.outL, this.outR, this.re, this.im] = Array.from({ length: 6 }, () => new Float64Array(n));
    this.heard = new Float64Array(n / 2 + 1); this.below = new Float64Array(n / 2 + 1);
    this.past = this.drawn.map(() => new Float64Array(n / 2 + 1));
    const hz = (i: number) => i * sr / n;
    this.octave = Float64Array.from({ length: n / 2 + 1 }, (_, i) => Math.log2(Math.max(hz(i), 1)));
    this.weight = Float64Array.from({ length: n / 2 + 1 }, (_, i) => { const low = (hz(i) / 38) ** 2; return (low / (1 + low)) ** 2 * (1 + 1.5 / (1 + (1700 / Math.max(1, hz(i))) ** 2)); });
  }

  /** Finds where to cut: near the point that gives every animal its share, in the quietest gap between two notes there. */
  private learn(dt: number): void {
    const { heard, below, octave } = this, half = heard.length - 1;
    for (let i = 1; i <= half; i++) below[i] = below[i - 1] + (i < half ? heard[i] : 0);
    const total = below[half]; if (total < 1e-9) return;
    // Quick while a song is new, then so slowly that nobody hears a piece change hands.
    const k = Math.min(1, dt / Math.min(12, .3 + this.age * .5));
    for (let b = 0, i = 1, last = Math.log2(LOW) - SPAN; b < 3; b++) {
      while (i < half && below[i] < SHARES[b] * total) i++;
      const min = last + SPAN, max = Math.log2(HIGH) - SPAN * (2 - b), aim = Math.min(max, Math.max(min, octave[i]));
      let to = aim, least = Infinity;
      for (let o = Math.max(min, aim - REACH); o <= Math.min(max, aim + REACH); o += .04) {
        const cost = (this.power(o + EDGE) - this.power(o - EDGE)) / total * (1 + Math.abs(o - aim)) + .004 * Math.abs(o - aim);
        if (cost < least) { least = cost; to = o; }
      }
      this.cuts[b] *= 2 ** ((to - Math.log2(this.cuts[b])) * k);
      last = to;
    }
    let from = 0; for (let p = 0; p < 4; p++) { const upto = p < 3 ? this.power(Math.log2(this.cuts[p])) : total; this.share[p] = Math.max(0, upto - from) / total; from = upto; }
  }
  /** Of the song's heard power, what lies below this height. */
  private power(octave: number): number {
    const at = Math.max(0, Math.min(this.below.length - 1.001, 2 ** octave * this.fft.n / this.sr)), i = Math.floor(at);
    return this.below[i] + (this.below[i + 1] - this.below[i]) * (at - i);
  }

  private frame(): void {
    const { re, im, inL, inR, outL, outR, window, at } = this, { n } = this.fft, half = n / 2, dt = this.hop / this.sr;
    // Both sides in one go: left in the real part, right in the other. Real, even gains keep them apart.
    for (let i = 0, j = at; i < n; i++) { re[i] = inL[j] * window[i]; im[i] = inR[j] * window[i]; if (++j === n) j = 0; }
    this.fft.run(re, im);
    this.age += dt;
    const keep = Math.exp(-dt / Math.min(20, 1 + this.age));
    for (let i = 1; i < half; i++) this.heard[i] = this.heard[i] * keep + (1 - keep) * (re[i] ** 2 + im[i] ** 2 + re[n - i] ** 2 + im[n - i] ** 2) * this.weight[i];
    if (this.turn++ % 4 === 0) this.learn(dt * 4);
    const g = this.gain, k = 1 - Math.exp(-dt / .075);
    const now = [0, 0, 0, 0]; let after = 0, all = 0;
    for (let i = 1, b = 0; i < half; i++) {
      while (b < 3 && i * this.sr / n >= this.cuts[b]) b++;
      now[b] += (re[i] ** 2 + im[i] ** 2 + re[n - i] ** 2 + im[n - i] ** 2) * this.weight[i];
    }
    for (let b = 0; b < 4; b++) this.quick[b] = now[b];
    for (let b = 0; b < 4; b++) all += this.now[b] += (now[b] - this.now[b]) * Math.min(1, dt / 1.2);
    for (let b = 0; b < 4; b++) { const to = pieceGain(this.faders[b]); g[b] += (to - g[b]) * k; if (Math.abs(to - g[b]) < 1e-5) g[b] = to; after += all > 1e-9 ? g[b] ** 2 * this.now[b] / all : 0; }
    // A piece that comes forward asks the others to make room. One that is turned down leaves its room empty: that is what was asked.
    const make = after > 1 ? after ** (-GIVE / 2) : 1;
    this.make += (make - this.make) * k; if (Math.abs(make - this.make) < 1e-5) this.make = make;
    if (g.some((x) => x !== 1) || this.make !== 1) {
      // One cut a time: the work stays small in any one moment.
      const [x, y, z] = this.past, c = this.drawn.findIndex((was, k) => Math.abs(this.cuts[k] / (was || 1) - 1) > .002);
      if (c >= 0) this.draw(c);
      for (const k of [0, 1, 2]) if (!this.drawn[k]) this.draw(k);
      for (let i = 0; i <= half; i++) {
        const by = this.make * (g[0] + (g[1] - g[0]) * x[i] + (g[2] - g[1]) * y[i] + (g[3] - g[2]) * z[i]);
        re[i] *= by; im[i] *= by;
        if (i && i < half) { re[n - i] *= by; im[n - i] *= by; }
      }
    }
    this.fft.run(im, re);
    for (let i = 0, j = at; i < n; i++) { outL[j] += re[i] * window[i] / n; outR[j] += im[i] * window[i] / n; if (++j === n) j = 0; }
  }

  private draw(cut: number): void {
    const at = Math.log2(this.cuts[cut]), to = this.past[cut];
    for (let i = 0; i < to.length; i++) to[i] = over(this.octave[i] - at);
    this.drawn[cut] = this.cuts[cut];
  }

  tick(l: number, r: number): void {
    const { at } = this;
    this.dryL = this.inL[at]; this.dryR = this.inR[at];
    this.left = this.outL[at]; this.right = this.outR[at];
    this.outL[at] = this.outR[at] = 0;
    this.inL[at] = l; this.inR[at] = r;
    this.at = at + 1 === this.fft.n ? 0 : at + 1;
    if (--this.due <= 0) { this.due = this.hop; this.frame(); }
  }
  /** How strongly each piece is heard just now, 0..1, for the animal that holds it. A small piece counts as much as a large one. */
  readonly level = [0, 0, 0, 0];
  measure(dt: number): void {
    const { n } = this.fft, k = Math.min(1, dt / .12);
    for (let b = 0; b < 4; b++) this.level[b] += (Math.min(1, Math.sqrt(this.quick[b] * 4 / n / n) * this.gain[b] * 3 / Math.sqrt(Math.max(.04, this.share[b]))) - this.level[b]) * k;
  }
  /** Another song: learn its pieces quickly. */
  fresh(): void { this.age = Math.min(this.age, 1); }
}
/** From 0 to 1 around a cut. */
const over = (o: number) => .5 + .5 * Math.tanh(o / BLEND);
