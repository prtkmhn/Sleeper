// Which song lives where. A part of the world is only fetched when you fly there.
import type { Realm, RealmId } from '../realm';

export const HOME: Record<string, RealmId> = {
  ocean: 'clouds', move: 'clouds', wake: 'clouds', skipping: 'clouds',
  focus: 'reef', deeperfocus: 'reef', uplift: 'reef', recovery: 'reef',
  study: 'kelp', relax: 'kelp', rain: 'kelp', nature: 'kelp',
  sleep: 'deep', lullaby: 'deep', hibernation: 'deep', odyssey: 'deep',
};
export const homeOf = (song: string): RealmId => HOME[song] ?? 'clouds';

/** The songs of the deep are for the night: there the moon stands where the sun was. */
export const nightAt = (song: string) => homeOf(song) === 'deep';

export function fetchRealm(id: RealmId): Promise<Realm> {
  const got = id === 'reef' ? import('./reef') : id === 'kelp' ? import('./kelp') : id === 'deep' ? import('./deep') : import('./clouds');
  return got.then((m) => m.realm);
}
