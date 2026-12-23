import type { PartShape } from '../core/voices';
import type { StageInstrument } from '../core/stage';
import { MAX_MIDI } from './soft';

const limit = (n: number) => Number.isFinite(n) ? Math.max(-1, Math.min(1, n)) : 0;

/** A sustained, phase-continuous answer to the hand. Each seat has one, including
 * drums whose normal samples cannot follow a melody. No notes queue on moves. */
export class FishVoice {
  held = false;
  placed = false;
  midi = 0;
  target = 0;
  pan = 0;
  left = 0;
  right = 0;
  balanceL = 1;
  balanceR = 1;
  private toPan = 0;
  private phase = 0;
  private envelope = 0;
  private strength = 1;
  private readonly notes: number[] = [];
  private readonly colour: number;
  private readonly glide: number;

  constructor(private sr: number, root: number, scale: readonly number[], private bass: boolean, inst: StageInstrument) {
    // Two full octaves in the stage's own scale, with no folding at the top.
    const low = bass ? 39 : 47;
    for (let m = low; m <= MAX_MIDI; m++)
      if (scale.includes((m - root + 120) % 12)) this.notes.push(m);
    this.colour = inst === 'strings' ? .28 : inst === 'piano' ? .21 : inst === 'flute' ? .11 : .16;
    this.glide = 1 - Math.exp(-28 / sr);
  }

  private aim(x: number, y: number) {
    this.toPan = limit(x) * .88;
    this.target = this.notes[Math.round((limit(y) + 1) * .5 * (this.notes.length - 1))];
    if (!this.envelope) this.midi = this.target;
  }
  move(x: number, y: number, strength: number) {
    this.held = true;
    this.strength = .8 + .2 * Math.max(0, limit(strength));
    this.aim(x, y);
  }
  restore(shape?: PartShape) {
    if (this.held) return;
    this.placed = shape?.pan !== undefined && Number.isFinite(shape.pitch);
    if (this.placed) this.aim(shape!.pan!, shape!.pitch!);
    else this.toPan = 0;
  }
  release(shape?: PartShape) {
    this.held = false;
    this.restore(shape);
  }
  /** Subsequent phrases keep their contour around the chosen scale degree. */
  voice(midi: number) {
    const centre = this.notes.indexOf(this.target);
    const offset = Math.max(-2, Math.min(2, Math.round((midi - 57) / 6)));
    return this.notes[Math.max(0, Math.min(this.notes.length - 1, centre + offset))];
  }

  tick() {
    if (Math.abs(this.pan - this.toPan) > .00001) {
      this.pan += (this.toPan - this.pan) * this.glide;
      this.balanceL = Math.sqrt(1 - this.pan);
      this.balanceR = Math.sqrt(1 + this.pan);
    }
    if (!this.held && !this.envelope) return;
    this.envelope = this.held ? Math.min(1, this.envelope + 1 / (.072 * this.sr))
      : this.envelope * (1 - 4.5 / this.sr);
    if (!this.held && this.envelope < .0001) {
      this.left = this.right = this.envelope = 0;
      return;
    }
    this.midi += (this.target - this.midi) * this.glide;
    this.phase += (2 * Math.PI * 440 / this.sr) * 2 ** ((this.midi - 69) / 12);
    if (this.phase > 2 * Math.PI) this.phase -= 2 * Math.PI;
    // Only low partials. Their ratios grow smoothly with pitch, even mid-glide.
    const bright = Math.max(0, (this.midi - 39) / 37);
    const tone = Math.sin(this.phase) + this.colour * bright * Math.sin(2 * this.phase)
      + .07 * bright * bright * Math.sin(3 * this.phase);
    // The long bass line is already prominent before the hand takes over.
    // Keep its guide level across the climb so the lift survives at the top.
    const sample = tone * this.envelope * this.strength * (this.bass ? .10 : .09 - .032 * bright);
    this.left = sample * this.balanceL;
    this.right = sample * this.balanceR;
  }
}
