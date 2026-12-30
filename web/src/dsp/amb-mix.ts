import { natureGain } from './balance';
import { isSea, lift, type SongMix } from '../core/mix';
import type { LayerTrims } from '../core/types';
import type { StageWorld } from '../core/stage';
import { Calls, WhaleClicks } from './amb-calls';
import { type BedSource, pole } from './amb-primitives';
import { Field, type FieldSound } from './field';
import { Lapping, StillWater, Surf, Thunder, WaterTexture } from './amb-textures';

export const BED_NAMES = [
  'deepHum', 'whaleClicks', 'softHush', 'vinyl', 'waves', 'rain',
  'thunder', 'birds', 'stream', 'reef', 'gulls', 'whaleSong',
] as const;

export type BedName = (typeof BED_NAMES)[number];

function createSource(name: BedName, sr: number, seed: number): BedSource {
  switch (name) {
    case 'waves': return new Surf(sr, seed);
    case 'rain':
    case 'stream':
    case 'reef':
    case 'vinyl': return new WaterTexture(name, sr, seed);
    case 'thunder': return new Thunder(sr, seed);
    case 'birds':
    case 'gulls':
    case 'whaleSong': return new Calls(name, sr, seed);
    case 'whaleClicks': return new WhaleClicks(sr, seed);
    case 'softHush': return new Lapping(sr, seed);
    case 'deepHum': return new StillWater(sr, seed);
  }
}

const WORLD_CUTOFF: Record<StageWorld, number> = {
  coral: 18500, lagoon: 5150, kelp: 3500, abyss: 1850,
};

/** A sound the listener has asked for is heard clearly, however deep the song is. */
const ADDED_CUTOFF = 5200;

/** Above-water voices lose extra presence through the interface in submerged scenes. */
export function bedCutoff(world: StageWorld, depth: number, name: BedName): number {
  if (world === 'coral') return WORLD_CUTOFF.coral;
  const fromAir = name === 'birds' || name === 'gulls' || name === 'rain';
  return WORLD_CUTOFF[world] / (1 + 0.78 * depth) * (fromAir ? 0.51 : 1);
}

type Slot = {
  name: BedName;
  level: number;
  levelTarget: number;
  source: BedSource;
  gain: number;
  from: number;
  target: number;
  filter: number;
  filterFrom: number;
  filterTarget: number;
  fast: number;
  slow: number;
  dc: number;
  /** The real recording that takes the place of the source as soon as it is here. */
  field?: Field;
};

/** Where the fader of a sound stands. One the song is not written with has its own, outside the family. */
export function levelOf(name: BedName, mix: SongMix, trims: LayerTrims, written: Readonly<Record<string, number>>): number {
  const family = isSea(name) ? mix.sea : mix.weather, own = trims[name as keyof LayerTrims];
  return lift(own === undefined ? family : name in written ? family * own : own);
}

export class AmbienceMix {
  balanced = false;
  private readonly slots: Slot[];
  private readonly dcPole: number;
  private readonly glide: number;
  private duration: number;
  private activeSlots: Slot[] = [];
  private world: StageWorld | null = null;
  private depth = 0;
  private written: Readonly<Record<string, number>> = {};
  private position = 0;
  private started = false;
  private legacyFrom = 1;
  private legacyTarget = 1;
  legacyGain = 1;

  constructor(private readonly sr: number, seed: number) {
    this.duration = this.glide = Math.round(sr * 3);
    this.dcPole = pole(9, sr);
    this.slots = BED_NAMES.map((name, index) => ({
      name, level: 1, levelTarget: 1, source: createSource(name, sr, (seed + 11) * 601 + index * 131),
      gain: 0, from: 0, target: 0,
      filter: 1, filterFrom: 1, filterTarget: 1, fast: 0, slow: 0, dc: 0,
    }));
  }

  /** Keep manual levels separate from the slow authored weather transitions. */
  setMix(mix: SongMix, trims: LayerTrims, written: Readonly<Record<string, number>> = {}) {
    this.written = written;
    for (const slot of this.slots) {
      const v = this.held?.[slot.name] ?? levelOf(slot.name, mix, trims, written);
      slot.levelTarget = this.balanced ? natureGain(slot.name, Math.min(1, v), written, this.sr) * .25 : v;
      if (!this.started) slot.level = slot.levelTarget;
    }
    this.thunder.ask((trims.thunder ?? 0) > 0);
  }

  /** Turns the faders to `levels` at once and the sources by as much the other way, so nobody hears it. `k`: what the
   * gain after this mix changes by. Until it is given back with `keep` off, the faders of the song do not move them. */
  relevel(levels: Record<string, number>, k: number, keep: boolean): void {
    this.held = keep ? levels : undefined;
    for (const slot of this.slots) {
      const to = levels[slot.name] || 1, by = slot.level / to / k;
      slot.gain *= by; slot.from *= by; slot.target *= by;
      slot.level = slot.levelTarget = to;
    }
  }
  private held?: Record<string, number>;

