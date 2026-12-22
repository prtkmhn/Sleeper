import type { Stage } from '../../core/stage';
import { hex, type Sea } from '../frame';
import type { V3 } from '../math';
import type { FxLook } from '../parts/fx';

export function engineFor(id?: string, force?: string | null): 0 | 1 {
  return force === 'off' ? 0 : force === 'on' || (id && id in seas) ? 1 : 0;
}

// Linear light. Every sound has its own hour and its own water; Focus is the clear-noon reference.
const seas: Record<string, Sea> = {
  sleep:       { deep: [.0008,.0032,.015], mid: [.0025,.013,.056], top: [.010,.046,.11], glow: [.10,.26,.47], sun: [.42,.72,1.15], murk: [.020,.015,.012], way: -.29 },
  lullaby:     { deep: [.003,.0035,.022], mid: [.013,.017,.082], top: [.052,.050,.16],  glow: [.36,.35,.62], sun: [.92,.86,1.35], murk: [.017,.017,.012], way: -.14 },
  hibernation: { deep: [.0005,.0022,.007], mid: [.0014,.008,.023], top: [.004,.022,.044], glow: [.035,.115,.18], sun: [.24,.50,.68], murk: [.019,.014,.013], way: .06 },
  odyssey:     { deep: [.0025,.002,.018], mid: [.009,.010,.066], top: [.030,.026,.13],  glow: [.26,.19,.55], sun: [.66,.60,1.28], murk: [.018,.017,.012], way: .36 },
  focus:       { deep: [.002,.039,.071], mid: [.001,.158,.28], top: [.002,.254,.17], glow: [.43,.78,.73], sun: [1.85,1.76,1.55], murk: [.034,.022,.018], way: .38 },
  deeperfocus: { deep: [.002,.012,.058], mid: [.003,.062,.24], top: [.004,.13,.27],  glow: [.17,.46,.86], sun: [1.02,1.38,1.85], murk: [.041,.024,.014], way: -.34 },
  uplift:      { deep: [.006,.07,.10],   mid: [.012,.25,.32],  top: [.10,.33,.16],   glow: [.86,.98,.66], sun: [2.45,2.12,1.52], murk: [.026,.018,.018], way: .24 },
  recovery:    { deep: [.016,.058,.105], mid: [.075,.225,.33],  top: [.36,.27,.19],   glow: [.98,.80,.66], sun: [2.40,1.80,1.36], murk: [.021,.019,.017], way: .12 },
  study:       { deep: [.004,.040,.040], mid: [.014,.150,.135], top: [.15,.20,.065], glow: [.82,.80,.44], sun: [2.05,1.86,1.40], murk: [.026,.018,.026], way: .44 },
  relax:       { deep: [.016,.014,.070], mid: [.072,.064,.23], top: [.34,.12,.20],   glow: [1.02,.50,.58], sun: [2.05,1.28,1.30], murk: [.022,.027,.018], way: .10 },
  rain:        { deep: [.006,.028,.036], mid: [.028,.105,.118], top: [.055,.13,.13], glow: [.26,.40,.40], sun: [.86,1.02,1.03],  murk: [.035,.025,.024], way: -.20 },
  nature:      { deep: [.003,.046,.040], mid: [.014,.205,.150], top: [.10,.30,.09],  glow: [.62,.92,.46], sun: [2.15,2.05,1.36], murk: [.028,.017,.024], way: .27 },
  move:        { deep: [.002,.036,.10],  mid: [.002,.15,.36],  top: [.004,.24,.26],  glow: [.42,.80,.88], sun: [1.98,1.90,1.66], murk: [.033,.020,.014], way: -.30 },
  wake:        { deep: [.018,.050,.085], mid: [.09,.17,.23],   top: [.42,.24,.10],   glow: [1.25,.78,.42], sun: [2.60,1.72,1.08], murk: [.020,.020,.022], way: -.16 },
  ocean:       { deep: [.002,.018,.045], mid: [.004,.066,.135], top: [.012,.11,.15], glow: [.22,.42,.50], sun: [1.05,1.25,1.35], murk: [.036,.024,.018], way: .16 },
  skipping:    { deep: [.006,.066,.080], mid: [.016,.27,.29],  top: [.06,.32,.21],   glow: [.68,.98,.80], sun: [2.30,2.12,1.66], murk: [.027,.016,.016], way: .33 },
};
export const seaOf = (id?: string): Sea => seas[id ?? ''] ?? seas.focus;
/** The same water under a storm: `dark` 0..1 takes the sun away, and lightning gives it back for a moment. */
export function stormSea(sea: Sea, dark: number, bolt: number): Sea {
  if (dark < .002) return sea;
  const dim = (c: V3, left: V3): V3 => c.map((v, i) => v * (1 + (left[i] - 1) * dark) * (1 + 1.5 * bolt)) as V3;
  return { ...sea, deep: dim(sea.deep, [.34, .42, .5]), mid: dim(sea.mid, [.36, .44, .52]), top: dim(sea.top, [.4, .47, .56]),
    glow: dim(sea.glow, [.34, .42, .52]), sun: dim(sea.sun, [.2, .24, .3]) };
}
/** The same water before sunrise: what the moon leaves of its light, turning to its own colours as day comes, 0..1. */
const mixTo = (from: number, k: number) => from + (1 - from) * k;
export function dawnSea(sea: Sea, day: number): Sea {
  const dim = (c: V3, night: V3): V3 => c.map((v, i) => v * mixTo(night[i], day)) as V3;
  return { ...sea, deep: dim(sea.deep, [.1, .2, .5]), mid: dim(sea.mid, [.1, .22, .5]), top: dim(sea.top, [.05, .16, .7]),
    glow: dim(sea.glow, [.1, .22, .6]),
    // Sand stays moonlit until the sky itself has some gold to give.
    sun: sea.sun.map((v, i) => v * mixTo([.07, .19, .52][i], day * day)) as V3 };
}

