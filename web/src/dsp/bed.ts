// The recorded music under a song, as the engine sees it: what is playing now, which notes fit it, how loud it stands,
// and which layers the calm-to-full slider lets in on top. The page plays the files (audio/beds.ts); their sound comes in as the worklet's input.
import type { StageBand } from './stage-band';
import { Hands } from './hands';
import { Pieces } from './pieces';
import { Rotation } from './rotation';
import { Strands } from './strands';

/** One recorded piece on the audio clock, in seconds. `notes` are pitch classes (0 = C), one list per two seconds of the file, best fit first. */
export interface BedCue {
  /** When second 0 of the file sounds. */
  zero: number;
  from: number; to: number;
  notes: number[][];
  beat: { bpm: number; first: number } | null;
  /** Where this piece falls into four parts, in Hz, deep to bright. */
  cuts?: number[];
  /** It belongs to the song of the place beside this one. */
  guest?: boolean;
  /** Recorded part by part: which of the four sound, deep to bright (dsp/hands.ts). */
  real?: boolean[];
  /** A whole song by somebody (audio/reel.ts): it is heard as it was made, and nobody adds anything to it. */
  whole?: boolean;
  /** When that song began. Its files follow each other, and all of them are one piece of music. */
  since?: number;
}
/** What the page tells the engine about the bed. `wait`: until then a first piece is still expected. No cues and no wait: no bed. */
export interface BedPlan { cues: BedCue[]; tempo: number; wait: number }

/** Pieces are levelled to -20 LUFS; this sets them at the loudness the songs have without a bed. */
const LEVEL = 1.1;
/** Nothing the animals play goes above C6. */
export const TOP = 84;
/** The most notes a minute the animals play by themselves over a bed. */
export const LIMITS: Record<string, number> = {
  sleep: 8, lullaby: 8, hibernation: 8, odyssey: 80,
  study: 80, relax: 80, rain: 80, nature: 80,
  focus: 80, deeperfocus: 80, uplift: 80, recovery: 80,
  move: 80, wake: 80, ocean: 80, skipping: 80, journey: 80,
  ice: 80, fire: 80,
};
const ramp = (x: number, a: number, b: number) => Math.max(0, Math.min(1, (x - a) / (b - a)));

export class Bed {
  /** The audio clock at the start of the block being rendered. */
  time = 0;
  /** The slider, smoothed over a short attack, and the layers it lets in. */
  tide = -1;
  fish = 0;
  bass = 0;
  beat = 0;
  left = 0;
  right = 0;
  tempo = 0;
  /** How much of what is heard is the song of the place beside, 0..1. */
  lean = 0;
  /** What fits while the first piece is still on its way. */
  home: number[] = [0];
  /** The one ocean: the hour, the weather and your body bend a recording too, and in Move your steps have their beat. The Sea and the ride do without. */
  bends = false;
  /** They do now. */
  steps = false;
  /** A song that is composed while it plays, in place of a recording (live-song.ts). */
  live?: BedCue;
  private cues: BedCue[] = [];
  private wait = 0;
  private played: number[] = [];
  /** How loud the recording itself is now against its own last ten seconds: 0 as usual, above 0 a swell, below 0 a lull. */
  swell = 0;
  private sum = 0;
  private near = 0;
  private far = 0;
  private stand = -1;
  private gain = 0;
  private pole = 1;
  private lp = [0, 0];
  private turn = 0;
  private rotation: Rotation;
  /** The four parts of the recording, for the animal that carries it. */
  readonly strands: Strands;
  /** The one ocean: the song in four pieces, one for each animal. */
  readonly pieces: Pieces;
  /** The four real parts of a song that was recorded part by part. */
  readonly hands = new Hands();
  /** The song before the animals' sliders, at the same moment: what the animals' own notes stand under. */
  wholeL = 0;
  wholeR = 0;
  private whole = [0, 0];
  private known = -1;
  /** Seconds the pieces take: the beat that is heard is this much older than the clock. */
  private get late() { return this.bends ? this.pieces.delay / this.sr : 0; }
  /** How loud the listener has set each of them. */
  faders: number[] = [1, 1, 1, 1];
  constructor(private sr: number) { this.rotation = new Rotation(sr, 3); this.strands = new Strands(sr); this.pieces = new Pieces(sr); }

