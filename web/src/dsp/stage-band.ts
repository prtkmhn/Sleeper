import garden from '../../../shared/garden.json';
import { openingMotif, type EchoPoint, type WorldMusic } from './composer';
﻿import type { ConductCmd, Stage, StageInstrument } from '../core/stage';
import type { LayerTrims, Part } from '../core/types';
import { PARTS, type Lives, type Parts, type Voice } from '../core/voices';
import { type Lean, NO_LEAN } from '../core/lean';
import { phraseRoot, songMidi } from './soft';
import { scaleNote } from '../core/music';
import { voiceLead } from './voice-leading';
import { LIMITS, type Bed } from './bed';
import type { EngineTelemetry } from './engine';
import { FdnReverb } from './primitives';
import type { SampleBank } from './sampler';
import { StageNote } from './stage-note';
import { Place, Rotation } from './rotation';
import { breathAt, chance, fullness, motifs, scoreFor, songAt, subdivision, tempoAt } from './score';

const levels: Record<StageInstrument, number> = {
  piano: 1, strings: 0.42,
  beat: 0.23, synth: 0.095, flute: 0.72,
};
/** How far apart the two sides of the reverb tail stand. */
const ROOM_WIDTH = 1.7;
const rooms = {
  abyss: [0.89, 2200, 0.44, 0.19], kelp: [0.69, 3400, 0.29, 0.42],
  lagoon: [0.75, 6200, 0.28, 0.72], coral: [0.62, 5200, 0.25, 0.62],
};
// Static trims leave the musical dynamics intact. Dry-bus corrections precede the room.
const mix: Record<string, number> = {
  sleep: 0.95, lullaby: 0.93, hibernation: 0.95, odyssey: 0.84,
  study: 1.13, relax: 1.12, rain: 1.12, nature: 1.14,
  focus: 1, deeperfocus: 0.98, uplift: 1.02, recovery: 0.82,
  move: 0.84, wake: 1.18, ocean: 1.15, skipping: 1.05,
};
const trims: Record<string, LayerTrims> = {
  sleep: { bells: 0.7 }, lullaby: { bells: 0.65 }, hibernation: { bells: 0.4 }, odyssey: { bells: 0.48, arp: 1.14 },
  deeperfocus: { pad: 0.82, pulse: 0.84, arp: 1.24 }, recovery: { bells: 1.45 }, rain: { bells: 1.23 },
  nature: { bells: 1.1 }, relax: { pad: 0.9, bells: 1.2 }, wake: { arp: 1.95 }, skipping: { bells: 1.1 }, move: { pulse: 1.15 }, uplift: { arp: 1.25 },
};
const block = 32;
// Two bars of an improvised line, in eighth notes: say it, say it again, answer, come home.
const riffs = [[1, 1, 0, 1, 1, 0, 1, 0], [1, 0, 1, 1, 1, 0, 1, 0], [1, 1, 1, 0, 1, 0, 1, 1], [1, 0, 0, 1, 1, 1, 0, 1]];
const slowRiffs = [[1, 0, 1, 0, 1, 0, 0, 0], [1, 0, 0, 1, 0, 0, 1, 0], [1, 0, 0, 0, 1, 0, 1, 0], [1, 0, 1, 0, 0, 0, 1, 0]];
const homeRiff = [1, 0, 1, 0, 1, 0, 0, 0];

/** One animal in front: its line is made up on the spot. Held under a finger it has no end. */
interface Feature { seat: Seat; from: number; until: number; line: number[]; seed: number; at?: number }
/** Over a bed: how far the one in front rises and the others step back, and how fast, in dB a second. */
const FRONT = 3, BACK = -3, STEP = 2, RETURN = 0.75;

class Seat {
  pool: StageNote[];
  active = 0;
  density = 0;
  joined = false;
  last = -Infinity;
  rotation?: Rotation;
  place: Place;
  gain = 1;
  swell = 1;
  rate = 1;
  energy = 0;
  auditionUntil = 0;
  /** Over a bed: dB in front of (+) or behind (-) its usual place, and the last pitch it sang. */
  lift = 0;
  front = 1;
  sung = 0;
  /** How full the song must be before this part plays. The bed under the others is the last to leave. */
  need = 0;
  constructor(sr: number, readonly part: Part, readonly inst: StageInstrument, orbit: number) {
    this.pool = Array.from({ length: 16 }, () => new StageNote(sr));
    this.place = new Place(sr);
    if (orbit >= 0) this.rotation = new Rotation(sr, orbit);
  }
}

