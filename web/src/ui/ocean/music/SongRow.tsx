import { toggleFavorite, useSettings } from '../../../state/store';
import { Glyph } from '../../ride/glyphs';
import { useUnit } from '../../ride/kit';
import type { SongLine } from './more-songs';
import './music.css';

/** A song on one line: touch its name and it plays, touch it again and you swim to it. The heart keeps it. */
export function SongRow({ song: { id, name, why }, now, onSong }: { song: SongLine; now: string; onSong(id: string): void }) {
  const { favorites } = useSettings(), u = useUnit(), key = `m:${id}`, loved = favorites.includes(key);
  return <li className="song-row"><button type="button" className="word" aria-pressed={id === now} onClick={() => onSong(id)}><b>{name}</b>{why && <small>{why}</small>}</button>
    <button type="button" className="song-heart" aria-label={`Love ${name}`} aria-pressed={loved} onClick={() => toggleFavorite(key)}><Glyph name="heart" size={25 * u} solid={loved} /></button></li>;
}
