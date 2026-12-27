// The Journey of Life. While it plays, time goes by in one place of the reef: first a warm spring in the dark, then a garden nobody hunts in, then
// eyes and shells, fishes, sea dragons, whales, and at last your own sea in the morning. Nothing is swapped: the light turns slowly, what does not
// live yet shrinks back into the floor, what begins to live grows out of it, and who swims by is told to the animals.
import { JOURNEY, REALM_NAMES } from '../../core/garden';
import type { V3 } from '../math';
import { clamp, ease, mix, type Palette } from '../ride/sky';

/** `water`: its light. `grows`: how large each thing on the floor is, 1 as today; what is not named does not live yet. `bare`: how much of the floor is only rock and mud.
 *  `spring`: the warm vent and the first cells around it. `haze`: how thick the water is. */
export interface Age { id: string; name: string; when: string; water: Palette; grows: Record<string, number>; bare: number; spring: number; haze: number; /** How many small fish there are, 1 as today. */ fish: number; guests: readonly string[] }
const P = (top: V3, hor: V3, sunc: V3, lit: V3, shade: V3): Palette => ({ top, hor, sunc, lit, shade });
const LOOK: Record<string, Pick<Age, 'water' | 'grows' | 'bare' | 'spring' | 'haze' | 'fish'>> = {
  // Warm water seeps out of the floor of a dark sea. Only rock.
  dawn: { water: P([.034, .070, .086], [.016, .046, .058], [.30, .27, .22], [.27, .32, .31], [.010, .024, .031]), grows: { boulder: .8, rubble: 1.1, pinnacle: .72, mound: .5 }, bare: 1, spring: 1, haze: .55, fish: 0 },
  // Soft quilted fronds on the mud, in pale quiet water.
  ediacara: { water: P([.25, .40, .39], [.058, .150, .165], [.62, .60, .48], [.62, .69, .62], [.036, .086, .100]), grows: { boulder: .5, rubble: .7, fan: .85, leather: 1.1, anemone: .5, mound: .55 }, bare: .92, spring: .12, haze: .45, fish: 0 },
  // The first reefs: sponges like cups, cushions of stone, arms that wave.
  cambrian: { water: P([.26, .54, .54], [.046, .215, .270], [.92, .76, .52], [.80, .85, .76], [.036, .120, .165]), grows: { boulder: .8, rubble: 1, sponge: 1.5, anemone: 1.2, mound: 1.1, brain: .7, pinnacle: .75, leather: .8 }, bare: .60, spring: 0, haze: .25, fish: 0 },
  devonian: { water: P([.33, .64, .62], [.056, .275, .335], [1, .85, .60], [.88, .92, .81], [.043, .152, .215]), grows: { boulder: 1, rubble: 1, sponge: 1.2, anemone: 1, mound: 1.1, brain: 1.1, pinnacle: 1, leather: 1, fan: 1.1, staghorn: .8, table: .55, arch: 1 }, bare: .28, spring: 0, haze: .12, fish: 0.6 },
  // Warm shallow seas, full of sun.
  mesozoic: { water: P([.42, .74, .70], [.075, .345, .430], [1, .90, .60], [.96, .95, .82], [.054, .190, .265]), grows: { boulder: 1, rubble: 1, sponge: 1.4, anemone: 1, mound: 1, brain: 1.1, pinnacle: 1.05, leather: 1, fan: 1, staghorn: 1, table: .9, arch: 1, garden: .7 }, bare: .10, spring: 0, haze: 0, fish: 1 },
  whales: { water: P([.29, .66, .90], [.042, .285, .555], [1, .95, .84], [.86, .95, 1], [.038, .165, .345]), grows: {}, bare: 0, spring: 0, haze: 0, fish: 1 },
  // A morning: it begins with the first light, and ends as your own sea.
  surface: { water: P([.36, .40, .56], [.170, .255, .385], [1, .68, .42], [.92, .76, .64], [.070, .125, .225]), grows: {}, bare: 0, spring: 0, haze: 0, fish: 1 },
};
/** Everything lives in the last two, as today. */
const TODAY = 1;
const whole = (id: string) => id === 'whales' || id === 'surface';
export const AGES: readonly Age[] = JOURNEY.map((e) => ({ id: e.realm, name: REALM_NAMES[e.realm], when: e.when, guests: e.species, ...LOOK[e.realm] }));
/** Which age a scene of the Journey means (core/garden journeyScene names it `journey-…`), or -1. */
export const ageOf = (mode: string | undefined): number => mode?.startsWith('journey-') ? AGES.findIndex((a) => a.id === mode.slice(8)) : -1;
/** The place in the reef where it happens, and where the forest is out of sight. */
export const STAGE = { x: 104, y: 1.4, z: 6, way: 2.2 } as const;
/** Seconds: one age into the next; into the dark at the very beginning; and home at the end. */
export const TURNS = 14, FALLS = 2.4, HOME = 9;