export class StageBand {
  readonly score;
  readonly seats: Seat[];
  private clock = 0;
  private tick = 0;
  private remaining = 0;
  private previous: number[] = [];
  private resonance?: Seat;
  private room: FdnReverb;
  private wet = new Float64Array(2);
  private send = 0;
  private pending: { at: number, seat: Seat, step: number, pan: number, echo?: number, echoPoint?: EchoPoint, theme?: boolean }[] = [];
  private scale = 1;
  private tempoLift = 1;
  private solo: Part | null = null;
  private hush = false;
  private master = 1;
  private sub = 0;
  private nextJoin = 0;
  private entering = true;
  private full = -1;
  private lpL = 0;
  private lpR = 0;
  private open = 1;
  private flutter = 0;
  private features: Feature[] = [];
  /** The recorded music under this song, while there is any. Without it everything here plays as written. */
  bed?: Bed;
  private hadBed?: Bed;
  private bedLift = 0;
  private deep = 0;
  private turn?: Seat;
  private turns = 0;
  private eighth = NaN;
  /** 0 calm, .5 as written, 1 full. Set by the engine, so it outlives a change of song. */
  tide = 0.5;
  /** The hour, the weather, your heart, a guided session. */
  lean: Readonly<Lean> = NO_LEAN;
  private level = -1;
  seed = 0;
  bpm: number;
  cadence?: number;
  bank: SampleBank = {};
  trims: LayerTrims = {};
  parts: Parts = {};
  lives: Lives = {};
  rates: Partial<Record<Part, number>> = {};
  left = 0;
  right = 0;

  constructor(readonly stage: Stage, private sr: number, private meter: EngineTelemetry) {
    const score = this.score = scoreFor(stage);
    this.bpm = score.bpm;
    this.seats = score.order.map((k, i) => new Seat(sr, k, score.instruments[k]!, stage.spatial ? i : -1));
    [...this.seats].sort((a, b) => +(b.part === 'pad' || b.part === 'bass') - +(a.part === 'pad' || a.part === 'bass'))
      .forEach((s, i) => { s.need = i * 0.16; });
    // A pitched desk carries the room's quiet sympathetic resonance on
    // arrangements without a dedicated held bass or strings part.
    if(!score.order.includes('pad') && !score.order.includes('bass'))
      this.resonance=this.seats.find(s=>s.inst!=='beat');
    this.room = new FdnReverb(sr / 2);
    const [feedback, hz] = rooms[stage.world];
    this.room.feedback = feedback;
    this.room.setDamping(hz);
    meter.key = meter.breath = 0;
    meter.joining = meter.featured = undefined;
    meter.waiting = score.order.slice();
    // Round 4's opening cell, voiced on the stage lead in the stage key.
    const key=garden.realms[stage.world].music as keyof typeof garden.worldMusic;
    const music=garden.worldMusic[key] as WorldMusic;
    const motif=openingMotif(music);
    const beats=motif.dur.reduce((a,b)=>a+b,0);
    const beat=Math.min(3.25/beats,Math.max(2.25/beats,60/(this.bpm*music.pace)));
    const seat=this.seats.find(s=>s.inst!=='beat')??this.seats[0];
    let at=.9; // leave the first attack clear for an immediate user cue
    motif.deg.forEach((step,i)=>{
      this.pending.push({at:at*sr,seat,step:step+music.register*score.scale.length,pan:0,theme:true});
      at+=motif.dur[i]*beat;
    });
  }

  private note(s: Seat, midi: number, vel: number, pan: number, hold: number, drum = 0, sustain = false, direct = false, color?: StageInstrument) {
    if (s.active >= s.pool.length || (!this.trimsEnabled(s) && this.clock >= s.auditionUntil)) return;
    const life = this.lives[s.part as Voice];
    if (life && !direct) {
      pan *= 0.85;
    }
    const inst = color??s.inst;
    midi = songMidi(midi);
    const sampled = inst !== 'beat' && inst !== 'synth';
    let soft = 0;
    if (this.bed) {
      if (inst === 'beat') soft = 0.06;
      else {
        midi = songMidi(this.bed.snap(midi));
        this.bed.count();
        soft = !sustain ? 0.07 : hold === Infinity ? 1.5 : 0.38;
      }
    }
    const base = sampled && !this.bank[inst]?.length ? (sustain ? 0.11 : 0.25) : levels[inst];
    if (!sampled || this.bank[inst]?.length) vel *= trims[this.stage.id]?.[s.part] ?? 1;
    s.pool[s.active].direct = direct;
    s.pool[s.active++].start(this.bank, inst, midi, vel * base, pan, sustain, hold, drum, rooms[this.stage.world][3], soft);
    s.last = this.clock;
    this.meter.hits[PARTS.indexOf(s.part)]++;
    this.meter.notes++;
  }
  private trimsEnabled(s: Seat) { return (this.trims[s.part] ?? 1) > 0; }

