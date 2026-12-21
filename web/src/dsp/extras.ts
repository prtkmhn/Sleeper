// Extras: nature sounds (birds, stream, thunder, crickets), steady tones
// (tinnitus masking, binaural beats, Solfeggio) and the spatial orbit that moves
// the music around your head. Its own random stream, so the core engine's
// music stays exactly as it was. The Swift port is Extras.swift, same order of operations.

import { Rng } from '../core/rng';
import type { OrbitSpec, ToneSpec } from '../core/types';
import { ColoredNoise, DelayLine, Svf, TWO_PI } from './primitives';

export interface NatureLevels { birds: number; stream: number; thunder: number; crickets: number }

interface Chirp { active: boolean; t: number; dur: number; f0: number; f1: number; phase: number; vib: number; gain: number; pl: number; pr: number }

const ON = 0.0005;

export class Extras {
  private sr: number;
  private rng: Rng;
  // birds
  private chirps: Chirp[] = [];
  private birdTimer: number;
  private phraseLeft = 0;
  private phraseBase = 3000;
  private phrasePan = 0;
  private phraseKind = 0;
  private nextChirp = 0;
  // stream
  private streamNoise: ColoredNoise;
  private bedNoise: ColoredNoise;
  private streamBp: Svf[] = [];
  private bedHp: Svf;
  private streamC = [0.5, 0.5, 0.5];
  private streamT = [0.5, 0.5, 0.5];
  private streamCount = 0;
  // thunder
  private thunderNoise: ColoredNoise;
  private crackNoise: ColoredNoise;
  private thunderLp: Svf;
  private crackBp: Svf;
  private thunderTimer: number;
  private thunderEnv = 0;
  private thunderAtt = 0;
  private thunderDecay = 0.9999;
  private crackEnv = 0;
  private crackDecay: number;
  private thunderPan = 0;
  // crickets
  private crPhase = [0, 0, 0];
  private crPos = [0, 0, 0];
  private crFreq = [4300, 4700, 5100];
  private crPeriod = [0.9, 1.15, 1.37];
  private crPan = [-0.6, 0.1, 0.7];
  private leafNoise: ColoredNoise;
  private leafBp: Svf;
  private leafLevel = 0.5;
  private leafTarget = 0.5;
  // tones
  private tone: ToneSpec | null = null;
  private lastTone: ToneSpec | null = null;
  private toneLevel = 0;
  private tonePhL = [0, 0, 0, 0];
  private tonePhR = [0, 0, 0, 0];
  private amPhase = 0;
  // orbit
  private orbit: OrbitSpec | null = null;
  private orbitDepth = 0;
  private theta = 0;
  private dly: DelayLine;
  private backL = 0;
  private backR = 0;

  constructor(sr: number, seed: number) {
    this.sr = sr;
    this.rng = new Rng((seed * 977 + 13) >>> 0);
    for (let i = 0; i < 8; i++) this.chirps.push({ active: false, t: 0, dur: 0, f0: 0, f1: 0, phase: 0, vib: 0, gain: 0, pl: 0, pr: 0 });
    this.birdTimer = Math.round(sr * 1.5);
    this.streamNoise = new ColoredNoise(sr, seed * 11 + 1);
    this.streamNoise.setColor('white');
    this.bedNoise = new ColoredNoise(sr, seed * 11 + 2);
    this.bedNoise.setColor('pink');
    for (let i = 0; i < 3; i++) this.streamBp.push(new Svf(sr));
    this.bedHp = new Svf(sr);
    this.bedHp.set(300, 0.7);
    this.thunderNoise = new ColoredNoise(sr, seed * 11 + 3);
    this.thunderNoise.setColor('brown');
    this.crackNoise = new ColoredNoise(sr, seed * 11 + 4);
    this.crackNoise.setColor('white');
    this.thunderLp = new Svf(sr);
    this.thunderLp.set(200, 0.8);
    this.crackBp = new Svf(sr);
    this.crackBp.set(1500, 1);
    this.thunderTimer = Math.round(sr * 6);
    this.crackDecay = Math.exp(-1 / (sr * 0.25));
    this.leafNoise = new ColoredNoise(sr, seed * 11 + 5);
    this.leafNoise.setColor('pink');
    this.leafBp = new Svf(sr);
    this.leafBp.set(3000, 0.8);
    for (let i = 0; i < 3; i++) {
      this.crFreq[i] += this.rng.range(-150, 150);
      this.crPos[i] = this.rng.range(0, this.crPeriod[i]);
    }
    this.dly = new DelayLine(128);
  }

  rate = { birds: 1, stream: 1, thunder: 1, crickets: 1, tone: 1 };
  busy = { ...this.rate };
  hits = { birds: 0, thunder: 0, crickets: 0 };

  accent(part: string): void {
    if (part === 'birds') this.birdTimer = 0;
    if (part === 'thunder') this.thunderTimer = 0;
    if (part === 'crickets') this.crPos[0] = 0;
  }

