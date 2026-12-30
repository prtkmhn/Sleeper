// The real recordings of nature in public/nature: who made them, and how loud they are played so that each stands where the
// generated sound of the same name stood (scripts/nature-gains.ts).
import type { NatureName } from './mix';
import data from './field-sounds.json';

export interface FieldInfo { file: string; gain: number; title: string; by: string; license: string; source: string }
export const FIELD_SOUNDS = data as Partial<Record<NatureName, FieldInfo>>;
