// LullEngine: the generative soundscape synth.
// Runs inside an AudioWorklet in the browser and in Node for offline tests.
// The Swift port (ios/LullCore/Sources/LullCore/Engine.swift) follows the same structure.

import { chordNotes, midiToHz, nextChordIndex, nextMelodyStep, scaleNote } from '../core/music';
import { Rng } from '../core/rng';
import type { LayerName, LayerTrims, ModeSpec, NoiseColor, SoundParams } from '../core/types';
import { LAYER_NAMES } from '../core/types';
import { ColoredNoise, FdnReverb, OnePole, Svf, TWO_PI, panGains, softClip } from './primitives';
import { BellVoice, BurstVoice, Drift, DropVoice, KickVoice, PadVoice } from './voices';

const SUB = 32; // samples per control update

export interface EngineTelemetry {
  level: number;      // smoothed output level 0..1
  breath: number;     // 0..1 breathing swell, 0 if mode has none
  chord: number;      // current chord index
  notes: number;      // count of bell/arp notes so far
  beats: number;      // count of beats so far
  wave: number;       // 0..1 wave envelope
}

export class LullEngine {
  readonly sr: number;
  private rng: Rng;
  mode!: ModeSpec;
  private params!: SoundParams;
  private trims: LayerTrims = {};
  private volume = 0.8;
  private gateTarget = 0;
  private noiseColor: NoiseColor = 'pink';

  // voices
  private pads: PadVoice[] = [];
  private padPan: Float64Array[] = [];
  private bells: BellVoice[] = [];
  private bellPan: Float64Array[] = [];
  private kicks: KickVoice[] = [];
  private shakers: BurstVoice[] = [];
  private shakerPan: Float64Array[] = [];
  private drops: DropVoice[] = [];
  private dropPan: Float64Array[] = [];
  private crackles: BurstVoice[] = [];
  private cracklePan: Float64Array[] = [];

  // continuous sources
  private noiseL: ColoredNoise;
  private noiseR: ColoredNoise;
  private rainNoise: ColoredNoise;
  private windNoise: ColoredNoise;
  private waveNoiseL: ColoredNoise;
  private waveNoiseR: ColoredNoise;
  private fireNoise: ColoredNoise;
  private hissNoise: ColoredNoise;
  private rainHp: Svf;
  private rainLp: Svf;
  private windBp: Svf;
  private windBp2: Svf;
  private waveLpL: Svf;
  private waveLpR: Svf;
  private fireLp: Svf;
  private hissLp: Svf;
  private gust: Drift;
  private windCenter: Drift;
  private fireFlicker: Drift;
  private rainSwell: Drift;

  // bass
  private bassPhase = 0;
  private bassFreq = 55;
  private bassTarget = 55;
  private bassEnv = 0;

  // fx
  private reverb: FdnReverb;
  private rev = new Float64Array(2);
  private dcL = { x: 0, y: 0 };
  private dcR = { x: 0, y: 0 };

  // smoothing
  private sm: Record<LayerName, OnePole>;
  private smBright: OnePole;
  private smIntensity: OnePole;
  private smGate: OnePole;
  private smVolume: OnePole;
  private smReverb: OnePole;
  private smLevel: OnePole;
  private lv: Record<LayerName, number>;
  private cutoff = 1000;
  private bright = 0.5;
  private gain = 0;
  private revMix = 0.3;

  // scheduling
  private samplesToTick = 0;
  private tick = 0;
  private chordTimer = 0;
  private chordIndex = 0;
  private chord: number[] = [0, 0, 0, 0];
  private melodyStep = 0;
  private arpIndex = 0;
  private breathPhase = 0;
  private wavePhaseL = 0;
  private wavePhaseR = 0.42;
  private waveRate = 1 / 9;
  private subCount = 0;
  private chimeQueue: { at: number; midi: number }[] = [];
  private sampleClock = 0;

  readonly telemetry: EngineTelemetry = { level: 0, breath: 0, chord: 0, notes: 0, beats: 0, wave: 0 };

