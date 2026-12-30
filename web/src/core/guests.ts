// Songs that came from elsewhere: whole recordings that belong to no place of their own. They are heard in the water of the
// place they suit, played like every recording (audio/beds.ts), shared by the animals, and go on without end.
import type { BedSong } from '../audio/beds';
import data from './guests.json';
import { registerArrangement } from './mix';
import { modeById, registerSong } from './modes';
import { stageFor } from './stage';
import type { World } from './worlds';

export interface Guest { id: string; name: string; by: string; home: string; song: BedSong }

/** Make a recording known to everybody who asks for a song by its name. */
export function welcome({ id, name, home }: { id: string; name: string; home: string }, tagline: string): void {
  const like = modeById(stageFor(home) ? home : 'relax');
  registerSong({ ...like, id, name, tagline, home: like.id, recorded: true });
  registerArrangement(id, like.id);
}
export const GUESTS = data as unknown as Guest[];
for (const g of GUESTS) welcome(g, 'By ' + g.by);
/** What the player needs, by song. */
export const GUEST_SONGS: Record<string, BedSong> = Object.fromEntries(GUESTS.map((g) => [g.id, g.song]));
const listed = (world: string, name: string, some: Guest[]): World => ({ world, name, songs: some.map((g) => ({ id: g.id, name: g.name, why: 'By ' + g.by })) });
/** The same shape as worldSongs(), for the lists. */
export const guestSongs = (): World[] => [listed('holizna', 'HoliznaCC0', GUESTS.filter((g) => g.by === 'HoliznaCC0')), listed('soundai', 'Made with AI', GUESTS.filter((g) => g.by !== 'HoliznaCC0'))];