const blend = (a: Palette, b: Palette, k: number): Palette => k <= 0 ? a : k >= 1 ? b : Object.fromEntries((Object.keys(a) as (keyof Palette)[]).map((n) => [n, a[n].map((v, i) => mix(v, b[n][i], k))])) as unknown as Palette;
export class Ages {
  /** The age you are in, -1 none; how much of the Journey there is in the picture, 0..1; and how dark it is while it takes you to its place. */
  now = -1; much = 0; veil = 0;
  /** What the picture shows: it is always on its way to the age you are in. */
  bare = 0; spring = 0; haze = 0; private fry = 1;
  private water: Palette = LOOK.dawn.water; private from: Palette = LOOK.dawn.water; private turned = 1; private grown = new Map<string, number>();
  /** True once, when it is dark enough to be set down somewhere else. */
  private asks = false; private sun = 0;
  get on(): boolean { return this.now >= 0; }
  get name(): string | undefined { return AGES[this.now]?.name; }
  get guests(): readonly string[] | null { return AGES[this.now]?.guests ?? null; }

  /** `far`: how far the place of the Journey is, in metres. Close by nobody has to be taken anywhere. True: it is another age than before. */
  set(index: number, far = 0): boolean {
    if (index === this.now) return false;
    const first = this.now < 0;
    this.now = index; if (index < 0) return true;
    this.from = this.water; this.turned = 0;
    if (first && this.much < .05) { this.water = this.from = AGES[index].water; this.turned = 1; const a = AGES[index]; this.bare = a.bare; this.spring = a.spring; this.haze = a.haze; this.fry = a.fish; this.sun = 0; if (far > 30) this.asks = true; }
    return true;
  }
  /** How many of today's small fish swim now, 0..1. */
  get fish(): number { return this.much <= 0 ? 1 : mix(1, this.fry, ease(this.much)); }
  /** Those of today stay away until their time has come. */
  get early(): boolean { return this.on && !whole(AGES[this.now].id); }
  /** How large a thing on the floor stands now, of its size today. */
  size(kind: string): number { return this.much <= 0 ? 1 : mix(1, this.grown.get(kind) ?? 1, ease(this.much)); }
  /** `through`: 0..1, how far through its age it is. Gives the word when you may be taken to its place. */
  step(dt: number, morning = 0): boolean {
    const a = AGES[this.now]; let go = false;
    if (this.asks) { this.veil = Math.min(1, this.veil + dt / FALLS); if (this.veil >= 1) { this.asks = false; go = true; } }
    else this.veil = Math.max(0, this.veil - dt / (FALLS * 1.5));
    // Until it is dark the sea stays as it is.
    const near = this.asks ? 0 : a ? 1 : 0; this.much = clamp(this.much + Math.sign(near - this.much) * Math.min(Math.abs(near - this.much), dt / (go || this.veil > .5 && near ? .01 : near ? 5 : HOME)));
    if (!a) return go;
    this.turned = Math.min(1, this.turned + dt / TURNS); this.water = blend(this.from, a.water, ease(this.turned)); this.sun += ((this.now === AGES.length - 1 ? morning : 0) - this.sun) * Math.min(1, dt * .4);
    const k = Math.min(1, dt / TURNS * 3);
    this.bare += (a.bare - this.bare) * k; this.spring += (a.spring - this.spring) * k; this.haze += (a.haze - this.haze) * k; this.fry += (a.fish - this.fry) * k;
    for (const kind of GROWS) { const to = whole(a.id) ? TODAY : a.grows[kind] ?? 0, had = this.grown.get(kind); this.grown.set(kind, had === undefined || this.much < .02 ? to : had + (to - had) * Math.min(1, dt / TURNS * 2.6)); }
    return go;
  }
  /** The water of the age over the water of the place. The last one turns into your own sea as the morning comes. `light`: how much of the day is left. */
  light(own: Palette, light: number): Palette {
    // The morning only rises in the last age, and stays when that one ends: the sea does not fall back into it.
    const own_ = ease(this.sun), k = ease(this.much) * (1 - own_), dim = clamp(light / .5, .05, 1), dark = 1 - ease(this.veil) * .97;
    if (k <= 0 && dark >= 1) return own;
    const out = blend(own, this.water, k), by = mix(1, dim, k) * dark;
    return Object.fromEntries((Object.keys(out) as (keyof Palette)[]).map((n) => [n, out[n].map((v) => v * by)])) as unknown as Palette;
  }
}
/** Everything that can stand on the floor of the reef. */
const GROWS = ['arch', 'pinnacle', 'garden', 'boulder', 'table', 'mound', 'staghorn', 'brain', 'fan', 'leather', 'sponge', 'anemone', 'rubble'] as const;
