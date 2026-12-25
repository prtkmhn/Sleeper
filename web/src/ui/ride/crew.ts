// Who swims with you on the ride, for the pages that are not part of the picture.
import { useEffect, useSyncExternalStore } from 'react';
import type { RideView, Touched } from '../../world/ride';
import type { Voice } from '../../world/ride/realm';

export interface Mate { slot: number; voice: Voice; pan: number; /** Its number in the picture, and what it is called. */ who?: number; name?: string }
export const PLAYS: Record<Voice, string> = { piano: 'plays the piano', strings: 'plays the strings', flute: 'plays the flute', clarinet: 'plays the clarinet' };

let ride: RideView | undefined, last: RideView | undefined, mates: Mate[] = [];
/** Which animal took which place: noted while it is being touched. */
const known = new Map<number, number>(), told = new Set<() => void>();
const look = () => {
  const now = (ride?.with ?? []).map((m: Mate): Mate => ({ who: known.get(m.slot), ...m }));
  if (now.length === mates.length && now.every((m, i) => m.slot === mates[i].slot && m.voice === mates[i].voice && m.who === mates[i].who)) return;
  mates = now; told.forEach((f) => f());
};
/** The same ride, that also remembers whom you touched. */
export function crewOf(view: RideView): RideView {
  if (last !== view) known.clear();   // the same ride keeps its friends while you are on the map
  ride = last = view; look();
  return Object.create(view, { join: { value: (at: Touched) => {
    const had = new Set(view.with.map((m) => m.slot)), done = view.join(at);
    if (done) { const slot = view.with.find((m) => !had.has(m.slot))?.slot; if (slot !== undefined && at.who !== undefined) known.set(slot, at.who); }
    look(); return done;
  } } }) as RideView;
}
export function noCrew(view: RideView): void { if (ride === view) { ride = undefined; look(); } }
/** It swims away, and its note goes with it. */
export function goodbye(mate: Mate): void {
  if (mate.who !== undefined) ride?.join({ on: 'calf', band: 2, who: mate.who });
  known.delete(mate.slot); look();
}
export const crewNow = (): Mate[] => mates;
export function useCrew(): Mate[] {
  useEffect(look, []);
  return useSyncExternalStore((f) => { told.add(f); return () => { told.delete(f); }; }, crewNow, crewNow);
}