  plan(p: BedPlan) { this.cues = p.cues; this.tempo = p.tempo; this.wait = p.wait; }

  /** A piece is playing or about to. When the last one has run out the band plays alone again. */
  get on(): boolean {
    if (this.live || this.time < this.wait) return true;
    for (const c of this.cues) if (this.time < c.to) return true;
    return false;
  }

  /** A recording is heard now, not only expected. */
  get recorded(): boolean {
    for (const c of this.cues) if (this.time >= c.from && this.time < c.to) return true;
    return false;
  }

  /** The pieces of the song that is heard more, and where they cross, `beside`, those of the other one. */
  private at(t: number, beside = false): BedCue[] {
    if (this.live) return beside ? [] : [this.live];
    const live = this.cues.filter(c => t >= c.from && t < c.to), of = (guest: boolean) => live.filter(c => !!c.guest === guest), front = this.lean > .5;
    return beside ? of(!front) : (front || this.lean) && of(front).length ? of(front) : this.lean ? live : of(false);
  }
  /** The song in front came in four real parts: nobody has to add anything to it. */
  get parted(): boolean { return !!this.front?.real; }
  /** A whole song is in front. */
  get untouched(): boolean { return !!this.front?.whole; }
  /** The song in front has everything it needs: the animals hold its parts and play none of their own. */
  get complete(): boolean { return this.parted || this.untouched; }
  /** Which piece is in front, by when it began. A new number is a new piece of music. */
  get piece(): number { const c = this.front; return c?.since ?? c?.from ?? -1; }
  /** The newest piece sounding now. Asked for on every control step, so it makes no garbage. */
  private get front(): BedCue | undefined {
    if (this.live) return this.live;
    let other: BedCue | undefined;
    for (let i = this.cues.length - 1; i >= 0; i--) {
      const c = this.cues[i];
      if (this.time < c.from || this.time >= c.to) continue;
      if (!!c.guest === this.lean > .5) return c;
      other ??= c;
    }
    // Nobody hears the guest before you lean to it.
    return this.lean ? other : undefined;
  }

  fit(t = this.time): number[] {
    const live = this.at(t), of = (c: BedCue) => c.notes[Math.max(0, Math.min(c.notes.length - 1, Math.floor((t - c.zero) / 2)))], lists = live.map(of);
    if (!lists.length) return this.home;
    if (lists.length === 1) {
      // Between two places the animals keep to what both songs have, as far as there is such a note.
      const other = this.lean > .2 && this.lean < .8 ? this.at(t, true)[0] : undefined, shared = other && lists[0].filter(n => of(other).includes(n));
      return shared?.length ? shared : lists[0];
    }
    // Two pieces sound together for ten seconds: play what fits both, else what fits the louder one.
    const both = lists[0].filter(n => lists[1].includes(n));
    return both.length ? both : lists[t > (live[1].from + live[0].to) / 2 ? 1 : 0];
  }
  /** Fits now, and still fits while the note rings, as far as there is such a note. */
  best(seconds = 1.2): number[] {
    let set = this.fit();
    for (let t = 1.2; t < seconds + 1.2; t += 1.2) {
      const soon = this.fit(this.time + Math.min(t, Math.max(1.2, seconds))), stays = set.filter(n => soon.includes(n));
      if (!stays.length) break;
      set = stays;
    }
    return set;
  }
  snap(midi: number): number {
    const set = this.best();
    while (midi > TOP) midi -= 12;
    for (let d = 0; d < 12; d++) {
      if (set.includes((midi - d) % 12)) return midi - d;
      if (midi + d <= TOP && set.includes((midi + d) % 12)) return midi + d;
    }
    return midi;
  }

  /** Is there room for this many more notes in the running minute? */
  room(notes: number, limit: number): boolean {
    while (this.played.length && this.played[0] <= this.time - 60) this.played.shift();
    return this.played.length + notes <= limit;
  }
  count() { this.played.push(this.time); }

