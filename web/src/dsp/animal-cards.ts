// One card for each animal: its voice, how high it sings, its own phrase, and its trick. The card is the same in every
// song. The song gives the notes (steps are counted on the notes that fit right now), the speed and whose turn it is.
import type { Stage } from '../core/stage';
import type { VoiceName } from './animal-voice';

/** When, which step up or down from the middle, how long, how loud, how far it slides in (semitones), another voice. */
export type Step = readonly [at: number, step: number, length: number, gain?: number, bend?: number, voice?: VoiceName];
export interface Card {
  voice: VoiceName;
  /** Its range in MIDI notes. */
  low: number; high: number;
  /** Times in eighth notes. */
  phrase: readonly Step[];
  /** Times in seconds. */
  trick: readonly Step[];
}
const fan: Step[] = [[0, 0, .6], [.12, 1, .6, .9], [.24, 2, .6, .85], [.36, 3, 1, .8], [1, 3, .6, .7], [1.14, 2, .6, .75], [1.28, 1, .6, .8], [1.42, 0, 1.6, .85]];
const peek: Step[] = [[0, -1, .3, .6], [.9, 1, .3, .9], [1.14, 2, .3], [1.38, 3, .4, 1.1]];
const light: Step[] = [[0, -2, 1.4, .8], [.35, -1, 1.4, .8], [.7, 0, 1.4, .85], [1.05, 1, 1.6, .9], [1.4, 2, 3]];
const roll: Step[] = [[0, 0, 5, 1.2], [1.1, 2, 3.9, .8]];