  /** A recording for one of them, or null to give its memory back. */
  setField(name: BedName, sound: FieldSound | null): void {
    const slot = this.slots[BED_NAMES.indexOf(name)]; if (!slot || !sound && !slot.field) return;
    (slot.field ??= new Field(this.sr, 77 + BED_NAMES.indexOf(name))).load(sound);
  }
  /** What is heard now or soon: only these need their recording. */
  get heard(): BedName[] { return this.slots.filter((s) => (s.gain > 0 || s.target > 0) && (s.level > .002 || s.levelTarget > .002)).map((s) => s.name); }

  get levels(): Partial<Record<BedName, number>> {
    return Object.fromEntries(this.slots.filter((slot) => slot.gain > 0).map((slot) => [slot.name, slot.gain]));
  }

  /** Lightning so far. Each comes a moment before its thunder. */
  get strikes(): number { return this.thunder.strikes; }
  private get thunder(): Thunder { return this.slots[BED_NAMES.indexOf('thunder')].source as Thunder; }

  /** Weather moves in over `weather` seconds. A change of place takes three. */
  set(levels: Readonly<Record<string, number>>, world: StageWorld | null, depth: number, weather = 0): void {
    const legacy = world === null ? 1 : 0;
    if (this.world === world && this.depth === depth
      && this.slots.every((slot) => slot.target === (levels[slot.name] ?? 0))) return;
    this.world = world;
    this.depth = depth;
    this.duration = weather ? Math.round(this.sr * weather) : this.glide;
    this.position = this.started ? 0 : this.duration;
    this.legacyFrom = this.legacyGain;
    this.legacyTarget = legacy;
    if (!this.started) this.legacyGain = legacy;
    for (const slot of this.slots) {
      slot.from = slot.gain;
      slot.target = levels[slot.name] ?? 0;
      slot.filterFrom = slot.filter;
      // Preserve the departing source's perspective until it is inaudible.
      slot.filterTarget = world && slot.target > 0 ? pole(!this.balanced && slot.name in this.written ? bedCutoff(world, depth, slot.name) : Math.max(ADDED_CUTOFF, bedCutoff(world, depth, slot.name)), this.sr) : slot.filter;
      if (!this.started) slot.gain = slot.target;
      // A previously silent source starts in the destination perspective.
      if (slot.from === 0) slot.filter = slot.filterFrom = slot.filterTarget;
    }
    this.activeSlots = this.slots.filter((slot) => slot.gain !== 0 || slot.target !== 0);
    this.thunder.near(weather ? levels.thunder ?? 0 : 0);
  }

  /** Add the stage bed to the output while advancing the sample-accurate mix transition. */
  tick(out: Float64Array, gain: number): void {
    this.started = true;
    let blend = 1;
    const fading = this.position < this.duration;
    if (fading) {
      blend = ++this.position / this.duration;
      this.legacyGain = blend === 1 ? this.legacyTarget : this.legacyFrom + (this.legacyTarget - this.legacyFrom) * blend;
    }
    let left = 0;
    let right = 0;
    for (let i = 0; i < this.activeSlots.length; i++) {
      const slot = this.activeSlots[i];
      if (fading) {
        slot.gain = blend === 1 ? slot.target : slot.from + (slot.target - slot.from) * blend;
        slot.filter = blend === 1 ? slot.filterTarget : slot.filterFrom + (slot.filterTarget - slot.filterFrom) * blend;
      }
      if (slot.gain <= 0) continue;
      const field = slot.field, rest = field ? field.rest : 1;
      if (field) {
        field.tick(slot.filter);
        const g = slot.gain * slot.level;
        left += field.left * g; right += field.right * g;
        if (rest === 0) { slot.level += (slot.levelTarget - slot.level) * (this.balanced ? 15 : 32) / this.sr; continue; }
      }
      const input = slot.source.tick() * rest;
      if (input === 0) {
        if (slot.fast === 0 && slot.slow === 0 && slot.dc === 0) continue;
        // Sleep settled filter tails during the long gaps in sparse beds.
        if (Math.abs(slot.fast) + Math.abs(slot.slow) + Math.abs(slot.dc) < 1e-12) {
          slot.fast = slot.slow = slot.dc = 0;
          continue;
        }
      }
      slot.fast += (input - slot.fast) * slot.filter;
      slot.slow += (slot.fast - slot.slow) * slot.filter;
      slot.dc += (slot.slow - slot.dc) * this.dcPole;
      slot.level += (slot.levelTarget - slot.level) * (this.balanced ? 15 : 32) / this.sr;
      const dry = (slot.slow - slot.dc) * slot.gain * slot.level;
      const pan = slot.source.pan;
      left += dry * (1 - Math.max(0, pan) * 0.67);
      right += dry * (1 + Math.min(0, pan) * 0.67);
    }
    if (fading && this.position === this.duration) {
      this.activeSlots = this.activeSlots.filter((slot) => slot.target !== 0);
    }
    out[0] += headroom(left) * gain;
    out[1] += headroom(right) * gain;
  }
}

/** Unity below the knee. Smooth occasional crests without blocking low-level detail. */
function headroom(sample: number): number {
  const over = Math.abs(sample) - 0.29;
  if (over <= 0) return sample;
  return Math.sign(sample) * (0.29 + over / (1 + over / 0.19));
}
