// Animals that join the ride. Each one plays a single note of the chord the recording is playing, on a real recorded
// instrument, and moves with it. With nobody beside you nothing here sounds. This is also where the pace of the music is
// kept, for the picture: how fast the song goes, where its beat is and how strong it is now.
import { Rng } from '../core/rng';
import type { Bed } from './bed';
import { FdnReverb } from './primitives';
import { pickZone, type SampleBank, SamplerVoice, type Zone } from './sampler';
import { MAX_MIDI } from './soft';

export type FriendVoice = 'piano' | 'strings' | 'flute' | 'clarinet';
/** `level`: how loud, 0..4, 1 as ever; it follows softly. `now`: play at once, a finger asked. */
export interface FriendAsk { slot: number; voice: FriendVoice | null; pan: number; level?: number; now?: boolean }
/** What somebody makes an animal play besides its long notes. `taps`: a rhythm it learns, seconds from the first tap. `with`: the slot of another one, the two
 *  take turns for so many `seconds`. `up`: a finger leads it, -1 low .. 1 high, null: it lets go. All of it on notes of the chord, as loud as its other notes. */
export interface Figure { slot: number; taps?: readonly number[]; with?: number; seconds?: number; up?: number | null }
/** `beat`: beats of music so far. It only ever goes forward, on the recording's own beat where it has one. `energy` 0..1. */
export interface Pace { bpm: number; beat: number; energy: number }

export const SLOTS = 5;
/** Where each friend's note lies, low to high, and how far each instrument reaches. */
const PLACE = [[43, 55], [52, 64], [59, 70], [64, 74], [67, MAX_MIDI]];
const REACH: Record<FriendVoice, [number, number]> = { piano: [40, 74], strings: [43, 74], clarinet: [50, 74], flute: [60, MAX_MIDI] };
/** What a note is above the root: the root itself, third, fifth, or a colour. How gladly each friend takes it. */
const kind = (above: number) => above === 0 ? 0 : above === 3 || above === 4 ? 1 : above === 7 ? 2 : 3;
const TASTE = [[0, 4, 2.5, 6], [2, .3, 0, 2.5], [1.2, 0, .8, 1], [1.5, 1, 1, 0], [1, .6, .8, .3]];
/** dB under the recording: one friend, and how much each steps back for every other. */
const UNDER = 9.8, SHARE = .7;
/** Seconds: a friend that leaves is silent after this, and all of them once no animal carries the song. */
export const LEAVE = 1.3;
const QUIET = .4;
/** Two notes never begin closer together than this, unless a finger asked. */
const APART = .12;
const VOICES = 4, STEP = 8;
/** A rhythm it was taught comes again this often, then it goes back to its own ways. Its notes stand no closer than this, and there are no more of them. */
const AGAIN = 10, CLOSEST = .11, TAPS = 12;
/** How a little line rises and falls, in half steps; every note of it still goes to the nearest one of the chord. */
const LINE = [0, 3, 7, 4, 0, 5, 9, 5], CALL = [0, 4, 7, 3], REPLY = [7, 4, 0, 4];
/** Seconds between two notes while a finger leads it, and how far it has to be led for a new one. */
const LED = .26, LEAP = 2;
const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
/** From a song for sleep to one for running. */
const slowToFast = (bpm: number, slow: number, fast: number) => slow + (fast - slow) * clamp((bpm - 48) / 72);

interface Measure { level: number; skip: number }
const measured = new WeakMap<Zone, Measure>();
/** How loud a recording is, so that every note stands the same, and where a bowed or blown one has woken up. */
function measure(z: Zone, plucked: boolean): Measure {
  let m = measured.get(z);
  if (m) return m;
  const rms = (a: number, b: number) => { let s = 0, n = 0; for (let i = Math.max(0, a | 0); i < Math.min(z.data.length, b); i += 3) { s += z.data[i] * z.data[i]; n++; } return Math.sqrt(s / Math.max(1, n)); };
  const level = Math.max(.02, plucked ? rms(0, .5 * z.rate) : rms(z.loopStart ?? .5 * z.rate, z.loopEnd ?? z.data.length));
  let skip = 0;
  if (!plucked) while (skip < .9 && rms(skip * z.rate, (skip + .06) * z.rate) < level * .55) skip += .03;
  measured.set(z, m = { level, skip });
  return m;
}