  private play(s: Seat, i: number, first = false) {
    if (this.bed) return this.accompany(this.bed, s, i, first);
    const { root, scale } = this.score;
    const [calls, shape, answers, progression] = motifs[this.stage.id];
    const bar = Math.floor(i / 16), slot = i % 16;
    // Every four bars the players look at each other and choose how to say it this time.
    const phrase = Math.floor(bar / 4), turnOf = (k: number) => phrase ? chance(this.seed + phrase * 17 + k) : 1;
    const degree = progression[turnOf(0) < 0.35 ? [0, 2, 1, 3][bar % 4] : bar % 4];
    const beat = 60 / this.bpm;
    const pitch = (d: number) => scaleNote(root, scale, d);
    if(s===this.resonance && (first || slot===0)){
      for(let k=0;k<s.active;k++) s.pool[k].releaseChord();
      this.previous=voiceLead(this.previous,[pitch(degree),pitch(degree+2)],42,63);
      for(const key of this.previous){
        if(s.active===s.pool.length) break;
        const n=s.pool[s.active++];
        n.direct=false;
        n.start(this.bank,'synth',key,.009,0,true,Infinity,0,rooms[this.stage.world][3]);
      }
    }
    if (s.part === 'pad' || s.part === 'bass') {
      const span = this.stage.breath ? 4 : 16;
      if (!first && slot % span) {
        // In Ocean the humpback is the entire cast. Let one desk answer the
        // swell, resolving down to a chord tone before the next wave.
        if (this.stage.id === 'ocean' && (slot === 8 || slot === 11))
          this.note(s, pitch(degree + (slot === 8 ? 3 : 2)) + 12, 0.72, 0.25, beat * 1.4, 0, true);
        return;
      }
      for (let k = 0; k < s.active; k++) s.pool[k].releaseChord();
      const low = s.part === 'bass';
      const chord = low ? [pitch(degree) - 12] : (scale.length === 5 ? [0, 2, 3] : [0, 2, 4]).map(d => pitch(degree + d)).slice(0, this.full < 0.24 ? 2 : 3);
      const rain = this.stage.id === 'rain';
      this.previous = voiceLead(this.previous, chord, low || rain ? 35 : 43, low || rain ? 55 : 68);
      this.previous.forEach((m, k) => this.note(s, m, low ? 1.4 : 0.85 - 0.08 * k, (k - 1) * 0.18, Infinity, 0, true));
      // A full song opens the harmony upward: strings divide, low strings gain their octave.
      if (this.full > 0.7) this.note(s, low ? this.previous[0] + 12 : pitch(degree) + 24, low ? 0.6 : 0.4, 0.3, Infinity, 0, true);
      this.meter.chord = bar % 4;
      return;
    }
    if (this.front(s)) return;
    const busy = (this.parts[s.part]?.busy ?? 1) * this.density();
    if (!first && busy < 1) {
      const positions = s.part === 'arp' ? answers : calls;
      if (s.part === 'pulse' ? slot % 2 === 0 || s.inst === 'beat' : positions.includes(slot)) {
        s.density += busy;
        if (s.density < 1) return;
        s.density--;
      }
    }
    if (s.part === 'pulse') {
      if (s.inst === 'beat') {
        const drum = slot % 2 ? 2 : slot % 4 === 2 && this.stage.id === 'study' ? 1 : 0;
        // Open the hats gradually over the Deeper Focus accelerando.
        const rise = this.stage.id === 'deeperfocus' ? Math.min(1, this.clock / (1200 * this.sr)) : 1;
        if (drum === 2 && slot % 4 === 3 && rise < 0.45) return;
        this.note(s, 36, [0.95, 1.25, 0.42 + 0.2 * rise][drum], drum === 2 ? 0.25 : 0, 0.3, drum);
      } else if (first || slot % 2 === 0 && slot !== 14 || busy > 1.5) {
        this.note(s, pitch(degree + (slot % 4 ? 2 : 0)), slot % 4 ? 0.38 : 0.68, -0.18, beat * 0.58);
      } else if (this.stage.id === 'move' && slot === 15 && bar % 2) {
        this.note(s, pitch(degree + 1), 0.36, 0.14, beat * 0.36);
      }
      return;
    }
    const reply = s.part === 'arp';
    const pickup = this.stage.id === 'nature' && reply && slot < 8 && !this.seats[1].joined;
    const idx = (pickup ? calls : reply ? answers : calls).indexOf(slot);
    const passing = idx < 0 && !first;
    if (passing && !(busy > 1.5 && slot % 4 === 3) && !(this.full > 0.66 && slot % 4 !== 1 && chance(this.seed + i * 3 + +reply) < (this.full - 0.6) * 0.9)) return;
    const line = reply ? answers : calls, mood = turnOf(reply ? 1 : 2);
    // Said again, the same few notes come backwards, or stop short.
    if (idx > 1 && idx === line.length - 1 && mood > 0.3 && mood < 0.5) return;
    const j = passing ? slot % 5 : idx < 0 ? 0 : mood < 0.3 ? line.length - 1 - idx : idx;
    const contour = shape[(reply ? shape.length - 1 - j % shape.length : j + bar * (shape.length === 4 && calls.length === 1 ? 1 : 0)) % shape.length];
    // On alternate repeats turn back towards the tonic instead of
    // restating the high point. The section answers the changed ending.
    const turn = bar % 8 >= 4 && j >= 2;
    const d = turn ? degree + Math.max(0, contour - 2) : degree + contour + (bar % 4 === 2 && !reply ? 1 : 0);
    const octave = reply || this.stage.world === 'abyss' ? 0 : 12;
    if (this.stage.id === 'wake' && !reply && (slot === 0 || slot === 8))
      this.note(s, pitch(degree + (slot ? 4 : 0)) - 12, 0.76, -0.28, beat * 3.7);
    const taper = this.stage.id === 'skipping' ? 0.13 : 0.055;
    const vel = (reply ? 0.72 : 1) * (1 - taper * j) * (passing ? 0.55 : 1), length = beat * (reply ? 1 : this.stage.id === 'wake' ? 3 : 1.65);
    this.note(s, pitch(d) + octave, vel, reply ? 0.27 : -0.09, length);
    // As the song fills, the line gains a second voice, and its downbeats a low octave.
    if (this.full > 0.64 && !passing && (slot % 4 === 0 || this.full > 0.85)) this.note(s, pitch(d + (scale.length === 5 ? 2 : 4)) + octave, vel * 0.5, reply ? 0.4 : 0.1, length);
    if (this.full > 0.74 && slot === 0 && !reply) this.note(s, pitch(degree) - 12, 0.7, -0.2, beat * 3);
  }

