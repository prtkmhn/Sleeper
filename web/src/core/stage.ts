// Round 5 contract: 4 worlds x 4 sounds. A stage is one sound: its own cast of animal players, its own music,
// its own place. The stage id is the mode id. Data lives in shared/stages.json (owned by Claude; lanes read only).
import data from '../../../shared/stages.json';
import { FAR_STAGES } from './far-stages';
import type { InstrumentId, Part } from './types';

export type StageWorld = 'abyss' | 'kelp' | 'lagoon' | 'coral';
export type StageInstrument = InstrumentId | 'synth' | 'beat';
export type CastRole = 'hero' | 'section' | 'school' | 'garden' | 'scenery';

export interface CastMember {
  /** Species id (world/parts/species*.ts), or for role 'scenery' a scenery id: kelpStalks, reefPulse, stones. */
  species: string;
  role: CastRole;
  part: Part;
  instrument: StageInstrument;
  /** How many animals; 0 for scenery. */
  count: number;
  /** What the animal visibly does when its part sounds. */
  plays: string;
}

export interface StageTempo { start: number; end?: number; overMinutes?: number; min?: number; max?: number; follows?: 'steps' }

export interface StageLook {
  /** deep, mid, top, accent */
  palette: [string, string, string, string];
  light: number; fog: string; rays: number; particles: string; props: string[]; camera: string;
}

export interface Stage {
  id: string;
  world: StageWorld;
  name: string;
  line: string;
  tempo: StageTempo;
  key: string;
  scale: string;
  swing?: number;
  intro: { seconds: number; order: Part[]; line: string };
  cast: CastMember[];
  /** Ambience bed levels 0..1 by name (waves, rain, thunder, birds, gulls, stream, whaleSong, whaleClicks, deepHum, softHush, reef, vinyl, wind, fire). */
  ambience: Record<string, number>;
  look: StageLook;
  spatial?: string;
  breath?: { inSeconds: number; outSeconds: number };
  sunrise?: boolean;
}

type Raw = Omit<Stage, 'id'>;
const RAW = data.stages as unknown as Record<string, Raw>;

/** The Journey of Life is a song of its own, but not one of the sixteen: it has no place in the lists or on the map. */
const JOURNEY: Stage = { id: 'journey', ...(data as unknown as { journey: Raw }).journey };

export const STAGES: Record<string, Stage> = Object.fromEntries(Object.entries(RAW).map(([id, s]) => [id, { id, ...s }]));
export const STAGE_IDS: string[] = Object.keys(STAGES);
/** The four worlds, from the surface down as the map shows them. */
export const STAGE_WORLDS: StageWorld[] = ['coral', 'lagoon', 'kelp', 'abyss'];
export const WORLD_NAME: Record<StageWorld, string> = Object.fromEntries(
  Object.entries(data.worlds).map(([k, v]) => [k, v.name]),
) as Record<StageWorld, string>;
/** The four sounds of a world, in order. */
export const stagesIn = (w: string): string[] => (data.worlds as Record<string, { stages: string[] }>)[w]?.stages ?? [];
/** The stage for a mode id, or null when the mode is not one of the 16, the Journey's own song or one of the two places far out (a dropped mode, a picture of an era). */
export const stageFor = (modeId: string): Stage | null => STAGES[modeId] ?? FAR_STAGES[modeId] ?? (modeId === JOURNEY.id ? JOURNEY : null);
/** Every song that has a place in the one ocean, as you would swim past them: over the reef, up through the clouds, down through the forest into the deep, and far out to the fire and the ice. */
export const OCEAN_SONGS: readonly string[] = ['focus', 'deeperfocus', 'recovery', 'uplift', 'wake', 'skipping', 'move', 'ocean', 'study', 'relax', 'rain', 'nature', 'odyssey', 'lullaby', 'sleep', 'hibernation', 'fire', 'ice'];
export const isStage = (modeId: string): boolean => modeId in STAGES;
export const LIMITS = data.limits;

/** A conductor's command from a gesture to the music (ui -> player -> engine). */
export type ConductCmd =
  /** Hold an animal: bring its part forward (null lets the band back in). */
  | { kind: 'solo'; part: Part | null }
  /** Hold an animal and raise or lower the finger: its part louder (+) or softer (-), -1..1. */
  | { kind: 'swell'; part: Part; amount: number }
  /** Circle on the water: tempo relative to the stage's own, 0.8..1.25. */
  | { kind: 'tempo'; scale: number }
  /** Tap an animal: it steps forward and improvises while the others back it, then the song flows on. */
  | { kind: 'feature'; part: Part }
  /** Flick an animal: its own short show piece, once. */
  | { kind: 'trick'; part: Part }
  /** Circle an animal: its friends sing its phrase with it, in harmony. */
  | { kind: 'choir'; part: Part }
  /** Two animals brought together: one calls, the other answers, then both. */
  | { kind: 'duet'; part: Part; other: Part }
  /** A line drawn with the finger, `at` in seconds from its start, `y` -1 (low) to 1 (high). The animal plays it back
   *  on notes that fit. With `keep` it is taught: the animal goes on using it as its own phrase in this song. */
  | { kind: 'tune'; part: Part; line: readonly { at: number; y: number }[]; keep: boolean }
  /** The Tide: how full the music is, 0 calm to 1 full. */
  | { kind: 'tide'; amount: number }
  /** Point at a silent animal: bring its part in on the next bar. */
  | { kind: 'cue'; part: Part }
  /** Sustain one voice at the hand, x and y -1..1. End on up, cancellation or capture loss. */
  | { kind: 'lead'; part: Part; x: number; y: number; strength: number }
  /** Palm down (two fingers pressing down): everyone plays softer for a while. */
  | { kind: 'hush' }
  /** Everyone comes together: all parts sing one held chord, one after the other. */
  | { kind: 'gather' }
  /** A swipe through a group: it bursts apart in a quick run and finds its way back. */
  | { kind: 'scatter'; part: Part }
  | { kind: 'endLead'; part: Part }
  /** An animal carries the whole song (the ride): the players rest and a touch lifts a part of the recording itself. */
  | { kind: 'carry'; on: boolean }
  /** Lift one of the recording's four parts, 0 deep to 3 bright, `for` so many seconds. `hold`: until the next hold; 0 lets go.
   *  `alone`: the others step far back. `x`: the side it leans to. */
  | { kind: 'strand'; band: number; amount: number; for?: number; after?: number; hold?: boolean; alone?: boolean; x?: number }
  /** An animal joins the one that carries the song, or leaves it (null). It plays one note of the chord on a recorded instrument. `slot` 0 deep to 4 high. */
  | { kind: 'friend'; slot: number; voice: import('../dsp/friends').FriendVoice | null; pan: number; level?: number; now?: boolean }
  /** Two animals take turns, one learns a rhythm, or a finger leads one up and down (dsp/friends.ts). */
  | { kind: 'figure' } & import('../dsp/friends').Figure
  /** A tap on open water: a soft accent on the next beat. */
  | { kind: 'accent'; x: number; y: number; material?: 'kelp'|'coral'|'anemone'|'sponge'|'rock'|'sand'|'crystal'|'surface'|'water'; strength?:number };
