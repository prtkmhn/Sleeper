// The bright reef: white sand, coral gardens, sunlight in nets.
import type { Friend, Realm } from '../realm';
import type { Palette } from '../sky';
import { waterAir, waterSky } from './water';

const land = `float land(vec2 q){return -2.75+.5*nb(q*.022).r+1.3*smoothstep(.4,.8,nb(q*.045+.2).b)*smoothstep(1.6,4.5,abs(q.x))+.05*nz4(q*.25).g;}`;
const floor = `vec3 floor_(vec3 w,vec2 q,inout vec3 g,float far){vec4 a=nz(q*.6),b=nz(q*.131);float r=sin(q.y*11.+a.r*5.+b.r*9.);g=normalize(g+vec3(0.,0.,r*.06)*exp(-far*.12));return vec3(.80,.74,.60)*(.80+.28*a.g+.12*b.r+.03*r);}`;

const stops: [number, Palette][] = [
  [0, { top: [.020, .085, .160], hor: [.012, .055, .110], sunc: [.26, .42, .55], lit: [.20, .36, .50], shade: [.012, .045, .090] }],
  [.30, { top: [.22, .30, .42], hor: [.10, .20, .33], sunc: [1, .62, .42], lit: [.80, .56, .50], shade: [.06, .13, .24] }],
  [.62, { top: [.42, .72, .74], hor: [.12, .42, .56], sunc: [1, .84, .56], lit: [.86, .92, .80], shade: [.09, .28, .40] }],
  [1, { top: [.46, .84, .88], hor: [.10, .50, .66], sunc: [1, .96, .80], lit: [.84, 1, .96], shade: [.08, .34, .48] }],
];
const FISH = [.20, 0, 6, .1] as const;

const MANTA: Friend = { id: 'manta', name: 'manta', size: 1.05, swim: [.05, .85, 1.6, .06], voice: 'clarinet' };
const RAY: Friend = { id: 'eagleRay', name: 'eagle ray', size: 1.1, swim: [.04, .8, 1.7, .06], voice: 'clarinet' };
const TURTLE: Friend = { id: 'turtle', name: 'turtle', size: .95, swim: [0, 1.1, 1.7, .2], voice: 'piano' };
const SHARK: Friend = { id: 'whaleShark', name: 'young whale shark', size: 1.5, swim: [.2, .06, 1.5, .1], side: 1, voice: 'strings' };
const PARROT: Friend = { id: 'parrotfish', name: 'parrotfish', size: .72, swim: [.16, .3, 3.2, .1], side: 1, voice: 'flute' };
const TANG: Friend = { id: 'tang', name: 'blue tang', size: .62, swim: [.16, .3, 3.4, .1], side: 1, voice: 'flute' };
const BUTTERFLY: Friend = { id: 'butterflyfish', name: 'butterflyfish', size: .62, swim: [.14, .3, 3.4, .1], side: 1, voice: 'piano' };

export const realm: Realm = {
  id: 'reef', sky: waterSky(.55, 1), land: land.replace('nz4(q*.25)', 'textureLod(N,q*.25,1.)'), floor, air: waterAir(.075, .75), stops,
  props: [{ id: 'reef-rock', near: .3, far: .1, size: [.7, 3.4], from: 1.7, to: 9, every: 2, turn: .25, sink: .06 }],
  lens: { near: 1, far: .75, glow: .3, shade: .2 },
  trail: { bit: 'ring', c: [.86, .98, 1], size: .062, life: 2.6, rise: .42 }, stir: { bit: 'puff', c: [.50, .52, .44], size: .30, life: 3, rise: .06, solid: .55 }, dust: { c: [.34, .42, .42], size: .009, fall: .02, count: 130 }, veil: [.55, .92, .98],
  places: {
    focus: {
      carrier: { id: 'manta', name: 'manta', size: 3, swim: [.05, .72, 1.15, .06], seat: .08 },
      friends: [MANTA, PARROT, TURTLE, RAY, TANG],
      shoals: [{ id: 'clownfish', count: 14, size: .22, at: [1.6, -.35, -8], spread: [.6, .4, .8], speed: .4, swim: FISH }],
      guest: { id: 'parrotfish', size: .55, way: 'dart', swim: FISH, side: 1 }, look: [0, 0, 0, 0],
    },
    deeperfocus: {
      carrier: { id: 'whaleShark', name: 'whale shark', size: 4, swim: [.17, .06, 1.0, .1], side: 1, seat: .06 },
      friends: [SHARK, MANTA, TURTLE, PARROT, RAY],
      shoals: [{ id: 'tang', count: 22, size: .24, at: [1.7, .3, -9], spread: [.7, .5, 1], speed: .35, swim: FISH }],
      guest: { id: 'tang', size: .5, way: 'dart', swim: FISH, side: 1 }, look: [0, 0, 0, 0],
    },
    uplift: {
      carrier: { id: 'turtle', name: 'turtle', size: 3, swim: [0, 1.0, 1.25, .2], seat: .04 },
      friends: [TURTLE, BUTTERFLY, MANTA, PARROT, RAY],
      shoals: [{ id: 'butterflyfish', count: 20, size: .25, at: [1.6, .25, -8], spread: [.7, .55, .9], speed: .45, swim: FISH }],
      guest: { id: 'wrasse', size: .5, way: 'dart', swim: FISH, side: 1 }, look: [0, 0, 0, 0],
    },
    recovery: {
      carrier: { id: 'eagleRay', name: 'eagle ray', size: 3.2, swim: [.04, .66, 1.15, .06], seat: .10 },
      friends: [RAY, TURTLE, TANG, MANTA, BUTTERFLY],
      shoals: [{ id: 'silverside', count: 28, size: .24, at: [1.7, .4, -9], spread: [.8, .4, 1], speed: .4, swim: FISH }],
      guest: { id: 'butterflyfish', size: .5, way: 'dart', swim: FISH, side: 1 }, look: [0, 0, 0, 0],
    },
  },
};
