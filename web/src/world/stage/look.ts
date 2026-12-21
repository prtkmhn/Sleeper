import type { Stage } from '../../core/stage';
import { hex } from '../frame';
import type { FxLook } from '../parts/fx';

export function engineFor(id?: string, force?: string | null): 0 | 1 {
  return force === 'off' ? 0 : force === 'on' || id === 'focus' ? 1 : 0;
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
  return { realm: world, mode: id, slow: slow || id === 'sleep', rain, rings: rain || p.includes('rings'),
    snow: p.includes('snow') ? slow ? .12 : .46 : 0,
    bubbles: p.includes('bubbles') ? p.includes('breaking') ? .5 : .27 : 0,
    plankton: p.includes('few') ? .046 : p.includes('plankton') ? p.startsWith('light') ? .12 : .35 : 0,
    sparks: p.includes('spark') ? .29 : 0 };
}
