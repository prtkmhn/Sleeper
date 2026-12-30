// One way to another world, from the shelf above the five words and from the page of all worlds.
import { OCEAN_SONGS, stageFor } from '../../../core/stage';
import { getSession, visitOceanWorld } from '../../../state/session';
import type { OceanView } from '../../../world/ocean/view';

/** The worlds in the order you know them: the reef, the sky, the forest, the deep, and the two far out. */
export const WORLDS: readonly string[] = OCEAN_SONGS;
export const worldName = (id: string) => stageFor(id)?.name ?? id;
/** Told to the screen when a journey begins, so that it shows where you are going and not the whole map. */
export const GOING = 'lull:going';

/** You are taken there, and its own music comes with you. You are there already: only its music comes back. */
export function goToWorld(ride: OceanView, id: string): void {
  if (ride.at === id) { if (getSession().modeId !== id) visitOceanWorld(id); return; }
  window.dispatchEvent(new CustomEvent(GOING, { detail: id }));
  ride.visit(id);
}
