// The songs of the worlds, and a new one from words. The music itself is made elsewhere; as long as that is not here, the same songs come from the garden.
import { modeById, type ComposedMode } from '../../../core/modes';
import { REALM_NAMES, songsInRealm, whyOf } from '../../../core/garden';
import { recipeToMode } from '../../../core/recipe';
import { OCEAN_SONGS } from '../../../core/stage';
import * as compose from '../../../state/compose';

export interface SongLine { id: string; name: string; why: string }
export interface World { world: string; name: string; songs: SongLine[] }
const made = Object.values(import.meta.glob<{ worldSongs?(): World[] }>('../../../core/worlds.ts', { eager: true }))[0]?.worldSongs;
const line = (id: string): SongLine => ({ id, name: modeById(id).name, why: whyOf(id) });
/** Every place with songs of its own; the sixteen stand in the ocean itself. */
export function worldSongs(): World[] {
  if (made) return made();
  const mine = new Set(ownSongs().map((s) => s.id));
  return (Object.keys(REALM_NAMES) as (keyof typeof REALM_NAMES)[]).map((world) => ({ world, name: REALM_NAMES[world], songs: songsInRealm(world).filter((id) => !OCEAN_SONGS.includes(id) && !mine.has(id)).map(line) })).filter((w) => w.songs.length);
}
/** The songs made from your words, the newest first. */
export const ownSongs = (): SongLine[] => compose.composedRecipes().map((r) => { const { mode }: ComposedMode = recipeToMode(r); return { id: mode.id, name: mode.name, why: r.tagline }; });
/** Words in, a song out, ready to play. */
export async function songFromWords(text: string): Promise<{ id: string; name: string }> {
  const own = (compose as { songFromWords?(text: string): Promise<{ id: string; name: string }> }).songFromWords;
  if (own) return own(text);
  const { mode } = await compose.composeFromWords(text); return { id: mode.id, name: mode.name };
}
