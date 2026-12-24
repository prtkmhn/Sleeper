import data from '../../../shared/modes.json';
import { STAGE_IDS, stageFor } from './stage';
import type { ModeSpec, NoiseColor } from './types';

const SPECS = new Map((data.modes as ModeSpec[]).map((mode) => [mode.id, mode]));
// The Journey of Life listens to the hour and the weather the way Ocean does.
SPECS.set('journey', { ...SPECS.get('ocean')!, id: 'journey', name: 'Journey of Life', tagline: 'From the first cells to us' });
export const MODES: ModeSpec[] = STAGE_IDS.map((id) => SPECS.get(id)!);
export const NOISE_COLORS: NoiseColor[] = data.noiseColors as NoiseColor[];

const STAGE_REPLACEMENTS = new Map([
  ['binaural', 'deeperfocus'], ['noise', 'rain'], ['asmr', 'relax'], ['winddown', 'lullaby'],
  ['fireside', 'rain'], ['solfeggio', 'recovery'], ['tinnitus', 'ocean'], ['orbit', 'odyssey'],
]);

/** Upgrade a saved or requested mode ID while keeping registered compositions addressable. */
export const replacementModeId = (id: string): string => STAGE_REPLACEMENTS.get(id) ?? id;
/** Soundscapes composed from words (see recipe.ts), added at run time. Each grows from a base mode and lives in a realm. */
export interface ComposedMode { mode: ModeSpec; realm: string; base: string }
const composed = new Map<string, ComposedMode>();
export function registerMode(c: ComposedMode): void {
  const realm = c.realm === 'drift' || c.realm === 'ember' ? stageFor(replacementModeId(c.base))?.world ?? 'lagoon' : c.realm;
  composed.set(c.mode.id, { ...c, realm });
}
export const composedMode = (id: string): ComposedMode | undefined => composed.get(id);
/** Every composed soundscape, oldest first. */
export const composedModes = (): ComposedMode[] => [...composed.values()];
/** Raw mode data remains available to DSP callers and legacy fixtures. */
export const modeById = (id: string): ModeSpec => composed.get(id)?.mode ?? SPECS.get(id) ?? SPECS.get('focus')!;
