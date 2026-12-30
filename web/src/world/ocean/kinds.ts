import { BIRDS } from '../parts/forms-birds';
// Who lives in the one ocean: how large everybody is beside you, how fast, how it swims, and what it does when you touch it.
// Who has a part in which song, who only passes by there, and whom you can ride.
import type { V3 } from '../math';
import type { Voice } from '../ride/realm';
import type { Home } from './layers';
import type { Gait, V4 } from './gaits';

/** What a kind does when you touch it: it snaps away and comes back to look · one great loop · up and over you · it comes to your side and tips its shell ·
 *  once around you, turning about itself · under you and back · lies on its back · the great one passes over you · it rises on end and falls back ·
 *  it stands upright and looks · a cloud of ink and one strong jet · its light runs down through it · it curls up and opens again ·
 *  all of them turn as one · it opens its wings and glides · it turns its broad side to you, slowly · it looks for you with its small lamp. */
export type Answer = 'dart' | 'loop' | 'swoop' | 'bow' | 'spin' | 'chase' | 'back' | 'pass' | 'breach' | 'spyhop' | 'ink' | 'pulse' | 'curl' | 'school' | 'glide' | 'tilt' | 'lure' | 'hover' | 'soar';
/** How it gets on: strokes and glides · it rises and falls like a wave, close below the surface · pushes with pauses between · hangs in the water and is carried · stays on the ground. */
export type Way = 'swim' | 'porpoise' | 'jet' | 'drift' | 'stand';
export interface Species {
  id: string; name: string; size: number;
  /** Which sculpted body it wears, or which one of glass. */
  body: string; glass?: true;
  gait: Gait; way: Way;
  /** Tail bend, fin beat, tail strokes and fin strokes, radians a second at its own pace. 1: the tail beats sideways. */
  swim: V4; side: number; wave: V4;
  /** Its own pace and its fastest, metres a second; how quickly it can turn, radians a second. */
  pace: number; dash: number; agile: number;
  /** How it bends in a turn: where the stiff middle lies, head, tail. */
  flex: V3;
  /** So many of them at the usual level. */
  many: number;
  /** 0..1: how much of the time it only glides. */
  glide: number;
  answer: Answer;
  /** It has a sail on its back, and folds it when it is fast. */
  sail?: true;
  /** 0..1: how strongly its own lamps burn in the dark. */
  lamps?: number;
  /** Its fins or arms, where the body does not say it itself: two times x, y, z and length. */
  hub?: number[];
}
type Rest = Partial<Pick<Species, 'body' | 'glass' | 'way' | 'side' | 'lamps' | 'hub' | 'sail'>>;
const sp = (id: string, name: string, size: number, gait: Gait, swim: V4, wave: V4, [pace, dash, agile]: V3, flex: V3, many: number, glide: number, answer: Answer, more: Rest = {}): Species => ({ id, name, size, body: id, way: 'swim', side: 0, gait, swim, wave, pace, dash, agile, flex, many, glide, answer, ...more });

// ---- one wave runs down each body: how long it is, where it begins, how suddenly it grows, how much the head goes against it
const WHALE: V4 = [1.9, .22, 1.65, .11], DOLPHIN: V4 = [2.4, .18, 1.7, .19], SHARK: V4 = [4.4, .22, 1.5, .10], TUNA: V4 = [3.2, .55, 1.6, .05], REEF: V4 = [3.4, .36, 1.5, .08], STIFF: V4 = [1.5, .5, 1.5, .03];
/** Seals and otters are all spine: they bend from the shoulders on. */
export const SEAL: V4 = [3.1, .10, 1.2, .20];
const wild = (id: string) => `wild-${id}`;
const bird = (id: string, size: number, frequency: number, glide: number, many: number, answer: Answer): Species =>
  sp(id, id, size, 'flight', [0,.78,1,frequency], STIFF, [1.9,5.3,2.4/(.9+size*.38)], [.2,.08,.12],
    many, glide, answer, { body: id === 'gull' ? 'gull' : 'bird-' + id, hub: [0,.035,.036,BIRDS[id]?.span ?? .62, 9,9,9,1] });
