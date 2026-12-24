import { damp } from '../math';

// Height above the ensemble, horizontal bearing, lens angle, sway amplitude.
const shots: Record<string, [number, number, number, number]> = {
  'low, looking up at the hanging whale': [-5, -.38, 75, .38],
  'mid-water, looking slightly up': [-4, .18, 82, .65],
  'still, almost no drift': [1, 0, 65, .025],
  'slow orbit': [3, 0, 76, .7],
  'eye level between stalks': [0, -.08, 75, .6],
  'looking up toward the canopy': [-5, .19, 81, .8],
  'low, looking up at the rain-dimpled surface': [-3, -.04, 85, .24],
  'shallow, near the surface': [-2, .08, 74, .9],
  'clear wide view': [7, -.12, 88, .55],
  'alongside the wall': [1, .45, 70, .48],
  'rising slowly': [2, -.26, 77, .75],
  'calm, slow drift': [9, .15, 73, .39],
  'just under the surface': [0, -.16, 84, .95],
  'looking up at the dawn surface': [-1, .06, 75, .45],
  'open blue water': [-2, .22, 86, .85],
  'just under the surface looking up': [1, -.24, 79, .7],
};

export class Dolly {
  height = 8; bearing = 0; lens = 82; sway = 1;
  private initialized = false;
  /** The next shot starts in place: nobody sees the change behind the veil. */
  cut() { this.initialized = false; }
  step(camera: string, time: number, dt: number) {
    let [height, bearing, lens, sway] = shots[camera] ?? [8,0,82,1];
    if (camera === 'slow orbit') bearing += .65 * Math.sin(time*.048);
    if (camera === 'rising slowly') height += 5 * Math.sin(time*.057);
    const follow = (a:number,b:number) => this.initialized ? damp(a,b,2.6,dt) : b;
    this.height = follow(this.height,height);
    this.bearing = follow(this.bearing,bearing);
    this.lens = follow(this.lens,lens);
    this.sway = follow(this.sway,sway);
    this.initialized = true;
  }
}

/** Exact critically damped spring for a piecewise constant target. */
export class Spring {
  velocity = 0;
  constructor(public value = 0) {}
  step(target: number, dt: number, frequency = 5) {
    const offset = this.value - target;
    const impulse = this.velocity + frequency * offset;
    const decay = Math.exp(-frequency * dt);
    this.velocity = (this.velocity - frequency * impulse * dt) * decay;
    return this.value = target + (offset + impulse * dt) * decay;
  }
}
