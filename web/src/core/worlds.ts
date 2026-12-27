import { registerArrangement } from './mix';
// The songs of the worlds: 67 that live in the garden's places and in the first seas (shared/garden.json), and the 18 of the
// ice cave and the fire vents, which were lost for a while. All of them are composed while they play (dsp/live-song.ts), by
// piano, strings, flute and clarinet.
import { ownSongsOf, songRecipe, whyOf, type SongSeed } from './garden';
import { composedMode, modeById, registerSong } from './modes';
import { recipeToMode } from './recipe';
import { stageFor } from './stage';
import type { InstrumentId, ModeSpec } from './types';

export interface WorldSong { id: string; name: string; why: string }
export interface World { world: string; name: string; songs: WorldSong[] }

/** The bells, harps and mallets they once had are piano, strings, flute and clarinet now, and what they are said to be fits that. */
const FAR: Record<'drift' | 'ember', SongSeed[]> = {
  drift: [
    { name: 'Frost Light', why: 'A quiet piano like light through ice: clear and calm', base: 'relax', key: 'E', scale: 'lydian', tempo: 58, melody: 'piano', sparkle: 'strings', layers: { wind: .1 } },
    { name: 'Snow Globe', why: 'Soft notes falling slowly, for winding down', base: 'sleep', key: 'A', scale: 'major pentatonic', tempo: 54, melody: 'piano', sparkle: 'none' },
    { name: 'Glacier Breath', why: 'Long cold chords and wind, very slow', base: 'recovery', key: 'D', scale: 'major pentatonic', tempo: 50, melody: 'strings', chordSeconds: 22, layers: { wind: .25 } },
    { name: 'Crystal Study', why: 'Clean, cool and quiet: focus without warmth', base: 'focus', key: 'B', scale: 'lydian', tempo: 70, melody: 'piano', layers: { pulse: .12 } },
    { name: 'Aurora', why: 'A slow shimmer of whole tones, strange and beautiful', base: 'relax', key: 'C', scale: 'whole tone', tempo: 56, melody: 'strings', sparkle: 'piano' },
    { name: 'Ice Melt', why: 'Drips and a stream as the cave thaws', base: 'nature', key: 'F', scale: 'major pentatonic', tempo: 60, melody: 'piano', layers: { stream: .35, wind: .1 } },
    { name: 'Polar Night', why: 'Dark blue minor and still air for deep calm', base: 'sleep', key: 'D', scale: 'minor pentatonic', tempo: 50, melody: 'strings', brightness: .25, layers: { wind: .15 } },
    { name: 'Frozen Lake', why: 'One low steady tone under thin ice: clear and still for deep work', base: 'deeperfocus', key: 'G', scale: 'major pentatonic', tempo: 56, melody: 'strings', layers: { wind: .12 } },
    { name: 'Icicles', why: 'Single notes in cold, still air, one at a time', base: 'recovery', key: 'A', scale: 'lydian', tempo: 52, melody: 'piano', density: .2 },
  ],
  ember: [
    { name: 'Hearth Glow', why: 'Warm strings and crackle at the end of a long day', base: 'relax', key: 'F', scale: 'major pentatonic', tempo: 56, melody: 'strings', layers: { fire: .4 } },
    { name: 'Basalt Pulse', why: 'A low heartbeat under the rock, grounding', base: 'relax', key: 'D', scale: 'dorian', tempo: 60, melody: 'strings', arp: 'piano', layers: { pulse: .12 } },
    { name: 'Ember Study', why: 'Warm piano for late-night work', base: 'study', key: 'A', scale: 'dorian', tempo: 74, melody: 'piano', layers: { fire: .15, vinyl: .15 } },
    { name: 'Desert Vent', why: 'An old flute tune, ancient and warm', base: 'relax', key: 'E', scale: 'phrygian', tempo: 62, melody: 'strings', layers: { fire: .15, wind: .12 } },
    { name: 'Smoulder', why: 'Embers fading slowly, ready for bed', base: 'sleep', key: 'C', scale: 'minor pentatonic', tempo: 52, melody: 'strings', layers: { fire: .3 } },
    { name: 'Cabin Storm', why: 'Thunder outside, fire inside, and you are safe', base: 'relax', key: 'G', scale: 'minor pentatonic', tempo: 54, melody: 'piano', layers: { fire: .35, rain: .3, thunder: .2 } },
    { name: 'Lava Lamp', why: 'Slow warm shapes of sound, gently hypnotic', base: 'relax', key: 'A', scale: 'mixolydian', tempo: 64, melody: 'piano', arp: 'strings' },
    { name: 'Black Smoker', why: 'Deep rumble and slow strings from the vents', base: 'hibernation', key: 'D', scale: 'minor', tempo: 48, melody: 'strings', layers: { noise: .2 } },
    { name: 'Crickets at Dusk', why: 'A summer evening’s warmth as the day cools', base: 'relax', key: 'E', scale: 'major pentatonic', tempo: 58, melody: 'piano', layers: { crickets: .3, fire: .15 } },
  ],
};
/** Who sings instead, where a wind instrument carries it better. The iPhone's own recipes know only piano and strings, so it stands here. */
const WINDS: Record<string, InstrumentId> = {
  'Glacier Breath': 'clarinet', Aurora: 'clarinet', 'Frozen Lake': 'clarinet', 'Desert Vent': 'flute', 'Lava Lamp': 'clarinet',
  'Sea Breeze': 'flute', 'Woodland Tide': 'flute', 'Warm Shelf': 'flute', 'Blue Distance': 'clarinet', 'Under the Pod': 'clarinet', 'Sea Lilies': 'clarinet', 'Before Teeth': 'clarinet',
};
/** Each world in plain words, and the place in the ocean whose water its songs are heard in. */
const PLACES: Record<string, [name: string, home: string]> = {
  lagoon: ['Reef', 'focus'], coral: ['Surface', 'uplift'], kelp: ['Forest', 'relax'], abyss: ['Deep', 'odyssey'], drift: ['Ice Cave', 'ice'], ember: ['Fire Vents', 'fire'],
  whales: ['Open Ocean', 'ocean'], cambrian: ['First Seas', 'deeperfocus'], ediacara: ['Quiet Garden', 'recovery'],
};
const COLOURS: Record<string, ModeSpec['palette']> = { drift: ['#021A33', '#0A5C8C', '#BDF3FF'], ember: ['#120302', '#3A0D08', '#A8401A'] };
/** Songs to sleep by keep the still water and the few notes of their own place. */
const STILL = ['sleep', 'hibernation', 'lullaby'];

