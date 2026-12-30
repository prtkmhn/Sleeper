// The ocean voice layer: the sea itself as part of the music. Whale song, dolphin whistles, sperm-whale clicks,
// sonar pings, bubbles and a deep-water rumble, chosen by today's animals and coloured by depth. A slow tide
// (about four minutes a swell) lifts and lowers the whole layer and the music's brightness with it.
// The Swift port (ios/LullCore/Sources/LullCore/Ocean.swift) follows the same structure and numbers.

import { isSea, NATURE, type SongMix } from '../core/mix';
import type { LayerTrims } from '../core/types';
import { MAX_HZ, MIN_ATTACK } from './soft';
import { Rng } from '../core/rng';
import { type Stage, stageFor, type StageWorld } from '../core/stage';
import { AmbienceMix, BED_NAMES, levelOf, type BedName } from './amb-mix';
import type { FieldSound } from './field';
import { ColoredNoise, Svf, TWO_PI } from './primitives';
import { type SongSection, weatherBed } from './score';

export interface OceanParams {
  /** 0 turns the layer off; 1 is full. */
  amount: number;
  /** 0 at the surface .. 1 on the sea floor. */
  depth: number;
  /** Today's animals (garden.json ids); they decide which calls you hear. */
  animals: string[];
  /** Round 5: the stage (mode id), which picks the ambience bed (core/stage.ts Stage.ambience). */
  stage?: string;
}

/** Which call each animal makes. */
const CALLS: Record<string, 'song' | 'low' | 'whistle' | 'click' | 'hum' | 'horn' | 'none'> = {
  humpback: 'song', blueWhale: 'low', spermWhale: 'click', orca: 'whistle', dolphin: 'whistle', beluga: 'whistle',
  narwhal: 'click', whaleShark: 'none', manta: 'none', turtle: 'none', jelly: 'none', hammerhead: 'none',
  mola: 'none', sailfish: 'none', eagleRay: 'none',
  // the Journey of Life: the first cells hum, trilobites tick, sea reptiles call, and at the very end
  // a lighthouse foghorn sounds far off across the water
  cell: 'hum', trilobite: 'click', ichthyosaur: 'whistle', plesiosaur: 'low', lighthouse: 'horn',
  anomalocaris: 'none', dunkleosteus: 'none', coelacanth: 'none', tiktaalik: 'none', ammonite: 'none',
};

const TIDE_SECONDS = 240;
const HUM_STEPS = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3, 2];

/** A sung, gliding tone with a few soft harmonics: one whale phrase or one dolphin whistle. */
class Glide {
  active = false;
  private ph = 0;
  private vph = 0;
  private t = 0;
  private dur = 1;
  private f0 = 100;
  private f1 = 100;
  private fMid = 100;
  private vib = 0;
  private vibRate = 5;
  private gain = 0;
  private harm = 0.3;
  pan = 0;
  constructor(private sr: number) {}
  start(f0: number, fMid: number, f1: number, dur: number, gain: number, harm: number, vib: number, vibRate: number, pan: number, delay = 0): void {
    this.f0 = f0; this.fMid = fMid; this.f1 = f1; this.dur = dur; this.gain = gain; this.harm = harm;
    this.vib = vib; this.vibRate = vibRate; this.pan = pan; this.t = -delay; this.ph = 0; this.vph = 0; this.active = true;
  }
  tick(rate: number): number {
    if (!this.active) return 0;
    this.t += 1 / this.sr;
    if (this.t < 0) return 0;
    const p = this.t / this.dur;
    if (p >= 1) { this.active = false; return 0; }
    // a curved path through three pitches, like a sung phrase
    const f = p < 0.5 ? this.f0 + (this.fMid - this.f0) * smoothstep(p * 2) : this.fMid + (this.f1 - this.fMid) * smoothstep((p - 0.5) * 2);
    this.vph += (TWO_PI * this.vibRate) / this.sr;
    if (this.vph > TWO_PI) this.vph -= TWO_PI;
    this.ph += (TWO_PI * Math.min(MAX_HZ, rate * f * (1 + this.vib * Math.sin(this.vph)))) / this.sr;
    if (this.ph > TWO_PI * 64) this.ph -= TWO_PI * 64;
    const env = Math.sin(Math.PI * p) ** 1.5;
    const s = Math.sin(this.ph) + this.harm * Math.sin(this.ph * 2 + 0.6) + this.harm * 0.4 * Math.sin(this.ph * 3 + 1.1);
    return s * env * this.gain;
  }
}