  private front(s: Seat) { return this.features.find(f => f.seat === s); }

  /** The bed carries the harmony. On top the animals take turns with their own short phrases,
   *  and near full one of them holds a warm low note and the drummer plays softly. */
  private accompany(bed: Bed, s: Seat, i: number, first: boolean) {
    const [calls, shape, answers, progression] = motifs[this.stage.id];
    const { root, scale } = this.score, slot = i % 16, bar = Math.floor(i / 16), beat = 60 / this.bpm;
    if (s.inst === 'beat') {
      if (bed.beat > 0.05 && slot % 2 === 0) this.note(s, 36, (slot % 4 ? 0.3 : 0.75) * bed.beat, slot % 4 ? 0.2 : 0, 0.3, slot % 4 ? 2 : 0);
      return;
    }
    const held = s.part === 'pad' || s.part === 'bass';
    if (s === this.lowest && slot % 4 === 0) {
      const on = bed.bass > 0.4 && this.trimsEnabled(s);
      if (!on || slot === 0 || !bed.fit().includes(this.deep % 12)) {
        if (this.deep) for (let k = 0; k < s.active; k++) s.pool[k].releaseChord();
        this.deep = 0;
        if (on && bed.room(1, LIMITS[this.stage.id])) {
          this.deep = 36 + bed.best()[0] % 12;
          this.note(s, this.deep, 2, 0, Infinity, 0, true, false, held ? undefined : 'synth');
        }
      }
    }
    // The recording is the pad's own sound: its animal still moves with every new chord.
    if (held && slot === 0) this.meter.hits[PARTS.indexOf(s.part)]++;
    if (this.front(s) || bed.fish < 0.05) return;
    // An animal that joins says hello with one note.
    if (first && !held && bed.room(1, LIMITS[this.stage.id])) this.note(s, scaleNote(root, scale, 2) + 12, bed.fish, 0, beat * 1.65);
    if (first || this.turn !== s) return;
    const slots = s.part === 'arp' && answers.length ? answers : calls.length ? calls : answers.length ? answers : [0, 6, 10];
    const k = slots.indexOf(slot);
    if (k < 0 || !bed.room(1, LIMITS[this.stage.id])) return;
    const contour = shape[(s.part === 'arp' ? shape.length - 1 - k % shape.length : k) % shape.length];
    const octave = held || s.part === 'arp' ? 0 : 12;
    let midi = bed.snap(scaleNote(root, scale, progression[bar % 4] + contour) + octave);
    // Few notes fit, so a line can fall onto one of them. Step on instead of repeating it.
    if (midi === s.sung && k) midi = bed.snap(midi + (contour > shape[0] ? 3 : -3));
    s.sung = midi;
    this.note(s, midi, (1.6 - 0.08 * k) * bed.fish, s.part === 'arp' ? 0.27 : -0.09, beat * (held ? 2.4 : 1.65), 0, held);
  }
  /** Who holds the warm low note of a full song. */
  private get lowest() { return this.seats.find(s => s.part === 'bass' || s.part === 'pad') ?? this.resonance; }

  /** Before each phrase: whose turn is it, or is it a rest? */
  private takeTurn(bed: Bed) {
    const joined = this.seats.filter(s => s.joined && s.inst !== 'beat' && this.trimsEnabled(s) && !this.front(s));
    const tunes = joined.filter(s => s.part !== 'pad' && s.part !== 'bass'), singers = tunes.length ? tunes : joined;
    this.turn = undefined;
    if (!singers.length || chance(this.seed + this.tick * 37) > 0.12 + 0.7 * this.full) return;
    const s = singers[this.turns++ % singers.length], [calls, , answers] = motifs[this.stage.id];
    if (bed.room((s.part === 'arp' ? answers : calls).length || 3, LIMITS[this.stage.id])) this.turn = s;
  }

  /** The bed has just come in, or run out: let go of what the other way of playing was holding. */
  private changeover() {
    this.hadBed = this.bed;
    for (const s of this.seats) for (let k = 0; k < s.active; k++) s.pool[k].releaseChord();
    this.previous = [];
    this.features = [];
    this.meter.featured = this.turn = undefined;
    this.solo = null;
    this.deep = 0;
    if (this.bed) {
      const { root, scale } = this.score;
      this.bed.home = (scale.length === 5 ? [0, 2, 3] : [0, 2, 4]).map(d => scaleNote(root, scale, d) % 12);
    } else for (const s of this.seats) if (s.joined && (s.part === 'pad' || s.part === 'bass' || s === this.resonance)) this.play(s, this.tick, true);
  }