export const CARDS: Record<string, Card> = {
  blueWhale: { voice: 'whale', low: 36, high: 53, phrase: [[0, 0, 8, 1, -4], [9, -1, 7, .85, 2]], trick: [[0, 1, 5, 1.1, -8]] },
  humpback: { voice: 'whale', low: 45, high: 64, phrase: [[0, 0, 5, 1, -4], [6, 2, 4, .9, -3], [11, 1, 6, .85, 3]], trick: [[0, 0, 1.1, .9, -3], [1.2, 2, 4.2, 1.1, -7]] },
  babyHumpback: { voice: 'whale', low: 57, high: 74, phrase: [[0, 0, 2.5, 1, -3], [3, 1, 2.5, .9, -2], [6, 2, 4, .9, -4]], trick: [[0, -1, .5, .9, -3], [.6, 1, .5, .9, -3], [1.2, 3, 2.6, 1, -6]] },
  spermWhale: { voice: 'knock', low: 40, high: 57, phrase: [[0, 0, 3], [5, 1, 3, .85], [10, -1, 5, .8]], trick: [[0, 1, 1], [1.5, 0, 1.3, .9], [3.4, -2, 1.8, .85]] },
  dolphin: { voice: 'whistle', low: 60, high: 76, phrase: [[0, 0, 3, 1, -4], [3.5, 2, 2, .8, 3], [6, 1, 4, .9, -5]], trick: [[0, -1, .8, .9, -4], [.8, 2, 1.2, 1, -9], [2, -1, 1.5, .9, 9]] },
  seaLion: { voice: 'flute', low: 60, high: 76, phrase: [[0, 0, 1.5], [1.5, 1, 1, .9], [2.5, 2, 2], [5, 1, 1, .85], [6, 0, 3, .9]], trick: [[0, 2, .3], [.22, 1, .3, .9], [.44, 0, .3, .9], [.66, 1, .3, .9], [.88, 2, .3], [1.1, 3, .4], [1.5, 1, .4, .9], [1.9, 0, 1.8, .9]] },
  seal: { voice: 'hum', low: 50, high: 67, phrase: [[0, 0, 3, 1, -1.5], [4, 1, 2, .9], [6.5, 0, 4, .9, 1]], trick: [[0, 0, .9, 1, -3], [1, 2, 1.1, 1, -4], [2.2, -1, 1.8, .9, 5]] },
  seaOtter: { voice: 'hum', low: 57, high: 74, phrase: [[0, 1, 3], [3.5, 0, 3, .9], [7, 1, .5, .9, 2, 'tap'], [8, 1, .5, .8, 2, 'tap']], trick: [[0, 0, .8, 1, -3], [.9, 2, 1.3, 1, -4], [2.3, 2, .2, 1, 2, 'tap'], [2.55, 2, .2, .9, 2, 'tap'], [2.8, 2, .2, .8, 2, 'tap']] },
  turtle: { voice: 'clarinet', low: 50, high: 69, phrase: [[0, 0, 3], [4, -1, 3, .9], [8, 1, 5, .9]], trick: [[0, -1, .5, .8], [.5, 0, .5, .9], [1, 2, 4]] },
  manta: { voice: 'bow', low: 45, high: 62, phrase: [[0, 0, 7], [8, 1, 7, .9]], trick: roll },
  eagleRay: { voice: 'bow', low: 50, high: 69, phrase: [[0, 0, 6], [7, 2, 6, .9]], trick: roll },
  batRay: { voice: 'bow', low: 43, high: 60, phrase: [[0, 1, 6], [7, 0, 7, .9]], trick: roll },
  sailfish: { voice: 'bow', low: 55, high: 74, phrase: [[0, 0, 1.2], [1.5, 1, 1.2, .85], [3, 2, 2.5], [6, 1, 1.5, .85]], trick: [[0, 0, .3], [.3, 1, .3], [.6, 2, .3], [.9, 3, 2.4, 1.1]] },
  lantern: { voice: 'ripple', low: 57, high: 76, phrase: [[0, 0, 3], [1, 1, 3, .9], [2, 2, 3, .85], [4, 1, 4, .8]], trick: fan },
  silverside: { voice: 'ripple', low: 60, high: 76, phrase: [[0, -1, 2], [.5, 0, 2, .9], [1, 1, 2, .85], [1.5, 2, 2, .8], [3, 1, 3, .8]], trick: fan },
  flyingFish: { voice: 'ripple', low: 57, high: 76, phrase: [[0, 0, 1.5], [1, 2, 1.5, .9], [1.5, 3, 2.5], [3, 1, 2, .8]], trick: fan },
  sardine: { voice: 'brush', low: 60, high: 72, phrase: [[0, 0, 1], [2, 1, .6, .8], [3, 1, .6, .7], [4, 0, 1.5]], trick: [[0, 1, .2, .8], [.28, 0, .25], [.6, 2, .3], [.75, 1, .4], [.95, 0, .8]] },
  clownfish: { voice: 'chirp', low: 62, high: 76, phrase: [[0, 0, 1], [1, 1, 1, .85], [2.5, 0, 1, .9]], trick: peek },
  parrotfish: { voice: 'bubble', low: 52, high: 67, phrase: [[0, 0, 1], [2, 0, 1, .8], [3, 1, 1, .85], [6, -1, 1, .9]], trick: peek },
  garibaldi: { voice: 'bubble', low: 57, high: 72, phrase: [[0, 1, 1], [1.5, 0, 1, .85], [3, 1, 1, .85], [4, 2, 1.5, .8]], trick: peek },
  rockfish: { voice: 'bubble', low: 48, high: 64, phrase: [[0, 0, 1.5], [3, -1, 1.5, .9], [3.7, 0, 1.5, .7]], trick: peek },
  butterflyfish: { voice: 'bubble', low: 60, high: 76, phrase: [[0, 0, 1], [.5, 1, 1, .85], [2, 1, 1, .85], [2.5, 2, 1, .8]], trick: peek },
  tang: { voice: 'bubble', low: 55, high: 74, phrase: [[0, -1, .8], [.5, 0, .8, .9], [1, 1, .8, .9], [1.5, 0, .8, .8], [2, 1, .8, .85], [2.5, 2, .8, .8]], trick: peek },
  wrasse: { voice: 'tap', low: 52, high: 69, phrase: [[0, 0, .8], [1, 0, .8, .7], [2, 1, .8, .9], [3, 0, .8, .7]], trick: peek },
  jelly: { voice: 'glow', low: 55, high: 72, phrase: [[0, 0, 6], [3, 1, 6, .8], [6, 2, 7, .7]], trick: light },
  combJelly: { voice: 'glow', low: 60, high: 76, phrase: [[0, -1, 2], [1.5, 0, 2, .9], [3, 1, 2, .85], [4.5, 2, 4, .8]], trick: light },
  siphonophore: { voice: 'glow', low: 43, high: 62, phrase: [[0, 0, 12]], trick: light },
  fireflySquid: { voice: 'glow', low: 57, high: 76, phrase: [[0, 0, 3], [.6, 2, 3, .85], [5, 1, 4, .85]], trick: light },
  angler: { voice: 'glow', low: 48, high: 65, phrase: [[0, 0, 6]], trick: light },
  whaleShark: { voice: 'pulse', low: 38, high: 55, phrase: [[0, 0, 1.4], [1, 0, 1.2, .7], [4, 1, 1.4], [5, 1, 1.2, .7]], trick: [[0, 1, .5], [.3, 1, .4, .7], [1.2, 0, .6], [1.5, 0, .5, .7], [2.5, -2, 1, 1.1], [2.85, -2, 1, .8]] },
  // These never take a turn by themselves. They sound when they are touched.
  kelpStalks: { voice: 'reed', low: 48, high: 67, phrase: [[0, 0, 3], [1, 1, 3, .85], [2, 2, 4, .8]], trick: [[0, -1, 1], [.25, 0, 1, .9], [.5, 1, 1, .9], [.75, 2, 2, .9]] },
  anemone: { voice: 'sway', low: 52, high: 71, phrase: [[0, 0, 4], [2, 1, 5, .85]], trick: roll },
  reefPulse: { voice: 'brush', low: 43, high: 60, phrase: [[0, 0, 1], [2, 1, 1, .85]], trick: [[0, 1, .4], [.3, 0, .4], [.6, -1, .8]] },
  stones: { voice: 'stone', low: 50, high: 69, phrase: [[0, 2, .5], [1, 1, .5, .85], [1.75, 0, .5, .7], [2.25, 0, .5, .55]], trick: [[0, 3, .2], [.3, 2, .2, .9], [.55, 1, .2, .8], [.75, 0, .2, .7], [.9, 0, .2, .6]] },
};