  /** The recording's own beat: eighth notes since its first bar line, or undefined when it has none. */
  eighths(swing = 0): number | undefined {
    const c = this.front;
    if (!c?.beat) return undefined;
    const beats = (this.time - this.late - c.zero - c.beat.first) * c.beat.bpm / 60, whole = Math.floor(beats);
    return whole * 2 + (beats - whole >= 0.5 + swing ? 1 : 0);
  }
  /** Beats since its first bar line, with their fraction. */
  get beats(): number | undefined {
    const c = this.front;
    return c?.beat ? (this.time - this.late - c.zero - c.beat.first) * c.beat.bpm / 60 : undefined;
  }
  get bpm(): number | undefined { return this.front?.beat?.bpm; }

  /** Once every few samples: move everything slowly towards where it should be. */
  ease(dt: number, slider: number, band: StageBand) {
    this.tide = this.tide < 0 ? slider : this.tide + (slider - this.tide) * Math.min(1, dt * 32);
    // Carried by one animal, the song is only the recording.
    const players = this.strands.on || this.live || this.complete ? 0 : 1;
    this.fish = players * ramp(this.tide, 0.12, 0.5);
    this.bass = players * ramp(this.tide, 0.5, 1);
    this.strands.ease(dt, this.tide, this.front?.cuts, this.faders);
    if (this.piece !== this.known) { this.known = this.piece; this.pieces.fresh(); }
    this.steps = this.bends && band.cadence !== undefined;
    this.beat = this.steps ? .75 : this.bass;
    if (this.hands.on) this.hands.ease(dt);
    // Only the recording is measured, before the slider and the hand change it.
    this.near += (this.sum / (dt * this.sr) - this.near) * Math.min(1, dt / .7);
    this.far += (this.near - this.far) * Math.min(1, dt / 10);
    this.sum = 0;
    this.swell = this.far > .003 ? Math.max(-1, Math.min(1, this.near / this.far - 1)) : 0;
    const goal = band.standing();
    this.stand = this.stand < 0 ? goal : this.stand + (goal - this.stand) * Math.min(1, dt * 4);
    this.gain = LEVEL * this.stand * band.pulsing;
    // A little darker when calm, open when full. A whole song is open already in the middle.
    this.pole = 1 - Math.exp(-2 * Math.PI * Math.min(this.sr * 0.45, (this.untouched ? 6000 : 1800) * Math.exp(2.2 * (0.6 * this.tide + 0.4 * (band.fill + (this.bends ? 1.6 * band.lean.light : 0))))) / this.sr);
    this.turn += ((band.stage.spatial ? 1 : 0) - this.turn) * Math.min(1, dt);
    if (this.turn > 0.001) this.rotation.aim(this.time, dt * this.sr);
  }
  private now = 0;
  /** `parts`: the four parts side by side, two channels each, and where in them we are. */
  tick(l: number, r: number, parts?: readonly Float32Array[], i = 0) {
    this.now += (this.gain - this.now) * 250 / this.sr;
    this.sum += Math.abs(l) + Math.abs(r);
    this.strands.tick(l, r);
    l = this.strands.left; r = this.strands.right;
    if (this.bends) {
      this.pieces.tick(l, r);
      l = this.pieces.left; r = this.pieces.right;
      this.wholeL = this.whole[0] += this.pole * (this.pieces.dryL * this.now - this.whole[0]);
      this.wholeR = this.whole[1] += this.pole * (this.pieces.dryR * this.now - this.whole[1]);
    }
    this.hands.on = !!parts;
    if (parts) {
      const h = this.hands; h.tick(parts, i);
      l += h.left; r += h.right;
      this.sum += Math.abs(h.dryL) + Math.abs(h.dryR);
      this.wholeL += h.dryL * this.now; this.wholeR += h.dryR * this.now;
    }
    l = this.lp[0] += this.pole * (l * this.now - this.lp[0]);
    r = this.lp[1] += this.pole * (r * this.now - this.lp[1]);
    if (this.turn > 0.001) {
      // 8D: the middle of the recording circles the head, its width stays.
      const side = (l - r) * 0.25;
      this.rotation.tick((l + r) * 0.5);
      l += (this.rotation.left + side - l) * this.turn;
      r += (this.rotation.right - side - r) * this.turn;
    }
    this.left = l;
    this.right = r;
    if (!this.bends) { this.wholeL = l; this.wholeR = r; }
  }
  rest() { this.hands.on = false; this.hands.rest(); this.left = this.right = this.wholeL = this.wholeR = 0; }
}
