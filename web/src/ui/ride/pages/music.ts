// What the music pages know: which songs live where, how each of them moves, and what each mood asks for.
import { STAGES } from '../../../core/stage';
import { sessionById } from '../../../core/sessions';
import { understand } from '../../../core/smartpick';

import type { Session, Settings } from '../../../state/store';
import { HOME } from '../../../world/ride/realms';
import type { RealmId } from '../../../world/ride/realm';
import type { Item, Song } from '../../music/pieces';
import type { Box } from '../kit';

export const PLACES: { id: RealmId; name: string }[] = [{ id: 'clouds', name: 'Sky' }, { id: 'reef', name: 'Reef' }, { id: 'kelp', name: 'Kelp' }, { id: 'deep', name: 'Deep' }];
export const placeName = (id: RealmId) => PLACES.find((p) => p.id === id)!.name;
export const placeBeside = (id: RealmId, dir: number): RealmId => PLACES[(PLACES.findIndex((p) => p.id === id) + dir + PLACES.length) % PLACES.length].id;
const livesIn = (place: RealmId) => Object.keys(HOME).filter((id) => HOME[id] === place);
/** The four songs of a place, the slowest first. */
export const songsOf = (place: RealmId): string[] => livesIn(place).sort((a, b) => STAGES[a].tempo.start - STAGES[b].tempo.start);
/** The song you heard last in a place, or its first. */
export function lastIn(place: RealmId, now: string, { recents }: Pick<Settings, 'recents'>, sessions: Session[] = []): string {
  const here = (id: string) => HOME[id] === place;
  return [now, ...recents.filter((k) => k.startsWith('m:')).map((k) => k.slice(2)), ...sessions.map((s) => s.mode).reverse()].find(here) ?? livesIn(place)[0];
}

/** Four big rings, two and two, with room for the line to turn at the side and for a few words below. */
export const BIG = { cols: 2, r: 79, row: 198, lift: .24 } as const;
export const roomFor = (box: Box, below: number): Box => ({ ...box, x0: box.x0 + 12 * box.u, x1: box.x1 - 12 * box.u, y1: box.y1 - below * box.u });

/** What another page asks this one to show first. Read once. */
const asked: { place?: RealmId; words?: boolean } = {};
export const ask = (what: typeof asked) => { Object.assign(asked, what); };
export const takePlace = (): RealmId | undefined => { const { place } = asked; asked.place = undefined; return place; };
export const takeWords = (): boolean => { const { words } = asked; asked.words = undefined; return !!words; };

// ---- how a song goes, drawn as a line ----
const { sin, abs, exp, floor, PI } = Math, TAU = PI * 2;
/** Along the row 0..1, seconds; back come units of the drawing, down is plus. Slow songs swell, quick ones run, some hop. */
export const SHAPE: Record<string, (u: number, t: number) => number> = {
  // sky: long swells, a rise into the day, a stone that hops lower and lower, quick feet
  ocean: (u, t) => 12 * sin(TAU * 1.9 * u - t * 1.1),
  wake: (u, t) => (4 + 9 * u) * sin(TAU * 4 * u - t * 1.8),
  skipping: (u, t) => 9 - (25 - 14 * u) * abs(sin(PI * 4.4 * u ** 1.25)) * (1 + .06 * sin(t * 1.3)),
  move: (u, t) => 11 * sin(TAU * 8 * u - t * 5),
  // reef: a breath, even strokes, a pulse, waves that lean forward
  recovery: (u, t) => 13 * sin(TAU * 2.6 * u - t) * (.62 + .38 * sin(t * .55)),
  focus: (u, t) => 8 * sin(TAU * 5.5 * u - t * 2.2),
  deeperfocus: (u, t) => 5 - 17 * Math.max(0, sin(TAU * 4 * u - t * 2.4)) ** 2,
  uplift: (u, t) => { const a = TAU * 3.4 * u - t * 2; return 9 * (sin(a) + .42 * sin(2 * a)); },
  // kelp: drops, a long lazy line, birds that call and wait, a step that swings
  rain: (u, t) => { const q = u * 10, i = floor(q), d = q - i - .5; return 13 * exp(-d * d * 34) * (.35 + .65 * (.5 + .5 * sin(t * 2 + i * 2.4))) - 3; },
  relax: (u, t) => 10 * sin(TAU * 1.4 * u - t * .8) + 2.5 * sin(TAU * 3 * u - t * 1.2),
  nature: (u, t) => 13 * sin(TAU * 11 * u - t * 3) * sin(TAU * 1.05 * u - t * .35 + 1) ** 4,
  study: (u, t) => { const a = TAU * 3.8 * u - t * 1.7; return 10 * sin(a + .8 * sin(a)); },
  // deep: almost still, asleep, a cradle, sound that circles you
  hibernation: (u, t) => 7 * sin(TAU * .8 * u - t * .4),
  sleep: (u, t) => 11 * sin(TAU * 1.25 * u - t * .6),
  lullaby: (u, t) => -7 + 15 * abs(sin(PI * 3.6 * u - t * .5)),
  odyssey: (u, t) => 11 * sin(TAU * 3.6 * u + 2.6 * sin(TAU * .9 * u - t * .5) - t * 1.6),
};

// ---- all the recordings, as one list ----
export type Line = { item: Item } | { who: string; song: string; items: Item[] };
/** One line each: first the recordings, then every animal alone at its three heights. */
export const linesOf = (songs: Song[]): Line[] => [...songs.flatMap((s) => s.pieces.map((item) => ({ item }))), ...songs.flatMap((s) => s.animals.map((a) => ({ who: a.name, song: s.name, items: a.items })))];
export const itemsOf = (line: Line): Item[] => 'item' in line ? [line.item] : line.items;

// ---- moods ----
/** `ask`: the words the app already understands (state/session startPrompt). `tide`: how far the line is lifted. */
export const MOODS = [
  { id: 'tired', name: 'Tired', tint: '176,176,255', ask: 'tired 90 min', tide: .2, said: 'Sleep, calm and low. It ends in 90 minutes.', face: (u: number) => .16 - .30 * sin(PI * u) },
  { id: 'stressed', name: 'Stressed', tint: '255,150,140', ask: 'stressed', tide: .3, said: 'Recovery, slow and soft.', face: (u: number, t: number) => .16 * (2 / PI) * Math.asin(sin(u * 34 + t * 3)) },
  { id: 'happy', name: 'Happy', tint: '255,220,130', ask: 'uplifting', tide: .75, said: 'Uplift, bright and full.', face: (u: number) => -.13 + .32 * sin(PI * u) },
  { id: 'calm', name: 'Calm', tint: '150,238,220', ask: 'calm', tide: .4, said: 'Relax, soft and warm.', face: (u: number, t: number) => .06 * sin(u * 7 + t) },
] as const;
/** What the app understood, in plain words. */
export function heard(text: string): string {
  const { mode, session, minutes, noise } = understand(text), guided = session ? sessionById(session) : undefined, long = guided ? Math.round(Math.max(guided.minMinutes, Math.min(guided.maxMinutes, minutes ?? guided.defaultMinutes))) : minutes;
  const words = [guided?.name ?? (mode && STAGES[mode]?.name), noise && `${noise} noise`, long && `${long} minutes`].filter(Boolean) as string[];
  const all = words.join(', ');
  return all.charAt(0).toUpperCase() + all.slice(1) + '.';
}
