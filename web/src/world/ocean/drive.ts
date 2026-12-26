// How you swim. A finger says where: to a side, up, down, for as long as it stays. Left alone, your animal looks for its own way
// through the place of the song, over the gardens and down into the hollows, and never leaves it.
// It is heavy: it leans first, then it turns, and the view comes after. Nothing here can jump.
import { agility, Helm, spring } from '../ride/helm';
import { clamp } from '../ride/sky';
import { PLACES, UP, wayTo } from './ground';

export interface Floor { land(x: number, z: number): number; /** 0 on the sand .. 1 where things grow. */ lane?(x: number, z: number): number }
/** Something to swim around: where it stands and how thick it is, and how high. */
export interface Pillar { x: number; z: number; r: number; top: number }
export interface Stick { x: number; y: number }
/** Metres you stay above the floor, and below the surface. */
const CLEAR = 1.15, TOP = UP - 1.1;
/** Radians a second at the most, for the first animal; how steeply it climbs. */
const QUICK = .78, STEEP = .72;
const wrap = (a: number) => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));

export class Drive {
  x = 0; y = -.6; z = 0;
  /** Which way: 0 north, a quarter round east. How steeply up. */
  way = 0; climb = 0;
  /** How fast the way turns now, radians a second, and how fast you are, metres a second. */
  rate = 0; speed = 1.6;
  readonly helm = new Helm();
  /** Where it goes by itself: a place in the water, or the place of a song somebody chose. */
  goal: { x: number; z: number; y: number } | null = null;
  going: string | null = null;
  private tilt: [number, number] = [0, 0];
  private since = 0; private count = 0; private idle = 0;

  /** Puts you down in the place of a song. */
  settle(song: string, floor: Floor): void {
    const p = PLACES[song] ?? PLACES.focus;
    this.x = p.x; this.z = p.z; this.y = clamp(floor.land(p.x, p.z) + 2.6, -9, TOP - 1); this.goal = null; this.going = null;
  }
  /** Swims to the place of a song, however far. */
  go(song: string | null): void { this.going = song && PLACES[song] ? song : null; this.goal = null; }

