// The composer: each world of the sea has its own voice on top of the soundscape's harmony. A short motif is
// stated, answered, varied and developed; sections change every few minutes (a new motif, the old one returning,
// a quiet stretch); long rests keep it slow. What you draw on the water is heard back and taken up as the motif.
// The world also has a bed: an ostinato, swells, rolled chords, a shimmer, a heartbeat pulse or a drone.
// Mirrored in Swift (ios/LullCore/Sources/LullCore/Composer.swift). It draws from its own random stream, so the
// soundscapes sound exactly as before when no world is set.
import { Rng } from '../core/rng';
import type { InstrumentName } from './sampler';

export type Contour = 'step' | 'leap' | 'wave' | 'stars' | 'low';
export type BedKind = 'ostinato' | 'swell' | 'roll' | 'shimmer' | 'pulse' | 'drone';

export interface WorldMusic {
  lead: InstrumentName;
  answer: InstrumentName;
  bed: InstrumentName;
  /** Octaves above the soundscape's root for the lead line. */
  register: number;
  /** Beats per minute relative to the soundscape's tempo: 0.5 is half time. */
  pace: number;
  /** Beats of rest after each phrase, before the texture shortens or stretches it. */
  space: number;
  /** Rhythm cells in beats; motifs are cut from them. */
  cells: number[][];
  contour: Contour;
  bedKind: BedKind;
  /** Beats between bed events. */
  bedEvery: number;
  /** How long the lead's notes ring, seconds. */
  sustain: number;
}

/** One note for the engine to play. `deg` counts scale steps from the lead's root, or chord tones for the bed. */
export interface WorldNote {
  at: number;           // seconds from now
  /** Set on a melody you drew when it comes back: which of your notes this is (0 = the first). */
  echo?: number;
  echoPoint?: EchoPoint;
  deg: number;
  chord: boolean;       // deg indexes the current chord (0..3) plus 4 per octave
  octave: number;       // octaves above the soundscape's root
  inst: InstrumentName;
  vel: number;
  pan: number;
  hold: number;
  fit: boolean;         // lean onto the chord
}

/** Normalized screen coordinates of a pluck, carried only until its echo plays. */
export type EchoPoint = readonly [number, number];
interface DrawnNote { deg: number; point?: EchoPoint }
interface Motif { deg: number[]; dur: number[] }

/** Keep the first cell recognizable across different keys and tempos.
 * Later phrases answer this same motif in the world's usual register. */
export function openingMotif(w: WorldMusic): Motif {
  const contours: Record<Contour, number[]> = {
    wave: [0, 2, 4, 1, 0], leap: [0, 4, 2, 6, 4], stars: [4, 9, 6, 2, 7],
    low: [2, 1, -1, 0], step: [2, 1, 0, -1],
  };
  const shape = contours[w.contour];
  const dur = w.cells[0];
  return { deg: dur.map((_, i) => shape[i % shape.length]), dur };
}

export class Composer {
  private rng: Rng;
  private w: WorldMusic | null = null;
  private motifA: Motif = { deg: [0], dur: [1] };
  private motifB: Motif = { deg: [0], dur: [1] };
  private section = 0;        // 0 A, 1 B, 2 A again, 3 quiet
  private sectionLeft = 0;    // seconds
  private phrase = 0;         // phrases into the section
  private nextPhrase = 0;     // seconds until the next phrase
  private nextBed = 0;
  private bedStep = 0;
  private heard: DrawnNote[] = [];
  private heardAgo = 99;
  /** 0 sparse .. 1 full: two fingers turning on the water. */
  texture = 0.5;
  readonly out: WorldNote[] = [];

  constructor(seed: number) {
    this.rng = new Rng((seed ^ 0x5bd1e995) >>> 0);
  }

  get active(): boolean { return this.w !== null; }

  setWorld(w: WorldMusic | null): void {
    const was = this.w;
    this.w = w;
    if (!w) return;
    this.motifA = openingMotif(w);
    this.motifB = this.newMotif();
    this.section = 0;
    this.phrase = 0;
    this.sectionLeft = this.rng.range(120, 200);
    // a new world starts after a breath, so the change is heard as an arrival
    this.nextPhrase = was ? this.rng.range(2.5, 4.5) : this.rng.range(1.5, 3);
    this.nextBed = this.rng.range(0.5, 1.5);
    this.bedStep = 0;
  }

  /** A note drawn on the water, in scale steps from the lead's root. */
  hear(deg: number, point?: EchoPoint): void {
    if (this.heardAgo > 6) this.heard = [];
    this.heard.push({ deg, point });
    if (this.heard.length > 8) this.heard.shift();
    this.heardAgo = 0;
  }

