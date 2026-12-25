// The recording itself in four strands from deep to bright, so that touching the animal that carries the song lifts a part
// of the real music instead of adding notes to it. Untouched, at the middle of the slider, it is exactly the recording.
import type { ConductCmd } from '../core/stage';
import type { Part } from '../core/types';

export type StrandAsk = Extract<ConductCmd, { kind: 'strand' }>;
/** Which strand a player of the band stands for, for the pages that still speak of players. */
export const STRAND_OF: Partial<Record<Part, number>> = { pulse: 0, bass: 0, pad: 1, bells: 2, arp: 3 };
const PLAIN = [260, 520, 1000];
/** dB: a touched strand rises, the rest steps back; alone, the rest steps back much further. Deep to bright: the bright
 * strands are the quiet ones in every recording, so they rise further, and the deep ones make less room for them. */
const UP = [7, 8, 9, 9], BACK = [3, 2.2, 1.2, .8], ALONE = 14, OFF = -36;
/** Above this a lifted strand gets no louder: highs stay as soft as they were recorded. */
const SOFT = 3000;
/** A bell as wide as its stretch, never a whistle. */
const wide = (q: number) => Math.max(.5, Math.min(1.3, q));
/** Calm to full: each strand's share, in dB at the two ends of the slider. */
const LEAN = [1.5, .5, 1.5, 3.5];

/** A tone control that does nothing at all at 0 dB: a bell, or everything below or above a point (Simper's filter). */
class Tone {
  private a1 = 1; private a2 = 0; private a3 = 0;
  private m0 = 1; private m1 = 0; private m2 = 0;
  private l1 = 0; private l2 = 0; private r1 = 0; private r2 = 0;
  left = 0;
  right = 0;
  /** What goes through its own stretch of the sound, before the gain. */
  heard = 0;
  constructor(private kind: 'low' | 'bell' | 'high') {}
  set(hz: number, q: number, gain: number, sr: number) {
    const a = 10 ** (gain / 40), root = Math.sqrt(a), w = Math.tan(Math.PI * Math.min(hz, sr * .42) / sr);
    const g = this.kind === 'low' ? w / root : this.kind === 'high' ? w * root : w, k = this.kind === 'bell' ? 1 / (q * a) : 1 / q;
    this.a1 = 1 / (1 + g * (g + k)); this.a2 = g * this.a1; this.a3 = g * this.a2;
    if (this.kind === 'bell') { this.m0 = 1; this.m1 = k * (a * a - 1); this.m2 = 0; }
    else if (this.kind === 'low') { this.m0 = 1; this.m1 = k * (a - 1); this.m2 = a * a - 1; }
    else { this.m0 = a * a; this.m1 = k * (1 - a) * a; this.m2 = 1 - a * a; }
  }
  tick(l: number, r: number) {
    let v3 = l - this.l2, v1 = this.a1 * this.l1 + this.a2 * v3, v2 = this.l2 + this.a2 * this.l1 + this.a3 * v3;
    this.l1 = 2 * v1 - this.l1; this.l2 = 2 * v2 - this.l2;
    this.left = this.m0 * l + this.m1 * v1 + this.m2 * v2;
    this.heard += Math.abs(this.kind === 'low' ? v2 : v1);
    v3 = r - this.r2; v1 = this.a1 * this.r1 + this.a2 * v3; v2 = this.r2 + this.a2 * this.r1 + this.a3 * v3;
    this.r1 = 2 * v1 - this.r1; this.r2 = 2 * v2 - this.r2;
    this.right = this.m0 * r + this.m1 * v1 + this.m2 * v2;
  }
}

interface Lift { band: number; from: number; to: number; amount: number; pan: number; alone: boolean }

export class Strands {
  /** Whether an animal carries the song. Off, nothing here runs and nothing changes. */
  on = false;
  /** How strongly each strand sounds in the recording now, 0..1, against its own last ten seconds. */
  readonly level = [0, 0, 0, 0];
  left = 0;
  right = 0;
  /** How strongly a touch lifts the music: the Animals fader. 0: not at all. */
  touch = 1;
  private now = 0;
  private lifts: Lift[] = [];
  private held?: Lift;
  /** In dB: the four strands, and the air above them. */
  private gain = [0, 0, 0, 0, 0];
  private goal = [0, 0, 0, 0, 0];
  private pan = 0;
  private cuts = [...PLAIN];
  private tones = [new Tone('low'), new Tone('bell'), new Tone('bell'), new Tone('bell'), new Tone('high')];
  private near = [0, 0, 0, 0];
  private far = [0, 0, 0, 0];
  private busy = false;
  constructor(private sr: number) {}