  /** `cruise`: metres a second the music swims. `song`: whose place this is. */
  step(dt: number, o: { stick: Stick | null; cruise: number; size: number; beat: number; song: string; floor: Floor; pillars: readonly Pillar[]; still: number }): void {
    const { floor } = o, quick = agility(o.size, o.beat);
    let sx = 0, sy = 0, hurry = 0;
    if (o.stick) {
      this.going = null; this.goal = null; this.idle = 0;
      // A little is gentle, all of it is a tight turn.
      sx = o.stick.x * (.45 + .55 * Math.abs(o.stick.x)); sy = o.stick.y; hurry = Math.hypot(o.stick.x, o.stick.y);
    } else {
      this.idle += dt; this.since += dt;
      const to = this.aim(o.song, floor), dx = to.x - this.x, dz = to.z - this.z, off = wrap(Math.atan2(dx, -dz) - this.way);
      // For a moment after your hand has gone it swims on where you pointed.
      const mine = clamp((this.idle - 1.2) / 2.5);
      const most = this.going ? .5 : .36; sx = clamp(off * .8, -most, most) * mine * o.still; sy = clamp((to.y - this.y) * .30, -.55, .55) * (this.idle < 1.2 ? 0 : mine);
      if (this.going) hurry = clamp(Math.hypot(dx, dz) / 14);
    }
    // What stands in the way is passed on its nearer side, in good time.
    const s = Math.sin(this.way), c = Math.cos(this.way);
    for (const p of o.pillars) {
      const dx = p.x - this.x, dz = p.z - this.z, ahead = dx * s - dz * c, beside = dx * c + dz * s, room = p.r + .35 * o.size + .5;
      if (ahead < -room || ahead > 7 + this.speed * 2 || this.y > p.top + .8 || Math.abs(beside) > room) continue;
      sx = clamp(sx - (beside > 0 ? 1 : -1) * (1 - Math.abs(beside) / room) * clamp(1.4 - ahead / (7 + this.speed * 2)) * 1.1, -1, 1);
      const d = Math.hypot(dx, dz); if (d < room * .7) { const push = (room * .7 - d) * Math.min(1, dt * 4) / Math.max(.1, d); this.x -= dx * push; this.z -= dz * push; }
    }
    this.helm.step(dt, Math.abs(sx) < .004 && !o.stick ? null : sx, quick);
    this.rate = this.helm.view * QUICK * Math.sqrt(quick) * (.75 + .25 * clamp(this.speed / 3));
    this.way = wrap(this.way + this.rate * dt);
    // Up and down: never into the floor, not even into the one that rises ahead, and level again below the surface.
    let least = -99;
    for (const d of [0, 1.5, 3.5, 6]) least = Math.max(least, floor.land(this.x + s * d, this.z - c * d) + CLEAR - d * .10);
    let steep = sy * STEEP;
    steep = Math.max(steep, clamp((least - this.y) * .8, -STEEP, STEEP)); steep = Math.min(steep, clamp((TOP - this.y) * .7, -STEEP, STEEP));
    spring(this.tilt, steep, 2.6 * Math.sqrt(quick), dt); this.climb = this.tilt[0];
    // Whoever is led swims quicker than the music glides: it answers you.
    const goal = Math.max(o.cruise, hurry * (2.6 + 1.9 * clamp(o.cruise / 4))) * (1 + .22 * clamp(-this.climb) - .10 * clamp(this.climb));
    this.speed += (goal - this.speed) * Math.min(1, dt * (goal > this.speed ? 1.1 : .6));
    const flat = Math.cos(this.climb) * this.speed * dt;
    this.x += Math.sin(this.way) * flat; this.z -= Math.cos(this.way) * flat;
    this.y = clamp(this.y + Math.sin(this.climb) * this.speed * dt, Math.min(TOP, floor.land(this.x, this.z) + CLEAR * .8), TOP);
    if (this.going) { const [dx, dz] = wayTo(this.going, this.x, this.z); if (Math.hypot(dx, dz) < 9) this.going = null; }
  }

  /** Where to, when nobody leads it: from one spot of this place to the next, now low between the gardens, now high in the light. */
  private aim(song: string, floor: Floor): { x: number; z: number; y: number } {
    if (this.going) { const [dx, dz] = wayTo(this.going, this.x, this.z), x = this.x + dx, z = this.z + dz; return { x, z, y: floor.land(this.x, this.z) + 2.8 }; }
    const g = this.goal, [hx, hz] = wayTo(PLACES[song] ? song : 'focus', this.x, this.z);
    if (g && this.since < 45 && Math.hypot(g.x - this.x, g.z - this.z) > 4.5) return g;
    this.since = 0;
    // A wide round through the place, one spot after the other, so you see all of it and never turn on the spot.
    const n = this.count++; let x = this.x, z = this.z, most = -9;
    // Of a few spots the one where most grows: hardly ever out over the empty deep.
    for (let i = 0; i < 6; i++) { const a = n * 1.42 + .7 + (i - 2.5) * .28, r = 8 + 15 * ((n * .618 + i * .37) % 1), X = this.x + hx + Math.sin(a) * r, Z = this.z + hz - Math.cos(a) * r, good = (floor.lane?.(X, Z) ?? 0) + .12 * Math.min(0, floor.land(X, Z) + 4) - .02 * i; if (good > most) { most = good; x = X; z = Z; } }
    const h = floor.land(x, z), up = [.30, .72, .16, .5, .9][n % 5];
    return this.goal = { x, z, y: clamp(h + 1.6 + up * (TOP - 1.2 - h - 1.6) * .75, -9, TOP - .6) };
  }
}
