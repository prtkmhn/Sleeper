// You: a small figure wrapped in a cloak, sitting with a lantern on a stick. About one unit tall, looking along +x like every animal.
import { type Field, type Form, egg, limb, melt } from './sculpt';

export function rider(): Form {
  const seat = egg(-.02, .13, 0, .27, .17, .25), knees = egg(.2, .15, .12, .17, .10, .09, .25), back = egg(-.045, .42, 0, .155, .30, .19, -.12), chest = egg(.03, .50, 0, .12, .2, .165);
  const hood = egg(-.012, .845, 0, .118, .135, .108, -.18), peak = egg(-.085, .885, 0, .075, .07, .06, .5), neck = limb([-.03, .62, 0], [-.015, .78, 0], .10, .075), arm = limb([.02, .57, .15], [.25, .40, .085], .06, .042), hem = egg(-.2, .055, 0, .20, .07, .24, .15);
  const field: Field = (x, y, z) => {
    let d = melt(melt(seat(x, y, z), hem(x, y, z), .10), melt(back(x, y, z), chest(x, y, z), .08), .12);
    d = melt(d, knees(x, y, z), .07); d = melt(d, arm(x, y, z), .05); d = melt(d, neck(x, y, z), .06); d = melt(d, melt(hood(x, y, z), peak(x, y, z), .06), .035);
    // The cloth falls in folds from the shoulders and gathers where it lies.
    const a = Math.atan2(z, -x - .02), low = Math.max(0, Math.min(1, (.62 - y) / .5));
    return d + (.011 * Math.sin(a * 9 + y * 5) + .006 * Math.sin(a * 17 - y * 9)) * low + .004 * Math.sin(y * 34 + a * 3) * Math.max(0, 1 - Math.abs(y - .2) * 6);
  };
  return {
    box: [-.45, .42, -.03, 1.02, .30], field, fine: 58, blades: [],
    more: (tube) => {
      tube([[.20, .16, .10], [.27, .42, .11], [.33, .72, .12], [.38, 1.0, .13], [.425, 1.16, .135], [.475, 1.20, .137], [.505, 1.165, .138]], () => .0115, 27, 6);
      tube([[.505, 1.165, .138], [.505, 1.13, .138]], () => .004, 28, 4);
      tube([[.505, 1.135, .138], [.505, 1.125, .138], [.505, 1.10, .138], [.505, 1.04, .138], [.505, 1.015, .138], [.505, 1.005, .138]], (t) => .012 + .034 * Math.sin(Math.PI * Math.min(1, .08 + t * .84)) ** .6, 21, 10);
    },
    skin: `void paint(Spot s,inout Coat o){
  vec3 p=s.p; float a=atan(p.z,-p.x-.02), weave=.5+.5*sin(p.y*520.+sin(a*60.)), thread=.5+.5*sin(a*210.), wool=grain(p*26.), wear=grain(p*7.+4.);
  vec3 c=mix(ink(38.,46.,74.),ink(66.,74.,108.),.55*wool+.35*wear);
  // A woven border along the hem and round the hood.
  float hem=smoothstep(.11,.09,p.y)*smoothstep(.05,.07,p.y)+smoothstep(.010,.004,abs(p.x-.085))*step(.74,p.y);
  c=mix(c,ink(196.,146.,84.)*(.7+.4*wool),hem*.8);
  float inside=step(.09,p.x)*step(.76,p.y); c=mix(c,ink(96.,66.,50.),inside*.7);
  c*=.72+.28*weave*thread+.18*wear;
  o.c=c; o.high=.0016*weave*thread+.003*wool; o.thin=0.;
}`,
  };
}
/** Where the flame of the lantern is. */
export const FLAME = [.505, 1.06, .138] as const;