  /** Advances by dt seconds; new notes appear in `out`. */
  step(dt: number, tempo: number): void {
    this.out.length = 0;
    const w = this.w;
    if (!w) return;
    const beat = 60 / Math.max(30, tempo * w.pace);
    this.heardAgo += dt;
    this.sectionLeft -= dt;
    if (this.sectionLeft <= 0) {
      this.section = (this.section + 1) % 4;
      this.phrase = 0;
      this.sectionLeft = this.section === 3 ? this.rng.range(40, 70) : this.rng.range(120, 200);
      if (this.section === 1) this.motifB = this.newMotif();
      if (this.section === 2) this.motifA = this.vary(this.motifA);
    }
    this.nextBed -= dt;
    if (this.nextBed <= 0) {
      this.bed(w, beat);
      this.nextBed += w.bedEvery * beat * (this.section === 3 ? 1.5 : 1);
    }
    this.nextPhrase -= dt;
    // what you drew comes back, once you've paused, and becomes the motif
    if (this.heard.length >= 3 && this.heardAgo > 3.5) {
      const m: Motif = { deg: this.heard.map(n => n.deg), dur: this.heard.map((_, i) => this.cellDur(w, i)) };
      const len = this.play(m, w.lead, 0, beat, 0.62, w, 0, this.heard);
      this.heard = [];
      if (this.section === 1) this.motifB = m; else this.motifA = m;
      this.nextPhrase = len + beat * 2;
      return;
    }
    if (this.nextPhrase > 0) return;
    const t = this.texture;
    if (this.section === 3) {
      // the quiet stretch: a single note now and then
      if (this.rng.chance(0.35 + 0.4 * t)) this.play({ deg: [this.rng.int(5)], dur: [4] }, w.answer, 0, beat, 0.4, w);
      this.nextPhrase = beat * (8 + this.rng.range(0, 6)) * (1.4 - 0.6 * t);
      return;
    }
    const base = this.section === 1 ? this.motifB : this.motifA;
    const inst = this.section === 1 ? w.answer : w.lead;
    const other = this.section === 1 ? w.lead : w.answer;
    let m: Motif;
    let who = inst;
    let lift = 0;
    switch (this.phrase % 4) {
      case 0: m = base; break;
      case 1: m = this.answerOf(base); who = other; break;
      case 2: m = this.develop(base); break;
      default: m = this.answerOf(this.develop(base)); who = other; lift = this.rng.chance(0.5) ? 1 : 0; break;
    }
    const len = this.play(m, who, lift, beat, 0.55 + 0.15 * t, w);
    // a fuller texture adds a second voice a third above, entering a little late
    if (t > 0.72 && this.rng.chance(t - 0.4)) this.play({ deg: m.deg.map((d) => d + 2), dur: m.dur }, other, lift, beat, 0.32, w, beat * 0.5);
    this.phrase++;
    const rest = w.space * (1.5 - t) + (this.phrase % 4 === 0 ? 4 : 0);
    this.nextPhrase = len + beat * Math.max(1, rest) * this.rng.range(0.85, 1.25);
  }

  /** Queues a motif; returns how long it lasts in seconds. */
  private play(m: Motif, inst: InstrumentName, lift: number, beat: number, vel: number, w: WorldMusic, delay = 0, echo?: DrawnNote[]): number {
    let at = delay;
    const pan = this.rng.range(-0.45, 0.45);
    const grace = this.texture > 0.6;
    for (let i = 0; i < m.deg.length; i++) {
      const d = m.dur[i % m.dur.length] * beat;
      if (grace && d > beat * 1.5 && this.rng.chance(0.35)) {
        this.out.push({ at: Math.max(0, at - beat * 0.12), deg: m.deg[i] + 1, chord: false, octave: w.register + lift, inst, vel: vel * 0.45, pan, hold: 0.25, fit: false });
      }
      const accent = i === 0 ? 1 : 0.86 + 0.1 * Math.sin(i * 2.1);
      this.out.push({ at, deg: m.deg[i], chord: false, octave: w.register + lift, inst, vel: vel * accent, pan: pan + (i % 2 ? 0.08 : -0.08), hold: Math.min(w.sustain, d * 1.6), fit: i === m.deg.length - 1 || d >= beat * 2, ...(echo ? { echo: i, echoPoint: echo[i].point } : {}) });
      at += d;
    }
    return at - delay;
  }