const extinction: Record<string,number> = {
  clear: .009, light: .016, 'light (feels vast)': .011, medium: .026, thick: .041, 'very thick': .063,
};

export function lighting(stage: Stage) {
  const { palette, light, fog, rays } = stage.look;
  const [deep, mid, top, accent] = palette.map(hex);
  const suns: Record<string, number> = {
    sleep: -.29, lullaby: -.14, hibernation: .01, odyssey: .36,
    study: .42, relax: .05, rain: -.22, nature: .25,
    focus: .32, deeperfocus: -.37, uplift: .22, recovery: .10,
    move: -.31, wake: -.16, ocean: .13, skipping: .33,
  };
  const elevation: Record<string, number> = {
    ocean: .29, move: .09, wake: .03, skipping: .03, hibernation: .41, nature: .74, relax: .62,
  };
  // Fine tuning within the shared art-direction fog categories.
  const clarity: Record<string, number> = {
    focus:.88, uplift:1.09, deeperfocus:.89, recovery:.93,
    study:.94, relax:1.09, rain:1.14, nature:.81,
    sleep:.92, lullaby:.85, hibernation:1.1, odyssey:.88,
    move:.86, wake:.98, ocean:.9, skipping:.78,
  };
  return { deep, mid, top, accent, light, rays, fog: (extinction[fog] ?? .024)*(clarity[stage.id] ?? 1),
    sunX: suns[stage.id] ?? 0, stars: stage.id === 'odyssey' ? .6 : 0, vent: 0,
    sky: stage.world === 'coral' || stage.id === 'nature' ? 1 : 0, dawn: stage.sunrise ? .15 : 1, lookUp: elevation[stage.id] ?? 0 };
}

export function particles({ id, world, look: { particles: p } }: Stage): FxLook {
  const slow = p.includes('very slow'), rain = p.startsWith('rain');
  return { realm: world, mode: id, slow: slow || id === 'sleep', rain, rings: rain || p.includes('rings'), storm: id === 'nature',
    snow: p.includes('snow') ? slow ? .12 : .46 : 0,
    bubbles: p.includes('bubbles') ? p.includes('breaking') ? .5 : .27 : 0,
    plankton: p.includes('few') ? .046 : p.includes('plankton') ? p.startsWith('light') ? .12 : .35 : 0,
    sparks: p.includes('spark') ? .29 : 0 };
}
