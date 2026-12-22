// Round 5 contract: 4 worlds x 4 sounds. A stage is one sound: its own cast of animal players, its own music,
// its own place. The stage id is the mode id. Data lives in shared/stages.json (owned by Claude; lanes read only).
import data from '../../../shared/stages.json';
import type { Part } from './types';

export type StageWorld = 'abyss' | 'kelp' | 'lagoon' | 'coral';
export type StageInstrument = 'piano' | 'strings' | 'harp' | 'glock' | 'flute' | 'pizz' | 'marimba' | 'bells' | 'synth' | 'beat';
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
  /** Ambience bed levels 0..1 by name (waves, rain, thunder, birds, gulls, stream, whaleSong, whaleClicks, deepHum, softHush, reef, vinyl). */
  ambience: Record<string, number>;
  look: StageLook;
  spatial?: string;
  breath?: { inSeconds: number; outSeconds: number };
  sunrise?: boolean;
}

type Raw = Omit<Stage, 'id'>;
const RAW = data.stages as unknown as Record<string, Raw>;

export const STAGES: Record<string, Stage> = Object.fromEntries(Object.entries(RAW).map(([id, s]) => [id, { id, ...s }]));
export const STAGE_IDS: string[] = Object.keys(STAGES);
/** The four worlds, from the surface down as the map shows them. */
export const STAGE_WORLDS: StageWorld[] = ['coral', 'lagoon', 'kelp', 'abyss'];
export const WORLD_NAME: Record<StageWorld, string> = Object.fromEntries(
  Object.entries(data.worlds).map(([k, v]) => [k, v.name]),
) as Record<StageWorld, string>;
/** The four sounds of a world, in order. */
export const stagesIn = (w: string): string[] => (data.worlds as Record<string, { stages: string[] }>)[w]?.stages ?? [];
/** The stage for a mode id, or null when the mode is not one of the 16 (a dropped mode or a Journey era). */
export const stageFor = (modeId: string): Stage | null => STAGES[modeId] ?? null;
export const isStage = (modeId: string): boolean => modeId in STAGES;
export const LIMITS = data.limits;

/** A conductor's command from a gesture to the music (ui -> player -> engine). */
export type ConductCmd =
  /** Tap an animal: its part plays alone for a bar or two (null lets the band back in). */
  | { kind: 'solo'; part: Part | null }
  /** Hold an animal and raise or lower the finger: its part louder (+) or softer (-), -1..1. */
  | { kind: 'swell'; part: Part; amount: number }
  /** Circle on the water: tempo relative to the stage's own, 0.8..1.25. */
  | { kind: 'tempo'; scale: number }
  /** Tap an animal: it steps forward and improvises while the others back it, then the song flows on. */
  | { kind: 'feature'; part: Part }
  /** The Tide: how full the music is, 0 calm to 1 full. */
  | { kind: 'tide'; amount: number }
  /** Point at a silent animal: bring its part in on the next bar. */
  | { kind: 'cue'; part: Part }
  /** Lead an animal: it plays one note where your hand is, x and y -1..1. */
  | { kind: 'lead'; part: Part; x: number; y: number; strength: number }
  /** Palm down (two fingers pressing down): everyone plays softer for a while. */
  | { kind: 'hush' }
  /** A tap on open water: a soft accent on the next beat. */
  | { kind: 'accent'; x: number; y: number; material?: 'kelp'|'coral'|'anemone'|'sponge'|'rock'|'sand'|'crystal'|'surface'|'water'; strength?:number };
