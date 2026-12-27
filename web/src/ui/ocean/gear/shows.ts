// The sea shows every move of the hand by itself: a light goes where your finger would go, and the sea answers as it always does.
// The same calls as the real hand (ui/ride/ocean-hand.ts), but nothing is set: afterwards everything is as it was.
import type { World } from '../../../world';
import type { OceanView } from '../../../world/ocean/view';
import type { Touched } from '../../../world/ride';
import type { OceanMove } from '../../ride/ocean-hand';

export type Tip = [x: number, y: number];
export interface Sea { ride: OceanView; world: World; tide: number }
export interface Show {
  /** Seconds. */ long: number;
  /** The fingers at `k`, 0..1 of the show, -1..1 on the glass, up is plus. None: they are lifted. */
  tips(k: number, at: Tip): Tip[];
  /** Where it begins: an animal, your own animal, the sun, or open water. */ on: 'animal' | 'mine' | 'sun' | 'water';
  start?(sea: Sea, who: Touched, at: Tip): void; run?(sea: Sea, k: number, who: Touched, at: Tip): void; end?(sea: Sea, who: Touched): void;
}
const ease = (k: number) => { k = Math.min(1, Math.max(0, k)); return k * k * (3 - 2 * k); }, mix = (a: number, b: number, k: number) => a + (b - a) * k;
/** Up, and slowly back. */
const hill = (k: number) => ease(k / .45) * (1 - ease((k - .6) / .4));
const down = (from: number, to: number, move: (k: number, at: Tip) => Tip) => (k: number, at: Tip): Tip[] => k < from || k > to ? [] : [move((k - from) / (to - from), at)];
const still = (from: number, to: number) => down(from, to, (_, at) => at);
/** Now, once. */
const once = (when: number, act: (sea: Sea, who: Touched, at: Tip) => void) => { let done = false; return { start() { done = false; }, run(sea: Sea, k: number, who: Touched, at: Tip) { if (!done && k >= when) { done = true; act(sea, who, at); } } }; };