  setTone(t: ToneSpec | null): void {
    this.tone = t && t.freqs.length ? t : null;
    if (this.tone) this.lastTone = this.tone;
  }

  setOrbit(o: OrbitSpec | null): void {
    this.orbit = o;
  }

  get hasTone(): boolean {
    return this.tone !== null || this.toneLevel > ON;
  }

  get hasOrbit(): boolean {
    return this.orbit !== null || this.orbitDepth > ON;
  }

  /** Adds nature sounds for one sample to out[0], out[1]. */
  nature(lv: NatureLevels, out: Float64Array): void {
    const sr = this.sr;
    let L = 0;
    let R = 0;

    // Birds: short phrases of chirps from one place, then quiet.
    if (lv.birds > ON) {
      if ((this.birdTimer -= this.busy.birds) <= 0) {
        this.phraseLeft = 3 + this.rng.int(5);
        this.phraseBase = this.rng.range(2600, 5200);
        this.phrasePan = this.rng.range(-0.9, 0.9);
        this.phraseKind = this.rng.int(3);
        this.nextChirp = 0;
        this.birdTimer = Math.round((sr * this.rng.range(1.5, 6)) / (0.3 + lv.birds));
      }
      if (this.phraseLeft > 0 && --this.nextChirp <= 0) {
        let c = this.chirps[0];
        for (const x of this.chirps) if (!x.active) { c = x; break; }
        this.hits.birds++;
        c.active = true;
        c.t = 0;
        c.dur = this.rng.range(0.04, 0.14);
        c.f0 = this.phraseBase * this.rng.range(0.9, 1.15);
        c.f1 = this.phraseKind === 0 ? c.f0 * 0.6 : this.phraseKind === 1 ? c.f0 * 1.3 : c.f0 * this.rng.range(0.95, 1.05);
        c.gain = this.rng.range(0.05, 0.12);
        const pan = this.phrasePan + this.rng.range(-0.1, 0.1);
        const a = (Math.min(1, Math.max(-1, pan)) + 1) * 0.25 * Math.PI;
        c.pl = Math.cos(a);
        c.pr = Math.sin(a);
        this.nextChirp = Math.round(c.dur * sr + sr * this.rng.range(0.03, 0.12));
        this.phraseLeft--;
      }
      const g = lv.birds * 0.9;
      for (const c of this.chirps) {
        if (!c.active) continue;
        const u = c.t / c.dur;
        if (u >= 1) { c.active = false; continue; }
        c.vib += (TWO_PI * 28) / sr;
        const f = (c.f0 + (c.f1 - c.f0) * u) * (1 + 0.025 * Math.sin(c.vib));
        c.phase += (TWO_PI * f * this.rate.birds) / sr;
        if (c.phase > TWO_PI) c.phase -= TWO_PI;
        const e = Math.sin(Math.PI * u);
        const s = Math.sin(c.phase) * e * e * c.gain * g;
        L += s * c.pl;
        R += s * c.pr;
        c.t += 1 / sr;
      }
    }

    // Stream: water babbling through three moving resonances over a soft bed.
    if (lv.stream > ON) {
      if (--this.streamCount <= 0) {
        this.streamCount = Math.round(sr * 0.09 / this.busy.stream);
        for (let i = 0; i < 3; i++) this.streamT[i] = this.rng.next();
      }
      const w = this.streamNoise.tick();
      let s = 0;
      const bases = [700, 1300, 2400];
      const gains = [0.5, 0.35, 0.25];
      for (let i = 0; i < 3; i++) {
        this.streamC[i] += (this.streamT[i] - this.streamC[i]) * 0.0009;
        if ((this.streamCount & 15) === 0) this.streamBp[i].set(bases[i] * this.rate.stream * (0.7 + 0.6 * this.streamC[i]), 6);
        this.streamBp[i].tick(w);
        s += this.streamBp[i].bp * gains[i];
      }
      this.bedHp.tick(this.bedNoise.tick());
      const bed = this.bedHp.hp * 0.18;
      L += (s * 0.9 + bed) * lv.stream;
      R += (s * 0.75 + bed * 0.9) * lv.stream;
    }

    // Thunder: a far rumble every so often, with a soft crack at the start.
    if (lv.thunder > ON) {
      if ((this.thunderTimer -= this.busy.thunder) <= 0) {
        this.hits.thunder++;
        this.thunderLp.set(200 * this.rate.thunder, 0.8);
        this.thunderEnv = 1;
        this.thunderAtt = 0;
        this.crackEnv = this.rng.next() < 0.5 ? 1 : 0;
        this.thunderDecay = Math.exp(-1 / (sr * this.rng.range(3, 7)));
        this.thunderPan = this.rng.range(-0.6, 0.6);
        this.thunderTimer = Math.round((sr * this.rng.range(18, 45)) / (0.4 + lv.thunder));
      }
      if (this.thunderEnv > 0.0001) {
        this.thunderAtt += (1 - this.thunderAtt) * (1 / (sr * 0.4));
        this.thunderEnv *= this.thunderDecay;
        this.thunderLp.tick(this.thunderNoise.tick());
        let s = this.thunderLp.lp * this.thunderEnv * this.thunderAtt * 1.6;
        if (this.crackEnv > 0.0001) {
          this.crackEnv *= this.crackDecay;
          this.crackBp.tick(this.crackNoise.tick());
          s += this.crackBp.bp * this.crackEnv * 0.35;
        }
        s *= lv.thunder;
        L += s * (1 - this.thunderPan * 0.5);
        R += s * (1 + this.thunderPan * 0.5);
      }
    }

    // Crickets and leaves: a summer night at the edge of a forest.
    if (lv.crickets > ON) {
      const dt = 1 / sr;
      for (let i = 0; i < 3; i++) {
        this.crPos[i] += dt * this.busy.crickets;
        if (this.crPos[i] >= this.crPeriod[i]) this.hits.crickets++;
        if (this.crPos[i] >= this.crPeriod[i]) this.crPos[i] -= this.crPeriod[i];
        this.crPhase[i] += (TWO_PI * this.crFreq[i] * this.rate.crickets) / sr;
        if (this.crPhase[i] > TWO_PI) this.crPhase[i] -= TWO_PI;
        const pos = this.crPos[i];
        const k = Math.floor(pos / 0.05);
        const inP = pos - k * 0.05;
        if (k < 3 && inP < 0.03) {
          const e = Math.sin((Math.PI * inP) / 0.03);
          const s = Math.sin(this.crPhase[i]) * e * lv.crickets * 0.035;
          L += s * (1 - this.crPan[i]) * 0.7;
          R += s * (1 + this.crPan[i]) * 0.7;
        }
      }
      this.leafLevel += (this.leafTarget - this.leafLevel) * 0.00002;
      if (this.rng.next() < 0.5 / sr) this.leafTarget = this.rng.next();
      this.leafBp.tick(this.leafNoise.tick());
      const leaf = this.leafBp.bp * (0.3 + 0.7 * this.leafLevel) * lv.crickets * 0.12;
      L += leaf;
      R += leaf * 0.9;
    }

    out[0] += L;
    out[1] += R;
  }

