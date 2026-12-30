// A chosen world has its own endless floor. The open atlas still supports
// travelling between layers for scripted journeys.
import { MOON } from '../parts/props-moon';
import { Passage } from './passage';
import { agility, Helm, spring } from '../ride/helm';
import { clamp, mix } from '../ride/sky';
import { CLOUDS, DEEP_FROM, layerAt, layerOf, PLACES, SKY_FROM, UP, wayTo } from './layers';

export interface Floor { land(x: number, z: number): number; /** 0 on the sand .. 1 where things grow. */ lane?(x: number, z: number): number; /** Stone gates: the way leads under the lintel, or over all of it. */ arches?: readonly Gate[]; /** Crescents: the way leads through the hollow. */ moons?: readonly Gate[]; /** False inside a stone gate. */ clear?(x: number, y: number, z: number): boolean }
interface Gate { x: number; y: number; z: number; a: number; s: number }
/** Something to swim around: where it stands and how thick it is, and how high. */
export interface Pillar { x: number; z: number; r: number; top: number }
export interface Stick { x: number; y: number }
/** Metres you stay above the floor, and below the surface as long as nobody leads you through it. */
const CLEAR = 1.15, TOP = UP - 1.1;
/** Radians a second at the most, for the first animal; how steeply it climbs in the water, and through the skin of the sea. */
const QUICK = .78, STEEP = .72, LEAP = .98;
/** So much of a finger's way up or down means: through to the next layer. Less than that is only a little higher or lower. */
const THROUGH = .25;
/** How the sea takes you back, metres a second each second: softer than the earth does. The fastest you ever are, and how high the air carries you. */
const FALL = 5.2, MOST = 8.6, THIN = CLOUDS + 11;
/** In the clouds: how low you sink while nobody leads you down, and where a dive has begun that goes on by itself. */
const DECK = CLOUDS - .9, FALLING = CLOUDS - 3;
const wrap = (a: number) => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));

export class Drive {
  readonly passage = new Passage();
  private world = '';
  private leaping = false;
  /** Enter a world from the whole-ocean view. Only the map changes it. */
  enter(world: string, floor: Floor) {
    this.local(world);
    this.settle(world, floor);
    // The cave mouth faces the landing. A map arrival from the vents
    // must not carry an old bank or heading into a closed wall.
    if (world === 'ice') {
      this.way = .08;
      this.rate = 0;
      this.helm = new Helm();
    }
    this.leaping = false; this.keep = [0, 0];
    this.climb = this.tilt[0] = this.tilt[1] = 0;
    this.idle = 0;
  }
  local(world: string) { this.world = world; this.passage.reset(world); }
  /** Contact with a wall may redirect motion but cannot add speed. */
  limitStep(x: number, y: number, z: number, dt: number) {
    if (this.leaping) return;
    const dx = this.x - x, dy = this.y - y, dz = this.z - z;
    const d = Math.hypot(dx, dy, dz);
    if (d > 4 * dt) {
      const k = 4 * dt / d;
      this.x = x + k * dx; this.y = y + k * dy; this.z = z + k * dz;
    }
  }
  get place() { return this.world; }
  get jumping() { return this.leaping; }
  x = 0; y = -.6; z = 0;
  /** Which way: 0 north, a quarter round east. How steeply up. */
  way = 0; climb = 0;
  /** How fast the way turns now, radians a second, and how fast you are, metres a second. */
  rate = 0; speed = 1.6;
  helm = new Helm();
  /** Where it goes by itself: a place in the water, or the place of a song somebody chose. */
  goal: { x: number; z: number; y: number } | null = null;
  going: string | null = null;
  /** The air carries you: you are up in the sky to stay, not only in a leap. */
  aloft = false;
  private tilt: [number, number] = [0, 0];
  private since = 0; private count = 0; private idle = 0;
  /** Seconds a leap still pushes; how long you have been led down over a floor that ends there, 0..1, and where it goes on. */
  private keep = [0, 0];
  private burst = 0; private down = 0; private inn = 0; private look = 0;