  constructor(sampleRate: number, seed = 1) {
    this.sr = sampleRate;
    this.rng = new Rng(seed);
    const sr = sampleRate;
    for (let i = 0; i < 12; i++) {
      this.pads.push(new PadVoice(sr));
      this.padPan.push(new Float64Array(2));
    }
    for (let i = 0; i < 24; i++) {
      this.bells.push(new BellVoice(sr));
      this.bellPan.push(new Float64Array(2));
    }
    for (let i = 0; i < 2; i++) this.kicks.push(new KickVoice(sr));
    for (let i = 0; i < 4; i++) {
      this.shakers.push(new BurstVoice(sr, 1000 + i));
      this.shakerPan.push(new Float64Array(2));
    }
    for (let i = 0; i < 24; i++) {
      this.drops.push(new DropVoice(sr));
      this.dropPan.push(new Float64Array(2));
    }
    for (let i = 0; i < 16; i++) {
      this.crackles.push(new BurstVoice(sr, 2000 + i));
      this.cracklePan.push(new Float64Array(2));
    }
    this.noiseL = new ColoredNoise(sr, seed * 7 + 1);
    this.noiseR = new ColoredNoise(sr, seed * 7 + 2);
    this.rainNoise = new ColoredNoise(sr, seed * 7 + 3);
    this.windNoise = new ColoredNoise(sr, seed * 7 + 4);
    this.waveNoiseL = new ColoredNoise(sr, seed * 7 + 5);
    this.waveNoiseR = new ColoredNoise(sr, seed * 7 + 6);
    this.fireNoise = new ColoredNoise(sr, seed * 7 + 7);
    this.hissNoise = new ColoredNoise(sr, seed * 7 + 8);
    this.rainNoise.setColor('pink');
    this.windNoise.setColor('pink');
    this.waveNoiseL.setColor('brown');
    this.waveNoiseR.setColor('brown');
    this.fireNoise.setColor('brown');
    this.hissNoise.setColor('white');
    this.rainHp = new Svf(sr);
    this.rainHp.set(450, 0.7);
    this.rainLp = new Svf(sr);
    this.rainLp.set(6500, 0.6);
    this.windBp = new Svf(sr);
    this.windBp2 = new Svf(sr);
    this.waveLpL = new Svf(sr);
    this.waveLpR = new Svf(sr);
    this.fireLp = new Svf(sr);
    this.fireLp.set(380, 0.7);
    this.hissLp = new Svf(sr);
    this.hissLp.set(5200, 0.6);
    const r = () => this.rng.next();
    this.gust = new Drift(sr, Math.round(sr * 2.2), 0.35, r);
    this.windCenter = new Drift(sr, Math.round(sr * 3.1), 0.2, r);
    this.fireFlicker = new Drift(sr, Math.round(sr * 0.4), 2.5, r);
    this.rainSwell = new Drift(sr, Math.round(sr * 4), 0.15, r);

    this.reverb = new FdnReverb(sr);
    this.reverb.setDamping(7000);

    const ctlRate = sr / SUB;
    this.sm = {} as Record<LayerName, OnePole>;
    this.lv = {} as Record<LayerName, number>;
    for (const k of LAYER_NAMES) {
      this.sm[k] = new OnePole(ctlRate, 0.25);
      this.lv[k] = 0;
    }
    this.smBright = new OnePole(ctlRate, 0.15);
    this.smIntensity = new OnePole(ctlRate, 0.2);
    this.smGate = new OnePole(ctlRate, 0.35);
    this.smVolume = new OnePole(ctlRate, 4);
    this.smReverb = new OnePole(ctlRate, 0.2);
    this.smLevel = new OnePole(ctlRate, 3);
  }

  setMode(mode: ModeSpec, params: SoundParams): void {
    const first = !this.mode;
    this.mode = mode;
    this.params = params;
    this.noiseColor = mode.noiseColor;
    this.noiseL.setColor(mode.noiseColor);
    this.noiseR.setColor(mode.noiseColor);
    this.chordTimer = 0; // new chord right away, old one releases slowly
    this.chordIndex = 0;
    this.melodyStep = mode.scale.length + 2;
    if (first) {
      this.smBright.y = params.brightness;
      this.smReverb.y = mode.reverb;
    }
  }

  setParams(p: SoundParams): void {
    this.params = p;
  }

  setTrims(t: LayerTrims): void {
    this.trims = { ...t };
  }

  setVolume(v: number): void {
    this.volume = Math.max(0, Math.min(1, v));
  }

  setNoiseColor(c: NoiseColor): void {
    this.noiseColor = c;
    this.noiseL.setColor(c);
    this.noiseR.setColor(c);
  }

