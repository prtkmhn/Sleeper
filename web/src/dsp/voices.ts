// Voices: pads, hums, kick, shaker, droplets, crackles.
import { MAX_HZ, MIN_ATTACK } from './soft';
import { OnePole, Svf, TWO_PI, WhiteNoise, polyBlep } from './primitives';

/** Slow evolving pad note: 3 detuned oscillators through a low-pass filter. */
export class PadVoice {
  active = false;
  releasing = false;
  private phases = [0, 0, 0];
  private incs = [0, 0, 0];
  private env = 0;
  private attackRate = 0;
  private maxRate = 1;
  private releaseRate = 0;
  private fL: Svf;
  private fR: Svf;
  private lfoPhase = 0;
  private lfoInc = 0;
  private shPhase = 0;
  private shInc = 0;
  /** last stereo output */
  outL = 0;
  outR = 0;
  pan = 0;
  age = 0;
  constructor(private sr: number) {
    this.fL = new Svf(sr);
    this.fR = new Svf(sr);
  }
  start(freq: number, attackSec: number, releaseSec: number, detuneCents: number, pan: number, seedPhase: number): void {
    const d = Math.pow(2, detuneCents / 1200);
    this.maxRate = MAX_HZ / (freq * Math.max(d, 1 / d));
    this.incs[0] = freq / this.sr;
    this.incs[1] = (freq * d) / this.sr;
    this.incs[2] = freq / d / this.sr;
    this.shInc = (TWO_PI * freq * 2.0) / this.sr;
    this.phases[0] = seedPhase % 1;
    this.phases[1] = (seedPhase * 1.618) % 1;
    this.phases[2] = (seedPhase * 2.414) % 1;
    this.attackRate = 1 / (Math.max(MIN_ATTACK, attackSec) * this.sr);
    this.releaseRate = 1 / Math.max(0.01, releaseSec * this.sr);
    this.active = true;
    this.releasing = false;
    this.pan = pan;
    this.age = 0;
    this.env = 0;
    this.lfoPhase = seedPhase * TWO_PI;
    this.lfoInc = (TWO_PI * (0.05 + (seedPhase % 0.07))) / this.sr;
    this.fL.reset();
    this.fR.reset();
  }
  release(): void {
    this.releasing = true;
  }
  /**
   * shape: 0 = soft triangle, 1 = bright saw. cutoff in Hz. shimmer 0..1 adds a
   * quiet octave partial for air. Writes stereo into outL/outR, returns mono sum.
   */
  tick(shape: number, cutoff: number, updateFilter: boolean, shimmer: number, rate = 1): number {
    if (!this.active) {
      this.outL = 0;
      this.outR = 0;
      return 0;
    }
    this.age++;
    if (this.releasing) {
      this.env -= this.releaseRate * Math.max(0.15, this.env);
      if (this.env <= 0.0005) {
        this.env = 0;
        this.active = false;
        this.outL = 0;
        this.outR = 0;
        return 0;
      }
    } else if (this.env < 1) {
      this.env = Math.min(1, this.env + this.attackRate * (0.2 + this.env));
    }
    rate = Math.min(this.maxRate, rate);
    let o0 = 0;
    let o1 = 0;
    let o2 = 0;
    for (let i = 0; i < 3; i++) {
      let t = this.phases[i];
      const dt = this.incs[i] * rate;
      t += dt;
      if (t >= 1) t -= 1;
      this.phases[i] = t;
      const saw = 2 * t - 1 - polyBlep(t, dt);
      const tri = 1 - 4 * Math.abs(t - 0.5);
      const v = tri + (saw - tri) * shape;
      if (i === 0) o0 = v;
      else if (i === 1) o1 = v;
      else o2 = v;
    }
    this.lfoPhase += this.lfoInc;
    this.shPhase += this.shInc * rate;
    if (this.shPhase > TWO_PI) this.shPhase -= TWO_PI;
    if (updateFilter) {
      const wob = 1 + 0.18 * Math.sin(this.lfoPhase);
      const c = cutoff * wob * (0.55 + 0.45 * this.env);
      this.fL.set(c, 0.6);
      this.fR.set(c * 1.04, 0.6);
    }
    this.fL.tick((o0 + o1 * 1.35 + o2 * 0.65) * 0.3);
    this.fR.tick((o0 + o1 * 0.65 + o2 * 1.35) * 0.3);
    const sh = Math.sin(this.shPhase) * shimmer * 0.12 * (0.6 + 0.4 * Math.sin(this.lfoPhase * 1.7));
    const e = this.env * this.env;
    this.outL = (this.fL.lp + sh) * e;
    this.outR = (this.fR.lp + sh) * e;
    return (this.outL + this.outR) * 0.5;
  }
}