  /** Out of the water, in a leap or flying. */
  get dry(): boolean { return this.y > UP; }
  /** Puts you down in the place of a song. */
  settle(song: string, floor: Floor): void {
    const p = PLACES[song] ?? PLACES.focus, sky = layerOf(song) === 'sky';
    this.x = p.x; this.z = p.z; this.y = sky ? p.y : clamp(floor.land(p.x, p.z) + 2.6, -99, TOP - 1); this.rest();
  }
  /** Whoever was set down somewhere begins there: in the sky it flies, in the sea it swims. */
  rest(): void { this.aloft = this.y > SKY_FROM; this.goal = null; this.going = null; this.burst = this.down = 0; }
  /** Goes to the place of a song, however far, and through whatever lies between. */
  go(song: string | null): void { this.going = song && PLACES[song] ? song : null; this.goal = null; this.idle = 9; }
  /** One strong burst up: out of the water in an arc, if the surface is near. */
  leap(): void { if (this.leaping) return; this.leaping = !!this.world; this.burst = this.aloft ? .7 : this.y > UP - 11 ? 4.5 : 2.4; this.speed = Math.min(MOST, this.speed + 2.4); }

  /** `cruise`: metres a second the music swims. `song`: whose place this is. */
  step(dt: number, o: { stick: Stick | null; cruise: number; size: number; beat: number; song: string; floor: Floor; pillars: readonly Pillar[]; still: number }): void {
    const { floor } = o, quick = agility(o.size, o.beat), dry = this.dry;
    let sx = 0, sy = 0, hurry = 0, goal = o.cruise;
    const world = this.world;
    const point = world ? this.passage.guide(dt, world, floor, this.x, this.z, this.way, goal, !!o.stick) : undefined;
    if (o.stick) {
      this.going = null; this.goal = null; this.idle = 0;
      // The first millimetre is already felt; the middle is gentle, all of it is a tight turn.
      const a = Math.abs(o.stick.x); sx = o.stick.x * (1.10 - 1.35 * a + 1.25 * a * a); sy = o.stick.y; this.keep[0] = sx; this.keep[1] = sy; hurry = Math.hypot(o.stick.x, o.stick.y);
    } else if (world) {
      this.idle += dt;
      // Your hand has gone, but not what it began: the turn and the climb run out by themselves.
      const out = Math.exp(-dt / .75); this.keep[0] *= out; this.keep[1] *= out;
      const route = this.passage.drift(world, this.x, this.z, this.way, point);
      const glide = clamp((this.idle - 1.5) / 3);
      sx = route.turn * glide * o.still + this.keep[0] * (1 - glide);
      sy = (point ? clamp((route.y - this.y) * .20, -.48, .48) * glide : 0) + this.keep[1] * (1 - glide);
      goal *= route.slow;
    } else {
      this.idle += dt; this.since += dt;
      const to = this.aim(o.song, floor), dx = to.x - this.x, dz = to.z - this.z, flat = Math.hypot(dx, dz), off = wrap(Math.atan2(dx, -dz) - this.way), high = to.y - this.y;
      // For a moment after your hand has gone it swims on where you pointed.
      const mine = clamp((this.idle - 1.2) / 2.5), most = this.going ? .5 : .36; sx = clamp(off * .8, -most, most) * mine * o.still; sy = clamp(high * .30, -.55, .55) * (this.idle < 1.2 ? 0 : mine);
      if (this.going) {
        // Another layer: up or down with all its strength, in a wide round if the place is right above or below.
        if (Math.abs(high) > 6) { sy = clamp(high * .2, -1, 1); if (flat < 12) sx = .45; }
        hurry = clamp(Math.max(flat, Math.abs(high)) / 14); goal = Math.max(goal, mix(3, 7.4, clamp(Math.hypot(flat, high) / 60)) * hurry);
      }
    }
    // A flick pushes on for a moment after the water has let you go.
    if (this.burst > 0) { this.burst -= dt; sy = 1; if (dry && !this.aloft) this.burst = Math.min(this.burst, .1); }
    // ---- which layer it is on its way to
    const up = world ? this.burst > 0 : sy > THROUGH, sink = !world && sy < -THROUGH;
    if (!world && up && this.y > SKY_FROM) this.aloft = true;
    if (this.y < (sink ? FALLING : UP) || this.going && layerOf(this.going) !== 'sky' && this.idle > 1.2) this.aloft = false;

    // What stands in the way is passed on its nearer side, in good time.
    const s = Math.sin(this.way), c = Math.cos(this.way);
    for (const p of o.pillars) {
      const dx = p.x - this.x, dz = p.z - this.z, ahead = dx * s - dz * c, beside = dx * c + dz * s, room = p.r + .35 * o.size + 1.5;
      if (ahead < -room || ahead > 7 + this.speed * 2 || this.y > p.top + .8 || Math.abs(beside) > room) continue;
      sx = clamp(sx - (beside > 0 ? 1 : -1) * (1 - Math.abs(beside) / room) * clamp(1.4 - ahead / (7 + this.speed * 2)) * 1.1, -1, 1);
      const d = Math.hypot(dx, dz); if (d < room * .8) { const push = (room * .8 - d) * Math.min(1, dt * 2.2) / Math.max(.1, d); this.x -= dx * push; this.z -= dz * push; }
    }
    // A stone gate: below its lintel until the eye behind you is through as well, or, if you come high enough, over all of it.
    let lintel = 99, over = -99;
    if (this.y < UP) for (const q of floor.arches ?? []) {
      const c_ = Math.cos(q.a), s_ = Math.sin(q.a), X = this.x - q.x, Z = this.z - q.z;
      let near = false; for (const d of [-5, -2.5, 0, 2.5, 5, 7.5, 10]) { const x = X + s * d, z = Z - c * d; if (Math.abs(c_ * x - s_ * z) < .67 * q.s + .6 && Math.abs(s_ * x + c_ * z) < .21 * q.s + 1) { near = true; break; } }
      if (!near) continue;
      const below = q.y + .41 * q.s - 2.1, above = q.y + .77 * q.s + 1.5;
      if (above < TOP && (this.y > q.y + .59 * q.s || below < floor.land(this.x, this.z) + CLEAR)) over = Math.max(over, above); else lintel = Math.min(lintel, below);
    }
    if (this.y < UP) for (const q of floor.moons ?? []) {
      const c_ = Math.cos(q.a), s_ = Math.sin(q.a), X = this.x - q.x, Z = this.z - q.z;
      for (const d of [0, -2.5, -5, 2.5, 5, 7.5, 10]) {
        const x = X + s * d, z = Z - c * d, across = (c_ * x - s_ * z) / q.s; if (Math.abs(s_ * x + c_ * z) > .12 * q.s + 1.3 || Math.abs(across) > .5) continue;
        const { hole } = MOON, half = Math.sqrt(hole.r ** 2 - clamp(across - hole.x, -.76 * hole.r, .76 * hole.r) ** 2);
        over = Math.max(over, q.y + q.s * (hole.y - half) + 1.7); lintel = Math.min(lintel, Math.max(over, q.y + q.s * (hole.y + half) - 2.6)); break;
      }
    }
    // The floor ahead, and a wall that is steeper than you can climb: you go along it while you rise.
    let least = -99, wall = 0;
    if (this.y < UP + 2) {
      for (const d of [0, 1.5, 3.5, 6]) least = Math.max(least, floor.land(this.x + s * d, this.z - c * d) + CLEAR - d * .10);
      for (const d of [6, 10, 15]) wall = Math.max(wall, (floor.land(this.x + s * d, this.z - c * d) + CLEAR - this.y) / d);
      least = Math.max(least, over);
      if (wall > .55) {
        const side = (a: number) => floor.land(this.x + Math.sin(this.way + a) * 9, this.z - Math.cos(this.way + a) * 9), l = side(-1), r = side(1), turn = l === r ? 1 : r < l ? 1 : -1;
        sx = clamp(sx + turn * clamp((wall - .55) * 2), -1, 1);
      }
      // Down over the sand: it is drawn to where the sea goes on down.
      const low = sink && this.y < least + 1.6 && least > DEEP_FROM; this.down = clamp(this.down + (low ? dt * .8 : -dt * 1.5));
      if (this.down > 0 && low) {
        if ((this.look -= dt) < 0) { this.look = .7; this.inn = this.below(floor); }
        const off = wrap(this.inn - this.way), mine = this.down * (1 - .6 * Math.abs(o.stick?.x ?? 0)); sx = clamp(sx + clamp(off * .9, -.62, .62) * mine, -1, 1); goal = Math.max(goal, 5.6 * this.down);
      }
    } else this.down = 0;
    this.helm.step(dt, Math.abs(sx) < .004 && !o.stick ? null : sx, quick);
    this.rate = this.helm.view * QUICK * Math.sqrt(quick) * (.75 + .25 * clamp(this.speed / 3));
    this.way = wrap(this.way + this.rate * dt);

    // ---- up and down
    // Whoever is led swims quicker than the music glides: it answers you.
    if (!world) goal = Math.max(goal, hurry * (2.6 + 1.9 * clamp(o.cruise / 4)));
    let gain = 1.1;
    if (dry && !this.aloft && !up) {
      // A leap: from here on only the sea draws you, and your nose follows the arc.
      const v = Math.max(-MOST * .95, Math.sin(this.climb) * this.speed - FALL * dt), h = Math.max(1.6, Math.cos(this.climb) * this.speed), was = this.climb;
      this.climb = Math.atan2(v, h); this.speed = Math.min(MOST, Math.hypot(v, h)); this.tilt = [this.climb, (this.climb - was) / Math.max(dt, .001)];
    } else {
      let steep = sy * STEEP;
      if (world && this.aloft) {
        steep = clamp(steep, clamp((CLOUDS + 1 - this.y) * .55, -STEEP, .5), clamp((THIN - this.y) * .55, -.5, STEEP));
      } else if (dry) {
        // Between the sea and the clouds it goes one way or the other, never on the spot.
        if (up) steep = Math.max(steep, mix(.42, LEAP, clamp(sy)) * clamp((CLOUDS + 1.5 - this.y) / 6)); else if (sink) steep = Math.min(steep, -mix(.36, 1, clamp(-sy)));
        else if (this.y < DECK) steep = Math.max(steep, clamp((DECK - this.y) * .16, 0, .8));
        steep = Math.min(steep, clamp((THIN - this.y) * .14, -.3, 1));
        if (up || sink || this.y < DECK - 2) { goal = Math.max(goal, sink ? MOST * .9 : MOST * .84); gain = 1.5; } else goal = Math.max(goal * 1.2, 2);
      } else {
        const near = clamp(1 - (UP - this.y) / 7);
        // Close to the surface and led up it gathers speed and stands up steeply; else it levels out below the light.
        if (up && this.y > DEEP_FROM) { steep = mix(steep, mix(.5, LEAP, clamp(sy)), near); goal = Math.max(goal, MOST * .88 * clamp(near * 1.6 + (this.burst > 0 ? .85 : .55))); gain = 2; }
        else if (this.burst > 0 && lintel < 99) { this.burst += dt; goal = Math.max(goal, 3.4); steep = 0; /* out from under the stone first */ }
        else if (this.burst > 0) { goal = MOST * .85; steep = LEAP; gain = 2; }
        else steep = Math.min(steep, clamp((TOP - this.y) * .7, -STEEP, STEEP));
        steep = Math.min(steep, clamp((lintel - this.y) * .9, -STEEP * 1.25, STEEP));
        steep = Math.max(steep, clamp((least - this.y) * .8, -STEEP, wall > .8 ? 1.15 : STEEP));
      }
      spring(this.tilt, steep, (dry ? 2.2 : 2.6) * Math.sqrt(quick), dt); this.climb = this.tilt[0];
      if (!world && !dry) goal *= 1 + .22 * clamp(-this.climb) - .10 * clamp(this.climb);
      this.speed += (Math.min(MOST, goal) - this.speed) * Math.min(1, dt * (goal > this.speed ? gain : dry ? .5 : .75));
    }
    if (world) {
      if (this.leaping && this.burst <= 0 && !dry && (this.aloft || this.climb <= 0)) this.leaping = false;
      if (this.aloft && this.burst <= 0) this.leaping = false;
      if (!this.leaping) this.speed = Math.min(this.speed, 4);
    }
    const flat = Math.cos(this.climb) * this.speed * dt, dx = Math.sin(this.way) * flat, dz = -Math.cos(this.way) * flat, y = this.y + Math.sin(this.climb) * this.speed * dt, foot = (k: number) => Math.min(TOP, floor.land(this.x + dx * k, this.z + dz * k) + CLEAR * .8);
    const hold = 1 - Math.exp(-dt * 14);
    // Against a wall you do not stop: you slide up it, and go on only as far as you have risen.
    const high = Math.max(y, this.y + MOST * dt * .9); let k = 1, h = foot(1);
    if (h > high) { let a = 0, b = 1; for (let i = 0; i < 6; i++) { k = (a + b) / 2; if (foot(k) > high) b = k; else a = k; } k = a; h = foot(a); }
    this.x += dx * k; this.z += dz * k; this.y = Math.max(y, Math.min(h, high));
    // Whatever pushes you there, you slide round a pillar and never into it.
    for (const p of o.pillars) { const X = this.x - p.x, Z = this.z - p.z, d = Math.max(.01, Math.hypot(X, Z)), room = p.r + .5 + .12 * o.size; if (d < room && this.y < p.top + .3) { const out = (room - d) * hold / d; this.x += X * out; this.z += Z * out; } }
    if (floor.clear && !(floor.clear(this.x, this.y + .9, this.z) && floor.clear(this.x, this.y - .3, this.z))) for (let i = 1; i < 9; i++) {
      const up = floor.clear(this.x, this.y + .9 + i * .5, this.z) && floor.clear(this.x, this.y - .3 + i * .5, this.z), sunk = this.y - i * .5 > floor.land(this.x, this.z) + CLEAR && floor.clear(this.x, this.y + .9 - i * .5, this.z);
      if (up || sunk) { this.y += (sunk ? -1 : 1) * Math.min(i * .5, 3.2 * dt); break; }
    }
    if (world && !this.leaping) {
      this.y = this.aloft ? clamp(this.y, CLOUDS + .25, THIN) : Math.min(TOP, this.y);
    }
    if (this.going) { const [dx, dz] = wayTo(this.going, this.x, this.z); if (Math.hypot(dx, dz) < 9 && layerAt(this.y) === layerOf(this.going) && Math.abs(this.climb) < .5) this.going = null; }
  }