export const SHOWS: Record<OceanMove, Show> = {
  'ocean-swim': { long: 5, on: 'water', tips: down(.04, .86, (k, [x, y]) => [x + .55 * Math.sin(k * 6.3), y + .22 * Math.sin(k * 3.15)]),
    run: ({ ride }, k) => { if (k > .04 && k < .86) { const t = (k - .04) / .82; ride.lead({ x: Math.sin(t * 6.3), y: .6 * Math.sin(t * 3.15) }); } else ride.lead(null); }, end: ({ ride }) => ride.lead(null) },
  'ocean-pull': { long: 5, on: 'animal', tips: down(.06, .8, (k, [x, y]) => [mix(x, 0, ease(k)), mix(y, -.45, ease(k))]),
    run: ({ ride }, k, who) => ride.lure(who.band, k < .8 ? ease((k - .06) / .74) : 0), end: ({ ride }, who) => ride.lure(who.band, 0) },
  'ocean-flow': { long: 6, on: 'mine', tips: down(.05, .92, (k, [x, y]) => [x, y + mix(-.12, .34, hill(k))]),
    run: ({ ride, tide }, k) => ride.height(mix(tide, 1, hill(k))), end: ({ ride, tide }) => ride.height(tide) },
  'ocean-far': { long: 6, on: 'water', tips: (k) => { const near = k < .3 ? ease(k / .3) : 1 - ease((k - .62) / .28), d = mix(.62, .16, near); return k < .02 || k > .3 && k < .62 || k > .92 ? [] : [[-d, -d * .3], [d, d * .3]]; },
    run: ({ world }, k) => { world.reach?.(k < .5 ? ease(k / .3) : 1 - ease((k - .62) / .28)); }, end: ({ world }) => { world.reach?.(0); } },
  'ocean-sun': { long: 6, on: 'sun', tips: down(.05, .92, (k, [x, y]) => [x, y - .42 * hill(k)]),
    run: ({ ride }, k, _, [x, y]) => { const by = hill((k - .05) / .87); ride.hold?.({ x, y: y - .42 * by, light: mix(ride.clock, ride.clock * .3, by) }); }, end: ({ ride }) => ride.hold?.(null) },
  'ocean-tap': { long: 3, on: 'water', tips: still(.15, .32), ...once(.15, ({ ride }, who, at) => ride.touched(who, ...at)) },
  'ocean-touch': { long: 5, on: 'animal', tips: still(.08, .2), ...once(.12, ({ ride }, who, at) => { ride.touched(who, ...at); ride.join(who); }) },
  'ocean-alone': { long: 4.5, on: 'animal', tips: still(.08, .85), ...once(.12, ({ ride }, who, at) => ride.touched(who, at[0], at[1], 1.2)) },
  'ocean-gather': { long: 6, on: 'water', tips: still(.05, .6), ...once(.14, ({ ride }) => ride.gather()) },
  'ocean-leap': { long: 4.5, on: 'mine', tips: down(.12, .22, (k, [x, y]) => [x, y + .5 * k]), ...once(.2, ({ ride }) => ride.breach()) },
  'ocean-scatter': { long: 5, on: 'water', tips: down(.1, .2, (k, [x]) => [x, mix(.45, -.4, k)]), ...once(.18, ({ ride }) => ride.scatter()) },
  'ocean-calm': { long: 5, on: 'water', tips: (k) => k > .08 && k < .8 ? [[-.22, -.1], [.22, -.04]] : [], ...once(.18, ({ ride }) => ride.settle()) },
  // Only the picture: how loud things are stays as it was.
  'ocean-thing': (() => { let id: string | undefined, was = 1; return { long: 6, on: 'water', tips: down(.06, .9, (k, [x, y]) => [x, y + .3 - .55 * hill(k)]),
    // Nothing hangs in the sea yet: then the water answers the finger.
    start({ ride }, who, at) { const all = Array.isArray(ride.things) ? ride.things as OceanView['things'] : undefined, t = all?.find((t) => t.on) ?? all?.[0]; id = t?.id; was = t?.level ?? 1; if (!id) ride.touched(who, ...at); },
    run({ ride }, k) { if (id) ride.pullThing?.(id, mix(was, 2, hill((k - .06) / .84))); }, end({ ride }) { if (id) ride.pullThing?.(id, was); } } satisfies Show; })(),
  'ocean-pair': { long: 6, on: 'animal', tips: down(.06, .5, (k, [x, y]) => [mix(x, -x * .5, ease(k)), y]),
    run: ({ ride }, k, who, [x, y]) => { if (who.who !== undefined) ride.tow?.(who.who, k > .06 && k < .5 ? mix(x, -x * .5, ease((k - .06) / .44)) : null, y); }, end: ({ ride }, { who }) => { if (who !== undefined) ride.tow?.(who, null); } },
  'ocean-teach': { long: 6, on: 'animal', tips: (k, at) => [.06, .12, .21].some((t) => k > t && k < t + .035) ? [at] : [], ...once(.3, ({ ride }, who, at) => { ride.touched(who, ...at); if (who.who !== undefined) ride.teach?.(who.who, [0, .36, .9]); }) },
  'ocean-free': { long: 5, on: 'animal', tips: down(.06, .22, (k, [x, y]) => [mix(x, x < 0 ? -1.05 : 1.05, ease(k)), y]),
    run: ({ ride }, k, who, [x, y]) => { if (who.who !== undefined) ride.tow?.(who.who, k > .06 && k < .6 ? mix(x, x < 0 ? -1.05 : 1.05, ease((k - .06) / .16)) : null, y); }, end: ({ ride }, { who }) => { if (who !== undefined) ride.tow?.(who, null); } },
};

/** Something to touch for a show: the animal nearest to the middle, and where it is. Nobody near: the water. */
export function find(ride: OceanView, on: Show['on']): [Touched, Tip] {
  if (on === 'mine') return [{ on: 'whale', band: 0 }, [ride.lantern.x, ride.lantern.y - .12]];
  if (on === 'sun') return [{ on: 'sky', band: 3 } as Touched, [ride.sunAt.x, ride.sunAt.y]];
  if (on === 'animal') {
    let best: [Touched, Tip] | undefined, least = 9;
    for (let y = .7; y > -.7; y -= .07) for (let x = -.84; x < .85; x += .07) { const t = ride.pick(x, y); if (t.on !== 'calf' || t.who === undefined || t.band < 0) continue; const at = ride.where(t.who) ?? [x, y], d = Math.hypot(...at); if (d < least) { least = d; best = [t, at]; } }
    if (best) return best;
  }
  const at: Tip = [.12, .02]; return [ride.pick(...at), at];
}