  play(): void {
    this.gateTarget = 1;
  }

  pause(): void {
    this.gateTarget = 0;
  }

  /** Three soft rising bells: marks a focus break, the end of a break, or a timer. */
  chime(): void {
    if (!this.mode) return;
    const base = this.mode.rootMidi + 24;
    [0, 2, 4].forEach((step, i) => {
      this.chimeQueue.push({ at: this.sampleClock + Math.round(i * 0.22 * this.sr), midi: scaleNote(base, this.mode.scale, step) });
    });
  }

  get currentNoiseColor(): NoiseColor {
    return this.noiseColor;
  }

  get isSilent(): boolean {
    return this.gateTarget === 0 && this.smGate.y < 0.0005;
  }

  // ---------------------------------------------------------------- scheduling

  private newChord(): void {
    const m = this.mode;
    this.chordIndex = nextChordIndex(this.chordIndex, m.progression.length, this.rng);
    if (this.telemetry.beats === 0 && this.telemetry.notes === 0) this.chordIndex = 0;
    const degree = m.progression[this.chordIndex];
    const notes = chordNotes(m.rootMidi + 12, m.scale, degree, 4);
    for (let i = 0; i < 4; i++) this.chord[i] = notes[i % notes.length];
    for (const p of this.pads) if (p.active && !p.releasing) p.release();
    const attack = m.chordSeconds * 0.42;
    const release = m.chordSeconds * 0.75;
    const padLevel = m.layers.pad;
    if (padLevel > 0) {
      for (let i = 0; i < notes.length; i++) {
        const v = this.freePad();
        const pan = (i / Math.max(1, notes.length - 1) - 0.5) * 1.5 + this.rng.range(-0.15, 0.15);
        v.start(midiToHz(notes[i]), attack, release, this.rng.range(5, 11), pan, this.rng.next());
        panGains(Math.max(-1, Math.min(1, pan)), this.padPan[this.pads.indexOf(v)]);
      }
    }
    this.bassTarget = midiToHz(scaleNote(m.rootMidi - 12, m.scale, degree));
    this.chordTimer = Math.round(m.chordSeconds * this.sr * this.rng.range(0.85, 1.15));
    this.telemetry.chord = this.chordIndex;
  }

  private freePad(): PadVoice {
    let best = this.pads[0];
    for (const p of this.pads) {
      if (!p.active) return p;
      if (p.releasing && (!best.releasing || p.age > best.age)) best = p;
    }
    return best;
  }

  private freeIn<T extends { active: boolean }>(pool: T[]): number {
    for (let i = 0; i < pool.length; i++) if (!pool[i].active) return i;
    return this.rng.int(pool.length);
  }

  private playBell(midi: number, ratio: number, index: number, decay: number, gain: number, pan: number): void {
    const i = this.freeIn(this.bells);
    this.bells[i].start(midiToHz(midi), ratio, index, decay, pan, gain);
    panGains(pan, this.bellPan[i]);
    this.telemetry.notes++;
  }