const where = new Map<string, { world: string; base: string }>();
const WORLDS: World[] = Object.keys(PLACES).map((world) => {
  const far = FAR[world as keyof typeof FAR]?.map((s): string => {
    const { mode, base } = recipeToMode(songRecipe(world, s));
    registerSong({ ...mode, tagline: s.why, palette: COLOURS[world] }); where.set(mode.id, { world, base }); return mode.id;
  });
  const ids = far ?? ownSongsOf(world);
  if (!far) for (const id of ids) where.set(id, { world, base: composedMode(id)!.base });
  return { world, name: PLACES[world][0], songs: ids.map((id) => ({ id, name: modeById(id).name, why: whyOf(id) })) };
});
function homeOf(at: { base: string; world: string }) {
  return STILL.includes(at.base) && !FAR[at.world as keyof typeof FAR] ? at.base : PLACES[at.world]?.[1] ?? 'recovery';
}
for (const [id, at] of where) registerArrangement(id, homeOf(at));
/** All 85, by the place they belong to. */
export const worldSongs = (): World[] => WORLDS;

/** How much of each texture stays: the water of the place is there already, hiss, drips and crackle are the high part of a song, and its beat is only felt. */
const LESS: Partial<ModeSpec['layers']> = { stream: .15, rain: .4, birds: .3, vinyl: 0, crickets: .5, fire: .5, noise: .5, waves: .2, thunder: .7, pulse: .4 };
/** In a song you made the strings may be a flute or a clarinet instead; which one it is stays with the song. */
const yours = ({ id, orchestra: { melody } }: ModeSpec): InstrumentId => melody === 'strings' ? (['strings', 'clarinet', 'flute'] as const)[id.charCodeAt(id.length - 1) % 3] : melody;
const known = new WeakMap<ModeSpec, ModeSpec>();
/** A song of the worlds, or one of your own, as the ocean plays it: in the water of its place, by soft players only. The places' own songs stay as they are. */
export function oceanMode(mode: ModeSpec): ModeSpec {
  if (stageFor(mode.id)) return mode;
  const own = composedMode(mode.id), at = where.get(mode.id) ?? (own && { world: own.realm, base: own.base });
  if (!at) return mode;
  if (own) registerArrangement(mode.id, homeOf(at));
  let live = known.get(mode);
  if (!live) known.set(mode, live = {
    ...mode, home: homeOf(at),
    // Where the textures led, the players do now.
    layers: { ...Object.fromEntries(Object.entries(mode.layers).map(([k, v]) => [k, v * (LESS[k as keyof typeof LESS] ?? 1)])) as ModeSpec['layers'], pad: Math.max(.36, mode.layers.pad), bells: Math.max(.16, mode.layers.bells) },
    orchestra: { ...mode.orchestra, melody: WINDS[mode.name] ?? (own && !where.has(mode.id) ? yours(mode) : mode.orchestra.melody), pad: 'strings', padBlend: 0 },
  });
  return live;
}
