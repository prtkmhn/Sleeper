import type { V3 } from '../../math';
import { type Palette } from '../../ride/sky';

export const pal = (top: V3, hor: V3, lit: V3, shade: V3, sunc: V3): Palette => ({ top, hor, lit, shade, sunc });

export interface Vista {
  /** The light at a height of the day: 0 asleep .. .06 night .. .34 evening .. .62 gold .. 1 noon. */
  stops: [number, Palette][];
  /** How high the hills far off rise, in metres; how strong the beams are; how thick the mist lies on the ground. */
  hills: number; beams: number; mist: number;
  /** How large the sun or the moon stands there, against the usual. */
  disc: number;
  /** How strongly it shines, against the usual. */
  orb?: number;
  /** It is dusk or night there at every hour: made to fall asleep in, or lit from below. */
  dim?: true;
  /** The floor: its hollows, its crests, its moss. Lullaby's lilac sand unless told. */
  soil?: readonly [V3, V3, V3];
  /** 0..1: how full of stars the water is far away, and how much gold dust lies on the floor. */
  stars?: number;
  /** Every second lamp or so has this colour instead of `pearl`. */
  pearl2?: V3;
  /** Only on the shelf: floor, surface and colours of a shore. */
  shore?: Shore;
  /** Of what grows there: this stands only where `garden` and `wayside` put it, never by the dice. */
  planted?: readonly string[];
  /** What grows there, and nothing else does. */
  grows: readonly string[];
  /** Lamps, pearls and shells: their colour, and how strongly they burn by day and at night. */
  pearl: V3; burn: readonly [number, number];
  /** What waits at sight `index` of the way, for the kind `id`. `add`: metres across the way and along it, its size in metres, how it is turned. */
  garden?(id: string, index: number, add: Add): void;
  /** What stands beside the way from one sight to the next, `long` metres of it, so it is never empty. */
  wayside?(id: string, index: number, long: number, add: Add): void;
}
/** A world of the shelf, seen under a light of its own: its floor, the skin of the sea above it, what grows there (water.ts reads all of it as `shore`). */
export interface Shore {
  /** Sand in the light and in the hollows, and the two living carpets on it. The last number: how clear the ripples are, how strongly the light nets show, and how much of the floor each carpet takes, 0..1. */
  sand: Four; hollow: Four; carpet: Four; crust: Four;
  /** The skin of the sea: how bright it is, how many rings of rain, and far away: how strong the nets of light on everything, and the rows of a forest. */
  skin: Four;
  /** Leaves and grass, at the foot and at the tip. */
  leaf: V3; tip: V3;
  /** The three colours everything that grows here takes on, and how firmly. */
  stain: V3; second: V3; third: V3; firm: number;
  /** The colour of the small fish that live over what stands here. */
  shoal?: V3;
  /** How strong the shafts of light are, and how many motes float in them. */
  air: readonly [number, number]; pearl?: V3;
}
export type Four = readonly [number, number, number, number];
export type Add = (across: number, forward: number, size: number, turn?: number) => void;
