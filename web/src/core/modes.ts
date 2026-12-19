import data from '../../../shared/modes.json';
import type { ModeSpec, NoiseColor } from './types';

export const MODES: ModeSpec[] = data.modes as ModeSpec[];
export const NOISE_COLORS: NoiseColor[] = data.noiseColors as NoiseColor[];
/** Soundscapes composed from words (see recipe.ts), added at run time. Each grows from a base mode and lives in a realm. */
export interface ComposedMode { mode: ModeSpec; realm: string; base: string }
const composed = new Map<string, ComposedMode>();
export function registerMode(c: ComposedMode): void { composed.set(c.mode.id, c); }
export const composedMode = (id: string): ComposedMode | undefined => composed.get(id);
/** Every composed soundscape, oldest first. */
export const composedModes = (): ComposedMode[] => [...composed.values()];
export const modeById = (id: string): ModeSpec => composed.get(id)?.mode ?? MODES.find((m) => m.id === id) ?? MODES[0];