  /** How loud the recording stands: behind an animal in front, with the hour and the breath, under a flat palm. */
  standing() {
    const breath = this.stage.breath ? 0.7 + 0.3 * this.meter.breath : 1;
    return (this.level < 0 ? this.lean.level : this.level) * this.master * breath * 10 ** (this.bedLift / 20);
  }
  get pulsing() { return 1 - this.flutter; }
  get fill() { return Math.max(0, this.full); }

  /** Over a bed: a few soft notes made up inside its chord. They swell in over two seconds. */
  private sing(f: Feature) {
    const n = this.tick - f.from, s = f.seat, slot = n % 8, bar = n >> 3;
    if (n < 0) return;
    f.at ??= this.clock;
    if (this.tick >= f.until) {
      this.features = this.features.filter(a => a !== f);
      this.meter.featured = this.features.at(-1)?.seat.part;
      return;
    }
    const grow = 10 ** (-0.38 * (1 - Math.min(1, (this.clock - f.at) / (2 * this.sr))));
    if (s.inst === 'beat') {
      if (slot % 2 === 0) this.note(s, 36, (slot % 4 ? 0.4 : 0.9) * grow, slot % 4 ? 0.2 : 0, 0.3, slot % 4 ? 2 : 0);
      return;
    }
    const last = f.until - this.tick <= 8, riff = last ? homeRiff : slowRiffs[(Math.floor(chance(f.seed) * 4) + +(bar % 4 === 2)) % 4];
    if (!riff[slot]) return;
    const { root, scale } = this.score, size = scale.length, held = s.part === 'pad' || s.part === 'bass';
    // Wander around a slow arc, and come back with the same two bars so it is heard as a tune.
    const goal = 1 + (size + 1) * Math.sin(Math.PI * ((n % 64) / 64 * 0.9 + 0.1));
    let step = (f.line.at(-1) ?? 2) + [-2, -1, 1, 1, 2, 3][Math.floor(chance(f.seed + n * 7) * 6)];
    if (Math.abs(step - goal) > 3) step = Math.round(goal);
    if (bar % 2 === 1 && !last && f.line[n - 8] !== undefined && slot < 5) step = f.line[n - 8];
    if (last && slot === 4) step = step > size / 2 ? size : 0;
    f.line[n] = step;
    let rest = 1;
    while (rest < 8 && !riff[(slot + rest) % 8]) rest++;
    this.note(s, scaleNote(root, scale, step) + (s.part === 'bass' ? 0 : 12), (slot % 4 ? 0.8 : 1) * (held ? 1.3 : 0.85) * grow, 0, 30 / this.bpm * rest * 1.4, 0, held);
  }

  /** Over a bed: this animal comes forward. A second one joins it, a third takes the place of the first. */
  private stepForward(s: Seat, ticks: number) {
    this.hush = false;
    this.features = this.features.filter(f => f.seat !== s).slice(-1);
    const from = this.tick + this.tick % 2;
    this.features.push({ seat: s, from, until: from + ticks, line: [], seed: this.seed + this.tick * 13 + this.meter.notes });
    this.meter.featured = s.part;
    if (!s.joined) this.join(s);
    s.auditionUntil = this.clock + (ticks * 30 / this.bpm + 5) * this.sr;
    // Answer the touch now with one very soft note. The line starts on the next beat.
    this.note(s, scaleNote(this.score.root, this.score.scale, 4) + (s.part === 'bass' ? 0 : 12), 0.4, 0, 0.6, 0, false);
  }

  private density() {
    const x = this.full;
    // Whoever opens the song alone carries it, so do not thin that part.
    if (x < 0.4 && this.entering && this.meter.waiting!.length === this.seats.length - 1) return 1;
    return x < 0.4 ? 0.3 + 1.75 * x : x < 0.6 ? 1 : 1 + (x - 0.6) * 1.75;
  }

