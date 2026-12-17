import data from '../../../shared/modes.json';
import type { ModeSpec, NoiseColor } from './types';

export const MODES: ModeSpec[] = data.modes as ModeSpec[];
export const NOISE_COLORS: NoiseColor[] = data.noiseColors as NoiseColor[];
export const modeById = (id: string): ModeSpec => MODES.find((m) => m.id === id) ?? MODES[0];