class Tone {
  s: SamplerVoice;
  midi = 0;
  from = 0;
  until = 0;
  norm = 0;
  /** How loud it should come out of the sampler, and how loud it does: a held recording swells by itself, up to twice its height. */
  due = 0;
  pow = 0;
  sum = 0;
  g = 0;
  step = 0;
  swells = false;
  constructor(sr: number) { this.s = new SamplerVoice(sr); }
}

class Friend {
  monitor = 1;
  voice: FriendVoice | null = null;
  pan = 0;
  side = 0;
  lowL = 0;
  lowR = 0;
  pole = 1;
  /** How loud it is, and how loud it is to be. */
  size = 1;
  due = 1;
  /** 0..1: here, or on its way out. */
  here = 0;
  /** Its note, also while it breathes. */
  midi = -1;
  again = 0;
  next = 0;
  /** A finger asked for this one, or it is its turn in the run after a third has joined. */
  now = false;
  run = false;
  waits = 0;
  /** A little line it plays: when its notes begin, in seconds from its start; which one is next; how high they lie; how long until it comes again, and how often. */
  line: number[] = []; from = 0; at = 0; shape = LINE; base = 60; round = 0; left = 0;
  /** Where a finger holds it, -1..1, and when it last got a new note. */
  up: number | null = null; led = -9;
  tones: Tone[];
  cur?: Tone;
  heard = 0;
  sum = 0;
  constructor(sr: number) { this.tones = Array.from({ length: VOICES }, () => new Tone(sr)); }
}

export class Friends {
  readonly audible = new Float32Array(SLOTS).fill(1);
  spatial = false;
  referenceL = 0;
  referenceR = 0;
  /** An animal carries the song. */
  on = false;
  /** The Animals fader. */
  touch = 1;
  /** 0..1, how strongly each one sounds now. */
  readonly level = [0, 0, 0, 0, 0];
  readonly pace: Pace = { bpm: 60, beat: 0, energy: .5 };
  left = 0;
  right = 0;
  /** Every note begun so far, for the tests. */
  begun?: (slot: number, midi: number, now: number) => void;
  private all: Friend[];
  private rng: Rng;
  private room: FdnReverb;
  private wet = new Float64Array(2);
  private send = 0;
  private odd = false;
  private clock = 0;
  private count = 0;
  private lastAttack = -9;
  private e?: number;
  private edge = false;
  private wasLive = false;
  private near = 0;
  private far = 0;
  private heardFor = 0;
  private pow = 0;
  private lp = 0;
  private readonly pole: number;
  private gain = 0;
  private goal = 0;
  private open = 0;
  private busy = false;
  private tail = 0;

  constructor(private sr: number, seed: number) {
    this.rng = new Rng(seed ^ 0x51ab7e);
    this.all = PLACE.map(() => new Friend(sr));
    this.room = new FdnReverb(sr / 2);
    this.room.feedback = .8;
    this.room.setDamping(2600);
    this.pole = 1 - Math.exp(-2 * Math.PI * 130 / sr);
  }

  /** Somebody is there, or is still fading out. */
  get active(): boolean { return this.busy; }
  private get many(): number { let n = 0; for (const f of this.all) if (f.voice) n++; return n; }

  ask({ slot, voice, pan, level = 1, now }: FriendAsk): void {
    const f = this.all[slot];
    if (!f) return;
    f.pan = clamp(pan, -1, 1) * .7;
    f.due = clamp(level, 0, 4);
    if (voice && voice === f.voice && now) { f.now = true; f.next = this.clock; }
    if (voice === f.voice) return;
    f.line = []; f.up = null;
    f.voice = voice; if (f.here <= 0) f.size = f.due;
    if (!voice) return;
    if (f.here <= 0) f.midi = -1;
    f.now = true; f.run = false; f.again = f.waits = 0;
    f.next = this.clock;
    this.busy = true;
    // The third one, and each after it: the others answer from the lowest up, one after the other.
    if (this.many < 3) return;
    const gap = clamp(30 / this.pace.bpm, .16, .3);
    let k = 1;
    for (const o of this.all) if (o !== f && o.voice && !o.now) { o.run = true; o.next = this.clock + gap * k++; }
  }

