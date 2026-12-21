import type { World } from '../world';
import { ANIMAL_NAMES } from '../core/garden';
import type { Part } from '../core/types';

const names: Record<string, string> = {
  ...ANIMAL_NAMES, silverside: 'silverside', tang: 'tang', sardine: 'sardine',
  lantern: 'lanternfish', trilobite: 'trilobite', orca: 'orca', dolphin: 'dolphin',
  beluga: 'beluga', narwhal: 'narwhal', manta: 'manta ray', eagleRay: 'spotted eagle ray',
  hammerhead: 'hammerhead shark', ammonite: 'ammonite', ichthyosaur: 'ichthyosaur', cell: 'first cell',
};

export interface Fish { group: number; layer: Part }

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

export function fishAt(world: World, x: number, y: number): Fish | null {
  const group = world.groupAt(x, y);
  const g = world.groups[group];
  return g ? { group, layer: g.voice } : null;
}
