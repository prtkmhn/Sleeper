// Sampler: plays real instrument recordings (VSCO-2 CE, CC0) with pitch shifting,
// seamless baked loops for sustained notes, a soft two-pole tone filter and a
// second, slightly delayed read head that gives each note natural stereo width.
// The Swift port lives in ios/LullCore/Sources/LullCore/Sampler.swift.

import { RECORDINGS as INSTRUMENTS } from '../core/types';
import { MAX_HZ, MIN_ATTACK, songMidi } from './soft';
import { midiToHz } from '../core/music';

export { INSTRUMENTS };
export type InstrumentName = (typeof INSTRUMENTS)[number];

export interface Zone {
  midi: number;
  /** Measured pitch error of the recording in semitones (subtracted when playing). */
  tune: number;
  /** Mono PCM. */
  data: Float32Array;
  /** Sample rate of data. */
  rate: number;
  /** Loop region in samples, for sustained instruments. */
  loopStart?: number;
  loopEnd?: number;
}

export type SampleBank = Partial<Record<InstrumentName, Zone[]>>;

/** Nearest recorded note; ties go to the lower zone so shifts are mostly upward. */
export function pickZone(zones: Zone[], midi: number): Zone {
  let best = zones[0];
  let bestD = Math.abs(midi - best.midi);
  for (let i = 1; i < zones.length; i++) {
    const d = Math.abs(midi - zones[i].midi);
    if (d < bestD) {
      best = zones[i];
      bestD = d;
    }
  }
  return best;
}

/** Tone ceiling per instrument (Hz at brightness 0 and the extra added at brightness 1). */
const TONE: Record<InstrumentName, [number, number]> = {
  piano: [760, 950],
  strings: [950, 1250],
  flute: [1100, 1000],
  clarinet: [900, 1000],
};

export class SamplerVoice {
  active = false;
  releasing = false;
  inst: InstrumentName = 'piano';
  private zone!: Zone;
  private posL = 0;
  private posR = 0;
  private inc = 0;
  private maxRate = 1;
  private env = 0;
  private attackInc = 1;
  private releaseMul = 0.9999;
  private holdLeft = 0;
  private gain = 0;
  private gl = 0.7;
  private gr = 0.7;
  private a = 0.5;
  private l1 = 0;
  private l2 = 0;
  private r1 = 0;
  private r2 = 0;
  private delay = 0;
  age = 0;
  outL = 0;
  outR = 0;

  constructor(private sr: number) {}

  /**
   * holdSec: how long before the note releases by itself (Infinity = until stop()).
   * velocity 0..1 shapes level and tone. pan -1..1. widthMs: delay of the right read head.
   */
  start(
    inst: InstrumentName, zone: Zone, midi: number, velocity: number, attackSec: number,
    holdSec: number, releaseSec: number, pan: number, bright: number, widthMs: number, delaySec: number, toneLimit = Infinity,
  ): void {
    this.inst = inst;
    this.zone = zone;
    midi = songMidi(midi);
    this.maxRate = MAX_HZ / midiToHz(midi);
    this.inc = Math.pow(2, (midi - zone.midi - zone.tune) / 12) * (zone.rate / this.sr);
    this.posL = 0;
    this.posR = -(widthMs / 1000) * zone.rate;
    this.env = 0;
    this.attackInc = 1 / Math.ceil(Math.max(MIN_ATTACK, attackSec) * this.sr);
    this.releaseMul = Math.exp(-6.9 / Math.max(1, releaseSec * this.sr));
    this.holdLeft = Number.isFinite(holdSec) ? Math.max(Math.ceil(MIN_ATTACK * this.sr) + 1, Math.round(holdSec * this.sr)) : -1;
    this.gain = 0.25 + 0.75 * velocity * velocity;
    const ang = ((Math.max(-1, Math.min(1, pan)) + 1) * Math.PI) / 4;
    this.gl = Math.cos(ang);
    this.gr = Math.sin(ang);
    const [lo, span] = TONE[inst];
    const cutoff = Math.min(toneLimit, 2400, 0.45 * this.sr, lo + span * (0.35 * bright + 0.65 * bright * velocity) + 400 * velocity);
    this.a = 1 - Math.exp((-2 * Math.PI * cutoff) / this.sr);
    this.l1 = this.l2 = this.r1 = this.r2 = 0;
    this.delay = Math.max(0, Math.round(delaySec * this.sr));
    this.active = true;
    this.releasing = false;
    this.age = 0;
  }

  /** Begin this far into the recording: bowed strings need a second to swell, an animal answers a touch at once. */
  skip(seconds: number): void {
    const by = seconds * this.zone.rate;
    if (by >= (this.zone.loopEnd ?? this.zone.data.length) / 2) return;
    this.posL += by;
    this.posR += by;
  }

  stop(): void {
    this.releasing = true;
  }

  private read(p: number): number {
    if (p < 0) return 0;
    const d = this.zone.data;
    const i = Math.floor(p);
    const f = p - i;
    const n = d.length;
    const x0 = i > 0 ? d[i - 1] : 0;
    const x1 = i < n ? d[i] : 0;
    const x2 = i + 1 < n ? d[i + 1] : 0;
    const x3 = i + 2 < n ? d[i + 2] : 0;
    // 4-point Hermite
    const c1 = 0.5 * (x2 - x0);
    const c2 = x0 - 2.5 * x1 + 2 * x2 - 0.5 * x3;
    const c3 = 0.5 * (x3 - x0) + 1.5 * (x1 - x2);
    return ((c3 * f + c2) * f + c1) * f + x1;
  }

  private advance(p: number, rate: number): number {
    p += this.inc * rate;
    const z = this.zone;
    if (z.loopEnd !== undefined && z.loopStart !== undefined && p >= z.loopEnd) p -= z.loopEnd - z.loopStart;
    return p;
  }

  tick(rate = 1): void {
    if (!this.active) {
      this.outL = this.outR = 0;
      return;
    }
    if (this.delay > 0) {
      this.delay--;
      this.outL = this.outR = 0;
      return;
    }
    this.age++;
    if (this.holdLeft > 0 && --this.holdLeft === 0) this.releasing = true;
    if (this.releasing) {
      this.env *= this.releaseMul;
      if (this.env < 0.0003) {
        this.active = false;
        this.outL = this.outR = 0;
        return;
      }
    } else if (this.env < 1) {
      this.env = Math.min(1, this.env + this.attackInc);
    }
    const sl = this.read(this.posL);
    const sr = this.read(this.posR);
    rate = Math.min(rate, this.maxRate);
    this.posL = this.advance(this.posL, rate);
    this.posR = this.advance(this.posR, rate);
    if (this.zone.loopEnd === undefined && this.posL >= this.zone.data.length) {
      this.active = false;
      this.outL = this.outR = 0;
      return;
    }
    const a = this.a;
    this.l1 += a * (sl - this.l1);
    this.l2 += a * (this.l1 - this.l2);
    this.r1 += a * (sr - this.r1);
    this.r2 += a * (this.r1 - this.r2);
    // Feather the final 4 ms of a finite sample even when the recording
    // runs out before its musical release envelope does.
    const tail = this.zone.loopEnd === undefined
      ? Math.min(1, (this.zone.data.length - this.posL) / (0.004 * this.zone.rate)) : 1;
    const g = this.env * this.gain * tail;
    // Mostly the same signal on both sides, with a little of the delayed head for width (keeps mono playback clean).
    this.outL = this.l2 * g * this.gl * 1.41;
    this.outR = (0.6 * this.l2 + 0.4 * this.r2) * g * this.gr * 1.41;
  }
}