  /** Teaches one a rhythm, lets two of them take turns, or leads one up and down. */
  figure({ slot, taps, with: other, seconds = 16, up }: Figure): void {
    const f = this.all[slot], o = other === undefined ? undefined : this.all[other], { bpm } = this.pace; if (!f?.voice) return;
    if (up !== undefined) {
      f.up = up === null ? null : clamp(up, -1, 1); if (up === null) return;
      f.line = []; if (f.midi < 0 || Math.abs(this.led(f) - f.midi) > LEAP && this.clock - f.led > LED) { f.now = true; f.next = f.led = this.clock; }
    }
    if (taps && taps.length > 1) {
      const line: number[] = []; for (const t of taps) if (line.length < TAPS && (!line.length || t - taps[0] - line[line.length - 1] >= CLOSEST)) line.push(t - taps[0]);
      this.sing(f, slot, line, LINE, 0, Math.max(line[line.length - 1] + 2.6, 8 * 60 / bpm), AGAIN);
    }
    if (o?.voice) {
      // One asks, the other answers in the same steps, and the last note they play together.
      const e = bpm < 84 ? 30 / bpm : 60 / bpm, round = 8 * e, times = Math.max(1, Math.round(seconds / round));
      if (o === f) this.sing(f, slot, [0, e, 2 * e, 3 * e, 4 * e, 6 * e], LINE, 0, round, times);
      else { this.sing(f, slot, [0, e, 2 * e, 6 * e], CALL, 0, round, times); this.sing(o, other!, [3 * e, 4 * e, 5 * e, 6 * e + .03], REPLY, 0, round, times); }
    }
  }
  private sing(f: Friend, slot: number, line: number[], shape: number[], wait: number, round: number, times: number): void {
    const [min, max] = REACH[f.voice!], [lo, hi] = PLACE[slot]; f.line = line; f.shape = shape; f.at = 0; f.from = this.clock + wait; f.round = round; f.left = times; f.base = clamp((lo + hi) / 2 - 3, min, max - 8); f.up = null; f.run = false;
  }
  /** The height a finger asks for, on this instrument. */
  private led(f: Friend): number { const [min, max] = REACH[f.voice!]; return min + (max - min) * ((f.up ?? 0) + 1) / 2; }

  /** The recording as it is heard, to stand under it. */
  hear(l: number, r: number): void {
    const x = (l + r) * .5;
    this.lp += this.pole * (x - this.lp);
    this.pow += (x - this.lp) * (x - this.lp);
  }

  /** Every few samples, `n` of them. */
  ease(n: number, bed: Bed, bank: SampleBank, playing: boolean, tide: number, tempo: number): void {
    const dt = n / this.sr, live = bed.piece >= 0;
    const now = this.pow / n; this.pow = 0;
    if (live && playing) {
      this.heardFor += dt;
      this.near += (now - this.near) * Math.max(dt / 1.2, Math.min(1, dt / this.heardFor));
      this.far += (now - this.far) * Math.max(dt / 12, Math.min(1, dt / this.heardFor));
    } else this.heardFor = Math.min(this.heardFor, .5);
    this.keepTime(dt, bed, playing, tide, tempo);
    if (!this.busy) return;
    this.clock += dt;
    // Where the recording almost stops, a friend goes softer with it, but does not vanish.
    const loud = live && this.heardFor > .15 ? Math.sqrt(Math.max(this.near, this.far * .12)) : this.gain > 0 ? 0 : .05;
    const many = this.many;
    if (loud > 0) this.goal = loud * 10 ** (-(UNDER + SHARE * Math.max(0, many - 1)) / 20);
    this.gain = this.gain > 0 ? this.gain + (this.goal - this.gain) * Math.min(1, dt / .5) : this.goal;
    this.open = clamp(this.open + (this.on && playing ? dt / .15 : -dt / QUIET));
    if (this.count++ % STEP === 0) this.think(bed, bank, playing && this.on, live);
    let any = false;
    for (let i = 0; i < SLOTS; i++) {
      const f = this.all[i];
      f.here = clamp(f.here + (f.voice ? dt / (this.spatial ? .24 : .05) : -dt / (this.spatial ? .32 : LEAVE)));
      if (f.here <= 0 || this.open <= 0) for (const t of f.tones) t.s.active = false;
      f.monitor += (this.audible[i] - f.monitor) * Math.min(1, dt / .065);
      f.size += (f.due - f.size) * Math.min(1, dt / (this.spatial ? .075 : .25));
      if (this.spatial) {
        f.side += (f.pan - f.side) * Math.min(1, dt / .075);
        f.pole = 1 - Math.exp(-2 * Math.PI * (650 + 8700 * Math.min(1, f.size / 2.8) ** 2) / this.sr);
      }
      let sounds = false;
      for (const t of f.tones) {
        if (!t.s.active) continue;
        sounds = true;
        // A long note grows a little to its middle and leans back, like a breath.
        let to = t.norm;
        if (t.swells) {
          if (!t.s.releasing) t.pow += (t.sum / n - t.pow) * Math.min(1, dt / .3);
          const u = clamp((this.clock - t.from) / (t.until - t.from));
          to *= (.74 + .26 * Math.sin(Math.PI * Math.min(1, u * 1.05))) * clamp(t.due / Math.sqrt(t.pow + 1e-12), .4, 1.4);
        }
        t.sum = 0;
        t.step = (to - t.g) / n;
      }
      const size = Math.sqrt(f.sum / n); f.sum = 0;
      f.heard += (size - f.heard) * Math.min(1, dt / (size > f.heard ? .03 : .16));
      this.level[i] = clamp(f.heard * f.here * Math.min(1.4, f.size) * this.open * Math.min(1, this.touch * 4) * .75);
      if (f.voice || sounds) any = true;
      else if (f.heard < .001) { f.heard = this.level[i] = 0; f.cur = undefined; }
    }
    this.tail = any ? 3.5 : this.tail - dt;
    if (this.tail <= 0) { this.busy = false; this.gain = this.open = 0; this.left = this.right = 0; this.level.fill(0); }
  }

