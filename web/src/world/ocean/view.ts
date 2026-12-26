// What the pages know of the one ocean. Only this: the engine itself is loaded when somebody dives in.
import type { RideView } from '../ride';
import type { Voice } from '../ride/realm';
import type { Stick } from './drive';

export interface Heard { voice: Voice; pan: number; /** 0..1 */ close: number; name: string }
/** What the one ocean has on top of the ride. */
export interface OceanView extends RideView {
  readonly ocean: true;
  /** A finger leads: -1..1 to the right and up. Null: it lets go. */
  lead(to: Stick | null): void;
  /** The song whose place this is, and told when you swim into another one. */
  readonly at: string;
  onPlace: ((song: string) => void) | undefined;
  /** How loud each of the four parts is, 0..2: so many of each family come. */
  levels(now: readonly number[]): void;
  /** A finger pulls a family closer or pushes it away, -1..1; 0 when it lifts. */
  lure(band: number, by: number): void;
  /** Who plays now, and how near they are. */
  readonly heard: Heard[];
  /** The part an animal plays. */
  bandOf(who: number): number;
  /** 0 the time is up .. 1 no end: where the sun or the moon stands. */
  readonly clock: number;
  /** Where the places lie on the glass, seen from far out. */
  readonly spots: { song: string; x: number; y: number; far: number }[];
  /** Metres from you to the eye. */
  readonly away: number;
}
export const isOcean = (r: RideView | undefined): r is OceanView => !!r && 'ocean' in r;
