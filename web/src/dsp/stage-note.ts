import { MAX_HZ, MIN_ATTACK, songMidi } from './soft';
import { midiToHz } from '../core/music';
import type { StageInstrument } from '../core/stage';
import { pickZone, SamplerVoice, type SampleBank } from './sampler';
import { ToneCore, type VoiceSpec } from './animal-voice';

const wave = new Float32Array(4096);
for (let i = 0; i < wave.length; i++) {
  for (let h = 1; h <= 5; h++) wave[i] += Math.sin(i * h * Math.PI / 2048) * (6 - h) / (6 * h);
}

// One pooled mono source. Spatialisation follows the envelope.
export class StageNote {
  active = false;
  direct = false;
  layer: 'foundation' | 'animal' | 'bass' | 'rhythm' = 'animal';
  private held = false;
  left = 0;
  right = 0;
  private sample: SamplerVoice;
  private core: ToneCore;
  private kind = 0;
  private phase = 0;
  private second = 0;
  private increment = 0;
  private maxRate = 1;
  private age = 0;
  private hold = 0;
  private attack = 0;
  private env = 0;
  private decay = 0;
  private lp = 0;
  private pole = 0;
  private drop = 0;
  private glide = 0;
  private seed = 1;

  constructor(private sr: number) {
    this.sample = new SamplerVoice(sr);
    this.core = new ToneCore(sr);
  }

  start(bank: SampleBank, inst: StageInstrument, midi: number, gain: number, pan: number,
    sustain: boolean, seconds: number, drum: number, bright: number, soft = 0, tunedKick = false,
    voice?: VoiceSpec, bend?: number) {
    midi = songMidi(midi);
    this.active = true;
    this.age = this.phase = this.second = this.lp = 0;
    this.left = gain * Math.sqrt(1 - pan);
    this.right = gain * Math.sqrt(1 + pan);
    this.hold = seconds * this.sr;
    this.held = seconds === Infinity;
    if (voice && !(inst !== 'beat' && inst !== 'synth' && bank[inst]?.length)) {
      this.kind = 5;
      this.core.start(voice, midi, seconds, bend, undefined, soft);
      return;
    }
    if (inst !== 'beat' && inst !== 'synth' && bank[inst]?.length) {
      const zones = bank[inst]!;
      this.kind = 0;
      this.sample.start(inst, pickZone(zones, midi), midi, 0.86,
        Math.max(soft, sustain ? 0.38 : inst === 'piano' ? 0.072 : 0.095),
        seconds, sustain ? 2.4 : 0.65, 0, bright, 0, 0);
      if (voice?.skip) this.sample.skip(voice.skip);
      return;
    }
    this.kind = inst === 'beat' ? 2 + drum : 1;
    const hz = midiToHz(midi);
    this.maxRate = MAX_HZ / hz;
    this.increment = hz * 4096 / this.sr;
    this.env = 1;
    let attack = sustain ? 0.55 : 0.075;
    let tau = sustain ? 0.38 : 0.16;
    let cutoff = sustain ? 470 : 1050;
    if (this.kind > 1) {
      attack = MIN_ATTACK;
      tau = [0.105, 0.075, 0.034][drum];
      cutoff = [300, 1000, 1750][drum];
      // A placed drummer keeps the kick envelope and settles an octave
      // below the pitch it sang under the hand.
      this.increment = 2 * Math.PI * (tunedKick ? hz * .5 : 58) / this.sr;
      this.drop = 2 * Math.PI * 98 / this.sr;
      this.glide = Math.exp(-46 / this.sr);
      this.hold = 0;
    } else if (!sustain && inst !== 'synth') this.hold = 0;
    const onset = Math.ceil(Math.max(soft, attack) * this.sr);
    this.attack = 1 / onset;
    this.hold = Math.max(this.hold, onset);
    this.decay = Math.exp(-1 / (tau * this.sr));
    this.pole = 1 - Math.exp(-2 * Math.PI * cutoff / this.sr);
  }

  // Held harmony follows the transport, including tempo changes mid-chord.
  releaseChord() {
    if (!this.held) return;
    this.held = false;
    if (this.kind === 0) this.sample.stop();
    else if (this.kind === 5) this.core.stop();
    else this.hold = 0;
  }

  tick(rate: number): number {
    if (this.kind === 0) {
      this.sample.tick(rate);
      this.active = this.sample.active;
      return this.sample.outL;
    }
    if (this.kind === 5) {
      const x = this.core.tick(rate);
      this.active = this.core.active;
      return x;
    }
    this.age++;
    if (this.age > this.hold) this.env *= this.decay;
    if (this.env < 0.0002) this.active = false;
    let x: number;
    if (this.kind === 1) {
      rate = Math.min(rate, this.maxRate);
      this.phase += this.increment * rate;
      this.second += this.increment * rate * 0.9966;
      x = 0.5 * (wave[this.phase & 4095] + wave[this.second & 4095]);
    } else if (this.kind === 2) {
      this.phase += (this.increment + this.drop) * rate;
      this.drop *= this.glide;
      x = Math.sin(this.phase);
    } else {
      this.seed = (Math.imul(1664525, this.seed) + 1013904223) | 0;
      const noise = this.seed / 2147483648;
      x = this.kind === 4 ? noise - this.second : noise;
      this.second += 0.28 * (noise - this.second);
    }
    this.lp += this.pole * (x - this.lp);
    return this.lp * this.env * Math.min(1, this.age * this.attack);
  }
}