export const KIND: Record<string, Species> = Object.fromEntries([
  bird('albatross',1.64,2.3,.92,1,'glide'),
  bird('swan',1.16,4.5,.48,1,'soar'), bird('goose',.92,6.2,.38,5,'school'),
  bird('crane',1.22,4.7,.54,1,'bow'), bird('tern',.74,10.6,.31,3,'hover'),
  bird('starling',.21,15.6,.19,9,'school'), bird('swallow',.27,13.2,.19,4,'dart'),
  bird('kite',.69,5.3,.73,1,'swoop'), bird('pelican',1.14,4.4,.78,2,'glide'),
  bird('eagle',1.1,3.9,.85,1,'swoop'), bird('owl',.77,5.8,.64,1,'bow'),
  bird('gull',.99,6.2,.57,2,'glide'), bird('songbird',.32,14.8,.22,4,'dart'),
  // ---- the great ones: slow, heavy, every stroke is a long breath
  sp('blueWhale', 'blue whale', 5.4, 'cruise', [.105, .16, .62, 0], WHALE, [1.5, 3.2, .34], [.05, .16, .24], 1, .45, 'pass'),
  sp('humpback', 'humpback whale', 3.9, 'cruise', [.125, .60, .78, 0], WHALE, [1.4, 4.4, .46], [.05, .18, .28], 1, .40, 'breach'),
  sp('babyHumpback', 'humpback calf', 1.75, 'cruise', [.14, .62, 1.35, 0], WHALE, [1.5, 4.6, 1.0], [.05, .24, .32], 1, .30, 'breach'),
  sp('spermWhale', 'sperm whale', 4.4, 'cruise', [.12, .16, .72, 0], WHALE, [1.4, 3.8, .40], [.02, .12, .26], 1, .40, 'spyhop'),
  sp('whaleShark', 'whale shark', 2.9, 'cruise', [.105, .16, 1.0, 0], SHARK, [1.3, 3.4, .55], [.02, .22, .34], 1, .15, 'pass', { side: 1 }),
  sp('dunkleosteus', 'dunkleosteus', 3.0, 'cruise', [.12, .30, 1.15, 0], [3.8, .38, 1.4, .06], [1.3, 4.4, .7], [.06, .10, .40], 1, .25, 'pass', { side: 1, body: wild('dunkleosteus') }),
  // ---- small whales and dolphins
  sp('orca', 'orca', 2.6, 'cruise', [.13, .32, 1.55, 0], DOLPHIN, [2.0, 6.0, 1.1], [.04, .24, .34], 2, .35, 'spyhop', { way: 'porpoise' }),
  sp('beluga', 'beluga', 2.4, 'cruise', [.12, .30, 1.6, 0], DOLPHIN, [1.4, 4.0, 1.3], [.10, .46, .34], 2, .45, 'spyhop'),
  sp('narwhal', 'narwhal', 2.0, 'cruise', [.12, .26, 1.5, 0], DOLPHIN, [1.5, 4.2, 1.0], [.02, .20, .34], 2, .40, 'breach'),
  sp('dolphin', 'dolphin', 1.45, 'cruise', [.135, .30, 2.7, 0], DOLPHIN, [2.4, 7.2, 1.9], [.05, .34, .42], 2, .35, 'breach', { way: 'porpoise' }),
  // ---- seals, otters, somebody without gills
  sp('seal', 'seal', 1.9, 'cruise', [.150, .20, 2.4, 0], SEAL, [1.9, 5.6, 2.0], [0, .62, .5], 1, .40, 'spin', { side: 1 }),
  sp('seaLion', 'sea lion', 2.0, 'lion', [.075, .95, 1.5, 2.0], SEAL, [2.0, 6.0, 2.0], [0, .62, .5], 1, .45, 'chase'),
  sp('divingOtter', 'otter', 1.1, 'cruise', [.125, .12, 3.1, 0], SEAL, [1.5, 4.4, 1.9], [0, .55, .45], 1, .30, 'back'),
  sp('seaOtter', 'sea otter', 1.05, 'cruise', [.105, .12, 2.8, 0], SEAL, [1.4, 4.0, 1.8], [0, .50, .45], 1, .30, 'back', { body: 'divingOtter' }),
  sp('freediver', 'freediver', 1.35, 'cruise', [.150, 0, 2.2, 0], [2.7, .40, 1.2, .14], [1.3, 2.6, 1.3], [.12, .30, .30], 1, .45, 'spin', { body: wild('freediver') }),
  // ---- wings
  sp('manta', 'manta', 1.85, 'wing', [0, 1.0, 1.2, 1.35], STIFF, [1.6, 4.2, .9], [.12, .30, .14], 1, .45, 'loop'),
  sp('eagleRay', 'eagle ray', 1.45, 'wing', [0, 1.0, 1.7, 1.9], STIFF, [1.8, 4.8, 1.1], [.10, .30, .22], 1, .35, 'swoop'),
  sp('batRay', 'bat ray', 1.5, 'wing', [0, .95, 1.8, 2.0], STIFF, [1.6, 4.6, 1.1], [.10, .30, .22], 1, .35, 'swoop'),
  sp('turtle', 'turtle', 1.42, 'fly', [0, .86, 1.5, 1.55], STIFF, [1.2, 3.4, .8], [.24, 1.1, 0], 1, .45, 'bow'),
  sp('plesiosaur', 'plesiosaur', 2.9, 'four', [.012, .72, 1.1, 1.15], STIFF, [1.4, 4.2, .7], [.10, .85, .20], 1, .35, 'bow', { body: wild('plesiosaur') }),
  // ---- hunters of the open water
  sp('hammerhead', 'hammerhead shark', 2.0, 'cruise', [.120, .12, 1.75, 0], SHARK, [1.6, 5.2, 1.2], [.06, .36, .46], 2, .15, 'pass', { side: 1, body: wild('hammerhead') }),
  sp('sailfish', 'sailfish', 1.9, 'cruise', [.080, .16, 4.2, 0], TUNA, [2.8, 9.0, 1.3], [.05, .08, .28], 1, .30, 'swoop', { side: 1, sail: true }),
  sp('ichthyosaur', 'ichthyosaur', 2.1, 'cruise', [.115, .26, 2.9, 0], TUNA, [2.3, 7.0, 1.2], [.04, .14, .36], 2, .30, 'breach', { side: 1, body: wild('ichthyosaur') }),
  sp('mola', 'ocean sunfish', 1.7, 'mola', [.012, .62, .8, 1.15], STIFF, [.7, 1.8, .55], [0, .10, .16], 1, .15, 'tilt', { side: 1, body: wild('mola') }),
  // ---- fish of the reef and the forest: they row with their fins, and the tail only when it matters
  sp('parrotfish', 'parrotfish', 1.05, 'row', [.10, 1.0, 5.2, 4.2], REEF, [1.2, 5.0, 2.6], [.04, .45, .65], 3, .40, 'dart', { side: 1 }),
  sp('tang', 'blue tang', .82, 'row', [.10, .95, 6.0, 5.0], REEF, [1.2, 5.0, 3.0], [.04, .45, .65], 6, .35, 'school', { side: 1 }),
  sp('butterflyfish', 'butterflyfish', .88, 'row', [.09, .85, 6.0, 5.4], REEF, [1.0, 4.6, 3.2], [.04, .45, .65], 4, .40, 'dart', { side: 1 }),
  sp('garibaldi', 'garibaldi', .90, 'row', [.11, .95, 5.4, 4.6], REEF, [1.1, 4.8, 2.8], [.04, .45, .65], 4, .40, 'dart', { side: 1 }),
  sp('rockfish', 'rockfish', .96, 'row', [.11, .80, 4.4, 3.6], REEF, [1.0, 4.2, 2.4], [.04, .45, .65], 3, .45, 'dart', { side: 1 }),
  sp('wrasse', 'wrasse', .74, 'row', [.10, 1.0, 5.4, 5.8], [4.4, .30, 1.4, .10], [1.3, 5.2, 3.0], [.04, .55, .75], 4, .40, 'dart', { side: 1 }),
  sp('clownfish', 'clownfish', .60, 'row', [.13, 1.0, 6.2, 6.0], [3.2, .20, 1.2, .20], [.8, 3.6, 3.4], [.04, .55, .75], 4, .15, 'curl', { side: 1 }),
  sp('sardine', 'sardine', .40, 'row', [.10, .22, 8.0, 5.0], REEF, [1.8, 5.8, 3.4], [.04, .35, .60], 10, .25, 'school', { side: 1 }),
  sp('silverside', 'silverside', .34, 'row', [.11, .22, 8.6, 5.0], REEF, [1.7, 5.6, 3.6], [.04, .35, .60], 10, .25, 'school', { side: 1 }),
  sp('lantern', 'lanternfish', .66, 'row', [.11, .30, 6.6, 4.6], REEF, [1.1, 4.8, 3.0], [.04, .40, .60], 8, .35, 'school', { side: 1, lamps: 1 }),
  sp('angler', 'anglerfish', .95, 'row', [.10, .55, 2.6, 2.4], [2.4, .45, 1.3, .06], [.6, 3.0, 1.3], [.02, .24, .55], 1, .35, 'lure', { side: 1, lamps: 1 }),
  sp('flyingFish', 'flying fish', .95, 'sail', [.10, .5, 7.0, 3.0], TUNA, [2.8, 8.5, 2.0], [.04, .14, .40], 3, .30, 'glide', { side: 1 }),
  sp('coelacanth', 'coelacanth', 1.6, 'cross', [.035, .95, 1.5, 1.5], [2.8, .55, 1.4, .04], [.8, 3.4, .9], [.05, .20, .40], 2, .20, 'curl', { side: 1, body: wild('coelacanth') }),
  sp('tiktaalik', 'tiktaalik', 1.6, 'cross', [.085, .85, 1.9, 1.7], [5.2, .20, 1.3, .16], [.9, 3.4, 1.1], [.12, .60, .70], 1, .25, 'curl', { side: 1, body: wild('tiktaalik') }),
  // ---- arms, hems and bells
  sp('octopus', 'octopus', 1.55, 'arms', [.012, .75, 1.6, 2.2], STIFF, [.9, 4.6, 1.3], [.05, .10, .40], 1, .30, 'ink', { way: 'jet', body: wild('octopus') }),
  sp('fireflySquid', 'firefly squid', .62, 'squid', [.010, .80, 2.4, 5.5], STIFF, [1.2, 5.6, 2.2], [.05, .10, .40], 6, .25, 'ink', { way: 'jet', lamps: 1, body: wild('fireflySquid') }),
  sp('ammonite', 'ammonite', .95, 'arms', [.020, .55, 1.5, 2.4], STIFF, [.6, 3.0, .9], [.05, .05, .25], 3, .25, 'curl', { way: 'jet', body: wild('ammonite') }),
  sp('anomalocaris', 'anomalocaris', 1.25, 'ribbon', [.020, .95, 2.2, 4.4], [5.0, .1, 1.2, .1], [1.0, 3.8, 1.2], [.05, .22, .45], 2, .15, 'swoop', { body: wild('anomalocaris'), hub: [.1, 0, .060, .2, 9, 9, 9, 1] }),
  sp('jelly', 'moon jelly', 1.22, 'root', [0, 0, 1.5, 0], STIFF, [.30, .9, .5], [0, 0, 0], 3, .3, 'pulse', { way: 'drift', glass: true }),
  sp('combJelly', 'comb jelly', .80, 'root', [0, 0, 1.0, 0], STIFF, [.35, 1.1, .6], [0, 0, 0], 3, .3, 'pulse', { way: 'drift', glass: true, lamps: 1 }),
  sp('siphonophore', 'siphonophore', 3.6, 'root', [0, 0, .8, 0], STIFF, [.45, 1.2, .3], [0, .3, .5], 1, .3, 'pulse', { way: 'drift', glass: true, lamps: 1 }),
  sp('cell', 'first cell', .55, 'root', [0, 0, 1.1, 0], STIFF, [.22, .8, .6], [0, 0, 0], 7, .3, 'pulse', { way: 'drift', glass: true }),
  sp('anemone', 'sea anemone', 2.2, 'root', [.10, 0, .9, 1.3], STIFF, [0, 0, 0], [0, 0, 0], 3, .3, 'curl', { way: 'stand' }),
].map((s) => [s.id, s]));