  private bed(w: WorldMusic, beat: number): void {
    const s = this.bedStep++;
    const r = this.rng;
    const soft = 0.75 + 0.5 * this.texture;
    switch (w.bedKind) {
      case 'ostinato': {
        // root, fifth, octave, fifth: a soft marimba figure that keeps the reef moving
        const pat = [0, 2, 4, 2, 1, 2, 4, 3];
        for (let k = 0; k < 4; k++) this.out.push({ at: k * beat * 0.5, deg: pat[(s * 4 + k) % 8], chord: true, octave: 0, inst: w.bed, vel: (k === 0 ? 0.34 : 0.24) * soft, pan: -0.3 + k * 0.2, hold: 0.6, fit: false });
        break;
      }
      case 'swell':
        // the chord rises and falls like a breath of wind over the water
        for (let k = 0; k < 3; k++) this.out.push({ at: k * 0.08, deg: k, chord: true, octave: 0, inst: w.bed, vel: 0.22 * soft, pan: -0.4 + k * 0.4, hold: beat * w.bedEvery * 0.8, fit: false });
        break;
      case 'roll':
        // a rolled chord up the harp
        for (let k = 0; k < 6; k++) this.out.push({ at: k * 0.11, deg: k, chord: true, octave: 0, inst: w.bed, vel: (0.3 - k * 0.025) * soft, pan: -0.5 + k * 0.2, hold: 2.5, fit: false });
        break;
      case 'shimmer': {
        // a few high glints, like light caught in ice
        const n = 3 + r.int(3);
        for (let k = 0; k < n; k++) this.out.push({ at: k * r.range(0.12, 0.3), deg: 8 + r.int(5), chord: false, octave: w.register, inst: w.bed, vel: r.range(0.12, 0.22) * soft, pan: r.range(-0.8, 0.8), hold: 1.2, fit: true });
        break;
      }
      case 'pulse':
        // a slow heartbeat from the vents: two low notes, the second softer
        this.out.push({ at: 0, deg: 0, chord: true, octave: -1, inst: w.bed, vel: 0.36 * soft, pan: 0, hold: 0.8, fit: false });
        this.out.push({ at: beat * 0.42, deg: 0, chord: true, octave: -1, inst: w.bed, vel: 0.2 * soft, pan: 0, hold: 0.6, fit: false });
        break;
      case 'drone':
        // the abyss hums: root and fifth held a long time
        this.out.push({ at: 0, deg: 0, chord: true, octave: -1, inst: w.bed, vel: 0.26 * soft, pan: -0.25, hold: beat * w.bedEvery, fit: false });
        this.out.push({ at: 0.3, deg: 2, chord: true, octave: -1, inst: w.bed, vel: 0.2 * soft, pan: 0.25, hold: beat * w.bedEvery, fit: false });
        break;
    }
  }

  private cellDur(w: WorldMusic, i: number): number {
    const c = w.cells[0];
    return c[i % c.length];
  }

  private newMotif(): Motif {
    const w = this.w!;
    const r = this.rng;
    const cell = w.cells[r.int(w.cells.length)];
    const n = Math.max(2, Math.min(7, cell.length));
    const deg: number[] = [];
    let d = w.contour === 'stars' ? 4 + r.int(4) : w.contour === 'low' ? r.int(2) : r.int(5);
    for (let i = 0; i < n; i++) {
      deg.push(d);
      switch (w.contour) {
        case 'step': d += r.chance(0.8) ? (r.chance(0.5) ? 1 : -1) : (r.chance(0.5) ? 2 : -2); break;
        case 'leap': d += r.pick([2, -1, 3, -2, 4, -3]); break;
        case 'wave': d += i < n / 2 ? 1 + r.int(2) : -1 - r.int(2); break;
        case 'stars': d = 3 + r.int(8); break;
        case 'low': d += r.pick([1, -1, 0, 2, -1]); d = Math.max(-2, Math.min(4, d)); break;
      }
    }
    return { deg, dur: cell.slice(0, n) };
  }

  /** The answer: the shape turned upside down, coming home to rest on the root or the fifth. */
  private answerOf(m: Motif): Motif {
    const first = m.deg[0];
    const deg = m.deg.map((d) => first - (d - first));
    deg[deg.length - 1] = this.rng.chance(0.6) ? 0 : 4;
    return { deg, dur: m.dur.slice().reverse() };
  }

  /** Development: moved up or down, stretched out, or its opening repeated a step higher. */
  private develop(m: Motif): Motif {
    const r = this.rng;
    const k = r.int(3);
    if (k === 0) { const sh = r.pick([1, -1, 2]); return { deg: m.deg.map((d) => d + sh), dur: m.dur }; }
    if (k === 1) return { deg: m.deg, dur: m.dur.map((d) => d * 1.5) };
    const head = m.deg.slice(0, Math.min(3, m.deg.length));
    return { deg: [...head, ...head.map((d) => d + 2)], dur: [...m.dur.slice(0, head.length), ...m.dur.slice(0, head.length)] };
  }

  private vary(m: Motif): Motif {
    const deg = m.deg.slice();
    const i = this.rng.int(deg.length);
    deg[i] += this.rng.chance(0.5) ? 1 : -1;
    return { deg, dur: m.dur };
  }
}
