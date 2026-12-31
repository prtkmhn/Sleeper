import { animalsGain, Balance, natureGain, noiseLevel, NoiseFader } from './balance';
import { voiceLead } from './voice-leading';
import { MAX_HZ, MAX_MIDI, phraseRoot, songMidi } from './soft';
import { LiveSongs } from './live-song';
import { Bed, type BedCue, type BedPlan } from './bed';
import { Friends, type Pace } from './friends';
import { StageBand } from './stage-band';
import { stageFor } from '../core/stage';
import { DEFAULT_MIX, lift, NATURE, type NatureName, type SongMix } from '../core/mix';
import { Field, type FieldSound } from './field';
import { leanOf } from '../core/lean';
// LullEngine: the generative soundscape synth.
// Runs inside an AudioWorklet in the browser and in Node for offline tests.
// The Swift port (ios/LullCore/Sources/LullCore/Engine.swift) follows the same structure.

import { chordNotes, midiToHz, nextChordIndex, scaleNote } from '../core/music';
import { entrance, type Part } from './entrance';
import { Rng } from '../core/rng';
import type { LayerName, LayerTrims, ModeSpec, NoiseColor, SoundParams } from '../core/types';
import { LAYER_NAMES } from '../core/types';
import type { Lives, Parts, Voice } from '../core/voices';
import { PARTS, VOICES } from '../core/voices';
import { Turn } from './turn';
import { ColoredNoise, FdnReverb, OnePole, Svf, TWO_PI, panGains, softClip } from './primitives';
import { HumVoice, BurstVoice, Drift, DropVoice, KickVoice, PadVoice } from './voices';
import { Extras } from './extras';
import { Blip, Ocean, type OceanParams } from './ocean';

/** Layers that are background sound, not music: the background level scales them. */
const VOICE_SET = new Set<string>(VOICES);
const AMBIENT = new Set<string>(['noise', 'vinyl', 'birds', 'stream', 'thunder', 'wind', 'rain', 'fire', 'waves', 'crickets']);
import { Composer, openingMotif, type EchoPoint, type WorldMusic } from './composer';
import { type InstrumentName, type SampleBank, SamplerVoice, type Zone, pickZone } from './sampler';

/** Mixer buses for sampled notes. */
const BUS_PAD = 0;
const BUS_BASS = 1;
const BUS_MELODY = 2;
const BUS_ARP = 3;
const BUS_CHIME = 4;
const BUS_WORLD = 5;
const BUS_THEME = 6;

/** Loop lengths relative to the shortest: chosen so they almost never line up (Eno, Music for Airports). */
const LOOP_RATIOS = [1, 1.27, 1.61, 2.03, 2.57, 3.19];

interface MelodyLoop { period: number; next: number; degrees: number[]; gaps: number[]; pan: number; arc: number }

/** Arpeggio shapes over the chord's four tones; a new one is picked with each chord. */
const ARP_PATTERNS = [[0, 1, 2, 3], [0, 1, 2, 3, 2, 1], [0, 2, 1, 3], [0, 3, 1, 2], [0, 2, 3, 1, 3, 2]];
/** Neighbouring keys the music can move to, in semitones. */
const KEY_MOVES = [7, -5, 5, -7, 2, -2];
interface QueuedNote { at: number; midi: number; vel: number; pan: number; kind: 'theme' | 'melody' | 'sparkle' | 'chime' | 'pluck' | 'world'; first: boolean; inst?: InstrumentName; hold?: number; echo?: number; echoPoint?: EchoPoint; extra?: boolean; audition?: Part; tap?: boolean }

const SUB = 32; // samples per control update
/** The faders of the band that set the recording's four parts while one animal carries it. */
const CARRIERS: Voice[] = ['bass', 'pad', 'bells', 'arp'];

export interface EngineTelemetry {
  waiting?: Part[];
  joining?: Part;    // audio-clock cue for the part currently entering
  level: number;      // smoothed output level 0..1
  breath: number;     // 0..1 breathing swell, 0 if mode has none
  chord: number;      // current chord index
  notes: number;      // count of melody/arp notes so far
  beats: number;      // count of beats so far
  wave: number;       // 0..1 wave envelope
  key: number;        // semitones the music has moved from the mode's home key
  echoes: number;     // count of drawn-melody notes played back so far
  echoAt: number;     // which drawn note sounded last (0 = the first)
  echoPoint?: EchoPoint;
  full?: number;      // 0..1 how full the song is now (its own shape with the Tide)
  section?: import('./score').SongSection;
  rise?: number;      // where the music is going: -1 sinking, 0 level, 1 climbing
  peaks?: number;     // count of the song's big moments so far: the only cue for leaps nobody asked for
  featured?: Part;    // the part improvising in front, while it does
  layers?: string;    // over a recorded bed: what the calm-to-full slider lets in, e.g. 'bed water fish bass'
  strands?: number[]; // while an animal carries the recording: how strongly its four parts sound, deep to bright, 0..1
  friends?: number[]; // on the ride: how strongly each animal that joined sounds now, 0..1, by its place
  pace?: Pace;        // on the ride: how fast the music goes, where its beat is, how strong it is
  nature?: NatureName[]; // the sounds of nature that are heard now: they want their recordings
  hits: number[];     // notes so far per part, in PARTS order: the animals light up with them
}

export class LullEngine {
  /** Optional offline meters, before common tone and master gain. Nothing is
   * copied during playback. Channels are stereo pairs in mixer order. */
  stems?: Float32Array[];
  readonly sr: number;
  private rng: Rng;
  /** Its own stream for phrasing, key changes and arp shapes, so the rest of the music keeps its sequence. */
  private mrng: Rng;
  mode!: ModeSpec;
  band?: StageBand;
  private outgoing?: StageBand;
  /** The recorded music under the song. Outlives a change of song, so the old recording can fade. */
  readonly bed: Bed;
  /** The animals that swim with the one that carries the song. */
  readonly friends: Friends;
  /** What is heard now: the goal, or a glide toward it after a swipe to a neighbouring soundscape. */
  private params!: SoundParams;
  private goal!: SoundParams;
  private blendFrom: SoundParams | null = null;
  private blendLeft = 0;
  private trims: LayerTrims = {};
  private songMix = DEFAULT_MIX;
  private gardenWind = 0;
  private gardenFire = 0;
  private readonly insects = { birds: 0, stream: 0, thunder: 0, crickets: 0 };
  private natureAt = 0;
  private readonly chirps = { birds: 0, stream: 0, thunder: 0, crickets: 0 };
  /** Real recordings of the three sounds that are made here and not in the ocean's own mix. */
  private readonly fields: Partial<Record<'wind' | 'fire' | 'crickets', Field>> = {};
  /** The recording of one of them, added to `ex`. Returns how much of the generated one is left to add. */
  private wild(k: 'wind' | 'fire' | 'crickets', g: number): number {
    const f = this.fields[k]; if (!f) return g;
    f.tick(1); this.ex[0] += f.left * g; this.ex[1] += f.right * g;
    return g * f.rest;
  }
  private volume = 0.8;
  private gateTarget = 0;
  private waiting = new Set<Part>();
  private nextEntry = 0;
  private entryGap = 0;
  private seaGain = 0;
  private toneGain = 0;
  private lastMelody = 0;
  private firstPulse = false;
  private firstArp = false;
  private noiseColor: NoiseColor = 'pink';

  // voices
  private pads: PadVoice[] = [];
  private padPan: Float64Array[] = [];
  private humBus = new Uint8Array(24);
  private stringsPlaying = false;
  private hums: HumVoice[] = [];
  private humPan: Float64Array[] = [];
  private kicks: KickVoice[] = [];
  private shakers: BurstVoice[] = [];
  private shakerPan: Float64Array[] = [];
  private drops: DropVoice[] = [];
  private dropPan: Float64Array[] = [];
  private crackles: BurstVoice[] = [];
  private cracklePan: Float64Array[] = [];
  private samplers: SamplerVoice[] = [];
  private samplerBus: number[] = [];
  private bank: SampleBank = {};
  private busGain = new Float64Array(7);
  private composer: Composer;
  private loops: MelodyLoop[] = [];
  private voiced: number[] = [];
  private padMidi: number[] = [];
  private samplerMidi: number[] = [];
  /** Semitones away from the mode's home key, after the music has moved. */
  private keyShift = 0;
  private chordsToModulate = 0;
  private arpPattern: number[] = ARP_PATTERNS[0];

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
  private extras: Extras;
  private ocean: Ocean;
  private bubble: Blip;
  private mixLpL: Svf;
  private mixLpR: Svf;
  private oceanDepth = 0;
  private ambience = 1;
  private ex = new Float64Array(2);
  private rev = new Float64Array(2);
  private dcL = { x: 0, y: 0 };
  private dcR = { x: 0, y: 0 };

  // smoothing
  private sm: Record<LayerName, OnePole>;
  private fastUntil: LayerTrims = {};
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
  private arpIndex = 0;
  private breathPhase = 0;
  private wavePhaseL = 0;
  private wavePhaseR = 0.42;
  private waveRate = 1 / 9;
  private subCount = 0;
  private noteQueue: QueuedNote[] = [];
  private sampleClock = 0;

  readonly telemetry: EngineTelemetry = { level: 0, breath: 0, chord: 0, notes: 0, beats: 0, wave: 0, key: 0, echoes: 0, echoAt: 0, hits: PARTS.map(() => 0) };