  /** The beat runs on by itself and leans towards the recording's own, so it never jumps when a new piece comes in. */
  /** What this moment asks for (core/lean.ts): how fast they go where the recording has no beat of its own, and how much they play. */
  lean = { tempo: 1, energy: 0 };
  private keepTime(dt: number, bed: Bed, playing: boolean, tide: number, tempo: number): void {
    const p = this.pace, to = bed.bpm ?? (bed.steps ? tempo : (bed.tempo || tempo) * this.lean.tempo), its = bed.beats;
    p.bpm = p.beat ? p.bpm + (to - p.bpm) * Math.min(1, dt / 1.2) : to;
    if (playing) {
      let lean = 0;
      if (its !== undefined) { lean = its - p.beat; lean -= Math.round(lean); }
      p.beat += dt * p.bpm / 60 * (1 + clamp(lean * 1.2, -.25, .25));
    }
    // What is strong for this recording is only known once some of it has been heard.
    const energy = clamp(.15 + .7 * tide + 1.2 * this.lean.energy + .4 * (playing ? bed.swell * Math.min(1, this.heardFor / 10) : -1));
    p.energy += (energy - p.energy) * Math.min(1, dt / .5);
  }

  private think(bed: Bed, bank: SampleBank, playing: boolean, live: boolean): void {
    const e = bed.eighths(), fit = bed.fit();
    this.edge = e !== undefined && e !== this.e;
    this.e = e;
    // Between two songs nobody holds on to the old one, and they come back in one by one.
    if (live !== this.wasLive) {
      this.wasLive = live;
      let k = 0;
      for (const f of this.all) if (!f.now && !f.run) f.next = Math.max(f.next, this.clock + .4 + .35 * k++);
    }
    for (let i = 0; i < SLOTS; i++) {
      const f = this.all[i], cur = f.cur?.s.active && !f.cur.s.releasing ? f.cur : undefined;
      if (cur && (!playing || !f.voice || !fit.includes(cur.midi % 12) || (!live && this.clock - cur.from > 2.5))) {
        cur.s.stop();
        if (!f.run) f.next = Math.min(f.next, this.clock + this.rng.range(.03, .3));
      } else if (cur && cur.swells && this.clock >= cur.until) cur.s.stop();
      if (!playing || !f.voice) continue;
      if (f.line.length) { if (live) this.sings(i, f, bed, bank); continue; }
      if (this.clock < f.next) continue;
      if (!live && !f.now && !f.run) continue;
      if (!f.now) {
        if (this.clock - this.lastAttack < APART) continue;
        if (f.voice === 'piano' && !f.run && e !== undefined) {
          if (!this.edge) continue;
          // On the beat, and in a calm moment if one comes soon.
          if ((e & 1) || (bed.swell > .3 && f.waits < 4)) { f.waits++; continue; }
        }
      }
      this.play(i, f, bed, bank);
    }
  }

