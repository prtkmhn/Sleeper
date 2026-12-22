import garden from '../../../shared/garden.json';
import { openingMotif, type WorldMusic } from './composer';
﻿import type { ConductCmd, Stage, StageInstrument } from '../core/stage';
import type { LayerTrims, Part } from '../core/types';
import { PARTS, type Lives, type Parts, type Voice } from '../core/voices';
import { scaleNote } from '../core/music';
import { voiceLead } from './voice-leading';
import type { EngineTelemetry } from './engine';
import { FdnReverb } from './primitives';
import type { SampleBank } from './sampler';
import { StageNote } from './stage-note';
import { Place, Rotation } from './rotation';
import { breathAt, motifs, scoreFor, subdivision, tempoAt } from './score';

const levels: Record<StageInstrument, number> = {
  piano: 1, harp: 1, bells: 1, glock: 0.58, pizz: 1, marimba: 1, strings: 0.42,
  beat: 0.23, synth: 0.095, flute: 0.72,
};
const rooms = {
  abyss: [0.89, 2200, 0.32, 0.19], kelp: [0.69, 3400, 0.19, 0.42],
  lagoon: [0.75, 6200, 0.21, 0.72], coral: [0.62, 5200, 0.16, 0.62],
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
  nature: { bells: 1.1 }, relax: { pad: 0.9, bells: 1.2 }, wake: { arp: 1.95 }, skipping: { bells: 2.1 }, move: { pulse: 2 }, uplift: { arp: 2.25 },
};
const block = 32;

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
  private pending: { at: number, seat: Seat, step: number, pan: number, echo?: number, theme?: boolean }[] = [];
  private scale = 1;
  private tempoLift = 1;
  private solo: Part | null = null;
  private hush = false;
  private master = 1;
  private sub = 0;
  private nextJoin = 0;
  private echo = 0;
  private echoTime = 0;
  private entering = true;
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
    // A pitched desk carries the room's quiet sympathetic resonance on
    // arrangements without a dedicated held bass or strings part.
    if(!score.order.includes('pad') && !score.order.includes('bass'))
      this.resonance=this.seats.find(s=>s.inst!=='beat');
    this.room = new FdnReverb(sr / 2);
    const [feedback, hz] = rooms[stage.world];
    this.room.feedback = feedback;
    this.room.setDamping(hz);
    meter.key = meter.breath = 0;
    meter.joining = undefined;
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
    const sampled = inst !== 'beat' && inst !== 'synth';
    const base = sampled && !this.bank[inst]?.length ? (sustain ? 0.11 : 0.25) : levels[inst];
    if (!sampled || this.bank[inst]?.length) vel *= trims[this.stage.id]?.[s.part] ?? 1;
    s.pool[s.active].direct = direct;
    s.pool[s.active++].start(this.bank, inst, midi, vel * base, pan, sustain, hold, drum, rooms[this.stage.world][3]);
    s.last = this.clock;
    this.meter.hits[PARTS.indexOf(s.part)]++;
    this.meter.notes++;
  }
  private trimsEnabled(s: Seat) { return (this.trims[s.part] ?? 1) > 0; }

  private play(s: Seat, i: number, first = false) {
    const { root, scale } = this.score;
    const [calls, shape, answers, progression] = motifs[this.stage.id];
    const bar = Math.floor(i / 16), slot = i % 16;
    const degree = progression[bar % 4];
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
      const chord = low ? [pitch(degree) - 12] : (scale.length === 5 ? [0, 2, 3] : [0, 2, 4]).map(d => pitch(degree + d));
      const rain = this.stage.id === 'rain';
      this.previous = voiceLead(this.previous, chord, low || rain ? 35 : 43, low || rain ? 55 : 68);
      this.previous.forEach((m, k) => this.note(s, m, low ? 1.4 : 0.85 - 0.08 * k, (k - 1) * 0.18, Infinity, 0, true));
      this.meter.chord = bar % 4;
      return;
    }
    const busy = this.parts[s.part]?.busy ?? 1;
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
        this.note(s, pitch(degree + (slot % 4 ? 2 : 0)) + (s.inst === 'glock' ? 24 : 0), slot % 4 ? 0.38 : 0.68, -0.18, beat * 0.58);
      } else if (this.stage.id === 'move' && slot === 15 && bar % 2) {
        this.note(s, pitch(degree + 1) + 24, 0.36, 0.14, beat * 0.36);
      }
      return;
    }
    const reply = s.part === 'arp';
    const pickup = this.stage.id === 'nature' && reply && slot < 8 && !this.seats[1].joined;
    const idx = (pickup ? calls : reply ? answers : calls).indexOf(slot);
    if (!first && idx < 0 && !(busy > 1.5 && slot % 4 === 3)) return;
    const j = Math.max(0, idx);
    const contour = shape[(reply ? shape.length - 1 - j % shape.length : j + bar * (shape.length === 4 && calls.length === 1 ? 1 : 0)) % shape.length];
    // On alternate repeats turn back towards the tonic instead of
    // restating the high point. The section answers the changed ending.
    const turn = bar % 8 >= 4 && j >= 2;
    const d = turn ? degree + Math.max(0, contour - 2) : degree + contour + (bar % 4 === 2 && !reply ? 1 : 0);
    const octave = s.inst === 'glock' ? 24 : s.inst === 'pizz' || s.inst === 'marimba' || reply ? 0 : 12;
    if (this.stage.id === 'wake' && !reply && (slot === 0 || slot === 8))
      this.note(s, pitch(degree + (slot ? 4 : 0)) - 12, 0.76, -0.28, beat * 3.7);
    const taper = this.stage.id === 'skipping' ? 0.13 : 0.055;
    this.note(s, pitch(d) + octave, (reply ? 0.72 : 1) * (1 - taper * j), reply ? 0.27 : -0.09, beat * (reply ? 1 : this.stage.id === 'wake' ? 3 : 1.65));
  }

  private advance() {
    const t = this.clock / this.sr;
    this.bpm = tempoAt(this.stage, t, this.scale, this.cadence);
    // Match the energy of held notes to the gesture even when the next
    // subdivision is seconds away. Never retune a running pitched sample.
    this.tempoLift = Math.sqrt(this.bpm / tempoAt(this.stage, t, 1, this.cadence));
    this.meter.breath = breathAt(this.stage, t);
    if (this.entering && t >= this.nextJoin) {
      const s = this.seats.find(a => !a.joined);
      this.meter.joining = s?.part;
      if (s) {
        s.joined = true;
        this.meter.waiting = this.seats.filter(a => !a.joined).map(a => a.part);
        this.play(s, this.tick, true);
        this.nextJoin = this.meter.waiting.length ?
          this.stage.intro.seconds * (this.seats.length - this.meter.waiting.length) / (this.seats.length - 1) : t + 1;
      } else this.entering = false;
    }
    if (this.remaining <= 0) {
      if (!(this.tick % 2)) this.meter.beats++;
      for (const s of this.seats) {
        if (s.joined && this.clock - s.last > this.sr * (s.inst === 'bells' && this.stage.world === 'abyss' && !this.stage.spatial ? 0.8 : 0.15)) this.play(s, this.tick);
      }
      this.remaining += subdivision(this.stage, this.tick++);
    }
    this.remaining -= block * this.bpm / (60 * this.sr);
    for (const s of this.seats) s.rotation?.aim(t, block);
    while (this.pending.length && this.pending[0].at <= this.clock) {
      const q = this.pending.shift()!;
      this.note(q.seat, scaleNote(this.score.root + 12, this.score.scale, q.step), q.theme?.56:1, q.pan, q.theme?.85:.38, q.step % 3, false, !q.theme);
      if (q.echo !== undefined) { this.meter.echoes++; this.meter.echoAt = q.echo; }
    }
  }

  conduct(cmd: ConductCmd, replay = false) {
    if (cmd.kind === 'tempo' && Number.isFinite(cmd.scale)) this.scale = cmd.scale;
    if (cmd.kind === 'hush') this.hush = true;
    if (cmd.kind === 'solo' || cmd.kind === 'swell') {
      this.hush = false;
      if (cmd.kind === 'solo') this.solo = cmd.part;
      else {
        const s = this.seats.find(a => a.part === cmd.part);
        if (s) s.swell = Math.min(2, Math.max(0, 1 + cmd.amount));
      }
    }
    if (cmd.kind === 'lead') {
      const s = this.seats.find(a => a.part === cmd.part);
      if (!s || s.active > s.pool.length - 3) return;
      const step = Math.round(Math.max(0, Math.min(2, 1 + cmd.y)) * this.score.scale.length);
      const octave = s.part === 'bass' ? -12 : 0;
      this.note(s, scaleNote(this.score.root + octave, this.score.scale, step), .3 + .4 * Math.max(0, Math.min(1, cmd.strength)), Math.max(-1, Math.min(1, cmd.x)), s.part === 'pad' ? 1.6 : .5, step % 3, s.part === 'pad');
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
          const instruments={kelp:'synth',coral:'glock',anemone:'harp',sponge:'pizz',rock:'marimba',sand:'beat',crystal:'bells',surface:'piano'} as const;
          const pitch=scaleNote(this.score.root,this.score.scale,step);
          const pad=cmd.material==='kelp';
          this.note(s,pitch+(cmd.material==='rock'?-12:pad?0:12),.36*Math.max(.2,Math.min(1,cmd.strength??1)),pan,pad?1.3:.23,2,pad,true,instruments[cmd.material]);
          return;
        }
        this.pending.push({ at: this.clock, seat: s, step, pan });
        if (replay) {
          if (this.clock > this.echoTime) this.echo = 0;
          this.echoTime = Math.max(this.clock + this.sr * 2, this.echoTime + this.sr * 0.32);
          this.pending.push({ at: this.echoTime, seat: s, step, pan: -pan, echo: this.echo++ });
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
      const target = trim * breath * shape * this.tempoLift * (this.solo && s.part !== this.solo ? 0.2 : 1);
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
    // Decimate the diffuse return only. Average pairs before entering the tank.
    this.send += (l + r) * 0.25;
    if (this.sub % 2 === 0) {
      this.room.tick(this.send, this.wet);
      this.send = 0;
    }
    this.master = this.hush ? Math.max(0.001, this.master - 0.5 / this.sr) : this.master + (1 - this.master) * 35 / this.sr;
    const g = this.master * (mix[this.stage.id] ?? 1);
    const wet = rooms[this.stage.world][2];
    this.left = g * (l + wet * this.wet[0]);
    this.right = g * (r + wet * this.wet[1]);
    if (playing) this.clock++;
  }
}
