// Shared types. The same shapes exist in Swift (ios/LullCore/Sources/LullCore/Types.swift).

export type LayerName =
  | 'pad' | 'bass' | 'bells' | 'pulse' | 'arp' | 'noise'
  | 'rain' | 'wind' | 'waves' | 'fire' | 'vinyl'
  | 'birds' | 'stream' | 'thunder' | 'crickets';

export const LAYER_NAMES: LayerName[] = [
  'pad', 'bass', 'bells', 'pulse', 'arp', 'noise', 'rain', 'wind', 'waves', 'fire', 'vinyl',
  'birds', 'stream', 'thunder', 'crickets',
];

/** Nature layers the user can mix freely (Nature Elements). */
export const NATURE_LAYERS: LayerName[] = ['birds', 'stream', 'thunder', 'wind', 'rain', 'fire', 'waves', 'crickets'];

/** A steady tone under the music: binaural beat (beat > 0), masking tone or Solfeggio. */
export interface ToneSpec { freqs: number[]; beat: number; level: number; amRate: number; amDepth: number }

/** Moves the music around the head. rate in turns per second, depth 0..1. */
export interface OrbitSpec { rate: number; depth: number }

/** A user slider on the mode (e.g. soft to techno): what each end is called. */
export interface TuneSpec { low: string; high: string }

export type Layers = Record<LayerName, number>;

export type NoiseColor =
  | 'white' | 'pink' | 'brown' | 'blue' | 'violet' | 'grey' | 'green' | 'deep' | 'soft';

export interface Range { base: number; min: number; max: number; daylight: number }

export const RECORDINGS = ['strings', 'piano', 'flute', 'clarinet'] as const;
export type InstrumentId = (typeof RECORDINGS)[number];

/** Which recorded instruments a mode plays, and how its melody loops behave. */
export interface Orchestra {
  /** Pad source: recorded strings, or only the soft synth pad. */
  pad: 'strings' | 'synth';
  /** Level of the soft synth pad under the strings (0..1). */
  padBlend: number;
  melody: InstrumentId;
  /** Occasional high answer to the melody, or none. */
  sparkle: InstrumentId | 'none';
  arp: InstrumentId;
  /** Number of independent melody loops (Eno-style, incommensurate lengths). */
  loops: number;
  /** Length of the shortest loop in seconds; the others are longer by irrational-ish ratios. */
  loopSeconds: number;
  /** Melody register relative to one octave above the root. */
  melodyOctave: number;
}

export interface ModeSpec {
  id: string;
  name: string;
  tagline: string;
  palette: [string, string, string];
  rootMidi: number;
  scale: number[];
  progression: number[];
  chordSeconds: number;
  tempo: { base: number; min: number; max: number; heartRateGain: number };
  brightness: Range;
  density: Range;
  intensity: { base: number; night: number; sleepFadeMinutes: number; sleepFloor: number };
  layers: Layers;
  noiseColor: NoiseColor;
  reverb: number;
  padShape: number;
  pulseFollows: 'heartRate' | 'cadence' | 'none';
  breathRate: number;
  swing: number;
  weatherTexture: boolean;
  dipBoost: number;
  orchestra: Orchestra;
  /** 'music' | 'nature' | 'tones' | 'artist': where the mode sits on the home screen. */
  group: string;
  /** Wear headphones for this one (binaural or spatial). */
  headphones?: boolean;
  tone?: ToneSpec;
  orbit?: OrbitSpec;
  tune?: TuneSpec;
  /** Calming modes: meet the heart rate, then lead it down instead of following it up. */
  entrain?: boolean;
  /** A song of the worlds in the one ocean: the place whose water it is heard in. It is composed live and handled like a recording (dsp/live-song.ts). */
  home?: string;
  /** It has a home like those, and is a recording all the same (core/guests.ts, audio/own-files.ts). */
  recorded?: boolean;
}

export type WeatherCondition = 'clear' | 'cloudy' | 'rain' | 'snow' | 'fog' | 'storm';

/** Everything the outside world tells the engine. All optional except the clock. */
export interface ContextInputs {
  /** Local time of day in hours, 0..24 (e.g. 13.5 = 1:30 PM). */
  hour: number;
  /** Local sunrise/sunset in hours. Defaults 6.5 / 18.5 when unknown. */
  sunrise?: number;
  sunset?: number;
  heartRate?: number;
  restingHeartRate?: number;
  /** Steps per minute. */
  cadence?: number;
  temperatureC?: number;
  condition?: WeatherCondition;
  /** Minutes since this session started. */
  sessionMinutes?: number;
}

export type CircadianPhase = 'rise' | 'peak' | 'dip' | 'windDown' | 'night';
export type LeadingInput = 'time' | 'daylight' | 'heartRate' | 'steps' | 'weather' | 'session';

/** What the engine actually plays with. Produced by computeSoundParams. */
export interface SoundParams {
  tempo: number;        // bpm
  brightness: number;   // 0..1 -> filter cutoff
  density: number;      // 0..1 -> note probability
  intensity: number;    // 0..1 -> master gain
  warmth: number;       // 0..1 -> softer oscillator shape
  daylight: number;     // 0..1
  /** 0..1 how far a sleep session has settled: slower harmony, softer and darker. */
  settle: number;
  layers: Layers;       // final per-layer levels
  phase: CircadianPhase;
  leading: LeadingInput;
}

/** User-side mixer. Multiplies layer levels; 1 = as designed. */
export type Part = LayerName | 'tone' | 'sea';
export type LayerTrims = Partial<Record<Part, number>>;
