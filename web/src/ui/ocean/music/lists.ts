// Which songs stand in the wheel under each of the three words. All of it is decided here, and nowhere else.
import { guestSongs } from '../../../core/guests';
import { modeById } from '../../../core/modes';
import { PARTED, partedSongs } from '../../../core/parted';
import { OCEAN_SONGS, stageFor } from '../../../core/stage';
import { isNever, sceneSongs } from '../../../state/session';
import { ownFiles } from '../../../state/own-songs';
import { ownSongs, worldSongs, type SongLine, type World } from './more-songs';
import type { Filter } from './Library';

const group: Record<string, string> = {
  study: 'kelp', relax: 'kelp', rain: 'kelp', nature: 'kelp',
  focus: 'lagoon', recovery: 'ediacara', uplift: 'coral', deeperfocus: 'cambrian',
  ocean: 'whales', skipping: 'whales', move: 'whales', wake: 'whales',
  odyssey: 'abyss', sleep: 'abyss', hibernation: 'abyss', lullaby: 'abyss',
  ice: 'drift', fire: 'ember',
};

/** Yours: the songs from your words, then the files you brought. */
export const yours = (): SongLine[] => { const made = ownSongs(), seen = new Set(made.map(s => s.id)); return [...made, ...ownFiles().filter(f => !seen.has(f.id)).map(f => ({ id: f.id, name: f.name, why: 'Your own file' }))]; };
/** `here`: how many of the first songs of the wheel belong to the world you are in. */
export interface SongLists { sections: World[]; names: Map<string, string>; lists: Record<Filter, string[]>; here: number }
/** `at`: the world you are in. A song you never want stands in none of them. */
export function songLists(at: string, favorites: readonly string[]): SongLists {
  const worlds = worldSongs();
  const sections = [
    { world: 'recorded', name: 'World songs', songs: OCEAN_SONGS.map(id => ({ id, name: stageFor(id)!.name, why: '' })) },
    ...partedSongs(), ...worlds, ...guestSongs(), { world: 'mine', name: 'Yours', songs: yours() },
  ].map(w => ({ ...w, songs: w.songs.filter(s => !isNever(s.id)) }));
  const names = new Map(sections.flatMap(w => w.songs.map(s => [s.id, s.name] as const)));
  const local = worlds.find(w => w.world === group[at]);
  // The world's own song first, then what goes with it. After those the wheel goes on through every other song, and round again.
  // A song from elsewhere, or a file of yours, belongs to the world it suits.
  const suits = [...guestSongs().flatMap(w => w.songs), ...ownFiles()].map(s => s.id).filter(id => modeById(id).home === at);
  const here = [...new Set([at, ...PARTED.filter(p => p.home === at).map(p => p.id), ...sceneSongs(at), ...local?.songs.map(s => s.id) ?? [], ...suits])].filter(id => names.has(id));
  return { sections, names, here: here.length, lists: {
    'This World': [...new Set([...here, ...names.keys()])],
    Loved: favorites.filter(k => k.startsWith('m:')).map(k => k.slice(2)).filter(id => names.has(id)),
    All: [...names.keys()],
  } };
}
