import type { Part } from '../../core/types';
import { stageFor, stagesIn, STAGE_WORLDS, WORLD_NAME } from '../../core/stage';
import { CELL } from '../../core/voices';
import { animalName } from '../fish';
import { bedId, type Feedback } from '../../core/auditions';

export type Maker = 'person' | 'chatgpt' | 'animal';
/** One thing to listen to: a recording from beds.json, or one animal playing alone (made on the spot). */
export interface Item {
  id: string; song: string; title: string; by: string; maker: Maker; seconds: number;
  url?: string; solo?: { part: Part; pitch: number };
}
export interface Song { id: string; name: string; world: string; pieces: Item[]; animals: { name: string; items: Item[] }[] }
interface Bed { file: string; seconds: number; from: string }

export const SOLO_SECONDS = 24;
const ROWS = [['High', CELL], ['Middle', 0], ['Low', -CELL]] as const;
const number = (file: string) => +(/-(\d+)\.\w+$/.exec(file)?.[1] ?? 0);
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** The 16 songs from the surface down, each with its recordings in number order and its animals. The one ocean asks for its own list, OCEAN_SONGS. */
export function songs(beds: { songs: Record<string, { pieces: Bed[] }> }, ids: readonly string[] = STAGE_WORLDS.flatMap(stagesIn)): Song[] {
  return ids.map(id => {
    const { name, world, cast } = stageFor(id)!;
    const pieces = [...(beds.songs[id]?.pieces ?? [])].sort((a, b) => number(a.file) - number(b.file)).map((p): Item => {
      const n = number(p.file), ai = n >= 21;
      return { id: bedId(p.file), song: id, title: `${name} ${n}`, maker: ai ? 'chatgpt' : 'person', seconds: p.seconds,
        by: ai ? 'ChatGPT' : p.from.split(/, (?=\d+-\d+ s)| \(web\//)[0].replace(/^HoliznaCC0, (.*)$/, '$1 by HoliznaCC0').replace(/Â·/g, '·'),
        url: import.meta.env.BASE_URL + 'beds/' + p.file };
    });
    // Two animals on one part sound the same, so they share a line.
    const parts = [...new Set(cast.filter(c => c.role !== 'scenery').map(c => c.part))];
    const animals = parts.map(part => {
      const who = capital([...new Set(cast.filter(c => c.part === part && c.role !== 'scenery').map(c => animalName(c.species)))].join(' and '));
      return { name: who, items: ROWS.map(([row, pitch]): Item => ({ id: `solo:${id}:${part}:${row.toLowerCase()}`, song: id,
        title: `${who}, ${row.toLowerCase()}`, by: `${name}, one animal alone`, maker: 'animal', seconds: SOLO_SECONDS, solo: { part, pitch } })) };
    });
    return { id, name, world: WORLD_NAME[world], pieces, animals };
  });
}

export interface Filter { song: string; maker: '' | Maker; loved: boolean }
/** What is left to show: songs with nothing in them go. */
export function pick(all: Song[], f: Filter, votes: Feedback): Song[] {
  const ok = (i: Item) => (!f.maker || i.maker === f.maker) && (!f.loved || votes.get(i.id)?.vote === 'Love');
  return all.filter(s => !f.song || s.id === f.song)
    .map(s => ({ ...s, pieces: s.pieces.filter(ok), animals: s.animals.map(a => ({ ...a, items: a.items.filter(ok) })).filter(a => a.items.length) }))
    .filter(s => s.pieces.length || s.animals.length);
}

export const clock = (s: number) => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
export const minutes = (items: Item[]) => Math.round(items.reduce((t, i) => t + i.seconds, 0) / 60);
