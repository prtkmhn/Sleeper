import type { EchoPoint } from './composer';
import type { ConductCmd, Stage, StageInstrument } from '../core/stage';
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
import { FishVoice } from './fish-voice';
import { TideMix } from './tide-mix';
import { StageNote } from './stage-note';
import { Place, Rotation } from './rotation';
import { arrangements, breathAt, chance, fullness, motifs, scoreFor, songAt, subdivision, tempoAt } from './score';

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
  study: 1.02, relax: 1.12, rain: 0.41, nature: 0.89,
  focus: 1, deeperfocus: 0.98, uplift: 1.02, recovery: 0.82,
  move: 0.93, wake: 1.1, ocean: 0.54, skipping: 1.05,
};
const trims: Record<string, LayerTrims> = {
  sleep: { bells: 0.7 }, lullaby: { bells: 0.65 }, hibernation: { bells: 0.4 }, odyssey: { bells: 0.48, arp: 1.14 },
  deeperfocus: { pad: 0.82, pulse: 0.84, arp: 1.24 }, recovery: { bells: 1.45 }, rain: { bells: 0.64, pad: 0.65 },
  nature: { bells: 1.1 }, relax: { pad: 0.9, bells: 1.2 }, wake: { arp: 1.95 }, skipping: { bells: 1.1 }, move: { pulse: 1.3 }, uplift: { arp: 1.25 },
};
// The quiet sympathetic strings that normally sit behind the lead must
// carry a whole piece alone at calm. Compensate only the held line, never
// a gesture or a freshly arriving animal. Surf and rain otherwise mask it.
const soloSupport: Record<string, number> = {
  rain: 4.7, ocean: 5.6, relax: 2.25, recovery: 2.45, deeperfocus: 1.45,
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
  guide: FishVoice;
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
  cueUntil = 0;
  /** Over a bed: dB in front of (+) or behind (-) its usual place, and the last pitch it sang. */
  lift = 0;
  front = 1;
  sung = 0;
  /** How full the song must be before this part plays. The bed under the others is the last to leave. */
  need = 0;
  constructor(sr: number, readonly part: Part, readonly inst: StageInstrument, orbit: number, root: number, scale: number[]) {
    this.guide = new FishVoice(sr, root, scale, part === 'bass', inst);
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
  private readonly arrangement;
  private readonly starts: number[] = [];
  private previous: number[] = [];
  private resonance?: Seat;
  private room: FdnReverb;
  private wet = new Float64Array(2);
  private send = 0;
  private pending: { at: number, seat: Seat, step: number, pan: number, echo?: number, echoPoint?: EchoPoint }[] = [];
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
  readonly mixer: TideMix;
  private fishArmed = false;
  private bassArmed = false;
  private lastAnswer = -Infinity;
  private readonly support: number;
  private floorGain = 1;
  /** The hour, the weather, your heart, a guided session. */
  lean: Readonly<Lean> = NO_LEAN;
  private level = -1;
  seed = 0;
  bpm: number;
  cadence?: number;
  bank: SampleBank = {};
  trims: LayerTrims = {};
  private shapes: Parts = {};
  get parts() { return this.shapes; }
  set parts(value: Parts) {
    if (this.shapes === value) return;
    this.shapes = value;
    for (const seat of this.seats) seat.guide.restore(value[seat.part]);
  }
  lives: Lives = {};
  rates: Partial<Record<Part, number>> = {};
  left = 0;
  right = 0;

  constructor(readonly stage: Stage, private sr: number, private meter: EngineTelemetry) {
    const score = this.score = scoreFor(stage);
    this.bpm = score.bpm;
    this.mixer = new TideMix(sr);
    this.arrangement = arrangements[stage.id];
    // Open with weather, then let the first player come in through it.
    if (stage.id === 'rain') this.nextJoin = 2.5;
    if (stage.id === 'nature' || stage.id === 'ocean') this.nextJoin = 0.8;
    this.seats = score.order.map((k, i) => new Seat(sr, k, score.instruments[k]!, stage.spatial ? i : -1, score.root, score.scale));
    [...this.seats].sort((a, b) => +(b.part === 'pad' || b.part === 'bass') - +(a.part === 'pad' || a.part === 'bass'))
      .forEach((s, i) => { s.need = i * 0.16; });
    // A pitched desk carries the room's quiet sympathetic resonance on
    // arrangements without a dedicated held bass or strings part.
    if(!score.order.includes('pad') && !score.order.includes('bass'))
      this.resonance=this.seats.find(s=>s.inst!=='beat');
    this.support = this.resonance ? 2.6 : soloSupport[stage.id] ?? 1;
    this.room = new FdnReverb(sr / 2);
    const [feedback, hz] = rooms[stage.world];
    this.room.feedback = feedback;
    this.room.setDamping(hz);
    meter.key = meter.breath = 0;
    meter.joining = meter.featured = undefined;
    meter.waiting = score.order.slice();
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
    // Leave water accents alone. Place the written line around the last
    // in-key hand position, without pitching the whole bus a second time.
    const tunedKick = s.guide.placed && !direct && inst === 'beat' && drum === 0;
    if (tunedKick) midi = s.guide.target;
    else if (s.guide.placed && !direct && inst !== 'beat') midi = s.guide.voice(midi);
    const base = sampled && !this.bank[inst]?.length ? (sustain ? 0.11 : 0.25) : levels[inst];
    if (!sampled || this.bank[inst]?.length) vel *= trims[this.stage.id]?.[s.part] ?? 1;
    const voice = s.pool[s.active];
    voice.direct = direct;
    // A single player can hold the foundation and answer a gesture. Keep
    // those functions independent, even on Ocean's one-whale arrangement.
    voice.layer = hold === Infinity && !this.bed ? 'foundation'
      : inst === 'beat' || s.part === 'pulse' ? 'rhythm'
      : hold === Infinity || midi < 48 ? 'bass' : 'animal';
    s.pool[s.active++].start(this.bank, inst, midi, vel * base, pan, sustain, hold, drum, rooms[this.stage.world][3], soft, tunedKick);
    s.last = this.clock;
    this.meter.hits[PARTS.indexOf(s.part)]++;
    this.meter.notes++;
  }
  private trimsEnabled(s: Seat) { return (this.trims[s.part] ?? 1) > 0; }

  // Include chord tones, quiet resonance and the drum in the rolling minute.
  // User cues and solos use note() directly so a full minute cannot silence a tap.
  private roomFor(count: number) {
    while (this.starts.length && this.starts[0] <= this.clock - this.sr * 60) this.starts.shift();
    const limit = LIMITS[this.stage.id] === 8 ? 8 : 80;
    return this.starts.length + count <= limit;
  }

  private written(s: Seat, pitch: number, vel: number, pan: number, hold: number, drum = 0, sustain = false, color?: StageInstrument) {
    if (!this.roomFor(1)) return;
    const before = s.active;
    this.note(s, pitch, vel, pan, hold, drum, sustain, false, color);
    if (s.active > before) this.starts.push(this.clock);
  }

  /** Give each part its own share of the written rhythms at lower energy. */
  private plays(s: Seat, first: boolean) {
    const busy = (this.parts[s.part]?.busy ?? 1) * this.density() * (.25 + 1.5 * this.mixer.target.complexity);
    if (first || busy >= 1) return true;
    s.density += busy;
    if (s.density < 1) return false;
    s.density--;
    return true;
  }

  private play(s: Seat, i: number, first = false) {
    if (this.bed) return this.accompany(this.bed, s, i, first);
    const { id } = this.stage, { root, scale } = this.score;
    const { span, sustain, octave, pulse, length } = this.arrangement;
    const [calls, shape, answers, progression] = motifs[id];
    const bar = Math.floor(i / span), slot = i % span;
    const beat = 60 / this.bpm;
    // A sustained bass changes the harmony for the whole band. Each repeat
    // answers the same question, with a different ending on some passes.
    const chord = Math.floor(bar / sustain) % 4, degree = progression[chord];
    const pitch = (step: number) => scaleNote(root, scale, degree + step);
    const thin = this.tide < .25 || this.mixer.target.complexity < .2;
    const full = this.tide > .75 || this.mixer.target.complexity > .8;
    const held = s.part === 'pad' || s.part === 'bass';
    if ((held || s === this.resonance) && (first || i % (span * sustain) === 0)) {
      const low = s.part === 'bass' || id === 'rain' || id === 'hibernation' || id === 'ocean';
      const single = low || !held || thin || id === 'lullaby' || id === 'recovery';
      const tones = single ? [pitch(0) - (low || !held ? 12 : 0)] : [pitch(0), pitch(2)];
      // Give pieces without a string player a quiet harmony on the upper
      // side of the root. At higher Tide the melody carries that register.
      if (s === this.resonance && this.tide <= .12) tones.push(pitch(2));
      if (full && !single) tones.push(pitch(scale.length === 5 ? 3 : 4));
      // If a faster tempo leaves no room for a whole new chord, hold the old one.
      if (this.roomFor(tones.length) && this.trimsEnabled(s)) {
        for (let k = 0; k < s.active; k++) s.pool[k].releaseChord();
        this.previous = voiceLead(this.previous, tones, low || !held ? 35 : 43, low || !held ? 55 : 68);
        this.previous.forEach((m, k) => this.written(s, m, !held ? (k ? .22 : .32) : single ? 1.3 : 0.85 - k * 0.08,
          single ? 0 : (k - 0.5) * 0.18, Infinity, 0, true, held ? undefined : 'synth'));
        this.meter.chord = chord;
      }
    }
    if (held) {
      const busy = this.parts[s.part]?.busy ?? 1;
      if (!thin && busy > 1.1 && !first && slot === Math.floor(span / 2))
        this.written(s, pitch(shape[bar % shape.length]), (busy - 1) * .54, -.12, beat * 1.5, 0, true);
      // Ocean has only the whale. The upper voice follows the swell, leaving
      // the next wave to the strings alone.
      if (id === 'ocean' && !thin && slot === calls[0] && bar % 2 === 0)
        this.written(s, pitch(shape[(bar / 2) % shape.length]), 0.68, 0.25, beat * length, 0, true);
      return;
    }
    if (this.front(s) || this.tide <= .12) return;
    if (s.part === 'pulse') {
      const extra = (this.parts[s.part]?.busy ?? 1) > 1.25 && slot % 8 === 2;
      if (!first && !pulse.includes(slot) && !extra) return;
      // The dolphins keep a half-time kick. At running pace leave alternate
      // kicks to the feet so the pulse stays regular at the busiest cadence.
      if (id === 'move' && this.bpm > 128 && slot % 8) return;
      if (!this.plays(s, first)) return;
      if (s.inst === 'beat') {
        const drum = id === 'study' ? (slot === 6 ? 1 : slot === 11 ? 2 : 0) : 0;
        this.written(s, 36, slot % 8 ? 0.7 : 1, drum ? 0.16 : 0, 0.3, drum);
      } else {
        this.written(s, pitch(slot % 8 ? 2 : 0) - (id === 'uplift' ? 12 : 0), slot % 8 ? 0.6 : 0.95, -0.18, beat * length);
      }
      return;
    }
    const reply = s.part === 'arp', positions = reply ? answers : calls;
    const index = positions.indexOf(slot);
    // High complexity adds answering tones in the gaps of the written line.
    if (!first && index < 0) {
      if ((this.mixer.target.complexity > .65 || (this.parts[s.part]?.busy ?? 1) > 1.15) && !thin && LIMITS[id] !== 8 &&
        slot % 4 === 3 && !positions.includes(slot + 1) && this.plays(s, false))
        this.written(s, pitch(shape[(bar + (slot >> 2)) % shape.length]), .38, reply ? .24 : -.16, beat * .8);
      return;
    }
    if (!first) {
      // The two sides of a phrase take turns. The three night songs get
      // whole phrases of rest, even at high Tide.
      if ((id === 'move' || id === 'rain') && reply !== (bar % 2 === 1)) return;
      if (id === 'sleep' && reply !== (bar > 4 && bar % 4 === 1)) return;
      if (id === 'lullaby' && (reply ? bar % 4 !== 3 : bar % 2 !== 0)) return;
      if (thin && (reply || index > 0)) return;
      if (id === 'wake' && index > 0 && this.full < 0.22 * index) return;
      if (id !== 'sleep' && id !== 'hibernation' && !this.plays(s, false)) return;
    }
    const j = Math.max(0, index);
    const offset = bar * Math.max(1, positions.length);
    const k = (j + offset) % shape.length;
    const contour = shape[reply ? shape.length - 1 - k : k];
    const resolve = j > 0 && j === positions.length - 1 && bar >= 4 && chance(this.seed + bar) < 0.35;
    const shift = reply ? Math.min(0, octave) : octave;
    const top = pitch(resolve ? 0 : contour) + shift * 12;
    // A single unaccompanied piano starts Lullaby. Its fallback fades
    // faster than the recorded piano while the bank is still arriving.
    const pickup = id === 'lullaby' && first && !this.bank.piano?.length && s.inst === 'piano' ? 1.35 : 1;
    const vel = (reply ? 0.78 : pickup) * (1 - (id === 'skipping' ? 0.18 : 0.07) * j);
    this.written(s, top, vel, reply ? 0.27 : -0.09, beat * length);
    // Only double unhurried downbeats. Keep the space around the short replies.
    if (full && j === 0 && !reply && id !== 'move' && LIMITS[id] !== 8)
      this.written(s, pitch(0) - 12, 0.68, -0.26, beat * 2.6);
  }

  private front(s: Seat) { return this.features.find(f => f.seat === s); }

  /** The bed carries the harmony. On top the animals take turns with their own short phrases,
   *  and near full one of them holds a warm low note and the drummer plays softly. */
  private accompany(bed: Bed, s: Seat, i: number, first: boolean) {
    const [calls, shape, answers, progression] = motifs[this.stage.id];
    const { span, sustain, octave, length, pulse } = this.arrangement;
    const { root, scale } = this.score, slot = i % span, bar = Math.floor(i / span), beat = 60 / this.bpm;
    if (s.inst === 'beat') {
      if (bed.beat > 0.05 && pulse.includes(slot) && !(this.stage.id === 'move' && this.bpm > 128 && slot % 8))
        this.written(s, 36, (slot % 8 ? 0.45 : 0.75) * bed.beat, 0, 0.3, slot % 2 ? 2 : 0);
      return;
    }
    const held = s.part === 'pad' || s.part === 'bass';
    if (s === this.lowest && slot % 4 === 0) {
      const on = bed.bass > 0.4 && this.trimsEnabled(s);
      if (!on || i % (span * sustain) === 0 || !this.deep || !bed.fit().includes(this.deep % 12)) {
        if (this.deep) for (let k = 0; k < s.active; k++) s.pool[k].releaseChord();
        this.deep = 0;
        if (on && this.roomFor(1) && bed.room(1, LIMITS[this.stage.id])) {
          this.deep = 36 + bed.best()[0] % 12;
          this.written(s, this.deep, 2, 0, Infinity, 0, true, held ? undefined : 'synth');
        }
      }
    }
    // The recording is the pad's own sound: its animal still moves with every new chord.
    if (held && slot === 0) this.meter.hits[PARTS.indexOf(s.part)]++;
    if (this.front(s) || bed.fish < 0.05) return;
    // A player enters on the first note of its own phrase, in the same
    // register as the unaccompanied song. Let the piece answer between turns.
    if (first ? held : this.turn !== s) return;
    const reply = s.part === 'arp';
    const slots = reply && answers.length ? answers : calls.length ? calls : answers;
    const extra = (this.parts[s.part]?.busy ?? 1) > 1.15 && slot % 8 === 3;
    const k = first ? 0 : extra ? 1 : slots.indexOf(slot);
    if (k < 0 || !bed.room(1, LIMITS[this.stage.id]) || !this.plays(s, first)) return;
    const pos = (k + bar * slots.length) % shape.length;
    const contour = shape[reply ? shape.length - 1 - pos : pos];
    const shift = held || reply ? Math.min(0, octave) : octave;
    const degree = progression[Math.floor(bar / sustain) % 4];
    let midi = bed.snap(scaleNote(root, scale, degree + contour) + shift * 12);
    // Few notes fit, so a line can fall onto one of them. Step on instead of repeating it.
    if (midi === s.sung && k) midi = bed.snap(midi + (contour > shape[0] ? 3 : -3));
    s.sung = midi;
    this.written(s, midi, (first ? 1 : 1.6 - 0.08 * k) * bed.fish, reply ? 0.27 : -0.09, beat * length, 0, held);
  }
  /** Who holds the warm low note of a full song. */
  private get lowest() { return this.seats.find(s => s.part === 'bass' || s.part === 'pad') ?? this.resonance; }

  /** Before each phrase: whose turn is it, or is it a rest? */
  private takeTurn(bed: Bed) {
    const joined = this.seats.filter(s => s.joined && s.inst !== 'beat' && this.trimsEnabled(s) && !this.front(s));
    const tunes = joined.filter(s => s.part !== 'pad' && s.part !== 'bass'), singers = tunes.length ? tunes : joined;
    this.turn = undefined;
    const bar = this.tick / this.arrangement.span;
    if (!singers.length || (bar % 2 && chance(this.seed + this.tick * 37) > this.full)) return;
    const s = singers[this.turns++ % singers.length], [calls, , answers] = motifs[this.stage.id];
    const count = s.part === 'arp' && answers.length ? answers.length : calls.length || answers.length;
    if (bed.room(count, LIMITS[this.stage.id])) this.turn = s;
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
    const backing = this.stage.id === 'rain' ? .15 + .52 * (1 - this.mixer.fish) : 1;
    return (this.level < 0 ? this.lean.level : this.level) * this.master * breath * backing * 10 ** (this.bedLift / 20);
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
    const from = this.tick + 1;
    this.features.push({ seat: s, from, until: from + ticks, line: [], seed: this.seed + this.tick * 13 + this.meter.notes });
    this.meter.featured = s.part;
    if (!s.joined) this.join(s, false);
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
    if (n < 0) return;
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
    const degree = motifs[this.stage.id][3][Math.floor(this.tick / (this.arrangement.span * this.arrangement.sustain)) % 4];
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

  private join(s: Seat, answer = true) {
    s.joined = true;
    this.meter.joining = s.part;
    this.meter.waiting = this.seats.filter(a => !a.joined).map(a => a.part);
    if (answer) this.play(s, this.tick, true);
  }

  /** A slider crossing is a musical gesture. Do not wait for a phrase or
   * restart the backing. Hysteresis and a short rest keep scrubbing bounded. */
  private answerTide() {
    if (this.tide <= .18) this.fishArmed = true;
    if (this.tide <= .56) this.bassArmed = true;
    const high = this.fishArmed && this.tide >= .31;
    const low = this.bassArmed && this.tide >= .7;
    if (!high && !low) return;
    if (this.clock - this.lastAnswer < this.sr * .22) return;
    if (high) this.fishArmed = false;
    if (low) this.bassArmed = false;
    this.lastAnswer = this.clock;
    const { root, scale } = this.score, { span, sustain } = this.arrangement;
    const degree = motifs[this.stage.id][3][Math.floor(Math.max(0, this.tick - 1) / (span * sustain)) % 4];
    if (high) {
      const player = this.seats.find(s => s.part === 'bells' && this.trimsEnabled(s))
        ?? this.seats.find(s => s.inst !== 'beat' && this.trimsEnabled(s));
      if (player) {
        let key = scaleNote(root, scale, degree + 2);
        while (key < 63 && this.stage.id !== 'sleep') key += 12;
        this.note(player, key, .85, .12, 1.8, 0, false, false, 'synth');
      }
    }
    if (low && this.lowest) {
      let key = scaleNote(root, scale, degree);
      while (key >= 48) key -= 12;
      this.note(this.lowest, key, this.bed ? .53 : .8, -.06, 2.6, 0, false, false, 'synth');
    }
  }

  private advance() {
    const t = this.clock / this.sr, bed = this.bed;
    if (bed !== this.hadBed) this.changeover();
    this.mixer.advance(block / this.sr, this.tide, this.bpm);
    this.floorGain = 1 + (this.support - 1) * (1 - this.mixer.fish);
    this.answerTide();
    // Where the opening player is percussion, bring the sustained part
    // straight in at calm. It must not wait behind an inaudible intro.
    if (!bed && this.tide <= .12 && this.lowest && !this.lowest.joined) {
      this.lowest.need = 0;
      this.join(this.lowest);
      this.entering = false;
    }
    if (bed) {
      const dt = block / this.sr, way = (from: number, to: number) => from + Math.max(-dt * (to ? STEP : RETURN), Math.min(dt * (to ? STEP : RETURN), to - from));
      this.bedLift = way(this.bedLift, this.features.length ? BACK : 0);
      for (const s of this.seats) s.front = 10 ** ((s.lift = way(s.lift, this.features.length ? this.front(s) ? FRONT : BACK : 0)) / 20);
    }
    const song = songAt(this.stage.id, t, this.seed), full = fullness(song.energy + this.lean.energy + (this.mixer.target.complexity - .5) * .65, this.tide);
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
      if (bed && this.tick % this.arrangement.span === 0) this.takeTurn(bed);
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
      const root = phraseRoot(this.score.root);
      this.note(q.seat, scaleNote(root, this.score.scale, q.step), 1, q.pan, 0.38, q.step % 3, false, true);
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
      if (cmd.kind === 'solo') this.solo = cmd.part;
      if (cmd.kind === 'solo' && this.bed) {
        // Held under a finger: in front for as long as it lasts, then the same soft way back.
        const s = this.seats.find(a => a.part === cmd.part);
        for (const f of this.features) if (f.until === Infinity) {
          f.until = this.tick;
          f.seat.auditionUntil = this.clock + 5 * this.sr;
        }
        if (s) this.stepForward(s, Infinity);
      } else if (cmd.kind === 'solo') {
        const s = this.seats.find(a => a.part === cmd.part);
        if (s) {
          this.features = [];
          this.meter.featured = undefined;
          if (!s.joined) this.join(s, false);
          this.note(s, scaleNote(this.score.root, this.score.scale, 2), .42, 0, 1.2);
        }
      } else {
        const s = this.seats.find(a => a.part === cmd.part);
        if (s) s.swell = Math.min(2, Math.max(0, 1 + cmd.amount));
      }
    }
    if (cmd.kind === 'feature') {
      const s = this.seats.find(a => a.part === cmd.part);
      if (!s) return;
      // A short answer, about five seconds regardless of tempo.
      const length = Math.ceil(this.bpm * 5 / 30);
      if (this.bed) return this.stepForward(s, length);
      this.hush = false;
      if (!s.joined) this.join(s, false);
      this.features = [{ seat: s, from: this.tick + 1, until: this.tick + 1 + length, line: [], seed: this.seed + this.tick * 13 + this.meter.notes }];
      this.meter.featured = s.part;
      s.auditionUntil = this.clock + length * 30 / this.bpm * this.sr;
      // Answer the touch now. The line itself starts on the next eighth note.
      if (s.active < s.pool.length - 2) this.note(s, scaleNote(this.score.root, this.score.scale, 4) + (s.part === 'bass' ? 0 : 12), .48, 0, .62, 2, false);
    }
    if (cmd.kind === 'lead' || cmd.kind === 'endLead') {
      const s = this.seats.find(a => a.part === cmd.part);
      if (!s) return;
      if (cmd.kind === 'endLead') {
        s.guide.release(this.parts[s.part]);
        return;
      }
      if (!s.guide.held) {
        this.hush = false;
        this.features = [];
        this.meter.featured = undefined;
        if (!s.joined) this.join(s, false);
        this.meter.hits[PARTS.indexOf(s.part)]++;
        this.meter.notes++;
      }
      s.guide.move(cmd.x, cmd.y, cmd.strength);
      return;
    }
    if (cmd.kind === 'accent' || cmd.kind === 'cue') {
      const s = cmd.kind === 'cue' ? this.seats.find(a => a.part === cmd.part) :
        this.seats.find(a => a.part === 'bells') ?? this.seats[0];
      if (!s) return;
      if (cmd.kind === 'cue') {
        s.cueUntil = s.auditionUntil = this.clock + this.sr;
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
      const guide = s.guide;
      if (!playing && guide.held) guide.release(this.parts[s.part]);
      guide.tick();
      const preview = this.clock < s.auditionUntil;
      // Only the explicit legacy three-note audition can preview a muted part.
      const trim = this.clock < s.cueUntil ? 1 : this.trims[s.part] ?? 1;
      const mix = this.mixer;
      const live = preview || guide.held || this.solo === s.part;
      const fish = mix.animals * (live ? 1 : mix.fish);
      const breath = this.stage.breath && s.part === 'pad' ? 0.12 + 0.88 * this.meter.breath : 1;
      const shape = this.clock < s.auditionUntil ? Math.max(s.swell, 1) : s.swell;
      const front = this.bed ? s.front : this.features.length ? this.front(s) ? 1.35 : 0.42 : 1;
      const held = guide.held || this.solo === s.part;
      const lift = held ? Math.max(front, 1) * 2 : front;
      const target = trim * (held ? 1 : breath) * shape * this.tempoLift * this.level * lift * (0.72 + 0.56 * Math.max(0, this.full)) * (!this.bed && this.solo && s.part !== this.solo ? 0.2 : 1);
      s.gain += (target - s.gain) * 40 / this.sr;
      const rate = guide.placed ? 1 : (this.rates[s.part] ?? 1) * (s.inst === 'beat' ? this.tempoLift : 1);
      s.rate += (rate - s.rate) * 35 / this.sr;
      let a = 0, b = 0, directL = 0, directR = 0;
      for (let i = s.active - 1; i >= 0; i--) {
        const n = s.pool[i];
        const part = n.layer === 'rhythm' ? mix.rhythm : n.layer === 'bass' ? mix.bass : mix.melody;
        const layer = n.layer === 'foundation' ? this.floorGain : (n.direct ? mix.animals : fish) * part;
        const x = n.tick(s.rate) * layer;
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
      a = (a * guide.balanceL + directL + guide.left * mix.animals) * s.gain;
      b = (b * guide.balanceR + directR + guide.right * mix.animals) * s.gain;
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