  /** One animal steps forward. Its line is made up on the spot, inside the harmony the others are holding. */
  private improvise(f: Feature) {
    const s = f.seat, n = this.tick - f.from, total = f.until - f.from;
    if (n >= total) {
      this.features = [];
      this.meter.featured = undefined;
      return;
    }
    const slow = this.bpm < 72, bar = n >> 3, slot = n % 8, set = slow ? slowRiffs : riffs;
    const a = Math.floor(chance(f.seed) * 4), last = n >= total - 8;
    const riff = last ? homeRiff : set[bar % 4 === 2 ? (a + 1) % 4 : a];
    const beat = 60 / this.bpm;
    if (s.inst === 'beat') {
      const roll = chance(f.seed + n) < 0.35;
      if (slot % 4 === 0) this.note(s, 36, 1.2, 0, 0.3, 0);
      else if (riff[slot] || roll) this.note(s, 36, roll ? 1.1 : 0.7, roll ? -0.3 : 0.3, 0.3, roll ? 1 : 2);
      return;
    }
    if (n && !riff[slot]) return;
    const { root, scale } = this.score, size = scale.length;
    const degree = motifs[this.stage.id][3][Math.floor(this.tick / 16) % 4];
    // Rise to a high point two thirds of the way through, then come down to the home note.
    const arc = Math.sin(Math.PI * Math.min(1, n / total * 0.75 + 0.12));
    let step = (f.line.at(-1) ?? 2) + [-2, -1, 1, 1, 2, 3][Math.floor(chance(f.seed + n * 7) * 6)];
    const goal = 1 + arc * (size + 1);
    if (Math.abs(step - goal) > 3) step = Math.round(goal);
    // The same two bars come back with the same tune, so it is heard as a tune.
    if (bar % 2 === 1 && !last && f.line[n - 8] !== undefined && slot < 5) step = f.line[n - 8];
    if (slot % 4 === 0) {
      const chord = size === 5 ? [0, 2, 3, 5, 7, 8] : [0, 2, 4, 7, 9, 11];
      step = chord.map(c => degree % size + c).reduce((x, y) => Math.abs(y - step) < Math.abs(x - step) ? y : x);
    }
    if (last && slot === 4) step = step > size / 2 ? size : 0;
    f.line[n] = step;
    let rest = 1;
    while (rest < 8 && !riff[(slot + rest) % 8]) rest++;
    const held = s.part === 'pad' || s.part === 'bass';
    const octave = s.part === 'bass' ? 0 : 12;
    const midi = scaleNote(root, scale, step) + octave, vel = (slot % 4 ? 0.8 : 1) * (0.86 + 0.26 * arc);
    this.note(s, midi, held ? vel * 1.5 : vel, 0, beat * 0.5 * rest * (held ? 1.05 : 1.5), 0, held);
    if (!held && slot === 0 && bar % 2 === 0) this.note(s, scaleNote(root, scale, step - 2) + octave, vel * 0.4, 0.15, beat);
  }

  /** Players leave as the song empties and come back as it fills. */
  private seating(t: number) {
    for (const s of this.seats) {
      if (this.front(s)) continue;
      if (s.joined && this.full < s.need - 0.07) {
        s.joined = false;
        for (let k = 0; k < s.active; k++) s.pool[k].releaseChord();
      } else if (!s.joined && this.full > s.need) {
        this.join(s);
        this.nextJoin = t + 1.5;
      } else continue;
      this.meter.waiting = this.seats.filter(a => !a.joined).map(a => a.part);
      return;
    }
    if (t >= this.nextJoin) this.meter.joining = undefined;
  }

  private join(s: Seat) {
    s.joined = true;
    this.meter.joining = s.part;
    this.meter.waiting = this.seats.filter(a => !a.joined).map(a => a.part);
    this.play(s, this.tick, true);
  }

  private advance() {
    const t = this.clock / this.sr, bed = this.bed;
    if (bed !== this.hadBed) this.changeover();
    if (bed) {
      const dt = block / this.sr, way = (from: number, to: number) => from + Math.max(-dt * (to ? STEP : RETURN), Math.min(dt * (to ? STEP : RETURN), to - from));
      this.bedLift = way(this.bedLift, this.features.length ? BACK : 0);
      for (const s of this.seats) s.front = 10 ** ((s.lift = way(s.lift, this.features.length ? this.front(s) ? FRONT : BACK : 0)) / 20);
    }
    const song = songAt(this.stage.id, t, this.seed), full = fullness(song.energy + this.lean.energy, this.tide);
    this.full = this.full < 0 ? full : this.full + (full - this.full) * Math.min(1, 3 * block / this.sr);
    this.level = this.level < 0 ? this.lean.level : this.level + (this.lean.level - this.level) * Math.min(1, block / this.sr);
    this.meter.full = this.full;
    this.meter.section = song.section;
    // A dark room at low water, all the light at high water.
    this.open = 1 - Math.exp(-2 * Math.PI * Math.min(this.sr * 0.45, 850 + 1850 * Math.max(0, Math.min(1, this.full + this.lean.light))) / this.sr);
    // Fast, shallow pulsing at sixteen a second (on the beat's own grid), once the song has settled in.
    if (this.stage.id === 'focus' || this.stage.id === 'deeperfocus')
      this.flutter = 0.16 * Math.min(1, t / 60) * (0.5 - 0.5 * Math.cos(2 * Math.PI * t * 12 * this.bpm / 60));
    // Your steps and a guided breath keep their own time.
    const fixed = this.stage.tempo.follows || this.stage.breath, pace = fixed ? 1 : this.lean.tempo;
    const lift = fixed ? 1 : 0.94 + 0.12 * this.tide;
    this.bpm = tempoAt(this.stage, t, this.scale * lift * pace, this.cadence);
    // A recording with its own beat leads; the animals and the drummer keep its time.
    const beat = bed?.eighths(this.stage.swing);
    if (bed) this.bpm = beat === undefined ? this.bpm * (bed.tempo || this.stage.tempo.start) / this.stage.tempo.start : bed.bpm!;
    // Match the energy of held notes to the gesture even when the next
    // subdivision is seconds away. Never retune a running pitched sample.
    this.tempoLift = Math.sqrt(this.bpm / tempoAt(this.stage, t, pace, this.cadence));
    this.meter.breath = breathAt(this.stage, t);
    if (this.entering && t >= this.nextJoin) {
      const s = this.seats.find(a => !a.joined);
      if (s && s.need > this.full) this.entering = false;
      else if (s) {
        this.join(s);
        const left = this.meter.waiting!.length;
        this.nextJoin = left ?
          this.stage.intro.seconds * (this.seats.length - left) / (this.seats.length - 1) : t + 1;
      } else {
        this.entering = false;
        this.meter.joining = undefined;
      }
    } else if (!this.entering) this.seating(t);
    if (beat !== undefined) {
      this.remaining = beat === this.eighth ? 1 : 0;
      if (this.remaining === 0) { this.eighth = beat; this.tick += (((beat - this.tick) % 16) + 16) % 16; }
    }
    if (this.remaining <= 0) {
      if (!(this.tick % 2)) this.meter.beats++;
      if (bed && this.tick % 16 === 0) this.takeTurn(bed);
      for (const f of this.features) if (bed) this.sing(f); else this.improvise(f);
      for (const s of this.seats) {
        if (s.joined && this.clock - s.last > this.sr * (s.part === 'bells' && this.stage.world === 'abyss' && !this.stage.spatial ? 0.8 : 0.15)) this.play(s, this.tick);
      }
      this.remaining += subdivision(this.stage, this.tick++);
    }
    this.remaining -= block * this.bpm / (60 * this.sr);
    for (const s of this.seats) s.rotation?.aim(t, block);
    while (this.pending.length && this.pending[0].at <= this.clock) {
      const q = this.pending.shift()!;
      if (q.theme && bed && bed.fish < 0.05) continue;
      const root = q.theme ? this.score.root : phraseRoot(this.score.root);
      this.note(q.seat, scaleNote(root, this.score.scale, q.step), q.theme?.56:1, q.pan, q.theme?.85:.38, q.step % 3, false, !q.theme);
      if (q.echo !== undefined) {
        this.meter.echoes++;
        this.meter.echoAt = q.echo;
        this.meter.echoPoint = q.echoPoint;
      }
    }
  }

