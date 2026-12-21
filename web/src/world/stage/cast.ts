import { LIMITS, stageFor, type CastMember, type Stage } from '../../core/stage';
import type { LayerTrims } from '../../core/types';
import type { Parts } from '../../core/voices';
import type { Creatures } from '../parts/creatures';
import { SPECIES, SCHOOLS, habitatShoals } from '../parts/species';
import type { V3 } from '../math';

// Journey borrows music ids from stages but has its own fauna and geology.
const eras = new Set(['dawn','ediacara','cambrian','devonian','mesozoic','whales','surface']);
export function resolveStage(mode: string, realm: string) {
  return eras.has(realm) ? null : stageFor(mode);
}

export function players(cast: readonly CastMember[]): CastMember[] {
  const result: CastMember[] = [];
  let remaining = LIMITS.maxAnimalsOnScreen, schools = 0;
  for (const member of cast) {
    if (result.length >= LIMITS.maxGroups || !remaining) break;
    if (member.role === 'scenery' || member.count < 1) continue;
    const school = member.role === 'school';
    if (school && ++schools > LIMITS.maxSchools) continue;
    const count = Math.min(remaining, school ? 24 : remaining, member.count);
    result.push({ ...member, count });
    remaining -= count;
  }
  return result;
}

export type Ensemble = Creatures & {
  populateCast?(cast: readonly CastMember[], origin: V3, seed: number, detail: number): void;
};

export interface Mix { layers: LayerTrims; trims: LayerTrims; parts: Parts }

// Older builds stock six extra schools even at zero requested density.
// Use pods (capacity <= 10 each) and, with at most one pod, a single
// standalone shoal. Never pass a habitat key to the legacy population API.
export function stock(c: Ensemble, stage: Stage, origin: V3, seed: number, detail: number, mix: Mix) {
  const cast = players(stage.cast);
  if (c.populateCast) {
    c.populateCast(cast, origin, seed, detail);
    return (m: Mix) => c.setMix(m.layers, m.trims, m.parts);
  }
  const pods = cast.filter(a => SPECIES[a.species] && a.species !== 'cell');
  let shoal = pods.length < 2 ? cast.find(a =>
    !SPECIES[a.species] && SCHOOLS[a.species] && !habitatShoals(a.species, 1).length) : undefined;
  // Related legacy residents while the corresponding geometry is unavailable.
  // Keep their real species ids for selection and telemetry.
  if (!pods.length && !shoal && cast.length) {
    if (stage.id === 'hibernation') shoal = { ...cast[1], species: 'hatchetfish' };
    else pods.push({ ...cast[0], species: stage.id === 'relax' ? 'eagleRay' : 'seal' });
  }
  const groups = shoal ? [...pods, shoal] : pods;
  const layers = Object.fromEntries(groups.map(a => [a.part, 1]));
  const sync = (m: Mix) => {
    const trims = { ...m.trims };
    for (const a of pods) trims[a.part] = Math.min(a.count / 5, trims[a.part] ?? 1);
    if (shoal) trims[shoal.part] = Math.min(1, trims[shoal.part] ?? 1);
    c.setMix(layers, trims, m.parts);
  };
  sync(mix);
  // Legacy schools multiply capacity by 3.45 and show half at unity.
  const capacity = shoal ? Math.min(24, shoal.count * 2) : 0;
  c.populate(pods.map(a => a.species), shoal?.species ?? '', capacity / 3.45, origin, seed, detail);
  c.groups.forEach((g,i) => { g.voice = groups[i].part; });
  return sync;
}
