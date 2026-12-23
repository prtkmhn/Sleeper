// What an animal sounds like. One small tone engine and one recipe per voice, so every animal can be told apart
// with your eyes closed. Notes, taps and the hand all use the same recipe. Recorded instruments take over where one is loaded.
import { midiToHz } from '../core/music';
import type { InstrumentId } from '../core/types';
import { MAX_HZ, MIN_ATTACK } from './soft';

export interface Tone {
  /** Strength of each harmonic. Empty: only air. */
  partials: readonly number[];
  /** Air around the pitch, 0..1. */
  breath: number;
  /** Semitones away from the note at its start, and the seconds it takes to come home. */
  bend: number; slide: number;
  vibrato: readonly [hz: number, cents: number];
  /** Slow swelling and sinking, 0..1 deep. */
  tremolo: readonly [hz: number, depth: number];
  attack: number;
  /** How much stronger the first note of an answer is, for voices that open slowly. */
  first: number;
  /** Seconds for a struck sound to die away; 0 = it holds. `floor` keeps a hum under the stroke. */
  decay: number; floor: number;
  release: number;
  /** The light on it: a low-pass that moves from one frequency to another. */
  open: readonly [from: number, to: number, seconds: number];
  /** Two strings a little apart, in cents. */
  detune: number;
  /** A group of strokes in one note: how many, the first gap in seconds, how much longer each next gap gets. */
  group: readonly [count: number, gap: number, stretch: number];
}
const plain: Tone = {
  partials: [1], breath: 0, bend: 0, slide: .05, vibrato: [5, 0], tremolo: [1, 0], attack: .08, first: 1, decay: 0, floor: 0,
  release: .3, open: [1200, 1200, .1], detune: 0, group: [1, 0, 1],
};
export interface VoiceSpec extends Tone {
  /** Brings every voice to the same loudness: the tone, and the recording that replaces it. */
  level: number; recorded: number;
  sample?: InstrumentId;
  /** Seconds at the start of the recording to leave out, so the note is there when the finger is. */
  skip?: number;
}
const v = (tone: Partial<VoiceSpec>): VoiceSpec => ({ ...plain, level: .1, recorded: .3, ...tone });