/** What a tap on the sea itself or on the sea floor plays. */
export const TOUCH: Record<string, { voice: VoiceName; low: number; high: number; length: number }> = {
  water: { voice: 'bubble', low: 55, high: 76, length: .3 }, surface: { voice: 'bubble', low: 60, high: 76, length: .3 },
  kelp: { voice: 'reed', low: 48, high: 67, length: 1.2 }, coral: { voice: 'ripple', low: 57, high: 76, length: .8 },
  anemone: { voice: 'sway', low: 52, high: 71, length: .9 }, sponge: { voice: 'bubble', low: 48, high: 64, length: .3 },
  rock: { voice: 'stone', low: 45, high: 60, length: .3 }, sand: { voice: 'brush', low: 60, high: 72, length: .3 },
  crystal: { voice: 'glow', low: 60, high: 76, length: 1.2 },
};

/** The leader's own line in a song, where the song wants another one than its card. In eighth notes. */
const lines: Record<string, readonly Step[]> = {
  sleep: [[0, 1, 4], [8, -1, 6, .85]],
  lullaby: [[0, 1, 3, 1, -2], [3, 2, 3, .9, -1], [6, 0, 5, .9, 2]],
  study: [[0, 0, 1.5], [2, 1, 1.5, .9], [5, 0, 3, .9]],
  rain: [[0, 1, 6, 1, 1], [7, -1, 8, .9, 2]],
  uplift: [[0, -1, 2], [2, 0, 2, .9], [4, 1, 2, .9], [6, 2, 4]],
  // In for four seconds, out for six.
  recovery: [[0, 1, 8], [8, -1, 12, .85]],
  move: [[0, 0, 2, 1, -4], [2, 1, 1.5, .9, -2], [4, 2, 3, .9, -5]],
  wake: [[0, -2, 6, .9], [6, 0, 8]],
};
const leaders: Record<string, string> = { lullaby: 'babyHumpback' };
/** Her calf answers, though it is not a player of its own. */
const calves: Record<string, string> = { ocean: 'babyHumpback' };

export function castOf(stage: Stage) {
  const lead = stage.cast.find(c => c.species === leaders[stage.id]) ?? stage.cast.find(c => c.role === 'hero') ?? stage.cast[0];
  return { lead: lead.part, line: lines[stage.id] ?? CARDS[lead.species].phrase, calf: calves[stage.id] ? CARDS[calves[stage.id]] : undefined };
}
/** Which animal plays a part, and whether it sings by itself. */
export function playerOf(stage: Stage, part: string) {
  const m = stage.cast.find(c => c.part === part)!;
  let card = CARDS[m.species];
  // Nothing in the sleep song goes above middle C. High singers come down an octave there.
  if (stage.id === 'sleep' && card.high > 60) card = { ...card, low: card.low - (card.high > 65 ? 12 : 0), high: 60 };
  return { species: m.species, card, alone: m.role !== 'scenery' && m.role !== 'garden' };
}