  conduct(cmd: ConductCmd, replay = false) {
    if (cmd.kind === 'tempo' && Number.isFinite(cmd.scale)) this.scale = cmd.scale;
    if (cmd.kind === 'hush') this.hush = true;
    if (cmd.kind === 'solo' || cmd.kind === 'swell') {
      this.hush = false;
      if (cmd.kind === 'solo' && this.bed) {
        // Held under a finger: in front for as long as it lasts, then the same soft way back.
        const s = this.seats.find(a => a.part === cmd.part);
        for (const f of this.features) if (f.until === Infinity) {
          f.until = this.tick;
          f.seat.auditionUntil = this.clock + 5 * this.sr;
        }
        if (s) this.stepForward(s, Infinity);
      } else if (cmd.kind === 'solo') this.solo = cmd.part;
      else {
        const s = this.seats.find(a => a.part === cmd.part);
        if (s) s.swell = Math.min(2, Math.max(0, 1 + cmd.amount));
      }
    }
    if (cmd.kind === 'feature') {
      const s = this.seats.find(a => a.part === cmd.part);
      if (!s) return;
      // Long enough to be a solo in a fast song, short enough to come back from in a slow one.
      const length = this.bpm > 100 ? 48 : this.bpm > 64 ? 32 : 16;
      if (this.bed) return this.stepForward(s, length);
      this.hush = false;
      if (!s.joined) this.join(s);
      this.features = [{ seat: s, from: this.tick, until: this.tick + length, line: [], seed: this.seed + this.tick * 13 + this.meter.notes }];
      this.meter.featured = s.part;
      s.auditionUntil = this.clock + length * 30 / this.bpm * this.sr;
      // Answer the touch now. The line itself starts on the next eighth note.
      if (s.active < s.pool.length - 2) this.note(s, scaleNote(this.score.root, this.score.scale, 4) + (s.part === 'bass' ? 0 : 12), s.part === 'pad' ? 1.2 : 0.8, 0, 0.5, 2, s.part === 'pad' || s.part === 'bass');
    }
    if (cmd.kind === 'lead') {
      const s = this.seats.find(a => a.part === cmd.part);
      if (!s || s.active > s.pool.length - 3) return;
      const step = Math.round(Math.max(0, Math.min(2, 1 + cmd.y)) * this.score.scale.length);
      const octave = s.part === 'bass' ? -12 : 0;
      this.note(s, scaleNote(phraseRoot(this.score.root + octave), this.score.scale, step), .3 + .4 * Math.max(0, Math.min(1, cmd.strength)), Math.max(-1, Math.min(1, cmd.x)), s.part === 'pad' ? 1.6 : .5, step % 3, s.part === 'pad');
    }
    if (cmd.kind === 'accent' || cmd.kind === 'cue') {
      const s = cmd.kind === 'cue' ? this.seats.find(a => a.part === cmd.part) :
        this.seats.find(a => a.part === 'bells') ?? this.seats[0];
      if (!s) return;
      if (cmd.kind === 'cue') {
        s.auditionUntil = this.clock + this.sr;
        for (let i = 0; i < 3; i++) this.pending.push({ at: this.clock + i * 0.18 * this.sr, seat: s, step: [0, 2, 1][i], pan: (i - 1) * 0.24 });
      } else {
        const step = Math.round(Math.max(0, Math.min(2, 1 + cmd.y)) * this.score.scale.length);
        const pan = Math.max(-1, Math.min(1, cmd.x));
        if(cmd.material && cmd.material!=='water'){
          const instruments={kelp:'synth',coral:'piano',anemone:'strings',sponge:'synth',rock:'synth',sand:'beat',crystal:'piano',surface:'piano'} as const;
          const pitch=scaleNote(phraseRoot(this.score.root),this.score.scale,step);
          const pad=instruments[cmd.material]==='synth';
          this.note(s,pitch+(cmd.material==='rock'?-12:0),.36*Math.max(.2,Math.min(1,cmd.strength??1)),pan,pad?1.3:.23,2,pad,true,instruments[cmd.material]);
          return;
        }
        this.pending.push({ at: this.clock, seat: s, step, pan });
        if (replay) {
          // Only retained echoes set the next deadline. A fast stroke can pluck
          // much faster than playback, so allow one eight-note phrase in flight.
          let count = 0, echo = 0, at = this.clock + this.sr * 2;
          for (const q of this.pending) {
            if (q.echo === undefined) continue;
            count++;
            echo = q.echo + 1;
            at = Math.max(at, q.at + this.sr * .32);
          }
          if (count < 8) this.pending.push({ at, seat: s, step, pan: -pan, echo, echoPoint: [cmd.x, cmd.y] });
        }
      }
      this.pending.sort((a, b) => a.at - b.at);
      this.pending.length = Math.min(this.pending.length, 48);
    }
  }