export const VOICES = {
  /** Long notes that slide up into place, waver, and sink. */
  whale: v({ level: 0.112, partials: [1, .62, .4, .22, .12, .06], bend: -3, slide: .3, vibrato: [4.1, 22], attack: .1, release: .8, open: [380, 1050, .9], breath: .05, detune: 5 }),
  /** Soft low knocks in small groups over a hum. */
  knock: v({ level: 0.15, partials: [1, .2, .42, .1, .2], bend: 4, slide: .02, attack: .06, decay: .09, floor: .1, release: .5, open: [900, 650, .4], breath: .22, group: [4, .24, 1.08] }),
  whistle: v({ level: 0.075, partials: [1, .05], bend: -4, slide: .16, vibrato: [5.6, 30], attack: .07, release: .22, open: [1500, 1500, .1], breath: .1 }),
  flute: v({ first: 1.35, level: 0.083, recorded: 0.76, partials: [1, .28, .07], breath: .2, vibrato: [4.8, 12], attack: .08, release: .25, open: [1500, 1700, .2], sample: 'flute', skip: .1 }),
  /** Closed mouth: almost only the ground note, with a small nose. */
  hum: v({ level: 0.116, partials: [1, .5, .08, .14], bend: -1.2, slide: .09, vibrato: [5.2, 16], attack: .1, release: .3, open: [330, 560, .25], breath: .02 }),
  /** Two stones on a shell. */
  tap: v({ level: 0.24, partials: [1, 0, .3], bend: 2, slide: .012, attack: .06, decay: .05, release: .1, open: [1700, 900, .1], breath: .5 }),
  clarinet: v({ level: 0.086, recorded: 0.5, partials: [1, .03, .6, .04, .34, .03, .16], attack: .09, release: .2, open: [900, 1500, .3], breath: .03, vibrato: [4.4, 5], sample: 'clarinet', skip: .12 }),
  /** One stroke for one wing beat: it swells and lets go. */
  bow: v({ first: 1.5, level: 0.112, recorded: 0.65, partials: [1, .55, .42, .3, .2, .16, .1], attack: .1, release: .55, open: [420, 1500, .8], vibrato: [5, 14], detune: 7, breath: .03, sample: 'strings', skip: .65 }),
  ripple: v({ level: 0.132, recorded: 0.92, partials: [1, .42, .2, .12, .05], attack: .06, decay: .5, release: .3, open: [1700, 700, .4], sample: 'piano' }),
  /** Soft sand: no pitch, only air. */
  brush: v({ level: 0.6, partials: [], breath: 1, attack: .06, decay: .16, release: .12, open: [2400, 1300, .15] }),
  /** Round and short: a drop that jumps up into its note. */
  bubble: v({ level: 0.2, partials: [1, .1], bend: -9, slide: .035, attack: .06, decay: .085, release: .09, open: [1500, 1500, .1] }),
  /** Two quick drops that fall. */
  chirp: v({ level: .18, partials: [1, .25, .1], bend: 7, slide: .03, attack: .06, decay: .05, release: .1, open: [1900, 1300, .1], group: [2, .15, 1] }),
  /** The tone grows as the light grows. */
  glow: v({ first: 1.5, level: 0.12, partials: [1, 0, .3, 0, .22, 0, .1], attack: .1, release: .9, open: [240, 1700, 1.3], tremolo: [.8, .3], detune: 11 }),
  /** A slow heartbeat, more felt than heard. */
  pulse: v({ level: 0.21, partials: [1, .7, .42, .24, .12], bend: 5, slide: .035, attack: .06, decay: .22, release: .25, open: [700, 260, .2] }),
  /** A long stalk, stroked. */
  reed: v({ level: 0.15, partials: [1, .35, .1, .3], attack: .09, decay: .7, release: .4, open: [1000, 420, .5], tremolo: [3.1, .35], breath: .08 }),
  stone: v({ level: 0.24, partials: [1, .18], bend: 2, slide: .02, attack: .06, decay: .13, release: .15, open: [700, 400, .1], breath: .35 }),
  /** Many small fingers in the water. */
  sway: v({ level: 0.1, partials: [1, .3, .3, .12], attack: .1, release: .7, open: [300, 900, .6], breath: .3, tremolo: [2.2, .3] }),
} satisfies Record<string, VoiceSpec>;
export type VoiceName = keyof typeof VOICES;

const SIZE = 2048, CONTROL = 32;
const waves = new Map<readonly number[], Float32Array>();
function waveOf(partials: readonly number[]) {
  let w = waves.get(partials);
  if (!w) {
    w = new Float32Array(SIZE);
    let power = 0;
    partials.forEach((a, k) => { power += a * a; for (let i = 0; i < SIZE; i++) w![i] += a * Math.sin(2 * Math.PI * (k + 1) * i / SIZE); });
    if (power) for (let i = 0; i < SIZE; i++) w[i] /= Math.sqrt(power);
    waves.set(partials, w);
  }
  return w;
}
for (const voice of Object.values(VOICES)) waveOf(voice.partials);

/** One sounding tone. It can be aimed at a new note while it sounds, without a click. */
export class ToneCore {
  active = false;
  midi = 0;
  private tone: Tone = plain;
  private wave = waveOf(plain.partials);
  private aimed = 0;
  private glide = 1;
  private bend = 0;
  private a = 0;
  private b = 0;
  private inc = 0;
  private step = 0;
  private body = 0;
  private rise = 0;
  private rising = false;
  private fall = 1;
  private strokes = 0;
  private gap = 0;
  private next = 0;
  private hold = 0;
  private tail = 1;
  private released = false;
  private age = 0;
  private swell = 1;
  private pole = 0;
  private lp = 0;
  private lp2 = 0;
  private band = 0;
  private low = 0;
  private centre = 0;
  private seed = 1;
  private apart = 1;

  constructor(private sr: number) {}