  /** The next note of its little line, exactly when it is due: the steps between them stay as they were tapped. */
  private sings(i: number, f: Friend, bed: Bed, bank: SampleBank): void {
    if (this.clock < f.from + f.line[f.at]) return;
    const next = f.at + 1 < f.line.length ? f.line[f.at + 1] - f.line[f.at] : 1.9;
    this.play(i, f, bed, bank, Math.max(.16, next * .92), f.base + f.shape[f.at % f.shape.length]);
    if (++f.at < f.line.length) return;
    f.at = 0; if (--f.left <= 0) { f.line = []; f.next = this.clock + 2.4; return; }
    // It begins again on the beat.
    const { bpm, beat } = this.pace, wait = f.from + f.round - this.clock, late = beat + wait * bpm / 60; f.from = this.clock + wait + (f.shape === LINE ? (Math.ceil(late - .05) - late) * 60 / bpm : 0);
  }

  /** The note everything else stands on: the one with the fullest chord above it. */
  private rootOf(set: number[], home: number): number {
    let best = set[0], most = -1;
    set.forEach((r, i) => {
      const has = (d: number) => set.includes((r + d) % 12);
      const score = (has(7) ? 3 : 0) + (has(4) || has(3) ? 2 : 0) + (r === home ? .8 : 0) - i * .3;
      if (score > most) { most = score; best = r; }
    });
    return best;
  }

  /** How long a note goes on fitting from now, up to `most` seconds. */
  private rings(bed: Bed, pc: number, most: number): number {
    for (let t = .25; t < most; t += .25) if (!bed.fit(bed.time + t).includes(pc)) return t - .25;
    return most;
  }

  private choose(i: number, voice: FriendVoice, bed: Bed, need: number, wish?: number): [midi: number, rings: number] {
    const set = bed.fit(), root = this.rootOf(set, bed.home[0]), f = this.all[i], [min, max] = REACH[voice];
    let [lo, hi] = wish === undefined ? PLACE[i] : [wish - 5, wish + 5];
    // An instrument that does not reach down there plays higher.
    while (Math.min(hi, max) - Math.max(lo, min) < 8 && hi < max + 5) { lo += 5; hi += 5; }
    lo = Math.max(lo, min); hi = Math.min(hi, max);
    const ring = new Map(set.map(pc => [pc, this.rings(bed, pc, need)]));
    for (;; lo = Math.max(min, lo - 3), hi = Math.min(max, hi + 3)) {
      let best = -1, least = Infinity;
      for (let m = lo; m <= hi; m++) {
        const pc = m % 12;
        if (!set.includes(pc)) continue;
        let cost = TASTE[i][kind((pc - root + 12) % 12)] + .05 * Math.abs(m - (lo + hi) / 2) + 6 * (1 - ring.get(pc)! / need);
        if (wish !== undefined) cost = .9 * Math.abs(m - wish) + 4 * (1 - ring.get(pc)! / need); else if (f.midi >= 0) { const leap = Math.abs(m - f.midi); cost += .35 * leap + (leap > 7 ? 1 : 0); }
        if (m === f.midi && i > 1 && wish === undefined) cost += .5 * Math.max(0, f.again - 1);
        for (let k = 0; k < SLOTS; k++) {
          const o = this.all[k];
          if (k === i || !o.voice || o.midi < 0 || !set.includes(o.midi % 12)) continue;
          const d = Math.abs(o.midi - m), low = Math.min(o.midi, m) < 60;
          if (o.midi % 12 === pc) cost += 3.5;
          if (d === 0) cost += 12;
          else if (d <= 2) cost += low || d === 1 ? 14 : 8;
          else if (d <= 4 && Math.max(o.midi, m) < 55) cost += 6;
        }
        if (cost < least) { least = cost; best = m; }
      }
      if (best >= 0) return [best, ring.get(best % 12)!];
      if (lo <= min && hi >= max) return [bed.snap((min + max) >> 1), 1];
    }
  }