/** Rounded fundamental and a quiet octave while the recordings load. */
export class HumVoice {
  active = false;
  private phase = 0;
  private increment = 0;
  private maxRate = 1;
  private amp = 0;
  private decay = 0;
  private attack = 0;
  private readonly attackInc: number;
  constructor(private sr: number) {
    this.attackInc = 1 / Math.ceil(0.08 * sr);
  }
  start(freq: number, decaySec: number, gain: number): void {
    this.increment = TWO_PI * freq / this.sr;
    this.maxRate = MAX_HZ / freq;
    this.phase = this.attack = 0;
    this.amp = gain;
    this.decay = Math.exp(-6.9 / (decaySec * this.sr));
    this.active = true;
  }
  tick(rate = 1): number {
    if (!this.active) return 0;
    this.phase += this.increment * Math.min(rate, this.maxRate);
    if (this.phase > TWO_PI) this.phase -= TWO_PI;
    if (this.attack < 1) this.attack = Math.min(1, this.attack + this.attackInc);
    else this.amp *= this.decay;
    if (this.amp < 0.0003) this.active = false;
    return (0.9 * Math.sin(this.phase) + 0.1 * Math.sin(2 * this.phase)) * this.amp * this.attack;
  }
}

/** Soft, round kick: a sine with a quick pitch drop. */
export class KickVoice {
  active = false;
  private phase = 0;
  private t = 0;
  gain = 1;
  constructor(private sr: number) {}
  trigger(gain: number): void {
    this.active = true;
    this.t = 0;
    this.phase = 0;
    this.gain = gain;
  }
  tick(rate = 1): number {
    if (!this.active) return 0;
    const sec = this.t / this.sr;
    this.t++;
    const f = 44 + 70 * Math.exp(-sec * 38);
    this.phase += (TWO_PI * f * rate) / this.sr;
    const a = Math.exp(-Math.max(0, sec - MIN_ATTACK) * 9) * Math.min(1, sec / MIN_ATTACK);
    if (sec > 0.6) this.active = false;
    return Math.sin(this.phase) * a * this.gain;
  }
}

/** Filtered noise burst: shaker, droplet, crackle, vinyl tick. */
export class BurstVoice {
  active = false;
  private amp = 0;
  private decay = 0;
  private onset = 0;
  private filter: Svf;
  private noise: WhiteNoise;
  private mode: 0 | 1 | 2 = 1; // 0 lp, 1 bp, 2 hp
  pan = 0;
  constructor(sr: number, seed: number, private sr2 = sr) {
    this.filter = new Svf(sr);
    this.noise = new WhiteNoise(seed);
  }
  trigger(freq: number, q: number, decaySec: number, gain: number, pan: number, mode: 0 | 1 | 2): void {
    this.onset = 0;
    this.filter.reset();
    this.filter.set(freq, q);
    this.amp = gain;
    this.decay = Math.exp(-6.9 / (decaySec * this.sr2));
    this.pan = pan;
    this.mode = mode;
    this.active = true;
  }
  tick(): number {
    if (!this.active) return 0;
    this.filter.tick(this.noise.tick());
    const y = this.mode === 0 ? this.filter.lp : this.mode === 1 ? this.filter.bp : this.filter.hp;
    if (this.onset < 1) this.onset = Math.min(1, this.onset + 1 / (MIN_ATTACK * this.sr2));
    else this.amp *= this.decay;
    if (this.amp < 0.0002) this.active = false;
    return y * this.amp * this.onset;
  }
}

/** Water droplet: a short sine chirp that rises in pitch (how real drops sound). */
export class DropVoice {
  active = false;
  private phase = 0;
  private f0 = 0;
  private t = 0;
  private len = 0;
  gain = 0;
  pan = 0;
  constructor(private sr: number) {}
  trigger(freq: number, gain: number, pan: number): void {
    this.f0 = freq;
    this.t = 0;
    this.len = Math.ceil(this.sr * MIN_ATTACK) * 2;
    this.phase = 0;
    this.gain = gain;
    this.pan = pan;
    this.active = true;
  }
  tick(): number {
    if (!this.active) return 0;
    const x = this.t / this.len;
    this.t++;
    if (this.t >= this.len) this.active = false;
    const f = Math.min(MAX_HZ, this.f0 * (1 + 0.45 * x));
    this.phase += (TWO_PI * f) / this.sr;
    const env = Math.sin(Math.PI * x) ** 2;
    return Math.sin(this.phase) * env * this.gain;
  }
}

/** Slow random walk for natural variation (gusts, wave timing). */
export class Drift {
  private v = 0.5;
  private target = 0.5;
  private sm: OnePole;
  private count = 0;
  constructor(sr: number, private every: number, hz: number, private rnd: () => number) {
    this.sm = new OnePole(sr, hz);
  }
  tick(speed = 1): number {
    if ((this.count -= speed) <= 0) {
      this.count = this.every;
      this.target = this.rnd();
    }
    this.v = this.sm.tick(this.target);
    return this.v;
  }
}