  /** `seconds` may be Infinity: until stop(). `glide`: seconds to slide to a note given with aim(). */
  start(tone: Tone, midi: number, seconds: number, bend = tone.bend, glide = .05, soft = 0) {
    this.active = true;
    this.tone = tone;
    this.wave = waveOf(tone.partials);
    this.midi = this.aimed = midi;
    this.bend = bend;
    this.glide = 1 - Math.exp(-CONTROL / (glide * this.sr));
    this.a = this.b = this.body = this.lp = this.lp2 = this.band = this.low = this.age = this.step = 0;
    this.apart = 2 ** (tone.detune / 1200);
    this.rise = 1 / (Math.max(MIN_ATTACK, tone.attack, soft) * this.sr);
    this.fall = tone.decay ? Math.exp(-1 / (tone.decay * this.sr)) : 1;
    this.hold = seconds * this.sr;
    this.tail = 1;
    this.released = false;
    this.strike();
    this.control(1);
    this.inc += this.step * CONTROL;
    this.step = 0;
  }
  aim(midi: number) { this.aimed = midi; }
  /** Sound the stroke again, from wherever it is. */
  strike() {
    this.rising = true;
    this.strokes = this.tone.group[0] - 1;
    this.gap = this.tone.group[1] * this.sr;
    this.next = this.age + this.gap;
  }
  stop() { this.released = true; }
  /** The hand has come back before the note was gone. */
  resume() { this.released = false; }

  private control(rate: number) {
    const t = this.tone, s = this.age / this.sr;
    this.midi += (this.aimed - this.midi) * this.glide;
    this.bend *= Math.exp(-CONTROL / (Math.max(.005, t.slide) * this.sr));
    const wave = t.vibrato[1] ? t.vibrato[1] / 100 * Math.min(1, s * 1.6) * Math.sin(2 * Math.PI * t.vibrato[0] * s) : 0;
    const hz = Math.min(MAX_HZ, midiToHz(this.midi + this.bend + wave) * rate);
    this.step = (hz * SIZE / this.sr - this.inc) / CONTROL;
    this.centre = Math.min(.9, 2 * Math.sin(Math.PI * Math.min(this.sr / 7, t.partials.length ? hz * 1.5 : hz * 2.6) / this.sr));
    const open = t.open[1] + (t.open[0] - t.open[1]) * Math.exp(-3 * s / t.open[2]);
    this.pole = 1 - Math.exp(-2 * Math.PI * Math.min(open, this.sr * .4) / this.sr);
    if (t.tremolo[1]) this.swell = 1 - t.tremolo[1] * (.5 + .5 * Math.cos(2 * Math.PI * t.tremolo[0] * s + Math.PI));
    else this.swell = 1;
    if (this.strokes > 0 && this.age >= this.next) {
      this.strokes--;
      this.gap *= t.group[2];
      this.next += this.gap;
      this.rising = true;
    }
  }

  tick(rate = 1): number {
    if (!this.active) return 0;
    if (this.age++ % CONTROL === 0) this.control(rate);
    this.inc += this.step;
    this.a += this.inc;
    this.b += this.inc * this.apart;
    if (this.rising) {
      this.body += this.rise;
      if (this.body >= 1) { this.body = 1; this.rising = false; }
    } else if (this.fall < 1) this.body = this.tone.floor + (this.body - this.tone.floor) * this.fall;
    // A note is never cut before its attack is over.
    if (this.age > this.hold && !this.rising) this.released = true;
    if (this.released) {
      this.tail *= 1 - 5 / (this.tone.release * this.sr);
      if (this.tail < .0002) { this.active = false; return 0; }
    } else if (this.tail < 1) this.tail = Math.min(1, this.tail + this.rise);
    if (this.fall < 1 && !this.rising && this.body < .0002) { this.active = false; return 0; }
    const w = this.wave;
    if (this.a >= SIZE) this.a -= SIZE;
    if (this.b >= SIZE) this.b -= SIZE;
    let x = 0;
    if (this.tone.partials.length) {
      const i = this.a | 0, j = this.b | 0;
      const p = w[i] + (w[(i + 1) & (SIZE - 1)] - w[i]) * (this.a - i);
      x = this.tone.detune ? .5 * (p + w[j] + (w[(j + 1) & (SIZE - 1)] - w[j]) * (this.b - j)) : p;
    }
    if (this.tone.breath) {
      this.seed = (Math.imul(1664525, this.seed) + 1013904223) | 0;
      this.low += this.centre * this.band;
      this.band += this.centre * (this.seed / 2147483648 - this.low - .5 * this.band);
      x += this.tone.breath * this.band;
    }
    this.lp += this.pole * (x - this.lp);
    this.lp2 += this.pole * (this.lp - this.lp2);
    return this.lp2 * this.body * this.tail * this.swell;
  }
}