/** One part of the music, deep to bright: who carries it, and what it plays. */
export interface Family { kind: string; voice: Voice }
const cast = (deep: string, soft: string, clear: string, bright: string): readonly Family[] => [{ kind: deep, voice: 'strings' }, { kind: soft, voice: 'clarinet' }, { kind: clear, voice: 'piano' }, { kind: bright, voice: 'flute' }];
export const CAST: Record<string, readonly Family[]> = {
  focus: cast('whaleShark', 'eagleRay', 'turtle', 'parrotfish'), deeperfocus: cast('manta', 'eagleRay', 'turtle', 'tang'), uplift: cast('manta', 'eagleRay', 'butterflyfish', 'parrotfish'), recovery: cast('manta', 'turtle', 'butterflyfish', 'tang'),
  study: cast('batRay', 'turtle', 'seal', 'garibaldi'), relax: cast('seaLion', 'turtle', 'seal', 'rockfish'), rain: cast('batRay', 'turtle', 'seal', 'rockfish'), nature: cast('seaLion', 'batRay', 'seal', 'garibaldi'),
  // Over the clouds everybody can fly.
  ocean: cast('swan', 'goose', 'crane', 'tern'), skipping: cast('swan', 'goose', 'crane', 'tern'), wake: cast('swan', 'goose', 'crane', 'tern'), move: cast('swan', 'goose', 'crane', 'tern'),
  // In the dark they are made of glass and carry lamps.
  sleep: cast('spermWhale', 'jelly', 'combJelly', 'lantern'), lullaby: cast('beluga', 'seal', 'jelly', 'combJelly'), hibernation: cast('siphonophore', 'octopus', 'jelly', 'lantern'), odyssey: cast('beluga', 'jelly', 'combJelly', 'lantern'),
  ice: cast('orca', 'batRay', 'beluga', 'seal'), fire: cast('manta', 'octopus', 'combJelly', 'seal'),
};
/** Who only passes by, one after the other. */
export const GUESTS: Record<string, readonly string[]> = {
  focus: ['humpback', 'mola', 'hammerhead', 'sardine', 'dolphin', 'clownfish'], deeperfocus: ['hammerhead', 'whaleShark', 'octopus', 'wrasse', 'dolphin', 'mola'], uplift: ['dolphin', 'sailfish', 'turtle', 'sardine', 'flyingFish', 'freediver'], recovery: ['mola', 'dolphin', 'eagleRay', 'wrasse', 'humpback', 'anemone'],
  study: ['divingOtter', 'seaLion', 'mola', 'silverside', 'humpback', 'octopus', 'seaOtter'], relax: ['seaOtter', 'batRay', 'silverside', 'orca', 'garibaldi', 'jelly'], rain: ['humpback', 'seaOtter', 'sardine', 'octopus', 'seaLion', 'mola'], nature: ['turtle', 'dolphin', 'silverside', 'freediver', 'seaOtter', 'wrasse'],
  ocean: ['gull', 'pelican', 'kite'], skipping: ['starling', 'swallow', 'gull'], wake: ['songbird', 'eagle', 'owl'], move: ['kite', 'eagle', 'starling'],
  sleep: ['siphonophore', 'octopus', 'angler', 'manta'], lullaby: ['babyHumpback', 'narwhal', 'fireflySquid', 'turtle'], hibernation: ['spermWhale', 'angler', 'fireflySquid', 'combJelly'], odyssey: ['whaleShark', 'siphonophore', 'octopus', 'blueWhale'],
  ice: ['humpback', 'blueWhale', 'seaLion', 'combJelly'], fire: ['spermWhale', 'siphonophore', 'lantern', 'jelly'],
};
/** Those of deep time. They come only when an age calls them (weather.ts, ages.ts): nobody meets them by chance. */
export const ANCIENT = ['cell', 'anomalocaris', 'dunkleosteus', 'coelacanth', 'tiktaalik', 'ammonite', 'ichthyosaur', 'plesiosaur'] as const;