  private onTick(): void {
    const m = this.mode;
    const p = this.params;
    const t = this.tick;
    const density = p.density;
    const lv = this.lv;

    // Bells / melody
    if (m.layers.bells > 0 && lv.bells > 0.002) {
      const onBeat = t % 4 === 0;
      const prob = density * (onBeat ? 0.3 : 0.08);
      if (this.rng.chance(prob)) {
        const lo = m.scale.length;
        const hi = m.scale.length * 2 + 2;
        this.melodyStep = nextMelodyStep(this.melodyStep, lo, hi, this.rng);
        let midi = scaleNote(m.rootMidi + 12, m.scale, this.melodyStep);
        if (this.rng.chance(0.4)) {
          // lean on a chord tone an octave up
          midi = this.chord[this.rng.int(4)] + 12;
        }
        const ratio = m.swing > 0 ? 1 : m.reverb > 0.4 ? 3.5 : 2;
        const index = 0.4 + this.bright * 1.3;
        const decay = 1.6 + (1 - density) * 3.6;
        this.playBell(midi, ratio, index, decay, this.rng.range(0.5, 1), this.rng.range(-0.75, 0.75));
      }
    }

    // Arpeggio
    if (m.layers.arp > 0 && lv.arp > 0.002 && this.rng.chance(0.55 + density * 0.4)) {
      const n = this.chord[this.arpIndex % 4] + (Math.floor(this.arpIndex / 4) % 2 === 0 ? 12 : 24);
      this.arpIndex++;
      const i = this.freeIn(this.bells);
      const pan = Math.sin(this.arpIndex * 0.9) * 0.6;
      this.bells[i].start(midiToHz(n), 1, 0.5 + this.bright * 1.4, 0.32, pan, 0.6);
      panGains(pan, this.bellPan[i]);
      this.telemetry.notes++;
    }

    // Pulse
    if (m.layers.pulse > 0) {
      const everyBeat = m.pulseFollows === 'cadence';
      if ((everyBeat && t % 4 === 0) || (!everyBeat && t % 8 === 0)) {
        const k = this.kicks[Math.floor(t / 4) % 2];
        k.trigger(t % 16 === 0 ? 1 : 0.8);
        this.telemetry.beats++;
      }
      if (t % 4 === 2) {
        const i = this.freeIn(this.shakers);
        const pan = this.rng.range(-0.3, 0.3);
        this.shakers[i].trigger(
          everyBeat ? 7000 : 5200, 0.9, everyBeat ? 0.06 : 0.045,
          everyBeat ? 0.9 : 0.45, pan, everyBeat ? 1 : 2,
        );
        panGains(pan, this.shakerPan[i]);
      }
    } else if (t % 4 === 0) {
      this.telemetry.beats++;
    }
  }

  private tickLength(): number {
    const base = (60 / this.params.tempo / 4) * this.sr;
    const sw = this.mode.swing;
    return this.tick % 2 === 0 ? base * (1 + sw) : base * (1 - sw);
  }

  // ---------------------------------------------------------------- control

  private control(): void {
    const p = this.params;
    const m = this.mode;
    const tr = this.trims;
    for (const k of LAYER_NAMES) {
      const trim = tr[k] ?? 1;
      this.lv[k] = this.sm[k].tick(p.layers[k] * trim);
    }
    this.bright = this.smBright.tick(p.brightness);
    this.cutoff = 220 * Math.pow(2, this.bright * 6.0);
    const intensity = this.smIntensity.tick(p.intensity);
    const gate = this.smGate.tick(this.gateTarget);
    const vol = this.smVolume.tick(this.volume);
    this.gain = intensity * gate * vol;
    this.revMix = this.smReverb.tick(m.reverb);

    // wind filter
    const wc = this.windCenter.tick();
    this.windBp.set(220 + 820 * wc, 1.4);
    this.windBp2.set(500 + 1400 * wc, 3);
    // waves filter cutoff follows envelope
    const eL = this.waveEnv(this.wavePhaseL);
    const eR = this.waveEnv(this.wavePhaseR);
    this.waveLpL.set(250 + 2600 * eL * eL, 0.7);
    this.waveLpR.set(250 + 2600 * eR * eR, 0.7);
    this.telemetry.wave = (eL + eR) * 0.5;
  }

  private waveEnv(x: number): number {
    if (x < 0.55) {
      const u = x / 0.55;
      return u * u * (3 - 2 * u);
    }
    return Math.exp(-(x - 0.55) * 5.5);
  }

  // ---------------------------------------------------------------- audio

