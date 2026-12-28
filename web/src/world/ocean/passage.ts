// A route is laid out in front of the rider, in metres. The same points guide
// the helm and place the scenery. Steering always abandons the old route.
import { clamp, mix } from '../ride/sky';
import type { Floor } from './drive';
import { CLOUDS, layerOf, PLACES, UP } from './layers';

export const cruiseAt = (full: number) => full < .5 ? mix(1.2, 2, full * 2) : mix(2, 3.5, 2 * full - 1);
export const MAX_ROLL = Math.PI / 45;
export interface SightPoint { x: number; z: number; y: number; angle: number; index: number }

export class Passage {
  readonly sights: SightPoint[] = [];
  get latest() { return this.sights[this.sights.length - 1]; }
  private sequence = 0;
  private elapsed = 0;
  private next = 0;
  private first = true;
  private phase = 0;
  reset(world: string) {
    this.sights.length = this.sequence = this.elapsed = this.next = 0;
    this.phase = Object.keys(PLACES).indexOf(world) * 2.4;
    this.first = true;
  }

  guide(dt: number, world: string, floor: Floor, x: number, z: number, way: number, speed: number, hand: boolean) {
    this.elapsed += dt;
    if (hand) { this.first = true; this.next = this.elapsed + 2; return; }
    if (this.elapsed >= this.next) {
      const index = this.sequence++, a = this.phase + index * 2.39996323;
      const seconds = 25 + 3 * Math.sin(a * 1.37);
      this.next = this.elapsed + seconds;
      // Leave enough room to turn a long body. Prefer the clear passage
      // between two gardens, occasionally aiming out over a hollow.
      const sky = layerOf(world) === 'sky', deep = layerOf(world) === 'deep';
      const heading = way + .42 * Math.sin(a) + .23 * Math.cos(.63 * a);
      const r = seconds * speed * .90;
      let best = -Infinity, px = x, pz = z, angle = heading;
      for (let i = -3; i <= 3; i++) {
        const b = heading + .12 * i, X = x + r * Math.sin(b), Z = z - r * Math.cos(b);
        const score = -.07 * i * i + (sky ? 0 : index % 3 === 2 ? -.4 * floor.land(X, Z) : floor.lane?.(X, Z) ?? 0);
        if (score > best) { px = X; pz = Z; angle = b; best = score; }
      }
      const y = sky ? CLOUDS + 2.5 : floor.land(px, pz) + (deep ? 4 : 3);
      this.sights.push({ x: px, z: pz, y, angle, index });
      if (this.sights.length > 16) this.sights.shift();
      this.first = false;
    }
    return this.first ? undefined : this.latest;
  }

  // Never turn back for a gate already passed, even at full speed.
  drift(world: string, x: number, z: number, way: number, point: SightPoint | undefined) {
    const t = this.elapsed, a = this.phase;
    const dx = point ? point.x - x : 0, dz = point ? point.z - z : 0;
    const ahead = dx * Math.sin(way) - dz * Math.cos(way);
    const distance = Math.hypot(dx, dz);
    const side = dx * Math.cos(way) + dz * Math.sin(way);
    const approach = point && ahead > 0 ? clamp((ahead - 2) / 8) : 0;
    const curl = .11 * Math.sin(.227 * t + a) + .075 * Math.cos(.119 * t - a);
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
