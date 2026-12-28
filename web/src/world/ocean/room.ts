import type { Animal, Around } from './life';
import { clamp } from '../ride/sky';
import { CLOUDS, UP } from './layers';

// A horizontal envelope for a body in the water. Project onto its forward
// and lateral axes. The broad dimension of a ray is across the wings.
export function extent(a: Animal, dx: number, dz: number): number {
  if (a.kind.glass) return a.kind.id === 'siphonophore' ? .29 : .48;
  const along = Math.sin(a.way) * dx - Math.cos(a.way) * dz;
  if (a.kind.gait === 'flight') return .48 + .36 * (1 - along * along);
  const broad = a.kind.gait === 'wing';
  return .30 + .20 * (broad ? 1 - along * along : along * along);
}

/** A turn takes time. Steer away early and let the water part vertically
 * when paths still converge. Keeping forward momentum avoids ricochets. */
export function makeRoom(all: Animal[], o: Around, s: number, c: number) {
  const top = o.sky ? CLOUDS + 16 : UP - .28;
  for (let sweep = 0; sweep < 14; sweep++) {
    let contact = false;
    for (let i = 0; i < all.length; i++) {
      const a = all[i], p = a.p;
      if (a.kind.way === 'stand') continue;
      const dx = p[0] - o.x, dz = p[2] - o.z;
      const side = Math.abs(dx * c + dz * s), z = dz * c - dx * s;
      // A clear sight line over the rider. A visitor can still pass by
      // either shoulder or swim overhead.
      const shoulder = o.sky ? 2.57 : 1.84;
      if (side < shoulder && Math.abs(z) < 4.35 && !a.leaving) {
        // A rounded canopy. Bank up well before the crossing and coast
        // beneath it if the water above is too shallow.
        const k = clamp((shoulder - side) / (shoulder - .56));
        const arc = 2.65 * k * k * (3 - 2 * k) * (1 - z*z / 18.93);
        const rise = Math.max(0, arc);
        if (Math.abs(p[1] - o.y) < rise) {
          const under = p[1] < o.y - .12 || (top - o.y < 1.5 && p[1] < o.y + .08);
          p[1] = under ? o.y - rise : Math.min(top, o.y + rise);
          contact = true;
        }
      }
      for (let j = 0; j < i; j++) {
        const b = all[j], q = b.p;
        const x = p[0] - q[0], y = p[1] - q[1], z = p[2] - q[2];
        const r = a.u.S + b.u.S, d2 = x*x + y*y + z*z;
        const flying = a.kind.gait === 'flight' && b.kind.gait === 'flight';
        if (d2 >= r*r*(flying ? .72 : .38)) continue;
        const d = Math.max(.00001, Math.sqrt(d2)), ex = x/d, ez = z/d;
        const gap = a.u.S * extent(a, ex, ez) + b.u.S * extent(b, ex, ez);
        if (flying) {
          // The projected span can change rapidly during a bank. Separate
          // along the line of centres so crossing a wing tip never forces
          // a jump in height. The newest arrival yields to its neighbours.
          if (d >= gap) continue;
          const w = a.age < .1 && b.age > a.age ? 1 : .5;
          const k = (gap - d) / d;
          p[0] += x*k*w; p[1] += y*k*w; p[2] += z*k*w;
          q[0] -= x*k*(1-w); q[1] -= y*k*(1-w); q[2] -= z*k*(1-w);
          contact = true;
          continue;
        }
        if (d >= gap * 1.21) continue;
        // Round off the first contact, where a hard sphere would have
        // infinite vertical slope. A newcomer yields to a resident.
        const flat = Math.sqrt(x*x + z*z);
        const h = flat < gap * .83 ? Math.sqrt(gap*gap - flat*flat)
          : Math.max(0, 1.793 * gap - 1.488 * flat);
        const missing = h - Math.abs(y);
        if (missing <= .00001) continue;
        const share = a.age < .10 && b.age >= .10 ? 1 : b.age < .10 && a.age >= .10 ? 0 : .5;
        const shift = (y > 0 ? missing : -missing);
        const sink = Math.max(0, Math.max(p[1] + shift * share, q[1] - shift * (1 - share)) - top);
        p[1] += shift * share - sink;
        q[1] -= shift * (1 - share) + sink;
        contact = true;
      }
    }
    if (!contact) break;
  }
}
