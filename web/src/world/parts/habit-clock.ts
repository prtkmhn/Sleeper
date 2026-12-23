import { smooth } from '../math';

// Multipliers on the existing anatomy and routes. For a rooted animal these
// describe tentacle motion, never translation of the foot.
export const gait: Record<string, readonly [rate:number, reach:number, pace:number, glide:number]> = {
  spermWhale: [.86, .93, .91, .38],
  lantern: [1.13, .94, 1.03, .19],
  angler: [.93, .82, .84, .31],
  jelly: [.97, 1.06, .92, .26],
  babyHumpback: [1.04, 1.08, 1.01, .24],
  combJelly: [.81, .9, .87, .29],
  siphonophore: [.77, .88, .82, .34],
  blueWhale: [.83, .96, .95, .41],
  fireflySquid: [1.16, 1.03, 1.08, .32],
  seal: [1.03, .96, .99, .25],
  sardine: [1.08, .87, 1.06, .17],
  garibaldi: [1.06, 1.09, 1.02, .16],
  seaOtter: [.91, .97, .89, .28],
  batRay: [.94, 1.04, .93, .27],
  rockfish: [.89, .89, .9, .3],
  seaLion: [1.02, 1.07, 1.04, .22],
  silverside: [1.12, .92, 1.05, .14],
  manta: [.87, 1.02, .96, .33],
  parrotfish: [1.01, 1.11, .98, .18],
  clownfish: [1.18, 1.05, 1.07, .13],
  anemone: [.79, .95, .81, .21],
  whaleShark: [.84, .91, .88, .36],
  tang: [1.11, 1.01, .97, .15],
  turtle: [.88, 1.12, .94, .39],
  butterflyfish: [1.09, .99, 1, .12],
  wrasse: [1.15, 1.1, 1.09, .11],
  eagleRay: [.98, 1.03, 1.02, .23],
  dolphin: [1.05, 1.06, 1.04, .35],
  sailfish: [.96, .86, 1.06, .37],
  flyingFish: [1.14, .98, 1.1, .42],
  humpback: [.9, 1, .97, .4],
};

export class Habit {
  private seed: number;
  private next: number;
  age = -1;
  weight = 0;
  middle = 0;
  drive = 1;
  /** 1 while it runs, easing to 0 once a touch ends it early. */
  hold = 1;
  private ending = false;
  constructor(readonly swim: typeof gait[string], seed: number) {
    this.seed = seed | 0;
    this.drive = 1 - swim[3];
    this.next = 20 + 40 * this.random();
  }

  // Keep this stream independent of music, scenery and school population.
  private random() {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }

  /** Leaves the pose over a second, so nobody snaps back when they are called. */
  end() { this.ending = true; }

  advance(dt: number, time: number, available: boolean) {
    this.next -= dt;
    if (this.next <= 0 && available) {
      this.age = 0;
      this.hold = 1;
      this.ending = false;
      this.next += 20 + 40 * this.random();
      if (this.next < 20) this.next = 20;
    }
    if (this.age >= 0) {
      this.age += dt;
      if (this.age >= 12) this.age = -1;
    }
    if (this.ending) {
      this.hold = Math.max(0, this.hold - dt / 1.1);
      if (!this.hold) this.age = -1;
    }
    const t = this.age, k = smooth(0, 1, this.hold);
    this.weight = smooth(0, 3, t) * (1 - smooth(9, 12, t)) * k;
    this.middle = smooth(3, 5, t) * (1 - smooth(7, 9, t)) * k;
    const [rate,,,glide] = this.swim;
    this.drive = 1 - glide * smooth(.15, .94, Math.cos(time * rate * 1.32));
  }
}
