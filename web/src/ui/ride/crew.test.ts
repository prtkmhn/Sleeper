import { describe, expect, it } from 'vitest';
import type { RideView, Touched } from '../../world/ride';
import { crewOf, crewNow, goodbye, noCrew } from './crew';

describe('who swims with you', () => {
  it('remembers whom you touched, and lets exactly that one go', () => {
    const pals: { who: number; slot: number; voice: 'flute' | 'piano' }[] = [], told: Touched[] = [];
    const view = { get with() { return pals.map(({ slot, voice }) => ({ slot, voice, pan: 0 })); }, get lantern() { return { x: 0, y: 0, r: 1 }; },
      join(at: Touched) {
        told.push(at); const i = pals.findIndex((p) => p.who === at.who);
        if (i >= 0) { pals.splice(i, 1); return false; }
        pals.push({ who: at.who!, slot: [0, 1, 2].find((s) => !pals.some((p) => p.slot === s))!, voice: at.who! % 2 ? 'flute' : 'piano' }); return true;
      } } as unknown as RideView;
    const ride = crewOf(view);
    expect(ride.lantern.r).toBe(1);
    expect(ride.join({ on: 'calf', band: 2, who: 7 })).toBe(true); ride.join({ on: 'calf', band: 2, who: 4 });
    expect(crewNow().map((m) => [m.slot, m.voice, m.who])).toEqual([[0, 'flute', 7], [1, 'piano', 4]]);
    goodbye(crewNow()[0]);
    expect(told.at(-1)!.who).toBe(7); expect(crewNow().map((m) => m.who)).toEqual([4]);
    // Its place is free again, and the next one there is someone else.
    ride.join({ on: 'calf', band: 2, who: 9 });
    expect(crewNow().find((m) => m.slot === 0)!.who).toBe(9);
    noCrew(view); expect(crewNow()).toEqual([]);
    // Back from the map: the same friends, still known.
    crewOf(view); expect(crewNow().map((m) => m.who).sort()).toEqual([4, 9]);
  });
});