  tickAudio(playing: boolean) {
    if (!this.sub) {
      if (playing) this.advance();
      else for (const s of this.seats) s.rotation?.aim(this.clock / this.sr, block);
    }
    this.sub = (this.sub + 1) % block;
    let l = 0, r = 0;
    for (let j = 0; j < this.seats.length; j++) {
      const s = this.seats[j];
      const trim = this.clock < s.auditionUntil ? 1 : this.trims[s.part] ?? 1;
      const breath = this.stage.breath && s.part === 'pad' ? 0.12 + 0.88 * this.meter.breath : 1;
      const shape = this.clock < s.auditionUntil ? Math.max(s.swell, 1) : s.swell;
      const front = this.bed ? s.front : this.features.length ? this.front(s) ? 1.35 : 0.42 : 1;
      const target = trim * breath * shape * this.tempoLift * this.level * front * (0.72 + 0.56 * Math.max(0, this.full)) * (this.solo && s.part !== this.solo ? 0.2 : 1);
      s.gain += (target - s.gain) * 40 / this.sr;
      const rate = (this.rates[s.part] ?? 1) * (s.inst === 'beat' ? this.tempoLift : 1);
      s.rate += (rate - s.rate) * 35 / this.sr;
      let a = 0, b = 0, directL = 0, directR = 0;
      for (let i = s.active - 1; i >= 0; i--) {
        const n = s.pool[i], x = n.tick(s.rate);
        if (n.direct) { directL += x * n.left; directR += x * n.right; }
        else { a += x * n.left; b += x * n.right; }
        if (!n.active) {
          s.pool[i] = s.pool[--s.active];
          s.pool[s.active] = n;
        }
      }
      if (s.rotation) {
        s.rotation.tick((a + b) * 0.5);
        a = s.rotation.left; b = s.rotation.right;
      } else {
        const life = this.lives[s.part as Voice];
        s.place.tick(a, b, life ? Math.max(-.8, Math.min(.8, life.pan * 2.4)) : 0, life ? Math.max(.78, Math.min(1.2, life.lift)) : 1);
        a = s.place.left; b = s.place.right;
      }
      a = (a + directL) * s.gain; b = (b + directR) * s.gain;
      l += a; r += b;
      s.energy += (a * a + b * b) * 0.5 * this.master * this.master;
    }
    l = this.lpL += this.open * (l - this.lpL);
    r = this.lpR += this.open * (r - this.lpR);
    // Decimate the diffuse return only. Average pairs before entering the tank.
    this.send += (l + r) * 0.25;
    if (this.sub % 2 === 0) {
      this.room.tick(this.send, this.wet);
      this.send = 0;
    }
    this.master = this.hush ? Math.max(0.001, this.master - 0.5 / this.sr) : this.master + (1 - this.master) * 35 / this.sr;
    const g = this.master * (1 - this.flutter) * (mix[this.stage.id] ?? 1);
    const wet = rooms[this.stage.world][2];
    // Calm comes from the room around you: the tail opens wide while each instrument stays where its animal is.
    const mid = (this.wet[0] + this.wet[1]) * .5, side = (this.wet[0] - this.wet[1]) * .5 * ROOM_WIDTH;
    this.left = g * (l + wet * (mid + side));
    this.right = g * (r + wet * (mid - side));
    if (playing) this.clock++;
  }
}
