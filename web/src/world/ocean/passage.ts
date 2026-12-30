// A route is laid out in front of the rider, in metres. The same points guide
// the helm and place the scenery. Steering always abandons the old route.
import { clamp, mix } from '../ride/sky';
import type { Floor } from './drive';
import { CLOUDS, layerOf, PLACES, UP } from './layers';

export const cruiseAt = (full: number) => full < .5 ? mix(1.2, 2, full * 2) : mix(2, 3.5, 2 * full - 1);
export const MAX_ROLL = Math.PI / 45;
export interface SightPoint { x: number; z: number; y: number; angle: number; index: number }

export class Passage {
  /** Everything laid out: what is behind you, what you swim to, and what waits beyond it, so that nothing ever has to appear before your eyes. */
  readonly sights: SightPoint[] = [];
  get latest() { return this.sights[this.sights.length - 1]; }
  /** What you are on the way to. */
  target: SightPoint | undefined;
  private queue: SightPoint[] = [];
  private sequence = 0;
  private elapsed = 0;
  private next = 0;
  private turned = 0;
  private phase = 0;
  reset(world: string) {
    this.sights.length = this.queue.length = this.sequence = this.elapsed = this.next = this.turned = 0;
    this.phase = Object.keys(PLACES).indexOf(world) * 2.4;
    this.target = undefined;
  }

  /** Whether something here would stand too close to a sight (`r`), or in the way from one to the next (`side`). */
  crowds(x: number, z: number, r: number, side: number): boolean {
    return this.sights.some((p, i) => {
      if ((p.x - x) ** 2 + (p.z - z) ** 2 < r * r) return true;
      const o = this.sights[i - 1]; if (!o) return false;
      const dx = p.x - o.x, dz = p.z - o.z, k = clamp(((x - o.x) * dx + (z - o.z) * dz) / (dx * dx + dz * dz || 1));
      return (o.x + k * dx - x) ** 2 + (o.z + k * dz - z) ** 2 < side * side;
    });
  }
  /** One more, beyond `from`: a place and the way you will be facing there. */
  private lay(world: string, floor: Floor, from: { x: number; z: number; angle: number }, speed: number, least = 0) {
    const index = this.sequence++, a = this.phase + index * 2.39996323;
    const seconds = 25 + 3 * Math.sin(a * 1.37);
    // Leave enough room to turn a long body. Prefer the clear passage
    // between two gardens, occasionally aiming out over a hollow.
    const sky = layerOf(world) === 'sky', deep = layerOf(world) === 'deep';
    // In the wide air it turns less, and only on every other stretch: what stands there is large, and wants to be seen whole from afar.
    const turn = !sky ? 1 : index % 2 || !index ? 0 : .5, heading = from.angle + turn * .42 * Math.sin(a) + turn * .23 * Math.cos(.63 * a);
    const r = Math.max(least, world === 'ocean' ? 54 : 0, seconds * speed * .93);
    let best = -Infinity, px = from.x, pz = from.z, angle = heading;
    for (let i = -3; i <= 3; i++) {
      const b = heading + .12 * i, X = from.x + r * Math.sin(b), Z = from.z - r * Math.cos(b);
      let score = -.07 * i * i + (sky ? 0 : index % 3 === 2 ? -.4 * floor.land(X, Z) : floor.lane?.(X, Z) ?? 0);
      // Two landmarks never stand in each other.
      for (const p of this.sights) if ((p.x - X) ** 2 + (p.z - Z) ** 2 < 26 * 26) score -= 2;
      if (score > best) { px = X; pz = Z; angle = b; best = score; }
    }
    const y = sky ? CLOUDS + 2.5 : floor.land(px, pz) + (deep ? 4 : 3), point = { x: px, z: pz, y, angle, index };
    this.sights.push(point); this.queue.push(point);
    if (this.sights.length > 16) this.sights.shift();
  }

