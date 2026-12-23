import type { PartShape } from '../core/voices';
import { ToneCore, type VoiceSpec } from './animal-voice';
import { MAX_MIDI } from './soft';

const limit = (n: number) => Number.isFinite(n) ? Math.max(-1, Math.min(1, n)) : 0;
/** The hand needs room to go high and low, also with an animal that sings in a small range. */
const REACH = 24;

/** An animal's own voice under the hand. Low on the screen is low, high is high, always on a note that fits
 * the music now. It glides from note to note; struck voices sound again on every new one. */
export class FishVoice {
  held = false;
  placed = false;
  target = 0;
  pan = 0;
  left = 0;
  right = 0;
  balanceL = 1;
  balanceR = 1;
  private toPan = 0;
  private strength = 1;
  private y = 0;
  private since = 0;
  private notes: number[] = [];
  private chord = '';
  private readonly low: number;
  private readonly high: number;
  private readonly core: ToneCore;
  private readonly glide: number;

  constructor(private sr: number, private voice: VoiceSpec, low: number, high: number, chord: readonly number[]) {
    this.core = new ToneCore(sr);
    this.high = Math.min(MAX_MIDI, Math.max(high, low + REACH));
    this.low = Math.min(low, this.high - REACH);
    this.glide = 1 - Math.exp(-28 / sr);
    this.fit(chord);
  }
  get midi() { return this.core.active ? this.core.midi : this.target; }

  /** The notes that fit now. The voice moves on to the nearest one when the music changes under the hand. */
  fit(chord: readonly number[]) {
    const key = chord.join();
    if (key === this.chord || !chord.length) return;
    this.chord = key;
    this.notes = [];
    for (let m = this.low; m <= this.high; m++) if (chord.includes(m % 12)) this.notes.push(m);
    this.point();
  }
  private point() {
    const goal = this.low + (this.y + 1) * .5 * (this.high - this.low), before = this.target;
    this.target = this.notes.reduce((a, b) => Math.abs(b - goal) < Math.abs(a - goal) ? b : a);
    if (this.target === before || !this.held) return;
    this.core.aim(this.target);
    if (this.voice.decay && this.since > .11 * this.sr) this.strike();
  }
  private strike() { this.since = 0; this.core.strike(); }

  move(x: number, y: number, strength: number) {
    this.toPan = limit(x) * .88;
    this.y = limit(y);
    this.strength = .8 + .2 * Math.max(0, limit(strength));
    this.point();
    if (this.held) return;
    this.held = true;
    this.since = 0;
    if (this.core.active) { this.core.resume(); this.core.aim(this.target); this.core.strike(); }
    else this.core.start(this.voice, this.target, Infinity, this.voice.bend, .05);
  }
  restore(shape?: PartShape) {
    if (this.held) return;
    this.placed = shape?.pan !== undefined && Number.isFinite(shape.pitch);
    this.toPan = this.placed ? limit(shape!.pan!) * .88 : 0;
    if (this.placed) { this.y = limit(shape!.pitch!); this.point(); }
  }
  release(shape?: PartShape) {
    this.held = false;
    this.core.stop();
    this.restore(shape);
  }
  /** Where the hand left it, 0 low to 1 high. */
  get height() { return (this.y + 1) * .5; }
  /** Written phrases keep their contour around the place the hand chose. */
  around(midi: number) {
    const centre = this.notes.indexOf(this.target), offset = Math.max(-2, Math.min(2, Math.round((midi - 57) / 6)));
    return this.notes[Math.max(0, Math.min(this.notes.length - 1, centre + offset))];
  }

  tick() {
    if (Math.abs(this.pan - this.toPan) > .00001) {
      this.pan += (this.toPan - this.pan) * this.glide;
      this.balanceL = Math.sqrt(1 - this.pan);
      this.balanceR = Math.sqrt(1 + this.pan);
    }
    if (!this.core.active) {
      // A struck voice that has rung out sounds again while the finger stays.
      if (!this.held) { this.left = this.right = 0; return; }
      this.since = 0;
      this.core.start(this.voice, this.target, Infinity, 0, .05);
    }
    if (this.held && this.voice.decay && ++this.since > .62 * this.sr) this.strike();
    const sample = this.core.tick() * this.strength * this.voice.level;
    this.left = sample * this.balanceL;
    this.right = sample * this.balanceR;
  }
}