/** A short ringing blip: a bubble (pitch rising as it frees itself), a sonar ping, or one click. */
export class Blip {
  active = false;
  private ph = 0;
  private f = 0;
  private rise = 0;
  private amp = 0;
  private onset = 0;
  private decay = 0;
  pan = 0;
  constructor(private sr: number) {}
  start(freq: number, risePerSec: number, seconds: number, gain: number, pan: number): void {
    this.onset = 0;
    this.f = freq; this.rise = Math.exp(Math.log(1 + risePerSec) / this.sr); this.amp = gain;
    this.decay = Math.exp(-6.9 / (seconds * this.sr)); this.pan = pan; this.ph = 0; this.active = true;
  }
  tick(rate: number): number {
    if (!this.active) return 0;
    this.ph += (TWO_PI * Math.min(MAX_HZ, rate * this.f)) / this.sr;
    if (this.ph > TWO_PI) this.ph -= TWO_PI;
    this.f *= this.rise;
    if (this.onset < 1) this.onset = Math.min(1, this.onset + 1 / (MIN_ATTACK * this.sr));
    else this.amp *= this.decay;
    if (this.amp < 0.0002) this.active = false;
    return Math.sin(this.ph) * this.amp * this.onset;
  }
}

const smoothstep = (x: number) => x * x * (3 - 2 * x);

/** These two songs are played far forward (see tick), so a sound put into them starts lower. */
const LIFT: Record<string, number> = { rain: .09, ocean: .2 };
const FORWARD: Record<string, number> = { rain: 10, ocean: 5 };

export class Ocean {
  private rng: Rng;
  private readonly stageBed: AmbienceMix;
  private stage: Stage | null = null;
  private section: SongSection = 'start';
  private glides: Glide[] = [];
  private blips: Blip[] = [];
  private rumble: ColoredNoise;
  private rumbleLp: Svf;
  private swish: ColoredNoise;
  private swishBp: Svf;
  private amount = 0;
  private amountS = 0;
  private foreground = 1;
  private depth = 0.5;
  private calls: string[] = [];
  private nextCall = 0;
  private clickLeft = 0;
  private clickGap = 0;
  private clickNext = 0;
  private clickPan = 0;
  private nextPing = 0;
  /** Notes of a quiet hum waiting to play, counted down in samples; -1 is a free slot. */
  private hums = Array.from({ length: 6 }, () => ({ at: -1, f: 0, pan: 0 }));
  private tidePh = 0;
  private sr: number;
  /** 0..1, the slow swell of the tide, also read by the engine to lift the music's brightness. */
  tide = 0.5;
  /** Level of the water's rumble and swish (the background control); 1 as composed. */
  bedGain = 1;
  get balanced() { return this.stageBed.balanced; }
  set balanced(on: boolean) {
    this.stageBed.balanced = on;
    if (this.stage && this.mix) {
      this.stageBed.setMix(this.mix, this.trims, this.stage.ambience);
      this.stageBed.set(this.water(this.stage), this.stage.world, this.depth, .3);
    }
  }

  constructor(sr: number, seed: number) {
    this.sr = sr;
    this.rng = new Rng(seed * 13 + 5);
    this.stageBed = new AmbienceMix(sr, seed);
    for (let i = 0; i < 6; i++) this.glides.push(new Glide(sr));
    for (let i = 0; i < 24; i++) this.blips.push(new Blip(sr));
    this.rumble = new ColoredNoise(sr, seed * 13 + 6);
    this.rumble.setColor('brown');
    this.rumbleLp = new Svf(sr);
    this.rumbleLp.set(110, 0.7);
    this.swish = new ColoredNoise(sr, seed * 13 + 7);
    this.swish.setColor('pink');
    this.swishBp = new Svf(sr);
    this.swishBp.set(900, 0.5);
    this.tidePh = this.rng.next() * TWO_PI;
    this.nextCall = Math.round(sr * this.rng.range(4, 9));
    this.nextPing = Math.round(sr * this.rng.range(10, 20));
  }

  rate = 1;
  busy = 1;
  hits = 0;

  get active(): boolean {
    return this.amount > 0 || this.amountS > 0.0005;
  }

  /** The next animal call comes now. */
  callSoon(): void { this.nextCall = Math.min(this.nextCall, Math.round(this.sr * 0.25)); }

  set(p: OceanParams): void {
    this.amount = Math.max(0, Math.min(1, p.amount));
    this.depth = Math.max(0, Math.min(1, p.depth));
    this.calls = p.animals.map((a) => CALLS[a] ?? 'none').filter((c) => c !== 'none');
    const stage = p.stage ? stageFor(p.stage) ?? null : null;
    if (stage?.id !== this.stage?.id) this.section = 'start';
    this.stage = stage;
    if (this.mix) this.stageBed.setMix(this.mix, this.trims, stage?.ambience);
    if (this.beside) this.balance();
    this.setBedMix(stage ? this.water(stage) : {}, stage?.world ?? null);
  }

