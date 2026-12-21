import type { World } from '../world';
import { ANIMAL_NAMES } from '../core/garden';
import type { Layers, LayerName } from '../core/types';
import { VOICES } from '../core/voices';

const names: Record<string, string> = {
  ...ANIMAL_NAMES, silverside: 'silverside', tang: 'tang', sardine: 'sardine',
  lantern: 'lanternfish', trilobite: 'trilobite', orca: 'orca', dolphin: 'dolphin',
  beluga: 'beluga', narwhal: 'narwhal', manta: 'manta ray', eagleRay: 'spotted eagle ray',
  hammerhead: 'hammerhead shark', ammonite: 'ammonite', ichthyosaur: 'ichthyosaur', cell: 'first cell',
};

// Optional renderer hook. Coordinates use the same convention as groupAt.
// A member owns its tap, while its level is shared by the whole musical part.
type FishWorld = Pick<World, 'groups' | 'groupAt' | 'groupScreen'> & {
  fishAt?(x: number, y: number, radiusPx: number): { group: number; member: number } | null;
};
export interface Fish { group: number; name: string; layer: LayerName }

// Which animal plays each part right now, so lists such as Mix can name it.
let playing: Partial<Record<string, string>> = {};
export function noteFishParts(groups: readonly { id: string; voice: string }[]) {
  const next: Partial<Record<string, string>> = {};
  for (const g of groups) next[g.voice] ??= animalName(g.id);
  playing = next;
}
export const fishFor = (layer: string) => playing[layer];

/** The plain name of a kind of animal, e.g. 'sardine'. */
export const animalName = (id: string) => names[id] || id.replace(/([A-Z])/g, ' $1').toLowerCase();

export function fishAt(world: FishWorld, x: number, y: number, w: number, h: number, layers: Layers): Fish | null {
  const hit = world.fishAt?.(x, y, 24);
  if (world.fishAt && !hit) return null;
  const groups = world.groups;
  let group = hit?.group ?? world.groupAt(x, y);
  if (group < 0) {
    let nearest = 24;
    for (let i = 0; i < groups.length; i++) {
      const p = world.groupScreen(i);
      if (!p) continue;
      const distance = Math.hypot((p.x - x) * w / 2, (p.y - y) * h / 2);
      if (distance <= nearest) { group = i; nearest = distance; }
    }
  }
  const g = groups[group];
  if (!g) return null;
  const label = animalName(g.id);
  const twins = groups.filter((q) => q.id === g.id);
  const suffix = twins.length > 1 ? ' · ' + (g.school ? 'school ' : 'pod ') + (twins.indexOf(g) + 1) : '';
  const member = hit ? ' · ' + (hit.member + 1) : '';
  const name = label[0].toUpperCase() + label.slice(1) + suffix + member;
  // Colored Noise has no pitched voices. Its fish control the actual noise.
  const layer = layers[g.voice] ? g.voice : VOICES.find((v) => layers[v]) ?? 'noise';
  return { group, name, layer };
}