  process(outL: Float32Array, outR: Float32Array, frames: number): void {
    if (!this.mode) {
      outL.fill(0, 0, frames);
      outR.fill(0, 0, frames);
      return;
    }
    const m = this.mode;
    const sr = this.sr;
    const lv = this.lv;
    const breathInc = m.breathRate > 0 ? (TWO_PI * (m.breathRate / 60)) / sr : 0;
    const dropRate = 38 / sr;
    const crackleRate = 9 / sr;
    const popRate = 0.7 / sr;
    const vinylRate = 4 / sr;

    for (let n = 0; n < frames; n++) {
      if (this.subCount-- <= 0) {
        this.subCount = SUB - 1;
        this.control();
        if (this.chimeQueue.length && this.chimeQueue[0].at <= this.sampleClock) {
          const c = this.chimeQueue.shift()!;
          this.playBell(c.midi, 2, 0.9, 3.2, 0.9, (this.rng.next() - 0.5) * 0.6);
        }
      }
      this.sampleClock++;
      const updateFilter = this.subCount === SUB - 1;

      // Scheduling
      if (this.chordTimer-- <= 0) this.newChord();
      if (this.samplesToTick-- <= 0) {
        this.onTick();
        this.tick++;
        this.samplesToTick = Math.round(this.tickLength());
      }

      let L = 0;
      let R = 0;

      // Breath swell
      let breath = 1;
      if (breathInc > 0) {
        this.breathPhase += breathInc;
        if (this.breathPhase > TWO_PI) this.breathPhase -= TWO_PI;
        const b = 0.5 - 0.5 * Math.cos(this.breathPhase);
        breath = 0.7 + 0.3 * b;
        this.telemetry.breath = b;
      } else {
        this.telemetry.breath = 0;
      }

      // Pads
      if (lv.pad > 0.0005) {
        const shape = m.padShape * (1 - this.params.warmth * 0.4);
        const g = lv.pad * 0.42 * breath;
        const shimmer = this.bright * this.bright;
        for (let i = 0; i < this.pads.length; i++) {
          const v = this.pads[i];
          if (!v.active) continue;
          v.tick(shape, this.cutoff, updateFilter, shimmer);
          const pl = this.padPan[i][0] * 1.41;
          const pr = this.padPan[i][1] * 1.41;
          L += v.outL * g * pl;
          R += v.outR * g * pr;
        }
      }

      // Bass: sine with soft harmonics so phones can hear it
      if (lv.bass > 0.0005) {
        this.bassFreq += (this.bassTarget - this.bassFreq) * 0.00004;
        this.bassPhase += (TWO_PI * this.bassFreq) / sr;
        if (this.bassPhase > TWO_PI) this.bassPhase -= TWO_PI;
        this.bassEnv += (1 - this.bassEnv) * 0.00002;
        const ph = this.bassPhase;
        const s = (Math.sin(ph) + 0.28 * Math.sin(2 * ph) + 0.08 * Math.sin(3 * ph)) * lv.bass * 0.16 * this.bassEnv * breath;
        L += s;
        R += s;
      }

      // Bells and arp
      {
        // Floor keeps chimes audible in modes without bells; other bells only start when their layer is on.
        const g = Math.max(lv.bells + lv.arp, 0.3) * 0.22;
        for (let i = 0; i < this.bells.length; i++) {
          const v = this.bells[i];
          if (!v.active) continue;
          const s = v.tick() * g;
          L += s * this.bellPan[i][0];
          R += s * this.bellPan[i][1];
        }
      }

      // Pulse
      if (lv.pulse > 0.0005) {
        const g = lv.pulse * 0.55;
        for (const k of this.kicks) {
          if (!k.active) continue;
          const s = k.tick() * g;
          L += s;
          R += s;
        }
        const gs = lv.pulse * 0.12;
        for (let i = 0; i < this.shakers.length; i++) {
          const v = this.shakers[i];
          if (!v.active) continue;
          const s = v.tick() * gs;
          L += s * this.shakerPan[i][0];
          R += s * this.shakerPan[i][1];
        }
      }

      // Noise bed
      if (lv.noise > 0.0005) {
        const g = lv.noise * 0.55;
        L += this.noiseL.tick() * g;
        R += this.noiseR.tick() * g;
      }

      // Rain: a soft bed plus individual drops
      if (lv.rain > 0.0005) {
        const swell = 0.8 + 0.2 * this.rainSwell.tick();
        this.rainHp.tick(this.rainNoise.tick());
        this.rainLp.tick(this.rainHp.hp);
        const bed = this.rainLp.lp * lv.rain * 0.5 * swell;
        L += bed;
        R += bed * 0.92;
        if (this.rng.next() < dropRate * lv.rain * 1.6) {
          const i = this.freeIn(this.drops);
          const pan = this.rng.range(-0.95, 0.95);
          this.drops[i].trigger(this.rng.range(1600, 4600), this.rng.range(0.04, 0.16) * lv.rain, pan);
          panGains(pan, this.dropPan[i]);
        }
        for (let i = 0; i < this.drops.length; i++) {
          const v = this.drops[i];
          if (!v.active) continue;
          const s = v.tick();
          L += s * this.dropPan[i][0];
          R += s * this.dropPan[i][1];
        }
      }

      // Wind
      if (lv.wind > 0.0005) {
        const g = lv.wind * (0.3 + 0.7 * this.gust.tick()) * 1.6;
        const w = this.windNoise.tick();
        this.windBp.tick(w);
        this.windBp2.tick(w);
        const s = (this.windBp.bp + this.windBp2.bp * 0.25) * g;
        L += s;
        R += s * 0.85;
      }

      // Waves
      if (lv.waves > 0.0005) {
        this.wavePhaseL += this.waveRate / sr;
        this.wavePhaseR += (this.waveRate * 0.97) / sr;
        if (this.wavePhaseL >= 1) {
          this.wavePhaseL -= 1;
          this.waveRate = 1 / this.rng.range(7.5, 11.5);
        }
        if (this.wavePhaseR >= 1) this.wavePhaseR -= 1;
        const eL = this.waveEnv(this.wavePhaseL);
        const eR = this.waveEnv(this.wavePhaseR);
        this.waveLpL.tick(this.waveNoiseL.tick());
        this.waveLpR.tick(this.waveNoiseR.tick());
        L += this.waveLpL.lp * lv.waves * (0.12 + 0.88 * eL) * 1.2;
        R += this.waveLpR.lp * lv.waves * (0.12 + 0.88 * eR) * 1.2;
      }

      // Fire: low roar, crackles and pops
      if (lv.fire > 0.0005) {
        const fl = 0.6 + 0.4 * this.fireFlicker.tick();
        this.fireLp.tick(this.fireNoise.tick());
        const roar = this.fireLp.lp * lv.fire * 0.9 * fl;
        L += roar;
        R += roar;
        if (this.rng.next() < crackleRate * lv.fire * 1.5) {
          const i = this.freeIn(this.crackles);
          const pan = this.rng.range(-0.7, 0.7);
          this.crackles[i].trigger(this.rng.range(1800, 6500), 0.8, this.rng.range(0.003, 0.018), this.rng.range(0.15, 0.55) * lv.fire, pan, 2);
          panGains(pan, this.cracklePan[i]);
        }
        if (this.rng.next() < popRate * lv.fire) {
          const i = this.freeIn(this.crackles);
          const pan = this.rng.range(-0.5, 0.5);
          this.crackles[i].trigger(this.rng.range(700, 1400), 2.5, 0.035, 0.7 * lv.fire, pan, 1);
          panGains(pan, this.cracklePan[i]);
        }
      }

      // Vinyl: faint hiss and ticks
      if (lv.vinyl > 0.0005) {
        this.hissLp.tick(this.hissNoise.tick());
        const h = this.hissLp.lp * lv.vinyl * 0.05;
        L += h;
        R += h;
        if (this.rng.next() < vinylRate) {
          const i = this.freeIn(this.crackles);
          const pan = this.rng.range(-0.2, 0.2);
          this.crackles[i].trigger(this.rng.range(2500, 7000), 0.7, 0.002, this.rng.range(0.2, 0.6) * lv.vinyl, pan, 2);
          panGains(pan, this.cracklePan[i]);
        }
      }

      // Crackle pool is shared by fire and vinyl
      if (lv.fire > 0.0005 || lv.vinyl > 0.0005) {
        for (let i = 0; i < this.crackles.length; i++) {
          const v = this.crackles[i];
          if (!v.active) continue;
          const s = v.tick();
          L += s * this.cracklePan[i][0];
          R += s * this.cracklePan[i][1];
        }
      }

      // Space
      const rm = this.revMix;
      if (rm > 0.001) {
        this.reverb.tick((L + R) * 0.5, this.rev);
        L = L * (1 - rm * 0.35) + this.rev[0] * rm * 0.9;
        R = R * (1 - rm * 0.35) + this.rev[1] * rm * 0.9;
      }

      // DC block, gain, soft limit
      const yl = L - this.dcL.x + 0.9975 * this.dcL.y;
      this.dcL.x = L;
      this.dcL.y = yl;
      const yr = R - this.dcR.x + 0.9975 * this.dcR.y;
      this.dcR.x = R;
      this.dcR.y = yr;
      const g = this.gain * 1.8;
      const ol = softClip(yl * g);
      const or = softClip(yr * g);
      outL[n] = ol;
      outR[n] = or;
      if (updateFilter) this.telemetry.level = this.smLevel.tick(Math.abs(ol) + Math.abs(or));
    }
  }
}