  guide(dt: number, world: string, floor: Floor, x: number, z: number, way: number, speed: number, hand: boolean) {
    this.elapsed += dt;
    if (hand) { this.target = undefined; this.next = this.elapsed + 2; return; }
    if (this.elapsed < this.next) return this.target;
    const ahead = (p: SightPoint) => (p.x - x) * Math.sin(way) - (p.z - z) * Math.cos(way);
    if (!this.target) {
      // Your hand has let go. What still lies before you is where you go on to; only a real turn makes a new way.
      while (this.queue.length) {
        const p = this.queue[0], d = Math.hypot(p.x - x, p.z - z);
        if (d < 110 && ahead(p) > .80 * d) break;
        this.queue.shift();
      }
      if (!this.queue.length) this.lay(world, floor, { x, z, angle: way }, speed, this.sequence ? 40 : world === 'ocean' ? 105 : 0);
      this.target = this.queue[0]; this.turned = this.elapsed;
    } else if (ahead(this.target) < .5) { this.queue.shift(); this.target = this.queue[0]; this.turned = this.elapsed; }
    // Over the sea you see far. In Ocean the way is known as far as the eye goes, or a stack would already stand where it is to lead.
    const far = () => { const p = this.queue[this.queue.length - 1]; return !p || Math.hypot(p.x - x, p.z - z) < (world === 'ocean' ? 300 : 170); };
    while (this.queue.length < 2 || layerOf(world) === 'sky' && this.queue.length < 7 && far()) this.lay(world, floor, this.queue[this.queue.length - 1] ?? { x, z, angle: way }, speed);
    return this.target ??= this.queue[0];
  }

  // Never turn back for a gate already passed, even at full speed.
  drift(world: string, x: number, z: number, way: number, point: SightPoint | undefined) {
    const t = this.elapsed, a = this.phase;
    const dx = point ? point.x - x : 0, dz = point ? point.z - z : 0;
    const ahead = dx * Math.sin(way) - dz * Math.cos(way);
    const distance = Math.hypot(dx, dz);
    const side = dx * Math.cos(way) + dz * Math.sin(way);
    // It turns to the next one as if it had just noticed it.
    const approach = point && ahead > 0 ? clamp((ahead - 2) / 8) * clamp((t - this.turned) / 3) : 0;
    const curl = (layerOf(world) === 'sky' ? .3 : 1) * (.11 * Math.sin(.227 * t + a) + .075 * Math.cos(.119 * t - a));
    const rise = Math.sin(.154 * t + a) + .5 * Math.sin(.083 * t);
    const layer = layerOf(world);
    const gate = point && point.index % 3 === 0 ? clamp((23 - distance) / 14) : 0;
    const altitude = (point?.y ?? 0) + (layer === 'deep' ? 1.5 : .72) * rise;
    return {
      turn: mix(curl, clamp(side / Math.max(9, distance) * .76, -.38, .38), approach * .86),
      y: layer === 'sky' ? CLOUDS + 3 + 1.6 * rise : Math.min(UP - 2, mix(altitude, (point?.y ?? 0) - (layer === 'deep' ? 1 : .3), gate)),
      slow: point ? 1 - .21 * Math.exp(-distance * distance / 100) : 1,
    };
  }
}

/** Map travel takes place above the water, while the whole ocean fills the screen.
 * Song selection has no access to the steering or the destination. */
export class Voyage {
  at: string;
  destination = '';
  fraction = 0;
  constructor(public song: string, world = song) {
    this.at = Object.hasOwn(PLACES, world) ? world : 'focus';
  }
  choose(id: string) {
    if (PLACES[id] && id !== this.at && !this.destination) this.destination = id;
  }
  advance(dt: number, visible: boolean) {
    if (!this.destination || !visible) return false;
    this.fraction = Math.min(1, this.fraction + dt / 1.45);
    if (this.fraction < 1) return false;
    this.at = this.destination;
    this.destination = '';
    this.fraction = 0;
    return true;
  }
}