  /** The song has moved on, and its weather with it. */
  moveOn(section: SongSection): void {
    if (section === this.section || !this.stage) return;
    this.section = section;
    this.stageBed.set(this.water(this.stage), this.stage.world, this.depth, 8);
  }

  /** When it rains where you are, it rains softly here too. */
  setRain(amount: number): void {
    const rain = Math.round(Math.max(0, Math.min(0.4, amount * 1.3)) * 100) / 100;
    if (rain === this.rain) return;
    this.rain = rain;
    if (this.stage) this.stageBed.set(this.water(this.stage), this.stage.world, this.depth, 8);
  }
  private rain = 0;
  private mix?: SongMix;
  private added = '';
  private trims: LayerTrims = {};
  setMix(mix: SongMix, trims: LayerTrims) {
    const previous = this.mix;
    this.mix = mix;
    this.trims = trims;
    const added = BED_NAMES.filter((name) => trims[name as keyof LayerTrims]).join();
    const changed = this.added !== added;
    this.added = added;
    if (this.beside) {
      // In the middle of a crossing the new song's mix comes before its place does.
      if (this.stage && this.beside.stage.id !== this.stage.id) { this.balance(); this.stageBed.set(this.water(this.stage), this.stage.world, this.depth, .12); }
      return;
    }
    this.stageBed.setMix(mix, trims, this.stage?.ambience);
    if (this.stage && (changed || !!previous?.sea !== !!mix.sea || !!previous?.weather !== !!mix.weather))
      this.stageBed.set(this.water(this.stage), this.stage.world, this.depth, .12);
  }
  /** Between two places you hear the water of both. `mix`, `trims`: how the listener has set that other song. */
  between(id: string, share: number, mix?: SongMix, trims: LayerTrims = {}): void {
    const stage = share > 0 ? stageFor(id) : null, before = this.beside;
    this.beside = stage ? { stage, share, mix, trims } : undefined;
    // As you cross the middle the two change their names; the page says so in two messages, and only then do they fit.
    if (!this.stage || !before && !stage || stage?.id === this.stage.id) return;
    this.balance();
    this.stageBed.set(this.water(this.stage), this.stage.world, this.depth, 1);
  }
  private beside?: { stage: Stage; share: number; mix?: SongMix; trims: LayerTrims };
  /** Rain and surf stand far forward in their own songs. While one of them is near, both songs are held to that, and the change is not heard. */
  private balance(): void {
    const stage = this.stage, b = this.beside;
    if (!stage || !this.mix || b?.stage.id === stage.id) return;
    const to = Math.max(FORWARD[stage.id] ?? 1, b ? FORWARD[b.stage.id] ?? 1 : 0), levels: Record<string, number> = {};
    for (const name of BED_NAMES) levels[name] = Math.max(levelOf(name, this.mix, this.trims, stage.ambience), b?.mix ? levelOf(name, b.mix, b.trims, b.stage.ambience) : 0);
    this.stageBed.relevel(levels, this.behind(to) / this.behind(this.foreground), !!b);
    this.foreground = to;
  }
  private behind(forward: number) { return Math.min(1.6, this.amountS * this.bedGain * forward) || forward; }
  private water(stage: Stage): Readonly<Record<string, number>> {
    const own = this.bed(stage), b = this.beside;
    if (!b || b.stage.id === stage.id || !this.mix) return own;
    const other = this.bed(b.stage, b.mix, b.trims), out: Record<string, number> = {}, full = this.behind(this.foreground), mine = this.behind(FORWARD[stage.id] ?? 1) / full, its = this.behind(FORWARD[b.stage.id] ?? 1) / full;
    for (const name of BED_NAMES) {
      const x = (own[name] ?? 0) * levelOf(name, this.mix, this.trims, stage.ambience) * mine, y = b.mix ? (other[name] ?? 0) * levelOf(name, b.mix, b.trims, b.stage.ambience) * its : 0;
      const level = Math.max(levelOf(name, this.mix, this.trims, stage.ambience), b.mix ? levelOf(name, b.mix, b.trims, b.stage.ambience) : 0) || 1;
      if (x || y) out[name] = Math.hypot(x * Math.sqrt(1 - b.share), y * Math.sqrt(b.share)) / level;
    }
    return out;
  }
  private bed(stage: Stage, mix = this.mix, trims = this.trims): Readonly<Record<string, number>> {
    const lift = LIFT[stage.id] ?? 1;
    let bed = weatherBed(stage.id, stage.ambience, this.section);
    // A song with no weather or sea starts with that fader down. Raising
    // it brings in actual rain or surf without replacing the authored bed.
    if (mix) {
      const names = Object.keys(stage.ambience);
      if (mix.sea && !names.some(isSea)) bed = { ...bed, waves: NATURE.waves * lift };
      if (mix.weather && names.every(isSea)) bed = { ...bed, rain: NATURE.rain * lift };
    }
    // Any other sound the listener has put in.
    const added = BED_NAMES.filter((name) => !(name in bed) && trims[name as keyof LayerTrims]);
    if (added.length) bed = { ...bed, ...Object.fromEntries(added.map((name) => [name, NATURE[name] * lift])) };
    if (this.balanced) {
      const levels: Record<string, number> = {};
      for (const name of BED_NAMES) {
        const original = stage.ambience[name] ?? 0;
        const v = bed[name] ?? 0;
        if (v || original) levels[name] = original && trims[name as keyof LayerTrims] === undefined
          ? Math.min(1.25, Math.sqrt(v / original)) : 1;
      }
      if (this.rain) levels.rain = Math.max(levels.rain ?? 0, this.rain * 2.5);
      return levels;
    }
    if (stage.id === 'nature' && trims.rain !== undefined) return { ...bed, rain: .52 };
    return this.rain > (bed.rain ?? 0) ? { ...bed, rain: this.rain } : bed;
  }
  get strikes(): number { return this.stageBed.strikes; }
  setField(name: BedName, sound: FieldSound | null): void { this.stageBed.setField(name, sound); }
  get heardBeds(): BedName[] { return this.stageBed.heard; }