  /** The nearest way into the deep, as a direction: where the floor falls away. */
  private below(floor: Floor): number {
    let best = this.x - 250 * Math.round(this.x / 250) > 0 ? -Math.PI / 2 : Math.PI / 2, most = 0;
    for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; for (const r of [12, 25, 45, 70, 100]) { const h = floor.land(this.x + Math.sin(a) * r, this.z - Math.cos(a) * r), good = clamp(DEEP_FROM - h, 0, 16) / (r + 12); if (good > most) { most = good; best = a; } } }
    return best;
  }

  /** Where to, when nobody leads it: from one spot of this place to the next, now low between the gardens, now high in the light. */
  private aim(song: string, floor: Floor): { x: number; z: number; y: number } {
    if (this.going) {
      const [dx, dz] = wayTo(this.going, this.x, this.z), to = layerOf(this.going), h = floor.land(this.x, this.z);
      let x = this.x + dx, z = this.z + dz;
      // Out of the deep it rises first, along the canyon, and only then goes over its edge.
      if (to !== 'deep' && this.y < -5 && h < DEEP_FROM) { x = this.x + Math.sin(this.way) * 9; z = this.z - Math.cos(this.way) * 9; }
      return { x, z, y: to === 'sky' ? CLOUDS + .6 : to === 'deep' ? h + 3 : h < DEEP_FROM ? 0 : Math.min(TOP - 1.5, h + 2.8) };
    }
    const layer = this.aloft ? 'sky' : layerAt(this.y) === 'deep' ? 'deep' : 'shelf', g = this.goal, home = PLACES[song] && layerOf(song) === layer ? song : 'focus', [hx, hz] = layerOf(home) === layer ? wayTo(home, this.x, this.z) : [0, 0];
    if (g && this.since < 45 && Math.hypot(g.x - this.x, g.z - this.z) > 4.5) return g;
    this.since = 0;
    // A wide round through the place, one spot after the other, so you see all of it and never turn on the spot.
    const n = this.count++; let x = this.x, z = this.z, most = -99;
    // Of a few spots the one where most grows: on the shelf hardly ever out over the empty deep, and down there never up onto its walls.
    for (let i = 0; i < 6; i++) {
      const a = n * 1.42 + .7 + (i - 2.5) * .28, r = (layer === 'sky' ? 1.3 : 1) * (8 + 15 * ((n * .618 + i * .37) % 1)), X = this.x + hx + Math.sin(a) * r, Z = this.z + hz - Math.cos(a) * r, h = floor.land(X, Z);
      const good = (layer === 'deep' ? -.05 * h : layer === 'sky' ? 0 : (floor.lane?.(X, Z) ?? 0) + .12 * Math.min(0, h + 4)) - .02 * i; if (good > most) { most = good; x = X; z = Z; }
    }
    const h = floor.land(x, z), up = [.30, .72, .16, .5, .9][n % 5];
    const y = layer === 'sky' ? CLOUDS - .3 + up * 2.6 : layer === 'deep' ? Math.min(DEEP_FROM - 3, h + 2 + up * 14) : clamp(h + 1.6 + up * (TOP - 1.2 - h - 1.6) * .75, -9, TOP - .6);
    return this.goal = { x, z, y };
  }
}
