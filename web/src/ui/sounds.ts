import { OCEAN_SONGS, stageFor, type Stage } from '../core/stage';

/** Resolve public IDs without reading prototype properties or legacy modes. */
export function publicStage(id: string | null): Stage | null {
  return id !== null && OCEAN_SONGS.includes(id) ? stageFor(id) : null;
}

export function stageFromSearch(search: string): Stage | null {
  return publicStage(new URLSearchParams(search).get('mode'));
}

export function savedStages(keys: readonly string[]): Stage[] {
  return Array.from(new Set(keys)).flatMap((key) => {
    const stage = key.startsWith('m:') ? publicStage(key.slice(2)) : null;
    return stage ? [stage] : [];
  });
}

export const reasonFor = (id: string) => publicStage(id)?.line ?? '';