  /** Compose standalone beds as well as authored stage presets. A null world selects the legacy ocean. */
  setBedMix(levels: Readonly<Record<string, number>>, world: StageWorld | null): void {
    this.stageBed.set(levels, world, this.depth);
  }

  /** Effective gain of each named bed, including any stage crossfade in progress. */
  get bedLevels(): Readonly<Record<string, number>> { return this.stageBed.levels; }

  private glide(): Glide | null {
    for (const g of this.glides) if (!g.active) return g;
    return null;
  }

  private blip(): Blip {
    for (const b of this.blips) if (!b.active) return b;
    return this.blips[0];
  }

  /** One animal call, picked from today's animals. */
  private call(): void {
    const r = this.rng;
    const kind = this.calls.length ? this.calls[r.int(this.calls.length)] : 'song';
    const pan = r.range(-0.8, 0.8);
    if (kind === 'song' || kind === 'low') {
      // humpback phrases sweep and moan; the blue whale is a slow, low tone held on one breath
      const low = kind === 'low';
      const base = low ? r.range(70, 95) : r.range(140, 320);
      const g = this.glide();
      g?.start(base, base * (low ? 0.92 : r.range(1.3, 2.2)), base * (low ? 0.85 : r.range(0.6, 1.1)),
        low ? r.range(6, 9) : r.range(2.5, 5), low ? 0.16 : 0.09, low ? 0.5 : 0.35, low ? 0.004 : 0.012, r.range(3, 6), pan);
      if (!low && r.chance(0.6)) {
        // an answering phrase, a little higher, from the other side
        const g2 = this.glide();
        g2?.start(base * 1.5, base * r.range(1.8, 2.6), base * 1.2, r.range(1.8, 3.2), 0.06, 0.3, 0.015, 5, -pan, r.range(1.5, 3));
      }
    } else if (kind === 'whistle') {
      // two or three soft rising calls
      const n = 2 + Math.floor(r.next() * 2);
      for (let i = 0; i < n; i++) {
        const g = this.glide(); if (!g) break;
        const f = r.range(230, 400);
        g.start(f, f * r.range(1.1, 1.5), f * r.range(0.7, 1.05), r.range(0.25, 0.7), 0.018, 0.05, 0.02, r.range(14, 30), pan, i * r.range(0.3, 0.6));
      }
    } else if (kind === 'hum') {
      // a few low notes from a pentatonic scale
      const n = 3 + r.int(3);
      const root = r.range(105, 146);
      for (let i = 0; i < n; i++) {
        const c = this.hums[i];
        c.at = Math.round(this.sr * (i * r.range(0.18, 0.42)));
        c.f = root * HUM_STEPS[r.int(HUM_STEPS.length)];
        c.pan = Math.max(-1, Math.min(1, pan + r.range(-0.3, 0.3)));
      }
    } else if (kind === 'horn') {
      // a foghorn far across the water: one long, low, reedy note, then a lower answer
      const d1 = r.range(3.2, 4.2);
      this.glide()?.start(131, 129, 127, d1, 0.05, 0.9, 0.002, 0.6, pan * 0.5);
      const d2 = r.range(3.0, 3.8), delay = r.range(4.4, 5.2);
      this.glide()?.start(98, 97, 96, d2, 0.045, 0.9, 0.002, 0.6, pan * 0.5, delay);
    } else {
      // a train of soft clicks that speeds up, like a sperm whale or narwhal echolocating
      this.clickLeft = 10 + Math.floor(r.next() * 14);
      this.clickGap = r.range(0.25, 0.45);
      this.clickNext = 0;
      this.clickPan = pan;
    }
  }