  /** `short`: so many seconds, a note of a little line. `wish`: about so high. */
  private play(i: number, f: Friend, bed: Bed, bank: SampleBank, short?: number, wish = f.up === null ? undefined : this.led(f)): void {
    const voice = f.voice!, zones = bank[voice];
    // Never a made-up sound in its place: it waits for its instrument.
    if (!zones?.length) return;
    const { bpm, energy } = this.pace, piano = voice === 'piano';
    const long = short ?? (piano ? 1.4 : slowToFast(bpm, 8.5, 4) * (1.2 - .4 * energy) * this.rng.range(.9, 1.1));
    const [midi, rings] = this.choose(i, voice, bed, long, wish), t = f.tones.find(o => !o.s.active);
    if (!t) return;
    // Where the harmony is about to turn, a long note would be cut short: rest until it has.
    if (short === undefined && !piano && !f.now && !f.run && rings < slowToFast(bpm, 3.2, 1.8) && f.waits < 8) { f.waits++; f.next = this.clock + .4; return; }
    // A held note is on its way out before the harmony leaves it.
    const hold = short !== undefined ? clamp(rings - .1, .14, short) : piano ? Math.min(2.4, Math.max(.5, rings - .1)) : clamp(rings - .45, .5, long);
    if (f.cur?.s.active && !f.cur.s.releasing) f.cur.s.stop();
    const zone = pickZone(zones, midi), m = measure(zone, piano);
    t.s.start(voice, zone, midi, .86, piano || f.now || short !== undefined ? .06 : f.run ? .16 : Math.min(hold * .45, voice === 'strings' ? 1.5 : .8),
      hold, piano ? 1.5 : short !== undefined ? .5 : hold < long * .6 ? 1 : 1.7, this.spatial ? 0 : f.pan, piano ? .45 : .5, 7, 0);
    if (!piano) t.s.skip(m.skip);
    t.swells = !piano;
    t.midi = midi; t.from = this.clock; t.until = this.clock + hold;
    // The sampler plays a full note at .8 of the recording, and its tone filter takes a little more.
    t.due = m.level * .72; t.pow = t.due * t.due; t.sum = 0;
    t.norm = (piano ? 1.2 : 1) / t.due; t.g = t.norm * (piano ? 1 : .74);
    f.again = midi === f.midi ? f.again + 1 : 0;
    f.midi = midi; f.cur = t; f.waits = 0;
    this.begun?.(i, midi, bed.time);
    if (short !== undefined) { this.lastAttack = this.clock; f.now = f.run = false; return; }
    // When it sounds again: a bow turns, a breath is taken, a hand waits.
    const eighth = 30 / bpm;
    if (piano) {
      const wait = slowToFast(bpm, 6, 2.6) * (1.25 - .5 * energy);
      f.next = this.clock + (this.e === undefined ? wait * this.rng.range(.85, 1.15) : Math.max(4, 2 * Math.round(wait / eighth / 2)) * eighth - eighth * .5);
    } else f.next = this.clock + hold + (voice === 'strings' ? -Math.min(.5, hold * .2) : slowToFast(bpm, 1.8, .5) * this.rng.range(.7, 1.3));
    this.lastAttack = this.clock;
    f.now = f.run = false;
  }

  tick(): void {
    let l = 0, r = 0, refL = 0, refR = 0;
    for (let i = 0; i < SLOTS; i++) {
      const f = this.all[i];
      if (f.here <= 0) continue;
      let a = 0, b = 0;
      for (const t of f.tones) {
        if (!t.s.active) continue;
        t.s.tick();
        t.g += t.step;
        const x = t.s.outL, y = t.s.outR;
        t.sum += (x * x + y * y) * .5;
        a += x * t.g; b += y * t.g;
      }
      f.sum += (a * a + b * b) * .5;
      const h = f.here * f.here * f.size * f.monitor;
      if (this.spatial) {
        f.lowL += (a - f.lowL) * f.pole;
        f.lowR += (b - f.lowR) * f.pole;
        a = f.lowL * Math.sqrt(1 - f.side);
        b = f.lowR * Math.sqrt(1 + f.side);
        refL += a; refR += b;
      }
      l += a * h; r += b * h;
    }
    const g = this.gain * this.open * Math.min(this.spatial ? 2 : 1.5, this.touch);
    const ref = this.gain * this.open * .62 * 2.398;
    this.referenceL = refL * ref;
    this.referenceR = refR * ref;
    l *= g; r *= g;
    this.send += (l + r) * .25;
    if ((this.odd = !this.odd)) { this.room.tick(this.send, this.wet); this.send = 0; }
    const wet = .5 * this.open;
    this.left = l + wet * this.wet[0];
    this.right = r + wet * this.wet[1];
  }
}