  carry(on: boolean) {
    if (on === this.on) return;
    this.on = on;
    this.lifts = []; this.held = undefined;
  }

  ask(cmd: StrandAsk) {
    if (cmd.hold) {
      this.held = cmd.amount > 0 ? { band: cmd.band, from: this.now, to: Infinity, amount: cmd.amount, pan: cmd.x ?? 0, alone: !!cmd.alone } : undefined;
      return;
    }
    const from = this.now + (cmd.after ?? 0);
    this.lifts.push({ band: cmd.band, from, to: from + (cmd.for ?? 1.1), amount: cmd.amount, pan: cmd.x ?? 0, alone: false });
    if (this.lifts.length > 24) this.lifts.shift();
  }

  /** Every few samples. `tide`: calm to full. `faders`: how loud the listener has set each strand, 1 as recorded. */
  ease(dt: number, tide: number, cuts: readonly number[] | undefined, faders: readonly number[]) {
    this.now += dt;
    const to = cuts?.length === 3 ? cuts : PLAIN, slow = Math.min(1, dt * .8);
    for (let i = 0; i < 3; i++) this.cuts[i] += (to[i] - this.cuts[i]) * slow;
    this.lifts = this.lifts.filter(l => l.to > this.now);
    const up = [0, 0, 0, 0];
    let most = 0, alone = 0, pan = 0, lead = 0;
    for (const l of this.held ? [...this.lifts, this.held] : this.lifts) {
      const amount = l.amount * Math.min(1.5, this.touch);
      if (l.from > this.now || amount <= 0) continue;
      up[l.band] = Math.max(up[l.band], amount);
      if (amount > most) { most = amount; pan = l.pan; lead = l.band; }
      if (l.alone) alone = 1;
    }
    const lean = (tide - .5) * 2, others = -(alone ? ALONE : BACK[lead] * Math.min(1, most));
    const fader = (b: number) => Math.max(OFF, faders[b] > .001 ? 20 * Math.log10(faders[b]) : OFF);
    for (let b = 0; b < 4; b++) this.goal[b] = this.on ? (up[b] ? UP[b] * up[b] + (alone ? 4 : 0) : others) + (lean < 0 ? LEAN[b] * 1.6 : LEAN[b]) * lean + fader(b) : 0;
    this.goal[4] = this.on ? (up[3] ? 0 : others * .7) + LEAN[3] * lean + fader(3) : 0;
    this.pan += ((most ? Math.max(-1, Math.min(1, pan)) * .035 : 0) - this.pan) * Math.min(1, dt * 6);
    this.busy = this.on;
    for (let b = 0; b < 5; b++) {
      // Up as the finger lands, down like a breath going out.
      this.gain[b] += (this.goal[b] - this.gain[b]) * Math.min(1, dt * (this.goal[b] > this.gain[b] ? 13 : up[b % 4] || alone ? 6 : 1.7));
      if (Math.abs(this.gain[b]) > .02) this.busy = true;
    }
    if (!this.busy) return;
    const [a, b, c] = this.cuts, mid = Math.sqrt(a * b), high = Math.sqrt(b * c), top = Math.sqrt(c * SOFT);
    this.tones[0].set(a, .7, this.gain[0], this.sr);
    this.tones[1].set(mid, wide(mid / (b - a)), this.gain[1], this.sr);
    this.tones[2].set(high, wide(high / (c - b)), this.gain[2], this.sr);
    this.tones[3].set(top, wide(top / (SOFT - c)), this.gain[3], this.sr);
    this.tones[4].set(SOFT * 1.3, .7, this.gain[4], this.sr);
    for (let k = 0; k < 4; k++) {
      const t = this.tones[k];
      this.near[k] += (t.heard / (dt * this.sr) - this.near[k]) * Math.min(1, dt / .16);
      this.far[k] += (this.near[k] - this.far[k]) * Math.min(1, dt / 10);
      this.level[k] = this.far[k] > .0002 ? Math.min(1, this.near[k] / this.far[k] * .45) : 0;
      t.heard = 0;
    }
  }

  tick(l: number, r: number) {
    if (this.busy) {
      // Only while something is lifted does the sound lean to the side of the finger.
      for (const t of this.tones) { t.tick(l, r); l = t.left; r = t.right; }
      l *= 1 - 6 * this.pan; r *= 1 + 6 * this.pan;
    }
    this.left = l;
    this.right = r;
  }
}