  /** Adds the ocean into out (stereo). Call once per sample. */
  tick(out: Float64Array): void {
    this.amountS += (this.amount - this.amountS) * 0.00002;
    if (this.amountS < 0.0005 && this.amount === 0) { this.tide = 0.5; return; }
    const sr = this.sr;
    this.tidePh += TWO_PI / (TIDE_SECONDS * sr);
    if (this.tidePh > TWO_PI) this.tidePh -= TWO_PI;
    this.tide = 0.5 - 0.5 * Math.cos(this.tidePh);
    const swell = 0.6 + 0.4 * this.tide;
    // Bring rain and surf forward through the same gain controls. Ease the
    // transition so a song change cannot switch the level in one sample.
    const target = FORWARD[this.stage?.id ?? ''] ?? 1;
    if (!this.beside) this.foreground += (target - this.foreground) * 2 / sr;
    this.stageBed.tick(out, this.balanced ? this.amountS : Math.min(1.6, this.amountS * this.bedGain * this.foreground));
    const legacyGain = this.stageBed.legacyGain;
    if (legacyGain > 0) this.tickLegacy(out, swell, this.amountS * legacyGain);
  }

  private tickLegacy(out: Float64Array, swell: number, a: number): void {
    const sr = this.sr, r = this.rng, d = this.depth;

    // animal calls, more often at the top of the tide
    if ((this.nextCall -= this.busy) <= 0) {
      this.hits++;
      this.call();
      this.nextCall = Math.round(sr * r.range(14, 34) * (1.3 - 0.5 * this.tide));
    }
    for (const c of this.hums) {
      if (c.at < 0) continue;
      if (c.at-- === 0) this.blip().start(c.f, 0, r.range(1.2, 2.2), 0.022, c.pan);
    }
    if (this.clickLeft > 0 && --this.clickNext <= 0) {
      this.blip().start(r.range(240, 340), 0, 0.012, 0.05, this.clickPan);
      this.clickLeft--;
      this.clickGap *= 0.93;
      this.clickNext = Math.round(sr * this.clickGap);
    }
    // a far sonar ping, in the deep only
    if (--this.nextPing <= 0) {
      if (d > 0.45) this.blip().start([165, 185, 220][r.int(3)], 0, 2.4, 0.035 * d, r.range(-0.4, 0.4));
      this.nextPing = Math.round(sr * r.range(30, 60));
    }
    // bubbles: many near the surface, few in the deep
    if (r.next() < ((1.1 - 0.95 * d) * swell * this.busy) / sr) {
      this.hits++;
      const n = r.chance(0.3) ? 3 : 1;
      for (let i = 0; i < n; i++) this.blip().start(r.range(160, 410) * (1 - 0.4 * d), r.range(2, 5), r.range(0.03, 0.07), r.range(0.02, 0.05), r.range(-0.7, 0.7));
    }

    let L = 0, R = 0;
    for (const g of this.glides) {
      if (!g.active) continue;
      const s = g.tick(this.rate);
      L += s * (0.5 - g.pan * 0.5); R += s * (0.5 + g.pan * 0.5);
    }
    for (const b of this.blips) {
      if (!b.active) continue;
      const s = b.tick(this.rate);
      L += s * (0.5 - b.pan * 0.5); R += s * (0.5 + b.pan * 0.5);
    }
    // the body of the water: a low rumble in the deep, a soft swish of current near the top
    this.rumbleLp.tick(this.rumble.tick());
    this.swishBp.tick(this.swish.tick());
    const bed = (this.rumbleLp.lp * (0.05 + 0.18 * d) + this.swishBp.bp * 0.02 * (1 - d)) * swell * this.bedGain;
    out[0] += (L + bed) * a;
    out[1] += (R + bed) * a;
  }
}
