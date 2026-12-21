import { LIMITS, stageFor, type CastMember, type Stage } from '../../core/stage';
import type { LayerTrims } from '../../core/types';
import type { Parts } from '../../core/voices';
import type { Creatures } from '../parts/creatures';
import { SPECIES } from '../parts/species';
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
// Use only pods (capacity <= 10 each) and constrain their active voices.
export function stock(c: Ensemble, stage: Stage, origin: V3, seed: number, detail: number, mix: Mix) {
  const cast = players(stage.cast);
  if (c.populateCast) {
    c.populateCast(cast, origin, seed, detail);
    return (m: Mix) => c.setMix(m.layers, m.trims, m.parts);
  }
  const available = cast.filter(a => SPECIES[a.species] && a.species !== 'cell');
  const pods = available.length ? available : [cast[0]];
  const layers = Object.fromEntries(pods.map(a => [a.part, 1]));
  const sync = (m: Mix) => {
    const trims = { ...m.trims };
    for (const a of pods) trims[a.part] = Math.min(a.count / 5, trims[a.part] ?? 1);
    c.setMix(layers, trims, m.parts);
  };
  sync(mix);
  c.populate(pods.map(a => SPECIES[a.species] ? a.species : 'mola'), '', 0, origin, seed, detail);
  c.groups.forEach((g,i) => { g.voice = pods[i].part; });
  return sync;
}