/** An animal you can ride: how large it is under you, where you sit from tail to head, and where the hand of its rider finds it at home. */
export interface Ride { id: string; name: string; home: Home; size: number; seat: number; /** How high the back is there, where the body cannot say it. */ back?: number }
const ride = (id: string, home: Home, size: number, seat: number, more: Partial<Ride> = {}): Ride => ({ id, name: KIND[id].name, home, size, seat, ...more });
export const RIDES: readonly Ride[] = [
  ride('manta', 'reef', 3, .08), ride('eagleRay', 'reef', 3.2, .10), ride('whaleShark', 'reef', 4, .15), ride('turtle', 'reef', 3, .04), ride('hammerhead', 'reef', 3.5, .10),
  ride('seal', 'kelp', 3.1, .06), ride('divingOtter', 'kelp', 3.1, .06), ride('seaLion', 'kelp', 3.1, .04), ride('batRay', 'kelp', 3.1, .10),
  ride('albatross', 'sky', 1.72, -.027, { back: .101 }), ride('humpback', 'reef', 3.7, .16), ride('dolphin', 'reef', 3.1, .12), ride('flyingFish', 'reef', 3.2, .10), ride('babyHumpback', 'deep', 3.2, .14), ride('sailfish', 'reef', 3.9, .235, { back: .068 }),
  ride('spermWhale', 'deep', 4, .14), ride('blueWhale', 'deep', 5, .10), ride('siphonophore', 'deep', 4.6, .10, { back: .05 }),
  ride('narwhal', 'ice', 3.4, .06), ride('beluga', 'ice', 3.2, .06), ride('orca', 'ice', 3.6, .10),
  ride('octopus', 'fire', 3.0, .20), ride('ichthyosaur', 'fire', 3.4, .12), ride('plesiosaur', 'fire', 4.2, -.06),
];
export const rideOf = (id: string | null | undefined): Ride | undefined => RIDES.find((r) => r.id === id);
/** Your animal in the place of a song, until you choose one. */
export const HOME_RIDE: Record<string, string> = {
  focus: 'manta', uplift: 'turtle', recovery: 'eagleRay', deeperfocus: 'whaleShark', study: 'seal', relax: 'divingOtter', rain: 'seal', nature: 'seaLion', ocean: 'albatross', skipping: 'albatross', wake: 'albatross', move: 'albatross', sleep: 'spermWhale', lullaby: 'babyHumpback', hibernation: 'siphonophore', odyssey: 'blueWhale', ice: 'orca', fire: 'octopus',
};
