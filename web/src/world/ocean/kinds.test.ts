import { describe, expect, it } from 'vitest';
import garden from '../../../../shared/garden.json';
import { formOf } from '../parts/forms';
import { fetchRealm } from '../ride/realms';
import { ANCIENT, CAST, GUESTS, HOME_RIDE, KIND, rideOf, RIDES } from './kinds';

describe('everybody who lives in the ocean', () => {
  it('all the animals of the garden are here, each with a name, and with a body unless it is made of glass or stands on the ground', () => {
    for (const id of Object.keys(garden.animalNames)) { const k = KIND[id]; expect(k, id).toBeTruthy(); expect(k.name.length, id).toBeGreaterThan(2); if (!k.glass && k.way !== 'stand') expect(formOf(k.body), id).toBeTruthy(); }
  });
  it('everybody is met somewhere, those of deep time only when an age calls them', () => {
    const met = new Set([...Object.values(CAST).flatMap((c) => c.map((f) => f.kind)), ...Object.values(GUESTS).flat()]);
    for (const id of Object.keys(garden.animalNames)) expect(met.has(id), id).toBe(!(ANCIENT as readonly string[]).includes(id));
    for (const [song, guests] of Object.entries(GUESTS)) for (const g of guests) expect(CAST[song].some((f) => f.kind === g), `${g} in ${song}`).toBe(false);
  });
  it('they do not all swim alike', () => { expect(new Set(Object.values(KIND).map((k) => k.gait)).size).toBeGreaterThan(12); expect(new Set(Object.values(KIND).map((k) => k.answer)).size).toBeGreaterThan(14); });
  it('everybody who carried you on the ride carries you here too, and every place has one of its own', async () => {
    expect(new Set(RIDES.map((r) => r.id)).size).toBe(RIDES.length); for (const id of Object.values(HOME_RIDE)) expect(rideOf(id), id).toBeTruthy(); expect(Object.keys(HOME_RIDE).sort()).toEqual(Object.keys(CAST).sort());
    for (const realm of ['clouds', 'reef', 'kelp', 'deep'] as const) for (const p of Object.values((await fetchRealm(realm)).places)) expect(rideOf(p.carrier.id), p.carrier.id).toBeTruthy();
  });
});
