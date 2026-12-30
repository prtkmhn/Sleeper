import { useState, type ReactNode } from 'react';
import { toggleFavorite, useSettings } from '../../../state/store';
import { Glyph } from '../../ride/glyphs';
import { useUnit } from '../../ride/kit';
import type { SongLine } from './more-songs';
import './music.css';

/** A song on one line: touch its name and it plays, touch it again and you swim to it. The heart keeps it. One you made can go again: the first touch asks. */
export function SongRow({ song: { id, name, why }, now, onSong, onForget, children }: { song: SongLine; now: string; onSong(id: string): void; onForget?(id: string): void; children?: ReactNode }) {
  const { favorites } = useSettings(), u = useUnit(), key = `m:${id}`, loved = favorites.includes(key), [sure, ask] = useState(false);
  return <li className={onForget ? 'song-row own' : 'song-row'}><button type="button" className="ocean-word" aria-label={why ? name + ", " + why : name} aria-pressed={id === now} onClick={() => onSong(id)}><b>{name}</b>{why && <small>{why}</small>}</button>
    {onForget && <button type="button" className={sure ? 'quiet-word-2' : 'song-heart'} aria-label={sure ? `Yes, throw away ${name}` : `Throw away ${name}`} onBlur={() => ask(false)} onClick={() => { if (sure) onForget(id); else ask(true); }}>{sure ? 'Sure?' : <Glyph name="x" size={22 * u} />}</button>}
    <button type="button" className="song-heart" aria-label={`Love ${name}`} aria-pressed={loved} onClick={() => toggleFavorite(key)}><Glyph name="heart" size={25 * u} solid={loved} /></button>{children}</li>;
}
