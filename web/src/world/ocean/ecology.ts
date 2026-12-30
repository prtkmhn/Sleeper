import { clamp, ease, mix, type Palette } from '../ride/sky';
import type { V3 } from '../math';

interface Habitat {
  // Multipliers in linear light. Sunlight is independent of the water dye.
  dye: V3;
  landmark: string;
  undergrowth: string;
  height: number;
  pattern: 'steps' | 'grove' | 'crescent' | 'banks';
  sky?: number;
}
const garden = (dye: V3, landmark: string, undergrowth: string, height: number,
  pattern: Habitat['pattern'], sky?: number): Habitat => ({ dye, landmark, undergrowth, height, pattern, sky });

export const habitats: Record<string, Habitat> = {
  focus:       garden([.87,1.08,1.04], 'fan','grass', 3.1,'banks'),
  uplift:      garden([1.21,1.14,.90], 'staghorn','anemone', 2.9,'grove'),
  recovery:    garden([.88,1.14,.92], 'table','leather', 3.6,'steps'),
  deeperfocus: garden([.74,.91,1.19], 'pinnacle','sponge', 9.1,'crescent'),
  study:       garden([.83,1.04,.83], 'kelp-ledge','kelp-urchins', 4.7,'steps'),
  relax:       garden([1.14,1.09,.78], 'kelp-anemones','kelp-stones', 1.6,'crescent'),
  rain:        garden([.78,.91,1.12], 'kelp-boulder','kelp-anemones', 4.7,'banks'),
  nature:      garden([.91,1.16,.86], 'kelp-urchins','kelp-holdfast', 1.45,'grove'),
  sleep:       garden([.94,.96,1.10], 'sleep-pearl','sleep-reeds', 3.7,'grove'),
  lullaby:     garden([.94,1.07,1.22], 'lantern-tree','night-bells', 8.4,'crescent'),
  hibernation: garden([.90,1.06,1.06], 'night-bamboo','night-reeds', 6.8,'banks'),
  odyssey:     garden([1.06,.96,1.10], 'great-spiral','great-reeds', 16,'steps'),
  ice:         garden([.95,1.04,1.06], 'ice-shards','ice-lily', 3.6,'grove'),
  fire:        garden([1.10,.98,.96], 'fire-worms','fire-reeds', 3.7,'banks'),
  ocean:       garden([.90,1.03,1.13], 'open channel','',0,'banks',1),
  skipping:    garden([1.12,1.07,.91], 'cloud islands','',0,'steps',2),
  wake:        garden([1.21,1.02,.93], 'sunlit hollow','',0,'crescent',3),
  move:        garden([.92,.99,1.15], 'rolling crests','',0,'grove',4),
};

/** Beds are generated in route coordinates. Vary on each pass, with a
 * four metre lane around the centre and bare water over every third drop. */
export function plantBed(h: Habitat, id: string, index: number, size: number,
  add: (across: number, forward: number, height: number) => void) {
  if (h.sky || index % 3 === 2 || (id !== h.landmark && id !== h.undergrowth)) return;
  const high = id === h.landmark, scale = high ? h.height : size * .83;
  const sign = index % 2 ? -1 : 1, n = scale > 8 ? 4 : high ? 7 : 9;
  for (let j = 0; j < n; j++) {
    const t = j / (n-1), a = t*Math.PI, arc = Math.sin(a);
    const seed = Math.sin(2.39996*j + index*5.71 + (high ? 0 : 1.8));
    const dx = 3.8 + .25*scale + (high ? 1 : 0), dz = 4 + Math.min(4,scale*.33);
    let x = dx, z = (2*t-1)*dz, k = .63 + .32*arc + .08*seed;
    switch (h.pattern) {
      case 'steps': x += (1-t)*scale*.62; k *= .54 + .65*t; break;
      case 'grove': x = (dx + 2*seed*seed)*(j%2 ? 1 : -1); z += seed*.81; break;
      case 'crescent': x += 3.9*(1-arc); z = -dz*Math.cos(a); break;
      case 'banks': x = (dx + .7*(1+Math.cos(a*2)))*(j%2 ? 1 : -1); z *= 1.4; break;
    }
    add(sign*x, z + .43*seed, scale*k);
  }
}

/** The same parcel of water drives rooted stems, free particles and
 * animals. xy is displacement in metres, zw its analytic velocity in m/s.
 * Both harmonics close at the shader clock's hourly rollover. */
export function current(out: Float32Array, t: number, strength: number) {
  const w = Math.PI / 1800, a = 127*w, b = 213*w, k = .48 + .82*strength;
  out[0] = k*(1.15*Math.sin(a*t) + .31*Math.cos(b*t));
  out[1] = k*(.74*Math.sin(a*t+.63) + .38*Math.sin(b*t));
  out[2] = k*(1.15*a*Math.cos(a*t) - .31*b*Math.sin(b*t));
  out[3] = k*(.74*a*Math.cos(a*t+.63) + .38*b*Math.cos(b*t));
}

export function sunRest(height: number, timed: boolean) {
  return timed ? 1 - ease(clamp(height/.21)) : 0;
}

export function tintWorld(p: Palette, dye: V3, hour: number, brightness: number, sleep: number) {
  const warm = Math.sin((hour-12)*Math.PI/12)*ease(clamp(brightness/.46));
  for (let i=0;i<3;i++) {
    const dawn = i === 0 ? .14 : i === 1 ? -.04 : -.18;
    const dusk = 1 - sleep*(i===0 ? .47 : i===1 ? .34 : .16);
    p.sunc[i] *= (1 + warm*dawn)*dusk;
    p.lit[i] *= mix(1,dye[i],.32)*dusk;
    p.top[i] *= dye[i]*(1 + warm*dawn*.51)*dusk;
    p.hor[i] *= dye[i]*(1 + warm*dawn*.76)*dusk;
    p.shade[i] *= dye[i]*mix(1,dusk,.65);
  }
}