  constructor(sampleRate: number, private seed = 1) {
    this.sr = sampleRate;
    this.rng = new Rng(seed);
    this.mrng = new Rng((seed ^ 0x9e3779b9) >>> 0);
    const sr = sampleRate;
    for (let i = 0; i < 12; i++) {
      this.pads.push(new PadVoice(sr));
      this.padPan.push(new Float64Array(2));
      this.padMidi.push(-1);
    }
    for (let i = 0; i < 24; i++) {
      this.hums.push(new HumVoice(sr));
      this.humPan.push(new Float64Array(2));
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
    for (let i = 0; i < 40; i++) {
      this.samplers.push(new SamplerVoice(sr));
      this.samplerBus.push(0);
      this.samplerMidi.push(-1);
    }
    this.mask = new NoiseFader(sr, seed);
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
    this.reverb.setDamping(2600);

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
    this.extras = new Extras(sr, seed);
    this.ocean = new Ocean(sr, seed);
    this.bubble = new Blip(sr);
    this.composer = new Composer(seed);
    this.bed = new Bed(sr);
    this.friends = new Friends(sr, seed);
    this.songs = new LiveSongs(sr, () => new LullEngine(sr, seed));
    this.mixLpL = new Svf(sr);
    this.mixLpR = new Svf(sr);
  }

  setMode(mode: ModeSpec, params: SoundParams): void {
    const first = !this.mode;
    // while sounding, the old soundscape's tempo, light, density and layers glide into the new one
    this.blendFrom = !first && this.gateTarget > 0 ? this.params : null;
    this.blendLeft = this.blendFrom ? BLEND_SECONDS : 0;
    const own = this.composing ? undefined : stageFor(mode.id), elsewhere = !own && !this.composing && !!mode.home, live = elsewhere && !mode.recorded, stage = own ?? (elsewhere ? stageFor(mode.home!) : undefined);
    if (this.isSilent) this.songs.cut();
    if (live) this.songs.start(mode, params); else this.songs.leave();
    this.outgoing = this.blendFrom && stage ? this.band : undefined;
    this.balance = stage ? new Balance(this.sr) : undefined;
    this.band = stage ? new StageBand(stage, this.sr, this.telemetry) : undefined;
    this.mode = mode;
    this.goal = params;
    this.lean();
    if (!this.blendFrom) this.params = params;
    this.noiseColor = mode.noiseColor;
    this.tintNoise(stage ? this.hushColor : mode.noiseColor);
    this.chordTimer = 0; // new chord right away, old one releases slowly
    this.chordIndex = 0;
    this.noteQueue = this.noteQueue.filter((n) => n.kind === 'chime');
    this.keyShift = 0;
    this.chordsToModulate = 30 + this.mrng.int(40);
    if (!stage) this.initLoops();
    else this.loops.length = 0;
    if (this.gateTarget && !this.band) this.beginEntrance();
    this.extras.setTone(stage ? null : mode.tone ?? null);
    this.extras.setOrbit(stage ? null : mode.orbit ?? null);
    if (first) {
      this.smBright.y = params.brightness;
      this.smReverb.y = mode.reverb;
    }
  }

  /** Hand the moment to the band: how far the hour, the weather, the body and a session move it from the song as written. */
  private lean(): void {
    if (!this.band || !this.mode) return;
    const lean = this.band.lean = leanOf(this.mode, this.goal);
    // A song composed live has its own way down into the night.
    if (this.mode.home && !stageFor(this.mode.id)) lean.level = 1;
    this.friends.lean = this.bed.bends ? lean : { tempo: 1, energy: 0 };
    this.ocean.setRain(this.goal.layers.rain - this.mode.layers.rain);
  }

  setParams(p: SoundParams): void {
    this.goal = p;
    this.songs.setParams(p);
    this.lean();
    if (!this.blendFrom) this.params = p;
  }

  /** Seconds left of the glide between soundscapes; 0 when settled. */
  get blending(): number { return this.blendLeft; }

  /** Recorded instruments. Until they arrive the engine plays its synth voices in their place. */
  setBank(bank: SampleBank): void {
    this.bank = { ...this.bank, ...bank };
    this.songs.setBank(bank);
  }

  /** Songs composed while they play, for the one ocean. */
  private readonly songs: LiveSongs;
  /** This engine is one of those: it only composes, and flute and clarinet may play. */
  private composing = false;
  // A melody and a pad may use the same sample family. Route by instrument,
  // independent of the role that scheduled the note, before room and limiter.
  private readonly players = { strings: 1, clarinet: 1, piano: 1, flute: 1 };
  private readonly wanted = { strings: 1, clarinet: 1, piano: 1, flute: 1 };
  private monitor = false;
  private backing = 1;
  private headroom = 1;
  private boosted = 0;
  private unboosted = 0;
  private space = 1;
  followPlayers(trims?: LayerTrims & { monitorPlayer?: number }): boolean {
    // Only a momentary monitor command removes the rest of the arrangement.
    // A saved mix containing three zeros remains a normal mix.
    this.monitor = trims?.monitorPlayer !== undefined;
    const t = this.wanted;
    t.strings = trims?.bass ?? 1;
    t.clarinet = trims?.pad ?? 1;
    t.piano = trims?.bells ?? 1;
    t.flute = trims?.arp ?? 1;
    return t.strings !== 1 || t.clarinet !== 1 || t.piano !== 1 || t.flute !== 1;
  }
  /** Strings, clarinet, piano, flute: whether this song is written for each of them. */
  get ownPlayers(): readonly boolean[] {
    if (this.owned.mode !== this.mode) {
      const { orchestra: o, layers } = this.mode, has = (v: string) => o.melody === v || (layers.arp > 0 && o.arp === v) || o.sparkle === v;
      this.owned = { mode: this.mode, list: [o.pad === 'strings' || has('strings'), has('clarinet'), has('piano'), has('flute')] };
    }
    return this.owned.list;
  }
  private owned: { mode?: ModeSpec; list: boolean[] } = { list: [] };
  private recordingSpace = 1;
  private playedAsked = 0;
  private playedWritten = 0;
  /** The written power of each of the four, for whoever reads it (live-song.ts), who also empties it. */
  readonly playedBy = [0, 0, 0, 0];
  /** Power of the recorded instruments since the last time, as the listener set them and as written. */
  takePlayed(): readonly [number, number] {
    const both = [this.playedAsked, this.playedWritten] as const;
    this.playedAsked = this.playedWritten = 0;
    return both;
  }
  /** Another song, from nothing. Its chances are its own, so you know it again. */
  begin(mode: ModeSpec, params: SoundParams): void {
    this.composing = true;
    this.playedAsked = this.playedWritten = 0; this.playedBy.fill(0);
    this.followPlayers();
    this.backing = this.space = this.headroom = 1;
    this.boosted = this.unboosted = 0;
    Object.assign(this.players, this.wanted);
    const seed = [...mode.id].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 0x01000193) >>> 0, 0x811c9dc5);
    this.rng = new Rng(seed); this.mrng = new Rng((seed ^ 0x9e3779b9) >>> 0);
    for (const pool of [this.pads, this.hums, this.kicks, this.shakers, this.drops, this.crackles, this.samplers]) for (const v of pool) v.active = false;
    this.reverb = new FdnReverb(this.sr); this.reverb.setDamping(2600);
    for (const k of LAYER_NAMES) this.sm[k].y = 0;
    this.noteQueue.length = 0; this.voiced = []; this.busGain.fill(0);
    this.smGate.y = this.gateTarget = this.telemetry.notes = this.telemetry.beats = this.lastMelody = 0;
    this.opened = ''; this.mode = undefined!;
    this.setMode(mode, params);
    this.play();
    this.from = undefined;
  }
  private turns = 0;
  private from?: { at: number; turn: number; seen: number; cue: BedCue };
  /** What it plays now, written like the notes of a recording: this chord as long as it lasts, then what is sure to fit. */
  asCue(time: number): BedCue {
    const old = this.from;
    if (old && old.turn === this.turns && time - old.seen < .5) { old.seen = time; return old.cue; }
    const pcs = (a: number[]) => [...new Set(a.map((n) => ((n % 12) + 12) % 12))], m = this.mode, root = m.rootMidi + this.keyShift;
    const now = pcs(this.voiced.length ? this.voiced : [root]), home = pcs(chordNotes(root + 12, m.scale, m.progression[0], 4)), stays = now.filter((n) => home.includes(n));
    const { tempo } = this.params, beats = (this.tick - this.samplesToTick / Math.max(1, this.tickLength())) / 4;
    const cue: BedCue = {
      zero: time, from: old?.at ?? time, to: Infinity,
      notes: [...Array<number[]>(Math.max(1, Math.min(40, Math.floor(this.chordTimer / this.sr / 2)))).fill(now), stays.length ? stays : [root % 12]],
      beat: m.layers.pulse > .05 || m.layers.arp > .05 ? { bpm: tempo, first: -beats * 60 / tempo } : null,
    };
    this.from = { at: cue.from, turn: this.turns, seen: time, cue };
    return cue;
  }

  get hasSamples(): boolean {
    return Object.keys(this.bank).length > 0;
  }

  setTrims(t: LayerTrims, mix?: SongMix): void {
    if (mix) this.songMix = mix;
    this.ocean.setMix(this.songMix, t);
    for (const k of LAYER_NAMES) {
      if ((this.trims[k] ?? 1) !== (t[k] ?? 1)) {
        this.sm[k].setHz(this.sr / SUB, 5);
        this.fastUntil[k] = this.sampleClock + this.sr * 0.3;
      }
    }
    this.trims = { ...t };
  }

  /** Each part's pitch and busyness, from the animals you lead. */
  private parts: Parts = {};
  // Retune already ringing notes too, without restarting a sample or its envelope.
  private rate = Object.fromEntries(PARTS.map(k => [k, 1])) as Record<Part, number>;
  private targetRate = { ...this.rate };
  private busRate = new Float64Array(7).fill(1);
  private fullness = 0.5;
  private noiseLP = [0, 0];
  private motion: LayerTrims = {};
  setParts(p: Parts): void {
    this.parts = { ...p };
    for (const k of PARTS) this.targetRate[k] = 2 ** (p[k]?.pitch ?? 0);
    for (const k of ['birds', 'thunder', 'crickets', 'stream', 'tone'] as const) this.extras.busy[k] = this.busy(k);
    this.ocean.busy = this.busy('sea');

    this.fireLp.set(380 * this.targetRate.fire, 0.7);
    this.hissLp.set(5200 * this.targetRate.vinyl, 0.6);
  }
  private busy(v: Part): number { return this.parts[v]?.busy ?? 1; }
  private hit(v: Part): void { this.telemetry.hits[PARTS.indexOf(v)]++; }

  // Make tempo audible even between sparse events like gusts and raindrops.
  private swell(k: Part): number {
    const speed = this.busy(k);
    if (AMBIENT.has(k) && speed !== 1) {
      const phase = (this.motion[k] ?? 0) + TWO_PI * speed ** 1.5 * this.params.tempo / 60 * SUB / this.sr;
      this.motion[k] = phase % TWO_PI;
      const amount = Math.min(1, Math.abs(speed - 1) * 2);
      return 1 + amount * (0.48 * Math.cos(phase) - 0.36);
    }
    if (speed === 1) return 1;
    const phase = (this.motion[k] ?? 0) + TWO_PI * speed * this.params.tempo / 60 * SUB / this.sr;
    this.motion[k] = phase % TWO_PI;
    return 1 - Math.abs(speed - 1) * 0.24 * (1 - Math.cos(phase));
  }

  /** The animals' small say: a part a few percent louder while its animals swim near, and leaning to their side. */
  private lives: Lives = {};
  setLives(l: Lives): void { this.lives = { ...l }; }
  private lift(v: Voice): number { return Math.max(0.94, Math.min(1.06, this.lives[v]?.lift ?? 1)); }
  /** A note's pan pulled toward where its animals swim. */
  private place(v: Voice, pan: number): number {
    const l = this.lives[v];
    return l ? Math.max(-0.95, Math.min(0.95, pan * 0.85 + Math.max(-0.3, Math.min(0.3, l.pan)))) : pan;
  }

  setVolume(v: number): void {
    this.volume = Math.max(0, Math.min(1, v));
  }

  setNoiseColor(c: NoiseColor): void {
    this.noiseColor = c;
    this.tintNoise(c);
  }
  private tintNoise(c: NoiseColor): void {
    this.noiseL.setColor(c);
    this.noiseR.setColor(c);
  }

  private hush = 0;
  private mask: NoiseFader;
  private bandGain = 0;
  private balance?: Balance;
  private hushGain = 0;
  private hushColor: NoiseColor = 'pink';
  /** A steady coloured noise under any song, to cover the sounds around you. 0 is off. */
  setHush(level: number, color: NoiseColor): void {
    this.hush = Math.max(0, Math.min(1, level));
    this.hushColor = color;
    this.mask.choose(color);
    if (this.band) this.tintNoise(color);
  }

  /** The one ocean is on the screen: see Bed.bends. */
  setBends(on: boolean): void { this.bed.bends = on; this.ocean.balanced = on; this.lean(); }
  /** How strong it is now against how it is written: the night and falling asleep make it softer. */
  get strength(): number { return this.smIntensity.y / Math.max(.1, this.mode.intensity.base); }
  private readonly turn = new Turn();
  /** Your head turned: the music stays where it was. Radians, 0 is straight on. */
  setTurn(angle: number): void { this.turn.target = Math.max(-.6, Math.min(.6, angle)); }

  /** Which recordings sound when, or none. Their sound itself comes in with process(). */
  setBed(plan: BedPlan): void { this.bed.plan(plan); }
  /** You are between two places: how much of what is heard is the song `id` of the other one, and how the listener has set it. */
  setBeside(id: string, share: number, mix?: SongMix, trims: LayerTrims = {}): void {
    this.bed.lean = share;
    this.beside = { ambience: share ? stageFor(id)?.ambience ?? {} : {}, share };
    this.ocean.between(id, share, mix, trims);
  }
  private beside: { ambience: Record<string, number>; share: number } = { ambience: {}, share: 0 };

  play(): void {
    if (!this.gateTarget && this.mode) {
      if (this.band) {
        if (this.band.seats.some(s => s.joined)) this.band = new StageBand(this.band.stage, this.sr, this.telemetry);
      } else this.beginEntrance();
      this.chordTimer = this.samplesToTick = this.tick = this.subCount = 0;
    }
    this.gateTarget = 1;
  }

  pause(): void {
    this.gateTarget = 0;
    this.noteQueue.length = 0;
    this.telemetry.joining = undefined;
  }

  // The world supplies answering phrases. Keep each mode's own lead instrument
  // (e.g. piano vs strings), even when they share a reef.
  private world: WorldMusic | null = null;
  private opened = '';
  private lead?: Part;
  private themeUntil = 0;
  setWorld(w: WorldMusic | null): void { if (this.band) return; this.world = w; this.composer.setWorld(w); }

  /** 0 sparse .. 1 full: how much the world's voice plays, from two fingers turning on the water. */
  setTexture(t: number): void { this.composer.texture = Math.max(0, Math.min(1, t)); }

  /** 0 silent .. 1 as composed .. 2 double: the level of hiss, weather and the sea's rumble under the music. */
  /** A real recording takes the place of a generated sound of nature. Null: forget it. */
  setField(name: NatureName, sound: FieldSound | null): void {
    if (name !== 'wind' && name !== 'fire' && name !== 'crickets') return this.ocean.setField(name, sound);
    if (sound || this.fields[name]) (this.fields[name] ??= new Field(this.sr, 71 + name.length)).load(sound);
  }
  setAmbience(a: number): void { this.ambience = Math.max(0, Math.min(2, a)); this.ocean.bedGain = this.ambience; }

  /** An animal calls out now (a double tap on the water). */
  callAnimal(): void { this.ocean.callSoon(); }
  /** Round 5: a conductor's gesture (core/stage.ts ConductCmd). */
  conduct(cmd: import('../core/stage').ConductCmd): void {
    if (cmd.kind === 'tide') this.tide = Math.max(0, Math.min(1, cmd.amount));
    else if (cmd.kind === 'carry') { this.bed.strands.carry(cmd.on); if (cmd.on) this.songs.ready(); }
    else if (cmd.kind === 'strand') this.bed.strands.ask(cmd);
    else if (cmd.kind === 'friend') this.friends.ask(cmd);
    else if (cmd.kind === 'figure') this.friends.figure(cmd);
    else this.band?.conduct(cmd);
  }
  /** Outlives a change of song. */
  private tide = 0.5;

  private accent: LayerTrims = {};
  private solo: Part | null = null;
  private duck = 1;

  /** Audition on the audio clock. Dragging plays a single articulation at the
   * new trim. A tap briefly brings the part forward, even a muted ghost. */
  phrase(k: Part, tap = true): void {
    if (this.band) return this.band.conduct({ kind: 'cue', part: k });
    if (!this.mode || !this.gateTarget) return;
    this.noteQueue = this.noteQueue.filter(q => q.audition !== k);
    if (!tap) {
      this.waiting.delete(k);
      this.telemetry.waiting = [...this.waiting];
      this.accent[k] = 0;
      if (this.solo === k) this.solo = null;
      if (!(this.trims[k] ?? 1)) return;
    }
    const gap = Math.max(0.14, Math.min(0.44, 24 / this.goal.tempo / this.busy(k)));
    const steps = tap ? [0, 2, 1] : [0];
    steps.forEach((step, i) => this.enqueue({
      at: this.sampleClock + Math.round(gap * i * this.sr),
      midi: step, first: i === 0, audition: k, tap, kind: 'pluck',
      vel: i === 0 ? 0.83 : 0.65, pan: (i - 1) * 0.18,
    }));
  }

  private articulate(k: Part, q: QueuedNote): void {
    if (q.tap) {
      this.solo = k;
      this.accent[k] = 1;
      if (k !== 'sea' && k !== 'tone') {
        this.sm[k].setHz(this.sr / SUB, 6);
        this.fastUntil[k] = this.sampleClock + this.sr * 0.65;
      }
    }
    this.hit(k);
    if (k === 'pulse') {
      this.kicks[this.freeIn(this.kicks)].trigger(q.vel);
    } else if (k === 'bells' || k === 'arp' || k === 'pad' || k === 'bass') {
      const o = this.mode.orchestra;
      const inst = this.legacyVoice(k === 'arp' ? o.arp : k === 'bells' ? o.melody : 'strings');
      const bus = k === 'arp' ? BUS_ARP : k === 'bells' ? BUS_MELODY : k === 'pad' ? BUS_PAD : BUS_BASS;
      const root = this.chord[q.midi] || this.mode.rootMidi + 12;
      const midi = root + (k === 'bass' ? -12 : k === 'arp' ? 12 : 0);
      const bank = this.bank[inst];
      if (bank && !(k === 'pad' && o.pad === 'synth')) {
        this.playSample(inst, bank, midi, q.vel, inst === 'strings' ? 0.1 : 0.075, 0.38, 0.68, q.pan, 6, 0, bus);
        this.telemetry.notes++;
      } else this.playHum(midi, 1.25, q.vel, q.pan, bus);
    } else if (k === 'sea') {
      // A tap can audition even when the sea master has stopped the ocean.
      this.bubble.start(190 * 2 ** (q.midi / 4), 0.65, 0.4, 0.08 * q.vel, q.pan);
    } else if (k === 'rain') {
      const i = this.freeIn(this.drops);
      this.drops[i].trigger((220 + 46 * q.midi) * this.rate.rain, 0.04, q.pan);
      panGains(q.pan, this.dropPan[i]);
    } else if (k === 'fire' || k === 'vinyl') {
      const i = this.freeIn(this.crackles);
      this.crackles[i].trigger(Math.min(1600, (k === 'fire' ? 730 : 1100) * this.rate[k]), 0.7, 0.08, 0.09, q.pan, 0);
      panGains(q.pan, this.cracklePan[i]);
    } else if (q.first) this.extras.accent(k);
  }

  private emphasis(k: Part): number {
    const pulse = this.accent[k] ?? 0;
    if (pulse > 0) {
      this.accent[k] = Math.max(0, pulse - 1.8 * SUB / this.sr);
      return pulse;
    }
    return 0;
  }

  /** Three soft notes mark a focus break, the end of a break, or a timer. */
  chime(): void {
    if (this.band) return this.band.conduct({ kind: 'cue', part: this.band.seats.find(s => s.inst !== 'beat')?.part ?? this.band.score.order[0] });
    if (!this.mode) return;
    const base = phraseRoot(this.mode.rootMidi + this.keyShift + 12, 12);
    [0, 2, 4].forEach((step, i) => {
      this.enqueue({
        at: this.sampleClock + Math.round(i * 0.22 * this.sr), midi: scaleNote(base, this.mode.scale, step),
        vel: 0.7, pan: (i - 1) * 0.3, kind: 'chime', first: i === 0,
      });
    });
  }

  /** The sea itself: whale song, whistles, clicks, pings, bubbles, the tide, and the depth's muffled light. */
  setOcean(p: OceanParams): void {
    this.ocean.set(p);
    this.oceanDepth = Math.max(0, Math.min(1, p.depth));
  }

  /** A note plucked by a finger on the water: x -1..1 is left to right, y -1..1 is low to high. */
  pluck(x: number, y: number): void {
    if (this.band) return this.band.conduct({ kind: 'accent', x, y }, true);
    if (!this.mode) return;
    const step = Math.round((Math.max(-1, Math.min(1, y)) + 1) * this.mode.scale.length);
    const midi = scaleNote(phraseRoot(this.mode.rootMidi + this.keyShift), this.mode.scale, step);
    this.enqueue({ at: this.sampleClock, midi, vel: 0.45, pan: Math.max(-1, Math.min(1, x)) * 0.8, kind: 'pluck', first: false });
    this.composer.hear(step, [x, y]);
  }

  get currentNoiseColor(): NoiseColor {
    return this.noiseColor;
  }

  get isSilent(): boolean {
    return this.gateTarget === 0 && this.smGate.y < 0.0005;
  }

  // ---------------------------------------------------------------- scheduling

  private beginEntrance(): void {
    this.solo = null; this.accent = {};
    this.waiting = new Set(entrance(this.mode, this.goal, this.ocean.active));
    const lead = PARTS.find(k => this.waiting.has(k));
    this.lead = this.world && this.opened !== this.mode.id ? lead : undefined;
    this.opened = this.mode.id;
    this.themeUntil = 0;
    if (this.lead) this.waiting = new Set([this.lead, ...this.waiting]);
    this.telemetry.waiting = [...this.waiting];
    this.entryGap = this.sr * Math.max(1.42, Math.min(1.94, 118 / this.goal.tempo));
    this.nextEntry = this.sampleClock + (this.lead && this.blendFrom ? 0.94 * this.sr : 0);
    this.firstPulse = this.firstArp = true;
    this.telemetry.joining = undefined;
  }

  private openTheme(w: WorldMusic): void {
    const motif = openingMotif(w);
    const beats = motif.dur.reduce((a, b) => a + b, 0);
    const beat = Math.min(3.25 / beats, Math.max(2.25 / beats, 60 / (this.goal.tempo * w.pace)));
    let elapsed = 0.49;
    motif.deg.forEach((step, i) => {
      const midi = scaleNote(this.mode.rootMidi + 12 * (1 + w.register), this.mode.scale, step);
      this.enqueue({ at: this.sampleClock + Math.round(elapsed * this.sr), midi,
        vel: i === 0 ? 0.85 : 0.74, pan: 0, kind: 'theme', first: !i, inst: w.lead, hold: Math.min(w.sustain, 1.35) });
      elapsed += motif.dur[i] * beat;
    });
    // Start the next player under the final note's release. In the slowest
    // cell that note lasts four beats, long enough to leave a hole otherwise.
    elapsed -= Math.max(0, motif.dur[motif.dur.length - 1] * beat - 0.32);
    this.themeUntil = this.nextEntry = this.sampleClock + elapsed * this.sr;
  }

  // Work on the audio clock. Skip muted parts without leaving empty slots.
  private advanceEntrance(): void {
    this.telemetry.joining = undefined;
    const opening = this.lead && this.waiting.has(this.lead);
    for (const k of this.waiting) {
      this.waiting.delete(k);
      if ((this.trims[k] ?? 1) === 0) continue;
      if (k === 'sea' ? !this.ocean.active : k !== 'tone' &&
          (!this.trimsEnabled(k) || !this.goal.layers[k])) continue;
      this.telemetry.waiting = [...this.waiting];
      this.telemetry.joining = k;
      if (k === 'pad' || k === 'bass') this.hit(k);
      if (k === 'bells') this.lastMelody = this.sampleClock - this.sr * 20;
      this.nextEntry = this.sampleClock + this.entryGap;
      // Trims can arrive after setMode. Let the first audible group take
      // the solo if the usual lead was muted in a previous visit.
      if (opening && this.world) {
        this.lead = k;
        this.openTheme(this.world);
      }
      if (k === 'birds' || k === 'crickets' || k === 'thunder') this.extras.accent(k);
      if (k === 'sea') this.ocean.callSoon();
      return;
    }
    this.telemetry.waiting = [];
    this.nextEntry = Infinity;
  }

  private trimsEnabled(k: LayerName): boolean {
    return (this.trims[k] ?? 1) > 0 && (!AMBIENT.has(k) || this.ambience > 0);
  }

  private newChord(): void {
    const m = this.mode;
    this.turns++;
    // After a long stretch in one key the music moves to a neighbouring one and arrives on its home chord.
    // Not in tones modes, and not once a sleep session has settled.
    let moved = false;
    if (m.scale.length >= 5 && m.progression.length > 1) {
      this.chordsToModulate--;
      if (this.chordsToModulate <= 0 && (this.params.settle || 0) < 0.3) {
        const opts = KEY_MOVES.filter((k) => Math.abs(this.keyShift + k) <= 7);
        this.keyShift += opts[this.mrng.int(opts.length)];
        this.chordsToModulate = 30 + this.mrng.int(40);
        moved = true;
      }
    }
    this.chordIndex = nextChordIndex(this.chordIndex, m.progression.length, this.rng);
    if (moved) this.chordIndex = 0;
    if (this.telemetry.beats === 0 && this.telemetry.notes === 0) this.chordIndex = 0;
    const root = m.rootMidi + this.keyShift;
    const degree = m.progression[this.chordIndex];
    const notes = chordNotes(root + 12, m.scale, degree, 4);
    for (let i = 0; i < 4; i++) this.chord[i] = notes[i % notes.length];
    this.voiced = voiceLead(this.voiced, notes, Math.min(root + 5, 52), Math.min(MAX_MIDI, root + 31));
    // a part led higher or lower plays its chord an octave up or down; a calm part fewer notes of it
    const pb = this.busy('pad');
    const voiced = pb < 1 ? this.voiced.slice(0, Math.max(1, Math.round(this.voiced.length * pb))) : this.voiced.slice();
    if (pb > 1.3) voiced.push(songMidi(voiced[voiced.length - 1] + 12));
    // Notes the old and new chords share keep ringing; only the voices that move let go and come back in.
    const padKept: boolean[] = voiced.map(() => false);
    for (let j = 0; j < this.pads.length; j++) {
      const p = this.pads[j];
      if (!p.active || p.releasing) continue;
      const i = voiced.findIndex((v, k) => !padKept[k] && v === this.padMidi[j]);
      if (i >= 0) padKept[i] = true; else p.release();
    }
    const strKept: boolean[] = voiced.map(() => false);
    for (let j = 0; j < this.samplers.length; j++) {
      const v = this.samplers[j];
      if (this.samplerBus[j] !== BUS_PAD || !v.active || v.releasing) continue;
      const i = voiced.findIndex((x, k) => !strKept[k] && x === this.samplerMidi[j]);
      if (i >= 0) strKept[i] = true; else v.stop();
    }
    this.stopBus(BUS_BASS);
    // Long sleep chords can last half a minute. Give the opening chord a shorter swell.
    const attack = this.nextEntry !== Infinity ? Math.min(1.6, m.chordSeconds * 0.42) : m.chordSeconds * 0.42;
    const release = m.chordSeconds * 0.75;
    const padLevel = m.layers.pad;
    const strings = m.orchestra.pad === 'strings' ? this.bank.strings : undefined;
    // A late bank download doesn't mean any string voices are sounding yet.
    this.stringsPlaying = !!strings;
    if (padLevel > 0) {
      if (!this.waiting.has('pad') && this.telemetry.joining !== 'pad' && this.trimsEnabled('pad')) this.hit('pad');
      let stagger = 0;
      for (let i = 0; i < voiced.length; i++) {
        const pan = this.place('pad', (i / Math.max(1, voiced.length - 1) - 0.5) * 1.5 + this.rng.range(-0.15, 0.15));
        const det = this.rng.range(5, 11);
        const ph = this.rng.next();
        if (!padKept[i]) {
          const v = this.freePad();
          v.start(midiToHz(voiced[i]), attack, release, det, pan, ph);
          const vi = this.pads.indexOf(v);
          panGains(Math.max(-1, Math.min(1, pan)), this.padPan[vi]);
          this.padMidi[vi] = voiced[i];
        }
        const width = this.rng.range(6, 14);
        if (strings && !strKept[i]) {
          // the string players come in one after another, not all on the same bow stroke
          const clamped = Math.max(-1, Math.min(1, pan * 0.8));
          this.playSample('strings', strings, voiced[i], 0.55, Math.min(attack, m.chordSeconds * 0.35), Infinity, m.chordSeconds * 0.55, clamped, width, stagger, BUS_PAD);
          stagger += this.mrng.range(0.25, 0.9);
        }
      }
    }
    const bassMidi = scaleNote(root - 12, m.scale, degree);
    this.bassTarget = midiToHz(bassMidi);
    if (m.layers.bass > 0 && !this.waiting.has('bass') && this.telemetry.joining !== 'bass' && this.trimsEnabled('bass')) this.hit('bass');
    const bassWidth = this.rng.range(3, 7);
    if (m.layers.bass > 0 && strings) {
      this.playSample('strings', strings, bassMidi, 0.5, m.chordSeconds * 0.3, Infinity, m.chordSeconds * 0.5, 0, bassWidth, 0, BUS_BASS);
    }
    // Chords don't all last the same: some linger, a few pass quickly; a settled sleep session slows them right down.
    const steady = m.id === 'focus' || m.id === 'deeperfocus';
    const linger = steady ? 1 : [1, 1, 1, 0.75, 1.5, 2][this.mrng.int(6)] * (1 + 1.5 * (this.params.settle || 0));
    this.chordTimer = Math.round(m.chordSeconds * this.sr * (steady ? 1 : this.rng.range(0.85, 1.15)) * linger);
    this.arpPattern = ARP_PATTERNS[this.mrng.int(ARP_PATTERNS.length)];
    this.arpIndex = 0;
    this.telemetry.chord = this.chordIndex;
    this.telemetry.key = this.keyShift;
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

  private freeSampler(): number {
    let best = -1;
    let bestAge = -1;
    for (let i = 0; i < this.samplers.length; i++) {
      const v = this.samplers[i];
      if (!v.active) return i;
      const age = v.age + (v.releasing ? 1e9 : 0);
      if (age > bestAge) {
        bestAge = age;
        best = i;
      }
    }
    return best;
  }

  private stopBus(bus: number): void {
    for (let i = 0; i < this.samplers.length; i++) {
      if (this.samplerBus[i] === bus && this.samplers[i].active) this.samplers[i].stop();
    }
  }

  private playSample(
    inst: InstrumentName, zones: Zone[], midi: number, vel: number,
    attack: number, hold: number, release: number, pan: number, widthMs: number, delay: number, bus: number,
  ): void {
    const i = this.freeSampler();
    if (this.composing) { attack = Math.max(attack, inst === 'piano' ? .12 : .18); if (inst === 'flute' || inst === 'clarinet') vel *= .7; }
    midi = songMidi(midi);
    this.samplers[i].start(inst, pickZone(zones, midi), midi, vel, attack, hold, release, pan, this.bright, widthMs, delay);
    this.samplerBus[i] = bus;
    this.samplerMidi[i] = midi;
  }

  /** Eno-style tape loops: each loop repeats a short phrase on its own period, so the music never quite repeats. */
  private initLoops(): void {
    const m = this.mode;
    const o = m.orchestra;
    this.loops = [];
    const n = Math.max(1, Math.min(LOOP_RATIOS.length, o.loops));
    const len = m.scale.length;
    for (let i = 0; i < n; i++) {
      const period = o.loopSeconds * LOOP_RATIOS[i];
      const count = 1 + this.rng.int(3);
      const degrees: number[] = [];
      const gaps: number[] = [];
      let d = len + this.rng.int(len + 2);
      let at = 0;
      for (let k = 0; k < count; k++) {
        degrees.push(d);
        gaps.push(at);
        d += this.rng.chance(0.5) ? -1 - this.rng.int(2) : 1 + this.rng.int(2);
        d = Math.max(len - 2, Math.min(len * 2 + 3, d));
        at += this.rng.range(0.35, 1.1);
      }
      const next = this.sampleClock + Math.round((0.15 + i * 0.6 + this.rng.range(0, 0.5)) * o.loopSeconds * this.sr * 0.5);
      // each loop has its own seat in the room, alternating sides and spreading outwards
      const pan = (i % 2 === 0 ? 1 : -1) * (0.12 + 0.43 * (i / Math.max(1, n - 1)));
      this.loops.push({ period, next, degrees, gaps, pan, arc: this.mrng.range(0, 6.283185307179586) });
    }
  }

  private runLoops(): void {
    const m = this.mode;
    if (!m.layers.bells || this.waiting.has('bells') || !this.trimsEnabled('bells')) return;
    // Guarantee a soft first note, then fill only long rests at night. Respect
    // the part's level, register and the session's final fade throughout.
    const night = m.intensity.sleepFadeMinutes > 0;
    const gap = (this.sampleClock - this.lastMelody) / this.sr;
    if (gap >= 20 || (night && gap >= 9 + 4 * (this.params.settle || 0))) {
      this.lastMelody = this.sampleClock;
      this.enqueue({ at: this.sampleClock + Math.round(this.sr * 0.32), midi: this.chord[this.mrng.int(3)],
        vel: night ? 0.46 : 0.55, pan: 0, kind: 'melody', first: true });
    }
    const o = m.orchestra;
    const density = this.params.density;
    const active = Math.max(1, Math.round(this.loops.length * (0.35 + 0.65 * density)));
    const stretch = Math.max(0.6, Math.min(1.6, 72 / this.params.tempo));
    const base = m.rootMidi + this.keyShift + 12 * (1 + o.melodyOctave);
    for (let i = 0; i < this.loops.length; i++) {
      const lp = this.loops[i];
      if (this.sampleClock < lp.next) continue;
      const period = Math.round(lp.period * stretch * this.sr);
      const late = this.sampleClock - lp.next;
      // A muted loop keeps its place in the bar. Skip every missed phrase
      // instead of playing one per control update when the level comes back.
      lp.next += (1 + Math.floor(late / period)) * period;
      if (late >= SUB) continue;
      if (i >= active || m.layers.bells <= 0) continue;
      if (!this.rng.chance((0.62 + 0.3 * density) * (this.composer.active ? 0.55 : 1))) continue;
      if (this.rng.chance(0.15)) {
        const k = this.rng.int(lp.degrees.length);
        lp.degrees[k] += this.rng.chance(0.5) ? 1 : -1;
      }
      // a slow swell over the loop's repeats, so its phrases rise and fall instead of landing at random levels
      lp.arc += 0.9;
      const swell = 0.8 + 0.2 * Math.sin(lp.arc);
      for (let k = 0; k < lp.degrees.length; k++) {
        const midi = this.fitToChord(scaleNote(base, m.scale, lp.degrees[k]));
        const vel = this.rng.range(0.55, 0.75) * swell * (k === 0 ? 1 : 0.85 - 0.05 * k);
        const pan = Math.max(-0.9, Math.min(0.9, lp.pan + this.mrng.range(-0.08, 0.08)));
        // played by hand: notes after the first sit a touch early or late
        const feel = k === 0 ? 0 : Math.round(this.mrng.range(-0.012, 0.02) * this.sr);
        const at = this.sampleClock + Math.round(lp.gaps[k] * stretch * this.sr) + feel;
        this.enqueue({ at, midi, vel, pan, kind: 'melody', first: k === 0 });
      }
      if (o.sparkle !== 'none' && this.rng.chance(0.18 * density + 0.04)) {
        const midi = this.fitToChord(scaleNote(base + 12, m.scale, lp.degrees[0] + this.rng.int(3)));
        const at = this.sampleClock + Math.round(this.rng.range(0.6, 1.8) * this.sr);
        this.enqueue({ at, midi, vel: 0.4, pan: this.rng.range(-0.8, 0.8), kind: 'sparkle', first: false });
      }
    }
  }

  /** The world's own voice: turns the composer's notes into pitches in this soundscape's key and harmony. */
  private runComposer(): void {
    const m = this.mode;
    this.composer.step(SUB / this.sr, this.params.tempo);
    for (const n of this.composer.out) {
      let midi: number;
      if (n.chord) midi = this.chord[n.deg % 4] + 12 * Math.floor(n.deg / 4) + 12 * n.octave;
      else midi = scaleNote(m.rootMidi + this.keyShift + 12 * (1 + n.octave), m.scale, n.deg);
      if (n.fit) midi = this.fitToChord(midi);
      midi = songMidi(midi);
      while (midi < 28) midi += 12;
      this.enqueue({ at: this.sampleClock + Math.round(n.at * this.sr), midi, vel: n.vel, pan: n.pan, kind: 'world', first: false, inst: n.inst, hold: n.hold, echo: n.echo, echoPoint: n.echoPoint });
    }
  }

  /** Non-chord tones lean onto a nearby chord tone more often than not, so melodies sit inside the harmony. */
  private fitToChord(midi: number): number {
    const pc = ((midi % 12) + 12) % 12;
    let hit = false;
    for (const c of this.chord) if (((c % 12) + 12) % 12 === pc) hit = true;
    if (hit || !this.rng.chance(0.55)) return midi;
    for (const d of [-1, 1, -2, 2]) {
      const q = (((midi + d) % 12) + 12) % 12;
      for (const c of this.chord) if (((c % 12) + 12) % 12 === q) return midi + d;
    }
    return midi;
  }

  private enqueue(note: QueuedNote): void {
    let i = this.noteQueue.length;
    while (i > 0 && this.noteQueue[i - 1].at > note.at) i--;
    this.noteQueue.splice(i, 0, note);
  }

  private playQueued(q: QueuedNote): void {
    if (q.audition) return this.articulate(q.audition, q);
    if (q.echo !== undefined) {
      this.telemetry.echoes++;
      this.telemetry.echoAt = q.echo;
      this.telemetry.echoPoint = q.echoPoint;
    }
    if ((q.kind === 'melody' || q.kind === 'sparkle' || q.kind === 'world') && q.echo === undefined) {
      // Calm leaves space. Busy adds a chord tone after the melody.
      const b = this.busy('bells');
      if (!q.extra) {
        if (b < 1 && this.rng.chance(1 - b)) return;
        if (b > 1 && this.rng.chance(b - 1)) {
          let n = this.chord[this.rng.int(4)];
          while (n <= q.midi) n += 12;
          if (n <= MAX_MIDI) this.enqueue({ ...q, at: this.sampleClock + Math.round(this.sr * this.rng.range(0.12, 0.3)), midi: n, vel: q.vel * 0.7, extra: true });
        }
      }
      if (!this.mode.layers.bells || this.waiting.has('bells') || !this.trimsEnabled('bells')) return;
      this.lastMelody = this.sampleClock;
      this.hit('bells');
      if (this.lives.bells) q = { ...q, pan: this.place('bells', q.pan) };
    }
    const m = this.mode;
    const o = m.orchestra;
    const density = this.params.density;
    const width = this.rng.range(4, 12);
    if (q.kind === 'chime' || q.kind === 'pluck') {
      const piano = this.bank.piano;
      if (piano?.length) this.playSample('piano', piano, q.midi, q.vel, 0.075, 0.75, 1.5, q.pan, width, 0, BUS_CHIME);
      else this.playHum(q.midi, 1.9, q.vel, q.pan, BUS_CHIME);
      return;
    }
    if (q.kind === 'theme') {
      if (!this.lead || !(this.trims[this.lead] ?? 1)) return;
      this.hit(this.lead);
      this.lastMelody = this.sampleClock;
    }
    if (q.kind === 'world' || q.kind === 'theme') {
      const bus = q.kind === 'theme' ? BUS_THEME : q.echo !== undefined ? BUS_CHIME : BUS_WORLD;
      const inst = this.legacyVoice(q.inst ?? o.melody);
      const z = this.bank[inst];
      if (z) {
        const sustained = inst !== 'piano';
        this.playSample(inst, z, q.midi, q.vel, sustained ? 0.15 : 0.075, q.hold ?? 2, sustained ? 1.8 : 1.6, q.pan, width, 0, bus);
      } else {
        this.playHum(q.midi, 2.4, q.vel * 0.9, q.pan, bus);
      }
      if (z) this.telemetry.notes++;
      return;
    }
    const inst = this.legacyVoice(q.kind === 'sparkle' && o.sparkle !== 'none' ? o.sparkle : o.melody);
    const zones = this.bank[inst];
    const bus = BUS_MELODY;
    if (zones) {
      const sustained = inst !== 'piano';
      const hold = sustained ? 1.2 + (1 - density) * 1.5 : 2.5 + (1 - density) * 3;
      const attack = sustained ? 0.12 : 0.075;
      const release = sustained ? 1.4 : 1.6;
      this.playSample(inst, zones, q.midi, q.vel, attack, hold, release, q.pan, width, 0, bus);
      this.telemetry.notes++;
    } else {
      const decay = 1.6 + (1 - density) * 3.6;
      this.playHum(q.midi, decay, q.vel * 1.2, q.pan);
    }
  }

  // Old saved worlds can request retired instruments. Only Nature's stage plays flute.
  private legacyVoice(name: InstrumentName): InstrumentName {
    if (this.composing && (name === 'flute' || name === 'clarinet')) return this.bank[name] ? name : 'strings';
    return name === 'strings' ? 'strings' : 'piano';
  }

  private playHum(midi: number, decay: number, gain: number, pan: number, bus = BUS_MELODY): void {
    const i = this.freeIn(this.hums);
    this.humBus[i] = bus;
    this.hums[i].start(midiToHz(songMidi(midi)), decay, gain);
    panGains(pan, this.humPan[i]);
    this.telemetry.notes++;
  }

  private onTick(): void {
    const m = this.mode;
    const p = this.params;
    const t = this.tick;
    const density = p.density;
    const lv = this.lv;

    // Arpeggio
    if (m.layers.arp > 0 && lv.arp > 0.002 && !this.waiting.has('arp') && this.trimsEnabled('arp') && (this.firstArp || this.rng.chance(Math.min(1, (0.55 + density * 0.4) * (1 - 0.7 * (p.settle || 0)) * this.busy('arp'))))) {
      this.firstArp = false;
      const pat = this.arpPattern;
      const n = this.chord[pat[this.arpIndex % pat.length]] + (Math.floor(this.arpIndex / pat.length) % 2 === 0 ? 12 : 24);
      this.hit('arp');
      this.arpIndex++;
      const pan = this.place('arp', Math.sin(this.arpIndex * 0.9) * 0.6);
      const voice = this.legacyVoice(m.orchestra.arp);
      const zones = this.bank[voice];
      if (zones) {
        const vel = t % 4 === 0 ? 0.75 : 0.55;
        this.playSample(voice, zones, n, vel, 0.075, 1.4, 0.7, pan, 5, 0, BUS_ARP);
        this.telemetry.notes++;
      } else this.playHum(n, 0.48, 0.6, pan, BUS_ARP);
    }

    // Pulse
    if (m.layers.pulse > 0 && !this.waiting.has('pulse') && this.trimsEnabled('pulse') && lv.pulse > 0.002) {
      // the pulse's animals: calm, the beat thins to one a bar; busy, it plays every beat with shakers between
      const pb = this.busy('pulse'), lift = this.rate.pulse;
      const everyBeat = m.pulseFollows === 'cadence' || pb > 1.3;
      const kickEvery = pb < 0.7 ? 16 : everyBeat ? 4 : 8;
      if (this.firstPulse || t % kickEvery === 0) {
        this.firstPulse = false;
        const k = this.kicks[Math.floor(t / 4) % 2];
        k.trigger(t % 16 === 0 ? 1 : 0.8);
        this.telemetry.beats++;
        this.hit('pulse');
      }
      if (pb >= 0.45 && (t % 4 === 2 || (pb > 1.6 && t % 2 === 1))) {
        const i = this.freeIn(this.shakers);
        const pan = this.rng.range(-0.3, 0.3);
        this.shakers[i].trigger(
          Math.min(1750, 1200 * lift), 0.7, 0.085,
          everyBeat ? 0.36 : 0.22, pan, 0,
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
    if (this.blendFrom) {
      this.blendLeft -= SUB / this.sr;
      if (this.blendLeft <= 0) { this.blendFrom = null; this.blendLeft = 0; this.params = this.goal; }
      else this.params = blendParams(this.blendFrom, this.goal, 1 - this.blendLeft / BLEND_SECONDS);
    }
    const p = this.params;
    const m = this.mode;
    if (this.gateTarget && this.sampleClock >= this.nextEntry) this.advanceEntrance();
    for (const k of PARTS) this.rate[k] += (this.targetRate[k] - this.rate[k]) * Math.min(1, 45 * SUB / this.sr);
    const r = this.rate;
    this.busRate[BUS_THEME] = this.lead ? r[this.lead] : 1;
    this.busRate[BUS_PAD] = r.pad;
    this.busRate[BUS_BASS] = r.bass;
    this.busRate[BUS_MELODY] = this.busRate[BUS_WORLD] = r.bells;
    this.busRate[BUS_ARP] = r.arp;
    this.ocean.rate = r.sea;
    for (const k of ['birds', 'thunder', 'crickets', 'stream', 'tone'] as const) this.extras.rate[k] = r[k];
    if (this.solo && !this.accent[this.solo]) this.solo = null;
    this.duck += ((this.solo ? 0.34 : 1) - this.duck) * SUB / this.sr * (this.solo ? 18 : 4);
    const sea = this.waiting.has('sea') ? 0 : this.trims.sea ?? 1;
    const tone = this.waiting.has('tone') ? 0 : (this.trims.tone ?? 1) * this.swell('tone');
    this.seaGain += (sea * this.duck + this.emphasis('sea') * 1.3 - this.seaGain) * 16 * SUB / this.sr;
    this.toneGain += (tone * this.duck + this.emphasis('tone') - this.toneGain) * 16 * SUB / this.sr;
    const tr = this.trims;
    for (const k of LAYER_NAMES) {
      if (this.fastUntil[k] && this.fastUntil[k]! <= this.sampleClock) {
        this.sm[k].setHz(this.sr / SUB, 0.25);
        this.fastUntil[k] = 0;
      }
      const trim = (tr[k] ?? 1) * (AMBIENT.has(k) ? this.ambience : 1) * (VOICE_SET.has(k) ? this.lift(k as Voice) : 1);
      const level = this.waiting.has(k) ? 0 : p.layers[k] * trim * (this.solo === k ? 1 : this.duck);
      const peak = AMBIENT.has(k) ? 0.52 : 0.4;
      this.lv[k] = this.sm[k].tick(level + this.emphasis(k) * peak);
      if (AMBIENT.has(k)) this.lv[k] *= this.swell(k);
    }
    this.lv.bass *= this.swell('bass');
    // Let a twist thin the sounding harmony even between composer phrases.
    // Smooth both held samples and the synth pad, leaving neutral mixes unchanged.
    this.fullness += (this.composer.texture - this.fullness) * Math.min(1, 9 * SUB / this.sr);
    this.lv.pad *= this.swell('pad') * (0.36 + 1.28 * Math.min(0.5, this.fullness));
    const colour = 0.48 * (this.fullness - 0.5);
    const warmth = m.id === 'relax' ? 0.1 : 0;
    this.bright = this.smBright.tick(Math.min(1, Math.max(0.04, p.brightness - warmth + colour)));
    this.cutoff = 220 * Math.pow(2, this.bright * 3.2);
    const intensity = this.smIntensity.tick(p.intensity);
    const gate = this.smGate.tick(this.gateTarget);
    const vol = this.smVolume.tick(this.volume);
    this.gain = intensity * gate * vol;
    this.revMix = this.smReverb.tick(m.reverb);
    const bg = this.busGain;
    const theme = this.lead ? 0.49 * (this.trims[this.lead] ?? 1) : 0;
    bg[BUS_THEME] += (theme * this.duck - bg[BUS_THEME]) * 20 * SUB / this.sr;
    bg[BUS_PAD] = this.lv.pad * 0.5;
    bg[BUS_BASS] = this.lv.bass * 0.55;
    bg[BUS_MELODY] = Math.pow(this.lv.bells, 0.6) * 0.9;
    bg[BUS_ARP] = this.lv.arp * 0.38;
    bg[BUS_CHIME] = Math.max(this.lv.bells + this.lv.arp, 0.3) * 0.5;
    bg[BUS_WORLD] = (0.3 + 1.4 * this.fullness) * bg[BUS_MELODY] * (m.id === 'focus' ? 0.55 : 0.9);

    // Sweep with the smoothed part rates so discrete pitch steps do not click.
    this.rainHp.set(450 * r.rain ** 2, 0.7);
    this.rainLp.set(Math.min(13000, 6500 * r.rain ** 3), 0.6);
    // wind filter
    const wc = this.windCenter.tick(this.busy('wind'));
    this.windBp.set((220 + 820 * wc) * r.wind ** 1.6, 1.4);
    this.windBp2.set((500 + 1400 * wc) * r.wind ** 1.6, 3);
    // waves filter cutoff follows envelope
    const eL = this.waveEnv(this.wavePhaseL);
    const eR = this.waveEnv(this.wavePhaseR);
    this.waveLpL.set((250 + 2600 * eL * eL) * r.waves ** 2, 0.7);
    this.waveLpR.set((250 + 2600 * eR * eR) * r.waves ** 2, 0.7);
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

  /** Every animal holds a real part of the song. Where a live song is written for its instrument it holds exactly that;
   * everywhere else, and in every recording, a piece of the whole. Returns what the live players have to do. */
  private readonly shared: LayerTrims & { monitorPlayer?: number } = {};
  private sharePlayers(): LayerTrims & { monitorPlayer?: number } {
    const trims = this.trims as LayerTrims & { monitorPlayer?: number }, { faders } = this.bed.pieces, live = this.songs.on, own = this.songs.own;
    const alone = trims.monitorPlayer, { thin } = this.songs, real = live && alone !== undefined && own[alone] && thin[alone] < .5;
    for (let k = 0; k < 4; k++) {
      const key = CARRIERS[k], v = trims[key] ?? 1, plays = live && own[k];
      // A part that hardly ever plays is not enough to hold: then the animal has its piece of the whole as well.
      this.shared[key] = !plays || (alone !== undefined && !real) ? 1 : alone === k ? Math.min(2, v * this.songs.lift(k)) : v;
      // Alone, a piece comes forward, so that also the quiet ones can be told.
      faders[k] = real ? 1 : plays && alone === undefined ? 1 + (v - 1) * thin[k] : alone === k ? 2 * v : v;
    }
    this.bed.hands.faders = faders;
    this.shared.monitorPlayer = real ? alone : undefined;
    return this.shared;
  }

  private renderBand(b: StageBand, L: Float32Array, R: Float32Array, n: number, bedL?: Float32Array, bedR = bedL, bedParts?: readonly Float32Array[]) {
    const turn = this.turn; turn.begin(n);
    b.bank = this.bank;
    b.rates = this.targetRate;
    b.parts = this.parts;
    b.lives = this.lives;
    b.trims = this.trims;
    b.mixer.target = this.songMix;
    b.mixer.ocean = this.bed.bends;
    const bed = this.bed, { songs } = this;
    // A song composed live comes in where the recording comes in, and stands still while nothing plays.
    bed.live = songs.on ? songs.cue(bed.time) : undefined;
    if (bed.live) bed.tempo = this.goal.tempo;
    const parts = bed.bends ? this.sharePlayers() : undefined;
    if (!this.isSilent && songs.render(n, bed.recorded, parts)) {
      const { left, right } = songs;
      if (bedL) for (let i = 0; i < n; i++) { left[i] += bedL[i]; right[i] += bedR![i]; }
      bedL = left; bedR = right;
    }
    // The quiet garden scores have a sparse opening. Keep the instruments
    // another half dB back there before the running estimate has settled.
    // A song recorded part by part, or a whole song by somebody, needs nothing: the animals hold its parts and add none of their own.
    const accompaniment = bed.complete ? 0 : this.mode.home === 'recovery' ? .91 : .975;
    const stems = this.stems;
    const nature = b.stage.id === 'nature';
    const put = (k: 'wind' | 'fire' | 'crickets') => {
      // The wind over the ice and the glow of the vents belong to those songs.
      const { ambience, share } = this.beside, written = (b.stage.ambience[k] ?? 0) * (1 - share) + (ambience[k] ?? 0) * share;
      // A storm outside brings its wind.
      const storm = k === 'wind' && bed.bends ? 2.5 * Math.max(0, this.goal.layers.wind - this.mode.layers.wind) : 0;
      if (bed.bends) {
        const v = written || storm ? (this.trims[k] ?? 1) * this.songMix.weather : this.trims[k] ?? 0;
        return natureGain(k, Math.min(1, v), b.stage.ambience) * (storm && !written ? storm : 1);
      }
      if (written || storm) return lift((this.trims[k] ?? 1) * this.songMix.weather) * (written + storm);
      return lift((this.trims[k] ?? 0) * (nature ? this.songMix.weather : 1)) * (nature ? 1 : NATURE[k]);
    };
    const wind = put('wind'), fire = put('fire'), night = put('crickets');
    b.bed = bed.on ? bed : undefined;
    b.tide = this.tide;
    if (!bedL) bed.rest();
    if (bed.strands.on) { bed.strands.touch = this.songMix.animals; for (let k = 0; k < 4; k++) bed.faders[k] = bed.bends ? 1 : this.trims[CARRIERS[k]] ?? 1; }
    this.telemetry.strands = bed.strands.on ? bed.strands.level : undefined;
    const friends = this.friends, together = bed.strands.on || friends.active;
    friends.on = bed.strands.on;
    friends.spatial = bed.bends;
    for (let k = 0; k < 4; k++) friends.audible[k] = bed.bends && this.trims[CARRIERS[k]] === 0 ? 0 : 1;
    // A raised animal that is heard playing its own notes gets a little room in a recording. Its piece of the song rises by
    // more than this, so the whole never gets softer for turning something up.
    let focus = 0;
    if (bed.bends && !songs.on && friends.active && this.songMix.animals > 0) for (let k = 0; k < 4; k++)
      focus = Math.max(focus, Math.min(1, (this.trims[CARRIERS[k]] ?? 1) - 1) * Math.min(1, friends.level[k] * 5));
    const space = 1 - .085 * focus;
    if (!bed.bends) friends.touch = this.songMix.animals;
    this.telemetry.friends = bed.parted ? bed.hands.level : bed.untouched && bed.bends ? bed.pieces.level : friends.on ? friends.level : undefined;
    // Twice a second is enough to know which recordings are wanted.
    if (this.sampleClock >= this.natureAt) {
      this.natureAt = this.sampleClock + this.sr / 2;
      this.telemetry.nature = !this.ocean.active ? [] : [...this.ocean.heardBeds, ...(wind > .001 ? ['wind' as const] : []), ...(fire > .001 ? ['fire' as const] : []), ...(night > .001 ? ['crickets' as const] : [])];
    }
    this.telemetry.pace = friends.on ? friends.pace : undefined;
    if (!b.bed) this.telemetry.layers = undefined;
    else if (this.sampleClock % 4096 < n) this.telemetry.layers = ['bed', this.ocean.active && 'water', bed.fish > 0.05 && 'fish', bed.bass > 0.4 && 'bass', bed.beat > 0.05 && b.seats.some(s => s.inst === 'beat') && 'beat'].filter(Boolean).join(' ');
    b.seed = this.seed;
    b.cadence = this.goal.leading === 'steps' ? this.goal.tempo : undefined;
    const hits = this.ocean.hits, strikes = this.ocean.strikes;
    this.ocean.rate = this.targetRate.sea;
    if (this.telemetry.section) this.ocean.moveOn(this.telemetry.section);
    for (let i = 0; i < n; i++) {
      if (this.sampleClock++ % SUB === 0) {
        this.gain = this.smGate.tick(this.gateTarget) * this.smVolume.tick(this.volume);
        this.seaGain += ((this.trims.sea ?? 1) - this.seaGain) * 16 * SUB / this.sr;
        this.hushGain += (noiseLevel(this.hush) - this.hushGain) * 15 * SUB / this.sr;
        this.telemetry.level = this.smLevel.tick(Math.abs(b.left) + Math.abs(b.right) + Math.abs(bed.left) + Math.abs(bed.right));
        bed.ease(SUB / this.sr, this.tide, b);
        if (bed.untouched) bed.pieces.measure(SUB / this.sr);
        if (together) friends.ease(SUB, bed, this.bank, !!this.gateTarget, this.tide, b.bpm);
        // Nature's optional textures share the original wind, fire and insect
        // generators. Leave them idle unless the listener brings them in.
        const glide = Math.min(1, (bed.bends ? 15 : 32) * SUB / this.sr);
        if (bed.bends) {
          this.bandGain += (animalsGain(this.songMix.animals) * accompaniment - this.bandGain) * glide;
          friends.touch = this.bandGain;
        }
        this.gardenWind += (wind - this.gardenWind) * glide;
        this.gardenFire += (fire - this.gardenFire) * glide;
        this.insects.crickets += (night - this.insects.crickets) * glide;
        if (this.gardenWind > .001) this.windBp.set(230 + 520 * this.windCenter.tick(), 2.4);
      }
      b.tickAudio(!!this.gateTarget);
      let a = b.left, c = b.right;
      if (this.blendLeft > 0) {
        this.blendLeft = Math.max(0, this.blendLeft - 1 / this.sr);
        const old = this.outgoing;
        if (old) {
          old.tickAudio(false);
          // Bring the new attack forward. Let the outgoing notes and
          // room decay over the rest of the existing six-second glide.
          const tail = this.blendLeft / BLEND_SECONDS;
          const t = tail * tail * tail * tail;
          const incoming = Math.sqrt(1 - t * t);
          a = a * incoming + old.left * t;
          c = c * incoming + old.right * t;
        }
        if (!this.blendLeft) { this.params = this.goal; this.blendFrom = null; this.outgoing = undefined; }
      }
      if (bedL) {
        // The page fades old and new recordings itself, so they stay outside the glide above.
        bed.tick(bedL[i], bedR![i], bedParts, i);
        // Ease out over a phrase so gaps between notes do not pump.
        this.recordingSpace += (space - this.recordingSpace) * (space < this.recordingSpace ? 13 : 2) / this.sr;
        a += bed.left * b.mixer.recording * this.recordingSpace;
        c += bed.right * b.mixer.recording * this.recordingSpace;
        if (together) friends.hear(bed.wholeL, bed.wholeR);
      }
      if (friends.active) {
        friends.tick();
        if (bed.bends && this.balance) {
          this.balance.tick(bed.wholeL, bed.wholeR, friends.referenceL, friends.referenceR);
          friends.left *= this.balance.gain;
          friends.right *= this.balance.gain;
        }
      }
      if (stems) {
        stems[0][i] = a * b.mixer.music;
        stems[1][i] = c * b.mixer.music;
        stems[2][i] = friends.active ? friends.left * b.mixer.music : 0;
        stems[3][i] = friends.active ? friends.right * b.mixer.music : 0;
      }
      if (friends.active) {
        a += friends.left;
        c += friends.right;
      }
      // Apply the same tonal balance to a recorded passage and its live
      // accompaniment. Keep timer and noise levels outside the music faders.
      const mix = b.mixer;
      a *= mix.music; c *= mix.music;
      if (this.ocean.active) {
        this.ex.fill(0);
        this.ocean.tick(this.ex);
        const chirp = this.insects.crickets > .001 ? this.wild('crickets', this.insects.crickets) : 0;
        if (chirp > 0) { this.chirps.crickets = chirp; this.extras.nature(this.chirps, this.ex); }
        if (this.gardenWind > .001 || this.gardenFire > .001) {
          let texture = 0;
          const gale = this.gardenWind > .001 ? this.wild('wind', this.gardenWind) : 0, flame = this.gardenFire > .001 ? this.wild('fire', this.gardenFire) : 0;
          if (gale > 0) {
            this.windBp.tick(this.windNoise.tick());
            // It comes in gusts and drops almost to nothing between them.
            texture += this.windBp.bp * (.02 + .62 * this.gust.tick() ** 2.6) * gale;
          }
          if (flame > 0) {
            this.fireLp.tick(this.fireNoise.tick());
            texture += this.fireLp.lp * (.1 + .18 * this.fireFlicker.tick()) * flame;
          }
          this.ex[0] += texture;
          this.ex[1] += texture;
        }
        const sea = this.seaGain * mix.ambience * b.behind;
        if (stems) { stems[4][i] = this.ex[0] * sea; stems[5][i] = this.ex[1] * sea; }
        a += this.ex[0] * sea;
        c += this.ex[1] * sea;
      }
      mix.tick(a, c);
      a = mix.left; c = mix.right;
      if (turn.on) { turn.tick(a, c); a = turn.left; c = turn.right; }
      if (this.hushGain > 1e-4) {
        this.mask.tick(this.hushGain);
        const nl = this.mask.left, nr = this.mask.right;
        if (stems) { stems[6][i] = nl; stems[7][i] = nr; }
        a += nl; c += nr;
      }
      L[i] = 0.85 * softClip(a * this.gain * 1.5);
      R[i] = 0.85 * softClip(c * this.gain * 1.5);
    }
    if (hits !== this.ocean.hits) this.hit('sea');
    if (strikes !== this.ocean.strikes) { this.hit('thunder'); this.band?.wait(7); }
  }

  /** `bedL`, `bedR`: the recorded music, if any is playing. Stages only. */
  process(outL: Float32Array, outR: Float32Array, frames: number, bedL?: Float32Array, bedR?: Float32Array, bedParts?: readonly Float32Array[]): void {
    if (!this.mode) {
      outL.fill(0, 0, frames);
      outR.fill(0, 0, frames);
      return;
    }
    if (this.band) return this.renderBand(this.band, outL, outR, frames, bedL, bedR, bedParts);
    const m = this.mode;
    const sr = this.sr;
    const turn = this.turn; turn.begin(frames);
    const lv = this.lv;
    const { birds, thunder, crickets } = this.extras.hits;
    const sea = this.ocean.hits;
    const waves = this.busy('waves');
    const breathInc = m.breathRate > 0 ? (TWO_PI * (m.breathRate / 60)) / sr : 0;
    const dropRate = 38 * this.busy('rain') ** 2 / sr;
    const crackleRate = 9 * this.busy('fire') / sr;
    const popRate = 0.7 * this.busy('fire') / sr;
    const vinylRate = 4 * this.busy('vinyl') / sr;

    for (let n = 0; n < frames; n++) {
      if (this.subCount-- <= 0) {
        this.subCount = SUB - 1;
        this.control();
        if (this.gateTarget && this.sampleClock >= this.themeUntil && !(this.lead && this.waiting.has(this.lead))) {
          this.runLoops();
          if (this.composer.active) this.runComposer();
        }
        while (this.noteQueue.length && this.noteQueue[0].at <= this.sampleClock) this.playQueued(this.noteQueue.shift()!);
      }
      this.sampleClock++;
      const updateFilter = this.subCount === SUB - 1;

      // Scheduling
      if (this.gateTarget && this.chordTimer-- <= 0) this.newChord();
      if (this.gateTarget && this.samplesToTick-- <= 0) {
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
      if (lv.pad > 0.0005 || (this.gateTarget && this.waiting.has('pad'))) {
        const shape = m.padShape * (1 - this.params.warmth * 0.4);
        const g = lv.pad * 0.42 * breath * (this.stringsPlaying ? m.orchestra.padBlend : 1);
        const shimmer = this.bright * this.bright;
        for (let i = 0; i < this.pads.length; i++) {
          const v = this.pads[i];
          if (!v.active) continue;
          v.tick(shape, this.cutoff, updateFilter, shimmer, this.rate.pad);
          const pl = this.padPan[i][0] * 1.41;
          const pr = this.padPan[i][1] * 1.41;
          L += v.outL * g * pl;
          R += v.outR * g * pr;
        }
      }

      // Bass: sine with soft harmonics so phones can hear it
      if (lv.bass > 0.0005) {
        this.bassFreq += (this.bassTarget - this.bassFreq) * 0.00004;
        this.bassPhase += (TWO_PI * Math.min(MAX_HZ, this.bassFreq * this.rate.bass)) / sr;
        if (this.bassPhase > TWO_PI) this.bassPhase -= TWO_PI;
        this.bassEnv += (1 - this.bassEnv) * 0.00002;
        const ph = this.bassPhase;
        const cello = this.stringsPlaying ? 0.55 : 1;
        const s = (Math.sin(ph) + 0.28 * Math.sin(2 * ph) + 0.08 * Math.sin(3 * ph)) * lv.bass * 0.16 * this.bassEnv * breath * cello;
        L += s;
        R += s;
      }

      // Melody and arp
      {
        // Each synth note follows the same part as its recorded counterpart.
        for (let i = 0; i < this.hums.length; i++) {
          const v = this.hums[i];
          if (!v.active) continue;
          const s = v.tick(this.busRate[this.humBus[i]]) * this.busGain[this.humBus[i]] * 0.28;
          L += s * this.humPan[i][0];
          R += s * this.humPan[i][1];
        }
      }

      if (this.composing) {
        // 99% in 307 ms. Held notes follow the hand without restarting.
        const g = this.players, t = this.wanted, k = 15 / this.sr;
        g.strings += (t.strings - g.strings) * k;
        g.clarinet += (t.clarinet - g.clarinet) * k;
        g.piano += (t.piano - g.piano) * k;
        g.flute += (t.flute - g.flute) * k;
        this.backing += ((this.monitor ? 0 : 1) - this.backing) * k;
        // Leave rests and absent instruments alone. Compare actual sampler
        // energy with the same voices capped at unity, allowing half of the
        // gain increase (in dB) through. Ease back over the following phrase.
        if (updateFilter) {
          const ratio = (this.unboosted + .0001) / (this.boosted + .0001);
          this.space = Math.sqrt(Math.sqrt(ratio));
          this.unboosted = this.boosted = 0;
        }
        this.headroom += (this.space - this.headroom) * (this.space < this.headroom ? 12 : 2) / this.sr;
      }

      const preL = L, preR = R;
      // Recorded instruments
      for (let i = 0; i < this.samplers.length; i++) {
        const v = this.samplers[i];
        if (!v.active) continue;
        const bus = this.samplerBus[i];
        v.tick(this.busRate[bus]);
        const base = this.busGain[bus] * (bus <= BUS_BASS ? breath : 1);
        const gain = this.players[v.inst], g = base * gain;
        if (this.composing) {
          const power = (v.outL * v.outL + v.outR * v.outR) * base * base;
          this.boosted += power * gain * gain;
          this.unboosted += power * Math.min(1, gain * gain);
          this.playedAsked += power * gain * gain;
          this.playedWritten += power;
          this.playedBy[v.inst === 'strings' ? 0 : v.inst === 'clarinet' ? 1 : v.inst === 'piano' ? 2 : 3] += power;
        }
        L += v.outL * g;
        R += v.outR * g;
      }

      const sampledL = L - preL, sampledR = R - preR;
      // Pulse
      if (lv.pulse > 0.0005) {
        const g = lv.pulse * 0.55;
        for (const k of this.kicks) {
          if (!k.active) continue;
          const s = k.tick(this.rate.pulse) * g;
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
        const l = this.noiseL.tick(), r = this.noiseR.tick();
        this.noiseLP[0] += (l - this.noiseLP[0]) * 0.075;
        this.noiseLP[1] += (r - this.noiseLP[1]) * 0.075;
        const tilt = this.rate.noise < 1 ? 2 * (this.rate.noise - 1) : 1.6 * (this.rate.noise - 1);
        L += (l + tilt * (l - this.noiseLP[0] * 1.5)) * g;
        R += (r + tilt * (r - this.noiseLP[1] * 1.5)) * g;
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
          this.hit('rain');
          const i = this.freeIn(this.drops);
          const pan = this.rng.range(-0.95, 0.95);
          this.drops[i].trigger(this.rng.range(170, 390) * this.rate.rain, this.rng.range(0.008, 0.025) * lv.rain, pan);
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
        const g = lv.wind * (0.3 + 0.7 * this.gust.tick(this.busy('wind'))) * 1.6;
        const w = this.windNoise.tick();
        this.windBp.tick(w);
        this.windBp2.tick(w);
        const s = (this.windBp.bp + this.windBp2.bp * 0.25) * g;
        L += s;
        R += s * 0.85;
      }

      // Waves
      if (lv.waves > 0.0005) {
        this.wavePhaseL += this.waveRate * waves / sr;
        this.wavePhaseR += (this.waveRate * waves * 0.97) / sr;
        if (this.wavePhaseL >= 1) {
          this.hit('waves');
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
          this.hit('fire');
          const i = this.freeIn(this.crackles);
          const pan = this.rng.range(-0.7, 0.7);
          this.crackles[i].trigger(this.rng.range(1800, 6500) * this.rate.fire, 0.8, this.rng.range(0.003, 0.018), this.rng.range(0.15, 0.55) * lv.fire, pan, 2);
          panGains(pan, this.cracklePan[i]);
        }
        if (this.rng.next() < popRate * lv.fire) {
          this.hit('fire');
          const i = this.freeIn(this.crackles);
          const pan = this.rng.range(-0.5, 0.5);
          this.crackles[i].trigger(this.rng.range(700, 1400) * this.rate.fire, 2.5, 0.035, 0.7 * lv.fire, pan, 1);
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
          this.hit('vinyl');
          const i = this.freeIn(this.crackles);
          const pan = this.rng.range(-0.2, 0.2);
          this.crackles[i].trigger(this.rng.range(2500, 7000) * this.rate.vinyl, 0.7, 0.002, this.rng.range(0.2, 0.6) * lv.vinyl, pan, 2);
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

      // Nature: birds, stream, thunder, crickets
      if (lv.birds > 0.0005 || lv.stream > 0.0005 || lv.thunder > 0.0005 || lv.crickets > 0.0005) {
        const ex = this.ex;
        ex[0] = 0;
        ex[1] = 0;
        this.extras.nature(lv, ex);
        L += ex[0];
        R += ex[1];
      }

      // The sea: animal calls, bubbles and the water's rumble, inside the same space as the music
      if (this.bubble.active) {
        const s = this.bubble.tick(this.rate.sea) * (this.solo === 'sea' ? 1 : this.seaGain);
        L += s * (0.5 - this.bubble.pan * 0.5);
        R += s * (0.5 + this.bubble.pan * 0.5);
      }
      if (this.ocean.active) {
        const ex = this.ex;
        ex[0] = 0;
        ex[1] = 0;
        this.ocean.tick(ex);
        L += ex[0] * this.seaGain;
        R += ex[1] * this.seaGain;
      }

      if (this.composing) {
        L = (sampledL + (L - sampledL) * this.backing) * this.headroom;
        R = (sampledR + (R - sampledR) * this.backing) * this.headroom;
      }

      // Orbit: the whole mix circles the head
      if (this.extras.hasOrbit) {
        this.extras.spatial(L, R, this.ex);
        L = this.ex[0];
        R = this.ex[1];
      }

      // Space
      const rm = this.revMix;
      if (rm > 0.001) {
        this.reverb.tick((L + R) * 0.5, this.rev);
        L = L * (1 - rm * 0.35) + this.rev[0] * rm * 0.9;
        R = R * (1 - rm * 0.35) + this.rev[1] * rm * 0.9;
      }

      // Steady tones stay dry so the beat is clean
      if (this.extras.hasTone) {
        const ex = this.ex;
        ex[0] = 0;
        ex[1] = 0;
        this.extras.tones(ex);
        L += ex[0] * this.toneGain;
        R += ex[1] * this.toneGain;
      }

      // Deeper water muffles the light and the sound alike; the tide opens it a little as it rises
      if (this.composing) {
        // As dark as the recordings are: nothing sharp above the players.
        if (updateFilter) { this.mixLpL.set(2800, 0.6); this.mixLpR.set(2800, 0.6); }
        this.mixLpL.tick(L); this.mixLpR.tick(R);
        L = this.mixLpL.lp; R = this.mixLpR.lp;
      } else if (this.ocean.active) {
        if (updateFilter) {
          const c = 16000 * Math.pow(0.35, this.oceanDepth) * (0.8 + 0.4 * this.ocean.tide);
          this.mixLpL.set(c, 0.6);
          this.mixLpR.set(c, 0.6);
        }
        this.mixLpL.tick(L);
        this.mixLpR.tick(R);
        L = this.mixLpL.lp;
        R = this.mixLpR.lp;
      }

      // DC block, gain, soft limit
      const yl = L - this.dcL.x + 0.9975 * this.dcL.y;
      this.dcL.x = L;
      this.dcL.y = yl;
      const yr = R - this.dcR.x + 0.9975 * this.dcR.y;
      this.dcR.x = R;
      this.dcR.y = yr;
      const g = this.gain * 1.8;
      if (turn.on) turn.tick(yl, yr);
      const ol = softClip((turn.on ? turn.left : yl) * g);
      const or = softClip((turn.on ? turn.right : yr) * g);
      outL[n] = ol;
      outR[n] = or;
      if (updateFilter) this.telemetry.level = this.smLevel.tick(Math.abs(ol) + Math.abs(or));
    }
    if (birds !== this.extras.hits.birds) this.hit('birds');
    if (thunder !== this.extras.hits.thunder) this.hit('thunder');
    if (crickets !== this.extras.hits.crickets) this.hit('crickets');
    if (sea !== this.ocean.hits && this.seaGain > 0.01) this.hit('sea');
  }
}


export { voiceLead } from './voice-leading';

/** How long a swipe between neighbouring soundscapes glides, in seconds. */
export const BLEND_SECONDS = 6;

/** The sound part way from one soundscape to the next (k 0..1, eased so it leaves and lands gently). */
export function blendParams(a: SoundParams, b: SoundParams, k: number): SoundParams {
  const e = k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k);
  const mix = (x: number, y: number) => x + (y - x) * e;
  const layers = { ...b.layers };
  for (const n of LAYER_NAMES) layers[n] = mix(a.layers[n] ?? 0, b.layers[n] ?? 0);
  return {
    ...b, layers,
    tempo: mix(a.tempo, b.tempo), brightness: mix(a.brightness, b.brightness), density: mix(a.density, b.density),
    intensity: mix(a.intensity, b.intensity), warmth: mix(a.warmth, b.warmth),
  };
}
