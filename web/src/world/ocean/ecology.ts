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
  sleep:       garden([.90,.84,1.15], 'deep-pen','deep-lily', 3.7,'grove'),
  lullaby:     garden([.94,1.07,1.22], 'lantern-tree','night-bells', 8.4,'crescent'),
  hibernation: garden([.76,1.12,1.12], 'deep-bamboo','deep-gum', 6.8,'banks'),
  odyssey:     garden([1.18,.90,1.19], 'deep-spire','deep-whips', 16,'steps'),
  ice:         garden([.87,1.12,1.26], 'ice-shards','ice-lily', 3.6,'grove'),
  fire:        garden([1.29,.94,.80], 'fire-worms','fire-gum', 3.7,'banks'),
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

/** The six sights of a round through the garden come in another order every time, the gate always first. */
const ROUNDS = [[0, 1, 2, 3, 4, 5], [0, 2, 4, 5, 1, 3], [0, 3, 1, 5, 2, 4]];
/** What waits along the way through the moon garden, one after the other, about every twenty-five seconds. The great things take turns, and each comes
 *  back turned round, larger or smaller, on the other side, with other company: twelve sights in a row before any of them has been seen before.
 *  `add`: metres across the way and along it, its size, and how it is turned. */
export function moonGarden(id: string, index: number, add: (across: number, forward: number, size: number, turn?: number) => void) {
  const round = Math.floor(index / 6), k = ROUNDS[round % 3][index % 6], side = (index + round) % 2 ? -1 : 1, v = .5 + .5 * Math.sin(index * 2.4 + 1);
  if (id === 'moon-gate') {
    // You swim through the hollow of it; its middle lies a little beside the middle of the whole.
    if (k === 0) { const s = 20 + 3 * v; add(side * .105 * s, 0, s, side > 0 ? 0 : Math.PI); }
    if (k === 5) add(side * 17, 5, 15 + 3 * v, side * .75);
  } else if (id === 'great-shell') {
    if (k === 1) add(side * (8.4 + v), 2, 8 + 2.4 * v, side > 0 ? Math.PI + .5 : -.5);
    if (k === 4) add(-side * 7.5, -7, 4.2 + v, side > 0 ? .4 : Math.PI - .4);
  } else if (id === 'lantern-tree') {
    if (k === 2) add(side * 16.5, 3, 17 + 3 * v, v * 3);
    if (k === 3) for (const s of [-1, 1]) for (let i = 0; i < 2; i++) add(s * (13.6 + i), i * 13 - 6, 12.5 + 2 * v - i, index + s + i * 2);
    if (k === 5) add(-side * 13, -4, 11 + 2 * v, index);
    // Young ones, never the same two or three.
    if (k === 1 || k === 4 || k === 0) for (let i = 0; i < 2 + round % 2; i++) add((i % 2 && k !== 1 ? side : -side) * ((k === 0 ? 15 : 8.5) + 2.2 * i + 2 * v), i * 6 - 7 + 3 * Math.sin(index * 1.7 + i), 5.5 + 4 * Math.abs(Math.sin(index * 2.1 + i * 1.3)), index + i);
  } else if (id === 'sleep-stones') {
    if (k === 1 || k === 4) for (let i = 0; i < 3; i++) add(side * (6.5 + 2.6 * i), -5 - i * 1.7, 2.4 + 1.3 * Math.abs(Math.sin(i * 2 + index)), i * 2.1);
  }
}

/** Trees beside the way from one sight to the next, `long` metres of it, so it is never empty: near and far, their crowns well clear of you. */
export function wayside(id: string, index: number, long: number, add: (across: number, forward: number, size: number, turn?: number) => void) {
  if (id === 'lantern-tree') for (let i = 0; i < 2; i++) { const size = 7 + 3.5 * Math.abs(Math.sin(index * 1.3 + i * 2)) + 2 * i; add(((index >> 1) + i) % 2 ? 6.5 + .62 * size + 2 * i : -(6.5 + .62 * size + 2 * i), long * (.40 + .24 * i + .06 * Math.sin(index * 3.1)), size, index * 1.7 + i); }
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
