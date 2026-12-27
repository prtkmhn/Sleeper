import type { EchoPoint } from './composer';
import type { ConductCmd, Stage, StageInstrument } from '../core/stage';
import type { LayerTrims, Part } from '../core/types';
import { cellOf, PARTS, type Cell, type Lives, type Parts, type Row, type Voice } from '../core/voices';
import { type Lean, NO_LEAN } from '../core/lean';
import { songMidi } from './soft';
import { scaleNote } from '../core/music';
import { voiceLead } from './voice-leading';
import { LIMITS, type Bed } from './bed';
import { STRAND_OF } from './strands';
import type { EngineTelemetry } from './engine';
import { FdnReverb } from './primitives';
import type { SampleBank } from './sampler';
import { FishVoice } from './fish-voice';
import { VOICES, type VoiceName } from './animal-voice';
import { castOf, playerOf, TOUCH, type Card, type Step } from './animal-cards';
import { CHAPTER, rowOf, tunesFor, vary, type Sung } from './song-sheet';
import { TideMix } from './tide-mix';
import { StageNote } from './stage-note';
import { Place, Rotation } from './rotation';
import { arrangements, breathAt, chance, fullness, motifs, scoreFor, songAt, subdivision, tempoAt } from './score';

const levels: Record<StageInstrument, number> = {
  piano: 1, strings: 0.42,
  beat: 0.23, synth: 0.095, flute: 0.72, clarinet: 0.72,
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

/** One animal in front, until its phrase is over. Held under a finger it has no end and sings on. */
interface Feature { seat: Seat; until: number; next: number; count: number }
/** One note an animal is going to sing. Its pitch is chosen when it sounds, from the notes that fit then:
 * so many steps from the middle of its range, or at a height the finger drew. */
interface Sound {
  at: number; seat: Seat; voice: VoiceName; low: number; high: number; centre: number; step: number;
  hold: number; vel: number; pan: number; bend?: number; direct?: boolean; echo?: number; echoPoint?: EchoPoint;
  /** A note of a written tune: the pitch it wants. `weak` ones may pass through any note of the scale. `first` starts the tune. */
  midi?: number; weak?: boolean; first?: boolean;
}
/** How a phrase is said. `unit`: seconds in one of its counts. `centre`: 0 low to 1 high in the animal's range.
 * `shift`: so many steps up or down. `row`: another of its three tunes than the one for its place. */
interface Say { card?: Card; unit?: number; centre?: number; shift?: number; row?: Row; gain?: number; pan?: number; after?: number }
/** A line drawn by the finger, as heights 0..1 in time with the music. */
type Tune = { at: number; height: number; length: number }[];
/** Over a bed: how far the one in front rises (more where the music is full) and everything else steps back, and how fast
 * in dB a second: for a touch, for a turn of an animal's own, and on the way home. */
const FRONT = 3, FULLER = 3, BACK = -4, STEP = 24, TURN = 5, RETURN = 0.75;
/** Over a bed an answer to a touch is played this much stronger than a turn of the animal's own. */
const ANSWER = 1.45;

/** Where many players together begin to be held back: -20 dB. */
const CEILING = .0056;
/** Songs whose recording is quieter than most, or whose animals hold very long notes, need a lower one. */
const lower: Record<string, number> = { odyssey: .42, recovery: .8 };
const limitTo = (n: number) => Math.max(-1, Math.min(1, n));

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
  readonly species: string;
  readonly card: Card;
  /** Sings by itself. Plants and stones only answer a touch. */
  readonly alone: boolean;
  /** What the listener taught it, for as long as this song plays. */
  tune?: Tune;
  /** Its written tunes in this song, how often it has sung, and the height it was last heard at. */
  readonly sheet: Record<Row, Sung>;
  turns = 0;
  heard = 0;
  /** The place the listener left it at. */
  cell?: Cell;
  constructor(sr: number, stage: Stage, readonly part: Part, readonly inst: StageInstrument, orbit: number, chord: number[]) {
    const { species, card, alone } = playerOf(stage, part);
    this.species = species;
    this.card = card;
    this.alone = alone;
    this.sheet = tunesFor(stage, part, card);
    this.guide = new FishVoice(sr, VOICES[card.voice], card.low, card.high, chord);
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
  /** Loudness of all players together, quick to notice and slow to forget. */
  private crowd = 0;
  private readonly crowdUp;
  private readonly crowdDown;
  private sounds: Sound[] = [];
  private readonly cast;
  private readonly calf?: Record<Row, Sung>;
  /** Until when somebody sings or rests, and when the leader next calls at calm. */
  private free = 0;
  private call = 0;
  private scale = 1;
  private tempoLift = 1;
  private solo: Part | null = null;
  private hush = false;
  private master = 1;
  /** An animal is as loud under the hand in every song. */
  private readonly even: number;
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
  private singing = 0;
  private turnCount = 0;
  private slow = -1;
  private lastPeak = -Infinity;
  private lastSection?: string;
  private lastPiece = -1;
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
    for (const seat of this.seats) {
      const cell = cellOf(value[seat.part]), was = seat.cell;
      seat.guide.restore(value[seat.part]);
      seat.cell = cell;
      if (cell?.row !== was?.row || cell?.column !== was?.column) this.settle(seat);
    }
  }
  lives: Lives = {};
  rates: Partial<Record<Part, number>> = {};
  left = 0;
  right = 0;

  constructor(readonly stage: Stage, private sr: number, private meter: EngineTelemetry) {
    const score = this.score = scoreFor(stage);
    this.bpm = score.bpm;
    this.mixer = new TideMix(sr);
    this.crowdUp = 1 / (.04 * sr);
    this.crowdDown = 1 / (.7 * sr);
    this.arrangement = arrangements[stage.id];
    this.cast = castOf(stage);
    if (this.cast.calf) this.calf = tunesFor(stage, this.cast.lead, this.cast.calf, true);
    this.even = 1 / (mix[stage.id] ?? 1);
    this.call = 45 * sr;
    // Open with weather, then let the first player come in through it.
    if (stage.id === 'rain') this.nextJoin = 2.5;
    if (stage.id === 'nature' || stage.id === 'ocean') this.nextJoin = 0.8;
    this.seats = score.order.map((k, i) => new Seat(sr, stage, k, score.instruments[k]!, stage.spatial ? i : -1, this.chord()));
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
    meter.rise = 0;
    meter.peaks ??= 0;
    meter.joining = meter.featured = undefined;
    meter.waiting = score.order.slice();
  }

  /** One animal carries the whole recording (the ride): the players rest. */
  private get carried() { return !!this.bed?.strands.on; }

  private note(s: Seat, midi: number, vel: number, pan: number, hold: number, drum = 0, sustain = false, direct = false, color?: StageInstrument) {
    // Only the soft beat under your steps goes on in the one ocean.
    if (this.carried && !(this.bed!.steps && s.inst === 'beat')) return;
    if (s.inst !== 'beat' && !color && hold !== Infinity) return this.voiced(s, s.card.voice, this.within(s, midi), vel, pan, hold, undefined, direct);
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
    else if (s.guide.placed && !direct && inst !== 'beat') midi = s.guide.around(midi);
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

  /** A written line in the animal's own range, around the place the hand gave it. */
  private within(s: Seat, midi: number) {
    if (s.guide.placed) return s.guide.around(midi);
    while (midi > s.card.high) midi -= 12;
    while (midi < s.card.low) midi += 12;
    return midi;
  }

  /** Every note an animal sings goes through here, in its own voice. */
  private voiced(s: Seat, name: VoiceName, midi: number, vel: number, pan: number, hold: number, bend?: number, direct = false) {
    if (this.carried) return;
    if (s.active >= s.pool.length || (!this.trimsEnabled(s) && this.clock >= s.auditionUntil)) return;
    const voice = VOICES[name], recorded = voice.sample && this.bank[voice.sample]?.length;
    midi = songMidi(midi);
    if (this.bed) this.bed.count();
    const n = s.pool[s.active++];
    n.direct = direct;
    n.layer = 'animal';
    // The song's own trim is for its written backing. An animal is as loud in every song.
    n.start(this.bank, voice.sample ?? 'synth', midi, vel * (recorded ? voice.recorded : voice.level) / (mix[this.stage.id] ?? 1),
      Math.max(-1, Math.min(1, pan)), false, hold, 0, rooms[this.stage.world][3], .07, false, voice, bend);
    s.last = this.clock;
    this.meter.hits[PARTS.indexOf(s.part)]++;
    this.meter.notes++;
  }

  /** The notes that fit now, as pitch classes. */
  private chord(seconds?: number): number[] {
    if (this.bed) return this.bed.best(seconds);
    const { root, scale } = this.score, { span, sustain } = this.arrangement;
    const degree = motifs[this.stage.id][3][Math.floor(Math.max(0, this.tick - 1) / (span * sustain)) % 4];
    return (scale.length === 5 ? [0, 2, 3] : [0, 2, 4]).map(d => scaleNote(root, scale, degree + d) % 12);
  }

  private sound(q: Sound) {
    const chord = this.chord(q.hold), notes: number[] = [];
    if (q.midi !== undefined) return this.melodic(q as Sound & { midi: number }, chord);
    for (let m = q.low; m <= q.high; m++) if (chord.includes(m % 12)) notes.push(m);
    if (!notes.length) return;
    // A phrase that runs out of its range turns back instead of sticking to the edge.
    const top = notes.length - 1;
    let i = Math.abs(Math.round(q.centre * top) + q.step);
    if (i > top) i = Math.max(0, 2 * top - i);
    this.voiced(q.seat, q.voice, notes[i], q.vel, q.pan, q.hold, q.bend, q.direct);
    if (q.echo !== undefined) {
      this.meter.echoes++;
      this.meter.echoAt = q.echo;
      this.meter.echoPoint = q.echoPoint;
    }
  }
  /** A note of a written tune. The recording decides what fits: a strong note moves to the nearest pitch that is in the
   * music now, a short passing one stands as written. Where the tune moves on, it is not pulled back to the same pitch. */
  private melodic(q: Sound & { midi: number }, chord: number[]) {
    const s = q.seat, before = q.first ? 0 : s.heard;
    let midi = q.midi;
    if (!chord.includes(midi % 12) && !(q.weak && q.hold <= .7)) {
      let best = Infinity;
      for (let m = q.low; m <= q.high; m++) if (chord.includes(m % 12)) {
        const far = Math.abs(m - q.midi) + (m === before ? 1.5 : 0);
        if (far < best) { best = far; midi = m; }
      }
      if (best === Infinity) return;
    }
    // Voices that slide come from where the last note was.
    const own = VOICES[q.voice], most = own.slide > .05 ? Math.abs(own.bend) : 0;
    const bend = most ? before ? Math.max(-most, Math.min(most, before - midi)) : own.bend : undefined;
    s.heard = midi;
    this.voiced(s, q.voice, midi, q.vel, q.pan, q.hold, bend, q.direct);
  }
  private sing() { while (this.sounds.length && this.sounds[0].at <= this.clock) this.sound(this.sounds.shift()!); }
  private queue(...more: Sound[]) {
    this.sounds.push(...more);
    this.sounds.sort((a, b) => a.at - b.at);
    this.sounds.length = Math.min(this.sounds.length, 64);
  }

  /** Say a phrase, starting now. Returns when it is over. */
  private get answering() { return this.bed ? ANSWER : 1; }
  private say(s: Seat, steps: readonly Step[], o: Say = {}): number {
    const card = o.card ?? s.card, unit = o.unit ?? 1, from = this.clock + (o.after ?? 0) * this.sr;
    const centre = o.centre ?? (s.guide.placed ? s.guide.height : .5);
    let end = from;
    this.queue(...steps.map(([at, step, length, gain = 1, bend, voice]) => {
      const when = from + at * unit * this.sr;
      end = Math.max(end, when + length * unit * this.sr);
      return { at: when, seat: s, voice: voice ?? card.voice, low: card.low, high: card.high, centre, step: step + (o.shift ?? 0),
        hold: length * unit, vel: gain * (o.gain ?? this.answering * (this.bed && !at ? VOICES[voice ?? card.voice].first : 1)), pan: o.pan ?? 0, bend };
    }));
    return end;
  }
  /** The height it sings at: where it was left, or while it is free what this part of the night gives it. */
  private row(s: Seat): Row { return s.cell?.row ?? rowOf(s.part, s.part === this.cast.lead, this.clock / this.sr); }
  /** Its own tune in this song, or the one it was taught, a little different each time. Returns when it is over. */
  private phrase(s: Seat, o: Say = {}, sheet = s.sheet): number {
    const from = this.clock + (o.after ?? 0) * this.sr, card = s.card;
    let end = from;
    if (s.tune && sheet === s.sheet) {
      this.queue(...s.tune.map(n => {
        const when = from + n.at * this.sr;
        end = Math.max(end, when + n.length * this.sr);
        return { at: when, seat: s, voice: card.voice, low: card.low, high: card.high, centre: n.height, step: o.shift ?? 0,
          hold: n.length, vel: o.gain ?? this.answering, pan: o.pan ?? 0 };
      }));
      return end;
    }
    const sung = sheet[o.row ?? this.row(s)], unit = o.unit ?? 1, tune = vary(sung, s.turns++, this.seed + PARTS.indexOf(s.part) * 101, o.shift);
    this.queue(...tune.notes.map((n, i): Sound => ({ at: from + n.at * unit * this.sr, seat: s, voice: sung.voice, low: 33, high: this.stage.id === 'sleep' ? 60 : 76,
      centre: 0, step: 0, midi: n.midi, weak: n.weak, first: !i, hold: n.length * unit,
      vel: n.gain * (o.gain ?? this.answering) * (this.bed && !i ? VOICES[sung.voice].first : 1), pan: o.pan ?? 0 })));
    return from + tune.length * unit * this.sr;
  }
  /** Seconds in one count of a phrase that answers a touch. Slow songs answer in half the time, so it still feels like an answer. */
  private get count() { const eighth = 30 / this.bpm; return eighth > .42 ? eighth / 2 : eighth; }

  private trimsEnabled(s: Seat) { return (this.trims[s.part] ?? 1) > 0; }

  // Include chord tones, quiet resonance and the drum in the rolling minute.
  // User cues and solos use note() directly so a full minute cannot silence a tap.
  private roomFor(count: number) {
    while (this.starts.length && this.starts[0] <= this.clock - this.sr * 60) this.starts.shift();
    const limit = LIMITS[this.stage.id];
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
    if (this.bed) return this.accompany(this.bed, s, i);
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
  private accompany(bed: Bed, s: Seat, i: number) {
    const { span, sustain, pulse } = this.arrangement, slot = i % span;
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
    // Its own phrases come in turns(), one animal at a time.
  }
  /** Who holds the warm low note of a full song. */
  private get lowest() { return this.seats.find(s => s.part === 'bass' || s.part === 'pad') ?? this.resonance; }

  /** Whose turn is it, or is it a rest? The music goes in rounds. The animals on the left lead, those in the middle play
   * along under them, those on the right answer. While nobody is placed the song's own leader and the others take these
   * roles in turn. At calm there is only the music, the water, and one call from the leader now and then, or a slow round
   * of the animals that have a place. */
  private turns() {
    if (this.features.length || this.clock < this.free) return;
    const { id } = this.stage, bed = this.bed, { lead } = this.cast, t = this.clock / this.sr, calm = this.tide <= .13;
    const able = this.seats.filter(s => this.trimsEnabled(s)), placed = able.filter(s => s.cell);
    const chapter = Math.floor(t / CHAPTER), unit = 30 / this.bpm, night = LIMITS[id] === 8;
    const main = this.seats.find(s => s.part === lead)!;
    if (calm && !placed.length) {
      if (this.clock < this.call || !able.includes(main)) return;
      const end = this.phrase(main, { unit, gain: .8 });
      this.turnCount++;
      main.auditionUntil = Math.max(main.auditionUntil, end + this.sr);
      this.singing = this.free = end;
      this.call = end + (65 + 40 * chance(this.seed + this.turnCount)) * this.sr;
      return;
    }
    if (!bed || (!calm && bed.fish < .05 && !placed.length)) return;
    const n = this.turnCount, loose = calm || bed.fish < .05 ? [] : able.filter(s => !s.cell && s.joined && s.alone);
    if (!loose.length && !placed.length) return;
    const at = (column: Cell['column']) => { const here = placed.filter(s => s.cell!.column === column); return here.map((_, i) => here[(i + n) % here.length]); };
    let leads = at('left'), along = at('centre'), replies = at('right');
    // Every fourth part of a long night somebody else leads.
    const others = loose.filter(s => s !== main), swap = others.length && (n % 3 === 2 || chapter % 4 === 3);
    const free = loose.includes(main) ? swap ? [others[n % others.length], main] : [main, ...others.map((_, i) => others[(i + n) % others.length])] : others.map((_, i) => others[(i + n) % others.length]);
    if (!leads.length) {
      const first = free.shift() ?? along.shift() ?? replies.shift()!;
      leads = [first];
    }
    if (!replies.length && free.length) replies = [free.shift()!];
    // Near full one more joins in underneath, with its own long notes.
    const under = !along.length && !night && bed.bass > .4 ? free.shift() : undefined;
    // The whale's calf answers her, sings along with her, or calls first, depending on where she was left.
    const calf = this.calf && this.calf[this.row(main)] && [leads, along, replies].findIndex(g => g.includes(main));
    const gain = calm ? .8 : .8 + .2 * bed.fish, bar = this.arrangement.span % 3 ? 4 : 3;
    const before = this.sounds.length, sung = this.seats.map(s => s.turns), limit = LIMITS[id] + placed.length * (night ? 8 : 20);
    const round = (time: number) => Math.ceil(((time - this.clock) / this.sr / unit - .01) / bar) * bar * unit;
    let end = this.clock;
    // A round never asks for more notes than a whole minute has: whoever would go over sits this one out.
    const fits = (s: Seat, was: number) => {
      if (this.sounds.length - before <= limit) return true;
      this.sounds = this.sounds.filter(q => q.seat !== s || q.midi === undefined);
      end = was;
      return false;
    };
    const next = (s: Seat, pan: number, sheet = s.sheet) => {
      const was = end;
      end = this.phrase(s, { unit, after: round(was), gain, pan }, sheet);
      fits(s, was);
    };
    if (calf !== undefined && replies.includes(main)) next(main, -.25, this.calf);
    for (const s of leads) next(s, s.cell ? -.3 : 0);
    for (const s of replies) next(s, s.cell ? .3 : n % 2 ? .22 : -.1);
    if (calf !== undefined && leads.includes(main)) next(main, .25, this.calf);
    const last = end, beside = (s: Seat, level: number, o: Say) => {
      // It repeats its tune until the round is over.
      const was = end;
      for (let i = 0, here = this.clock; i < 6 && (last - here) / this.sr > 2 * unit; i++) {
        here = this.phrase(s, { ...o, unit, after: round(here), gain: gain * level });
        end = Math.max(end, here);
        if (!fits(s, was)) return;
      }
    };
    for (const s of along) beside(s, .7, { pan: 0 });
    if (calf !== undefined && along.includes(main)) next(main, .25, this.calf);
    if (under) beside(under, .55, { pan: -.3, row: 'low' });
    const many = this.sounds.length - before;
    if (!bed.room(many, limit)) {
      // Not enough room in this minute: nobody starts, and the same round comes a little later.
      this.clear();
      this.seats.forEach((s, i) => { s.turns = sung[i]; });
      this.free = this.clock + 2 * this.sr;
      return;
    }
    this.turnCount++;
    for (const s of placed) s.auditionUntil = Math.max(s.auditionUntil, end + this.sr);
    this.singing = end;
    // Half the time at the middle of the slider, nearly always at full. The songs for sleep leave more room, and more and
    // more of it as the night goes on.
    const share = Math.min(.95, (.5 * Math.sqrt(bed.fish) + .42 * bed.bass) * (.75 + .5 * Math.max(0, this.full)) * (night ? .6 : 1)) + (placed.length ? .15 : 0);
    const later = night ? 1 + 1.5 * Math.min(1, t / 5400) : 1;
    const rest = calm ? (18 + 14 * chance(this.seed + n)) * this.sr : Math.min(24 * this.sr, Math.max(.4 * this.sr, (end - this.clock) * (1 / Math.max(.05, Math.min(.95, share)) - 1)));
    // The notes of a minute are spread over that minute, never spent at once with silence after them.
    this.free = Math.max(end + rest * later, this.clock + many * 60 / limit * this.sr);
  }

  /** An animal was just left at another place: it sings its tune of that place at once, and the next round follows with
   * everybody in their new roles. A song that opens with its places as they were left starts as usual. */
  private settle(s: Seat) {
    if (this.clock < this.sr || s.guide.held || !this.trimsEnabled(s)) return;
    this.clear();
    this.free = this.clock;
    if (!s.cell) return;
    if (!s.joined) this.join(s, false);
    this.singing = this.free = this.phrase(s, { unit: this.count, pan: { left: -.3, centre: 0, right: .3 }[s.cell.column] });
    s.auditionUntil = Math.max(s.auditionUntil, this.free + this.sr);
  }

  /** The rest of the round is let go. Whoever answers a touch right now finishes. */
  private clear() { this.sounds = this.sounds.filter(q => q.midi === undefined || q.direct || this.front(q.seat)); }

  /** The round stops and nobody starts a phrase for a while. Whoever is touched still answers. */
  wait(seconds: number) {
    this.clear();
    this.singing = Math.min(this.singing, this.clock);
    this.free = Math.max(this.free, this.clock + seconds * this.sr);
  }

  /** The bed has just come in, or run out: let go of what the other way of playing was holding. */
  private changeover() {
    this.hadBed = this.bed;
    for (const s of this.seats) for (let k = 0; k < s.active; k++) s.pool[k].releaseChord();
    this.previous = [];
    this.features = [];
    this.meter.featured = undefined;
    this.sounds = [];
    this.free = this.singing = 0;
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
  /** The water steps back half as far as the music. */
  get behind() { return this.bed ? 10 ** (this.bedLift / 40) : 1; }
  get pulsing() { return 1 - this.flutter; }
  get fill() { return Math.max(0, this.full); }

  /** Come forward for as long as this lasts. A second animal joins the first, a third takes its place. */
  private forward(s: Seat, until: number) {
    this.hush = false;
    // It starts afresh: what it was still going to sing by itself is dropped.
    const old = this.features.find(f => f.seat === s);
    this.features = this.features.filter(f => f !== old).slice(-1);
    this.features.push({ seat: s, until, next: until, count: 0 });
    this.meter.featured = s.part;
    if (!s.joined) this.join(s, false);
    s.auditionUntil = until === Infinity ? Infinity : until + 5 * this.sr;
  }
  private forget(s: Seat) { this.sounds = this.sounds.filter(q => q.seat !== s || q.direct); }

  /** While a finger holds an animal it goes on singing, never twice the same. Then it swims back. */
  private showing() {
    for (const f of this.features) {
      if (this.clock >= f.until) {
        this.features = this.features.filter(a => a !== f);
        this.meter.featured = this.features.at(-1)?.seat.part;
      } else if (f.until === Infinity && this.clock >= f.next) {
        const n = ++f.count, end = this.phrase(f.seat, { unit: this.count, shift: [0, 1, -1, 2][n % 4] });
        f.next = end + 1.5 * this.count * this.sr;
      }
    }
  }

  private density() {
    const x = this.full;
    // Whoever opens the song alone carries it, so do not thin that part.
    if (x < 0.4 && this.entering && this.meter.waiting!.length === this.seats.length - 1) return 1;
    return x < 0.4 ? 0.3 + 1.75 * x : x < 0.6 ? 1 : 1 + (x - 0.6) * 1.75;
  }

  /** Players leave as the song empties and come back as it fills. */
  private seating(t: number) {
    for (const s of this.seats) {
      if (this.front(s)) continue;
      // Whoever was given a place keeps playing there, however calm the song is.
      if (s.joined && !s.cell && this.full < s.need - 0.07) {
        s.joined = false;
        for (let k = 0; k < s.active; k++) s.pool[k].releaseChord();
      } else if (!s.joined && (s.cell || this.full > s.need)) {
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
    if (low) { this.bassArmed = false; this.peak(4); }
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

  /** What the animals in the water move to: is the music climbing or sinking, and has something special just happened?
   * A big part of the song, the slider pushed to full, a new piece of music, or a real swell in the recording. */
  private follow(section: string, bed?: Bed) {
    const dt = block / this.sr;
    this.slow = this.slow < 0 ? this.full : this.slow + (this.full - this.slow) * dt / 6;
    this.meter.rise = limitTo((this.full - this.slow) * 6 + (bed ? bed.swell * 1.2 : 0));
    const piece = bed?.piece ?? -1, fresh = this.lastPiece >= 0 && piece >= 0 && piece !== this.lastPiece;
    const big = this.lastSection !== undefined && section !== this.lastSection && section === 'big';
    if (piece >= 0) this.lastPiece = piece;
    this.lastSection = section;
    if (big || fresh || (bed && bed.swell > .6)) this.peak(20);
  }
  private peak(apart: number) {
    if (this.clock - this.lastPeak < apart * this.sr) return;
    this.lastPeak = this.clock;
    this.meter.peaks = (this.meter.peaks ?? 0) + 1;
  }

  private advance() {
    const t = this.clock / this.sr, bed = this.bed;
    if (bed !== this.hadBed) this.changeover();
    this.mixer.alone = !this.bed;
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
      const touched = this.features.length > 0 || this.seats.some(s => s.guide.held), top = FRONT + FULLER * bed.bass;
      const dt = block / this.sr, way = (from: number, to: number) => { const most = dt * (!to ? RETURN : touched ? STEP : TURN); return from + Math.max(-most, Math.min(most, to - from)); };
      this.bedLift = way(this.bedLift, touched ? BACK : this.clock < this.singing ? -1.5 : 0);
      for (const s of this.seats) s.front = 10 ** ((s.lift = way(s.lift, touched ? this.front(s) ? top : s.guide.held ? FRONT : BACK : 0)) / 20);
    }
    const song = songAt(this.stage.id, t, this.seed), full = fullness(song.energy + this.lean.energy + (this.mixer.target.complexity - .5) * .65, this.tide);
    this.full = this.full < 0 ? full : this.full + (full - this.full) * Math.min(1, 3 * block / this.sr);
    this.level = this.level < 0 ? this.lean.level : this.level + (this.lean.level - this.level) * Math.min(1, block / this.sr);
    this.meter.full = this.full;
    this.meter.section = song.section;
    this.follow(song.section, bed);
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
    if (bed && !bed.steps) this.bpm = beat === undefined ? this.bpm * (bed.tempo || this.stage.tempo.start) / this.stage.tempo.start : bed.bpm!;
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
      if (this.tick % (this.stage.breath ? this.arrangement.span : 4) === 0) this.turns();
      for (const s of this.seats) {
        if (s.joined && this.clock - s.last > this.sr * (s.part === 'bells' && this.stage.world === 'abyss' && !this.stage.spatial ? 0.8 : 0.15)) this.play(s, this.tick);
      }
      this.remaining += subdivision(this.stage, this.tick++);
    }
    this.remaining -= block * this.bpm / (60 * this.sr);
    for (const s of this.seats) s.rotation?.aim(t, block);
    this.showing();
    this.sing();
    // The hand's voice follows the harmony ten times a second.
    if (this.clock % (block * 64) === 0 && this.seats.some(s => s.guide.held || s.guide.placed)) {
      const chord = this.chord();
      for (const s of this.seats) if (s.guide.held || s.guide.placed) s.guide.fit(chord);
    }
  }

  /** What the hand asks for. The first note of an answer sounds at once. */
  conduct(cmd: ConductCmd, replay = false) {
    if (this.carried && cmd.kind !== 'swell' && cmd.kind !== 'tempo' && cmd.kind !== 'hush') {
      // What a page asks of a player lifts that player's part of the recording.
      if ('part' in cmd && cmd.part && cmd.kind !== 'endLead') this.bed!.strands.ask({ kind: 'strand', band: STRAND_OF[cmd.part] ?? 1, amount: 1, for: 2 });
      return;
    }
    this.obey(cmd, replay);
    this.sing();
  }
  private obey(cmd: ConductCmd, replay: boolean) {
    if (cmd.kind === 'tempo' && Number.isFinite(cmd.scale)) this.scale = cmd.scale;
    if (cmd.kind === 'hush') this.hush = true;
    if (cmd.kind === 'solo' || cmd.kind === 'swell') {
      this.hush = false;
      if (cmd.kind === 'solo') this.solo = cmd.part;
      if (cmd.kind === 'solo') {
        // Held under a finger: in front for as long as it lasts, then the same soft way back.
        const s = this.seats.find(a => a.part === cmd.part);
        for (const f of this.features) if (f.until === Infinity) {
          f.until = this.clock;
          f.seat.auditionUntil = this.clock + 5 * this.sr;
        }
        if (s) {
          this.forget(s);
          this.forward(s, Infinity);
          const f = this.features.at(-1)!;
          f.next = this.phrase(s, { unit: this.count }) + 1.5 * this.count * this.sr;
        }
      } else {
        const s = this.seats.find(a => a.part === cmd.part);
        if (s) s.swell = Math.min(2, Math.max(0, 1 + cmd.amount));
      }
    }
    if (cmd.kind === 'gather') {
      // Everyone comes in one after the other, from the deepest up, and holds the same chord.
      this.hush = false;
      this.sounds = this.sounds.filter(q => q.direct);
      const all = this.seats.filter(s => this.trimsEnabled(s)).sort((a, b) => a.card.low - b.card.low);
      all.forEach((s, i) => {
        s.auditionUntil = Math.max(s.auditionUntil, this.clock + 5 * this.sr);
        const short = VOICES[s.card.voice].decay ? [0, .9, 1.8] : [0];
        this.say(s, short.map((at, k): Step => [at, i % 3 - 1, short.length > 1 ? .8 : 3.2, 1 - .15 * k]), { after: i * .12, centre: .45, pan: all.length > 1 ? 1.2 * i / (all.length - 1) - .6 : 0 });
      });
      this.singing = this.clock + 3.5 * this.sr;
      this.free = Math.max(this.free, this.clock + 5 * this.sr);
      return;
    }
    const seat = 'part' in cmd ? this.seats.find(a => a.part === cmd.part) : undefined;
    if (cmd.kind === 'feature' || cmd.kind === 'trick' || cmd.kind === 'choir' || cmd.kind === 'duet' || cmd.kind === 'tune' || cmd.kind === 'scatter') {
      if (!seat) return;
      const { card } = seat, unit = this.count;
      this.forget(seat);
      let end = this.clock;
      if (cmd.kind === 'feature') {
        end = this.phrase(seat, { unit });
      } else if (cmd.kind === 'trick') {
        end = this.say(seat, card.trick);
      } else if (cmd.kind === 'scatter') {
        // Out from the middle to both sides, each one softer.
        for (let i = 0; i < 6; i++) end = this.say(seat, [[0, [0, 2, 1, 3, 2, 4][i], .22, 1 - .11 * i]], { after: i * .085, centre: .35, pan: (i % 2 ? 1 : -1) * i * .16 });
      } else if (cmd.kind === 'choir') {
        // Its friends come in one after the other, above and below, on both sides.
        const n = seat.turns;
        end = this.phrase(seat, { unit });
        seat.turns = n;
        this.phrase(seat, { unit, shift: 2, after: .16, gain: .62 * this.answering, pan: -.6 });
        seat.turns = n;
        this.phrase(seat, { unit, shift: -2, after: .3, gain: .62 * this.answering, pan: .6 });
      } else if (cmd.kind === 'duet') {
        const other = this.seats.find(a => a.part === cmd.other && a !== seat);
        end = this.phrase(seat, { unit, pan: -.25 });
        if (other) {
          // One calls, the other answers in its own voice, then both hold the same moment.
          this.forget(other);
          const calls = (end - this.clock) / this.sr + unit;
          const back = this.phrase(other, { unit, after: calls, pan: .25 });
          const close = (back - this.clock) / this.sr + unit;
          this.say(seat, [[0, 1, 3, .9]], { unit, after: close, pan: -.25 });
          end = this.say(other, [[0, 0, 3, .9]], { unit, after: close, pan: .25 });
          this.forward(other, end);
        }
      } else {
        const tune = this.listen(cmd.line, unit);
        if (!tune.length) return;
        const own = seat.tune;
        seat.tune = tune;
        end = this.phrase(seat);
        if (!cmd.keep) seat.tune = own;
      }
      this.forward(seat, Math.max(end, this.clock + 4.5 * this.sr));
      return;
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
        this.forget(s);
        this.features = [];
        this.meter.featured = undefined;
        if (!s.joined) this.join(s, false);
        this.meter.hits[PARTS.indexOf(s.part)]++;
        this.meter.notes++;
        s.guide.fit(this.chord());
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
        this.say(s, [[0, 0, .38], [.18, 2, .38], [.36, 1, .38]]);
      } else {
        const touch = TOUCH[cmd.material ?? 'water'], pan = Math.max(-1, Math.min(1, cmd.x));
        const { voice, low, high, length } = touch;
        const drop = { at: this.clock, seat: s, voice, low, high, centre: Math.max(0, Math.min(1, .5 + cmd.y / 2)), step: 0, hold: length,
          vel: cmd.material && cmd.material !== 'water' ? .8 * Math.max(.3, Math.min(1, cmd.strength ?? 1)) : .8, pan, direct: true };
        this.queue(drop);
        if (replay) {
          // Only retained echoes set the next deadline. A fast stroke can pluck
          // much faster than playback, so allow one eight-note phrase in flight.
          let count = 0, echo = 0, at = this.clock + this.sr * 2;
          for (const q of this.sounds) {
            if (q.echo === undefined) continue;
            count++;
            echo = q.echo + 1;
            at = Math.max(at, q.at + this.sr * .32);
          }
          if (count < 8) this.queue({ ...drop, at, vel: .55, pan: -pan, echo, echoPoint: [cmd.x, cmd.y] });
        }
      }
    }
  }

  /** Turn a drawn line into a tune: in time with the music, one note for each height it stays at, twelve at most. */
  private listen(line: readonly { at: number; y: number }[], unit: number): Tune {
    const tune: Tune = [], points = line.filter(p => Number.isFinite(p.at) && Number.isFinite(p.y));
    if (points.length < 2) return tune;
    const from = points[0].at, total = Math.min(8, points.at(-1)!.at - from);
    const steps = Math.max(2, Math.min(12, Math.round(total / unit) + 1));
    for (let k = 0, i = 0; k < steps; k++) {
      const at = total * k / (steps - 1);
      while (i < points.length - 1 && points[i + 1].at - from <= at) i++;
      const height = Math.round((limitTo(points[i].y) + 1) * 4) / 8, last = tune.at(-1);
      if (last && last.height === height) last.length += unit;
      else tune.push({ at: k * unit, height, length: unit });
    }
    tune.at(-1)!.length += 2 * unit;
    return tune;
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
      // Only the explicit three-note audition can preview a part that is off; a quiet one keeps its level.
      const level = this.trims[s.part] ?? 1, trim = level === 0 && this.clock < s.cueUntil ? 1 : level;
      const mix = this.mixer, own = mix.animals * this.even;
      const live = preview || guide.held || this.solo === s.part;
      const fish = mix.animals * (live ? 1 : mix.fish);
      const breath = this.stage.breath && s.part === 'pad' ? 0.12 + 0.88 * this.meter.breath : 1;
      const shape = this.clock < s.auditionUntil ? Math.max(s.swell, 1) : s.swell;
      const front = this.bed ? s.front : this.features.length && !this.solo ? this.front(s) ? 1.35 : 0.42 : 1;
      const held = guide.held || this.solo === s.part;
      const lift = held ? Math.max(front, 1) * 2 : front;
      const target = trim * (held ? 1 : breath) * shape * this.tempoLift * this.level * lift * Math.max(this.bed && live ? 1 : 0, 0.72 + 0.56 * Math.max(0, this.full)) * (!this.bed && this.solo && s.part !== this.solo ? 0.2 : 1);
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
      a = (a * guide.balanceL + directL + guide.left * own) * s.gain;
      b = (b * guide.balanceR + directR + guide.right * own) * s.gain;
      l += a; r += b;
      s.energy += (a * a + b * b) * 0.5 * this.master * this.master;
    }
    // Many quick touches add up. All players together stay under one soft ceiling, so a flurry never turns loud.
    const now = (l * l + r * r) * .5, top = CEILING * (lower[this.stage.id] ?? 1) * (this.even * Math.max(1, this.mixer.animals)) ** 2;
    this.crowd += (now - this.crowd) * (now > this.crowd ? this.crowdUp : this.crowdDown);
    if (this.crowd > top) { const ease = (top / this.crowd) ** .42; l *= ease; r *= ease; }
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