  /** Moves the music around the head: level and time differences between the ears, duller from behind. */
  spatial(L: number, R: number, out: Float64Array): void {
    const target = this.orbit ? this.orbit.depth : 0;
    this.orbitDepth += (target - this.orbitDepth) * 0.00003;
    const m = (L + R) * 0.5;
    this.dly.write(m);
    if (this.orbit) {
      this.theta += (TWO_PI * this.orbit.rate) / this.sr;
      if (this.theta > TWO_PI) this.theta -= TWO_PI;
    }
    const p = Math.sin(this.theta);
    const front = Math.cos(this.theta);
    const ap = Math.abs(p);
    const far = 1 - 0.45 * ap;
    const late = this.dly.read(1 + 0.0007 * this.sr * ap) * far;
    const pl = p >= 0 ? late : m;
    const pr = p >= 0 ? m : late;
    const c = 1 - 0.75 * Math.max(0, -front);
    this.backL += (pl - this.backL) * c;
    this.backR += (pr - this.backR) * c;
    const d = this.orbitDepth;
    out[0] = L * (1 - d) + this.backL * d * 1.2;
    out[1] = R * (1 - d) + this.backR * d * 1.2;
  }

  /** Adds the steady tones (binaural beat, masking tone, Solfeggio). */
  tones(out: Float64Array): void {
    const t = this.tone ?? this.lastTone;
    if (!t) return;
    const target = this.tone ? t.level : 0;
    this.toneLevel += (target - this.toneLevel) * 0.00004;
    this.amPhase += (TWO_PI * t.amRate * this.busy.tone) / this.sr;
    if (this.amPhase > TWO_PI) this.amPhase -= TWO_PI;
    const am = 1 - t.amDepth * (0.5 - 0.5 * Math.cos(this.amPhase));
    const n = Math.min(4, t.freqs.length);
    const g = (this.toneLevel * am * 0.3) / n;
    let L = 0;
    let R = 0;
    for (let i = 0; i < n; i++) {
      this.tonePhL[i] += (TWO_PI * t.freqs[i] * this.rate.tone) / this.sr;
      if (this.tonePhL[i] > TWO_PI) this.tonePhL[i] -= TWO_PI;
      this.tonePhR[i] += (TWO_PI * (t.freqs[i] * this.rate.tone + t.beat * this.busy.tone)) / this.sr;
      if (this.tonePhR[i] > TWO_PI) this.tonePhR[i] -= TWO_PI;
      L += Math.sin(this.tonePhL[i]);
      R += Math.sin(this.tonePhR[i]);
    }
    out[0] += L * g;
    out[1] += R * g;
  }
}
