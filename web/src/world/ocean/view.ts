// What the pages know of the one ocean. Only this: the engine itself is loaded when somebody dives in.
import type { RideView } from '../ride';
import type { Voice } from '../ride/realm';
import type { Stick } from './drive';
import type { Home } from './layers';
import type { Tune } from './play';

export interface Heard { voice: Voice; pan: number; /** 0..1 */ close: number; name: string }
/** A thing in the sea or in the sky that sounds, and that a finger can pull: down or closer is more of it, up or away is less. */
export interface Thing {
  who?: number;
  /** Every sound of nature by its name in the mix (setNature), and three of the music: 'melody', 'bass', and 'pulse', which the mix calls 'rhythm' (setMixLevel). */
  id: string; name: string;
  /** Where it is on the glass now, -1..1, up is plus, and how near a finger has to come. `on`: it is in the picture. */
  x: number; y: number; r: number; on: boolean;
  /** 0..2, 1 as written. */
  level: number;
}
/** An animal you can ride. */
export interface Mount { id: string; name: string; home: Home }
/** What the one ocean has on top of the ride. What has a question mark is being built: ask before you call it. */
export interface OceanView extends RideView {
  readonly ocean: true;
  /** A finger leads: -1..1 to the right and up. Null: it lets go. */
  lead(to: Stick | null): void;
  /** The song whose place this is, and told when you swim into another one. */
  readonly at: string;
  visit(id: string): void;
  highlight?(who: number | null): void;
  onPlace: ((song: string) => void) | undefined;
  /** How loud each of the four parts is, 0..2: so many of each family come. */
  levels(now: readonly number[], /** What they hold in this song. */ names?: readonly string[]): void;
  /** A finger pulls a family closer or pushes it away, -1..1; 0 when it lifts. */
  lure(band: number, by: number): void;
  /** Who plays now, and how near they are. */
  readonly heard: Heard[];
  /** The part an animal plays. */
  bandOf(who: number): number;
  /** 0 the time is up .. 1 no end: where the sun or the moon stands. */
  readonly clock: number;
  readonly air?: number;
  /** Where the places lie on the glass, seen from far out. */
  readonly spots: { song: string; x: number; y: number; far: number }[];
  /** Metres from you to the eye. */
  readonly away: number;

  // ---- the sun on a page (ui/ocean/time)
  /** A page holds the sun or the moon: here on the glass (-1..1, up is plus), with so much light, 0..1. `dark`: the sea goes to sleep meanwhile. Null: it goes back to the clock. */
  hold?(at: { x: number; y: number; light: number; dark?: boolean } | null): void;

  // ---- the way between the places (world/ocean/layers.ts)
  /** What you hear here: one song, or two while you cross, their shares together 1. */
  readonly near?: readonly { song: string; share: number }[];
  /** Sets you down somewhere at once, for pictures and tests. Metres; `way` in radians, 0 north. */
  put?(to: { x?: number; y?: number; z?: number; way?: number; far?: number }): void;

  // ---- the animals (life.ts, play.ts)
  /** Everybody you can ride, and who it is now. */
  readonly mounts?: readonly Mount[]; readonly mine?: string;
  /** The one you sit on swims off and another one comes up under you. */
  mount?(id: string): void;
  /** Others pass by than those of this place, by the names of their kinds, for as long as an age or a weather wants it. Null: those of this place again. */
  guests?(list: readonly string[] | null): void;
  /** A finger leads one animal over the glass (-1..1); null: it lets go. */
  tow?(who: number, x: number | null, y?: number): void;
  /** Two of them find each other: they circle, and play together. False: they cannot. */
  pair?(a: number, b: number): boolean;
  /** An animal learns what you tapped on it: seconds from the first tap. It plays it back, and then in its own time again and again. */
  teach?(who: number, taps: readonly number[]): void;
  /** What is to be heard of all this: whoever plays the music sets it (player.figure). */
  onTune?: ((tune: Tune) => void) | undefined;
  /** It swims off for good, with a last look. Its part stays; another one of its kind may come when you call. */
  free?(who: number): void;

  // ---- the sea is the mix (weather.ts)
  readonly labels?: readonly Thing[];
  summon?(id: string): void;
  readonly things?: readonly Thing[];
  /** Pulls one of them: the picture answers at once. The sound follows through the mix (setTrim), as with the animals. */
  pullThing?(id: string, level: number): void;
  /** The age of the Journey of Life you are in, by its name; undefined outside it (ages.ts). */
  readonly age?: string;
}
export const isOcean = (r: RideView | undefined): r is OceanView => !!r && 'ocean' in r;
