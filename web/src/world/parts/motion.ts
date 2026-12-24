// How a player animal moves. Everything here steers: an animal swims along its own nose, turns with weight,
// banks and curves its spine into the turn. Music never sets a position. It feeds a slow "energy" that
// changes pace, effort and which behaviour comes next.
import type { SongSection } from '../../dsp/score';
import { type V3, add, clamp, cross, dot, len, norm, scale, smooth, sub } from '../math';

export type Kind = 'cruise' | 'soar' | 'play' | 'hunt' | 'flit' | 'drift' | 'school';
export type Act = 'cruise' | 'near' | 'dive' | 'rise' | 'circle' | 'roll' | 'gather' | 'rest';

export interface Style {
  kind: Kind;
  /** Cruising speed in units a second. */
  speed: number;
  /** Half width, height and depth of the home range. */
  range: V3;
  /** Fastest turn, radians a second. */
  turn: number;
  acts: Act[];
  leap?: { rise: number; seconds: number; rest: number };
}

const style = (kind: Kind, speed: number, range: V3, turn: number, acts: Act[], leap?: Style['leap']): Style => ({ kind, speed, range, turn, acts, leap });
const LARGE: Act[] = ['cruise', 'rise', 'near', 'cruise', 'dive'];

const STYLES: Record<string, Style> = {
  spermWhale: style('cruise', 1.9, [1, 3.4, 9], .3, ['cruise', 'near', 'dive', 'rise', 'roll']),
  blueWhale: style('cruise', 2.1, [1, 3, 10], .27, LARGE),
  humpback: style('cruise', 2.3, [1, 2.8, 9], .36, ['cruise', 'near', 'roll', 'dive', 'rise'], { rise: 7.5, seconds: 5.6, rest: 34 }),
  babyHumpback: style('cruise', 2.6, [1, 3.6, 9], .46, ['cruise', 'roll', 'near', 'rise', 'dive']),
  whaleShark: style('cruise', 2.2, [1, 2.8, 10], .32, LARGE),
  manta: style('soar', 2.7, [.92, 3.4, 9], .5, ['cruise', 'circle', 'near', 'rise', 'roll', 'dive']),
  batRay: style('soar', 2.6, [.9, 3.3, 9], .62, ['cruise', 'circle', 'rise', 'near', 'dive']),
  eagleRay: style('soar', 3.1, [1, 3.6, 10], .6, ['cruise', 'near', 'circle', 'rise', 'dive']),
  turtle: style('cruise', 1.9, [.82, 3.6, 8], .4, ['cruise', 'rise', 'near', 'dive']),
  seal: style('play', 3.7, [.86, 3.2, 8], .82, ['cruise', 'roll', 'dive', 'circle', 'rise', 'near']),
  seaLion: style('play', 4.2, [.9, 3.4, 8], 1, ['roll', 'circle', 'near', 'dive', 'cruise', 'rise']),
  dolphin: style('play', 5.8, [1, 2.4, 9], .9, ['cruise', 'near', 'circle', 'dive'], { rise: 6.4, seconds: 2.5, rest: 7 }),
  sailfish: style('hunt', 5.6, [1.1, 2.6, 11], .85, ['cruise', 'circle', 'near', 'dive', 'rise']),
  flyingFish: style('hunt', 5.2, [1, 1.2, 7], 1.2, ['cruise', 'near', 'circle'], { rise: 4.2, seconds: 2.1, rest: 5 }),
  parrotfish: style('flit', 1.9, [.75, 2.6, 5], 1.3, ['cruise', 'dive', 'near', 'rise']),
  clownfish: style('flit', 1.7, [1.9, 1.1, 1.7], 2.6, ['cruise', 'gather']),
  garibaldi: style('flit', 2, [.8, 3.4, 5], 1.5, ['cruise', 'rise', 'near', 'dive']),
  wrasse: style('flit', 2.4, [.86, 3.6, 6], 1.7, ['cruise', 'dive', 'near', 'rise', 'gather']),
  butterflyfish: style('flit', 1.7, [.82, 3.4, 5], 1.6, ['cruise', 'gather', 'near', 'rise']),
  jelly: style('drift', .6, [.5, 4.6, 4], .1, ['cruise', 'rise', 'gather', 'dive']),
  combJelly: style('drift', .55, [.5, 4, 4], .1, ['cruise', 'rise', 'dive']),
  siphonophore: style('drift', .5, [.4, 3, 4], .06, ['cruise', 'near', 'rise']),
  angler: style('cruise', .85, [.5, 1.5, 4], .4, ['cruise', 'near', 'rise']),
  seaOtter: style('drift', .5, [.45, .5, 3], .1, ['cruise', 'roll']),
  school: style('school', 3, [.92, 3.6, 8], .75, ['cruise', 'circle', 'near', 'rise', 'circle', 'dive']),
};
/** What each kind of swimmer likes to do in each part of a song. An animal only ever does what its own species can. */
const SCENES: Record<Kind, Record<SongSection, Act[]>> = {
  cruise: { start: ['cruise', 'near'], grow: ['rise', 'near', 'cruise'], big: ['near', 'roll', 'rise', 'circle'], settle: ['dive', 'cruise'] },
  soar: { start: ['cruise', 'near'], grow: ['circle', 'rise', 'near'], big: ['near', 'roll', 'circle', 'rise'], settle: ['dive', 'cruise'] },
  play: { start: ['cruise', 'near'], grow: ['circle', 'near', 'rise'], big: ['roll', 'near', 'circle', 'rise'], settle: ['dive', 'cruise'] },
  hunt: { start: ['cruise'], grow: ['near', 'circle'], big: ['circle', 'near', 'rise'], settle: ['cruise', 'dive'] },
  flit: { start: ['cruise', 'near'], grow: ['rise', 'near'], big: ['gather', 'near', 'rise'], settle: ['dive', 'cruise'] },
  drift: { start: ['cruise'], grow: ['rise', 'near'], big: ['gather', 'near', 'roll'], settle: ['dive', 'cruise'] },
  school: { start: ['cruise'], grow: ['circle', 'rise'], big: ['circle', 'near', 'circle'], settle: ['dive', 'cruise'] },
};

/** The part an animal has in one song, where the song asks for more than its kind would do anyway. */
const STORY: Record<string, Record<string, Partial<Record<SongSection, Act[]>>>> = {
  // The whale glides close, then sinks for good; the lamp of the angler is the last light left.
  sleep: {
    spermWhale: { start: ['cruise', 'near'], grow: ['near', 'cruise'], big: ['near', 'roll', 'cruise'], settle: ['dive', 'rest'] },
    lantern: { grow: ['circle'], big: ['circle', 'near'], settle: ['rest', 'dive'] },
    angler: { start: ['cruise'], big: ['cruise', 'near'], settle: ['near', 'rest'] },
  },
  // A cradle: the calf rolls and sways, then sleeps.
  lullaby: {
    babyHumpback: { grow: ['near', 'roll'], big: ['roll', 'near', 'circle'], settle: ['rest'] },
    jelly: { grow: ['rise', 'gather'], big: ['gather', 'near'], settle: ['rest', 'cruise'] },
    combJelly: { grow: ['near', 'rise'], big: ['near'], settle: ['rest', 'dive'] },
  },
  hibernation: { siphonophore: { start: ['cruise'], grow: ['near', 'cruise'], big: ['near'], settle: ['rest', 'cruise'] }, lantern: { settle: ['rest'] } },
  // Everything goes round you.
  odyssey: {
    blueWhale: { start: ['cruise', 'circle'], grow: ['circle', 'near'], big: ['circle', 'near', 'circle'], settle: ['circle', 'dive'] },
    fireflySquid: { start: ['circle'], settle: ['cruise', 'dive'] },
  },
  // Rises, then holds steady.
  study: { seal: { grow: ['near', 'circle'], big: ['roll', 'near', 'circle'], settle: ['cruise', 'near', 'circle'] }, sardine: { settle: ['circle', 'cruise'] } },
  relax: { seaOtter: { grow: ['roll', 'cruise'], big: ['roll'], settle: ['rest'] }, batRay: { grow: ['circle', 'near'], big: ['near', 'circle', 'rise'], settle: ['rest', 'dive'] } },
  rain: { seal: { start: ['rest', 'cruise'], grow: ['near', 'cruise'], big: ['circle', 'near', 'roll'], settle: ['rest', 'near'] } },
  // Play, hide from the storm, come back with the sun.
  nature: { seaLion: { grow: ['roll', 'near', 'circle'], big: ['dive', 'circle'], settle: ['rise', 'near', 'roll'] }, silverside: { big: ['dive', 'circle'], settle: ['rise', 'circle', 'near'] } },
  focus: {
    manta: { grow: ['near', 'circle'], big: ['near', 'roll', 'circle'], settle: ['cruise', 'circle', 'near'] },
    parrotfish: { settle: ['cruise', 'near'] },
  },
  deeperfocus: { whaleShark: { grow: ['cruise', 'near', 'rise'], big: ['near', 'circle', 'cruise'], settle: ['cruise', 'near'] }, tang: { grow: ['cruise', 'rise'], big: ['cruise', 'near'], settle: ['cruise'] } },
  // Climb, rest, climb: the whole reef goes up with the turtle.
  uplift: {
    turtle: { start: ['cruise', 'near'], grow: ['rise', 'near'], big: ['rise', 'near', 'circle'], settle: ['rest', 'cruise'] },
    butterflyfish: { grow: ['rise', 'gather'], big: ['rise', 'gather'] },
    wrasse: { grow: ['circle', 'rise'], big: ['circle', 'rise', 'near'] },
  },
  recovery: { eagleRay: { grow: ['circle', 'near'], big: ['near', 'circle'], settle: ['rest'] } },
  move: { dolphin: { grow: ['near', 'circle'], big: ['near', 'circle'], settle: ['cruise', 'dive'] }, sailfish: { big: ['circle', 'near'], settle: ['cruise'] } },
  wake: { turtle: { start: ['rest'], grow: ['rise', 'cruise'], big: ['rise', 'near', 'circle'] }, silverside: { start: ['rest'], grow: ['cruise', 'circle'] } },
  ocean: { humpback: { grow: ['rise', 'cruise'], big: ['near', 'roll'], settle: ['dive', 'rest'] } },
  skipping: { flyingFish: { settle: ['rest', 'cruise'] }, sardine: { settle: ['dive', 'rest'] } },
};
/** A round of light that swims about the middle of the view, or rows that keep the beat: how a shoal draws the song. */
export const FIGURES: Record<string, Record<string, 'ring' | 'rows'>> = {
  odyssey: { fireflySquid: 'ring', lantern: 'ring' },
  deeperfocus: { tang: 'rows' },
};

export const styleOf = (id: string, school: boolean): Style => (!school && STYLES[id]) || STYLES.school;
export const storyOf = (stage: string | undefined, id: string) => STORY[stage ?? '']?.[id];

/** Smooth value noise in -1..1: a slow, never repeating drift with continuous speed. */
export function drift(seed: number, t: number): number {
  const i = Math.floor(t), u = t - i;
  const at = (n: number) => { const s = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; };
  const k = u * u * u * (u * (u * 6 - 15) + 10);
  return at(i) + (at(i + 1) - at(i)) * k;
}

/** One behaviour's pull on the route. All of them are eased, so one flows into the next. */
interface Shape { lift: number; reach: number; tight: number; pace: number }
const SHAPES: Record<Act, Shape> = {
  cruise: { lift: 0, reach: 0, tight: 1, pace: 1 },
  near: { lift: -.35, reach: 8, tight: .8, pace: 1.12 },
  dive: { lift: -1.4, reach: -2, tight: 1, pace: 1.18 },
  rise: { lift: 1.3, reach: 2, tight: .9, pace: .92 },
  circle: { lift: .2, reach: 1, tight: .5, pace: 1.06 },
  roll: { lift: .3, reach: 4, tight: .9, pace: 1.12 },
  gather: { lift: .4, reach: 3, tight: .55, pace: 1 },
  rest: { lift: -.6, reach: 0, tight: .35, pace: .3 },
};

/** A group's shared state of mind: where on its route it is, and what it is doing there. */
export class Intent {
  angle: number;
  energy = 0;
  act: Act = 'cruise';
  /** 0..1 through a slow barrel roll, 1 when not rolling. */
  roll = 1;
  /** Seconds into the current leap, or -1. */
  leap = -1;
  /** A slow swell of the fins that follows the phrase, never faster than a real stroke. */
  stroke = 0;
  private drive = 0;
  private strokeAge = 9;
  private rested: number;
  private actAge = 0;
  private hold: number;
  private step = 0;
  private wantLeap = false;
  private acts: Act[];
  private section?: SongSection;
  /** How full the song is, 0..1. A quiet song is a slow one. */
  full = .5;
  /** Where the music is going, -1 sinking to 1 climbing, already eased. Everyone swims a little with it. */
  rise = 0;
  shape: Shape = { ...SHAPES.cruise };

  constructor(readonly style: Style, readonly seed: number, private readonly story: Partial<Record<SongSection, Act[]>> = {}) {
    this.acts = style.acts;
    this.angle = seed * 2.4;
    this.hold = 7 + 4 * (.5 + .5 * drift(seed, 3.3));
    this.rested = style.leap ? style.leap.rest : 0;
  }

  /** The song moved on: this animal begins what it does in that part of it. */
  scene(section: SongSection): void {
    if (this.section === section) return;
    this.section = section;
    const able = this.story[section] ?? SCENES[this.style.kind][section].filter(act => this.style.acts.includes(act));
    this.acts = able.length ? able : ['cruise'];
    // Neighbours turn one after another, never all on the same moment.
    this.hold = Math.min(this.hold, this.actAge + 1 + 3 * (.5 + .5 * drift(this.seed + 7, this.step + 2.5)));
  }

  /** A musical note: a touch of energy. Light answers every note; a body only ever answers the phrase. */
  note(): void {
    this.drive = Math.min(1, this.drive + .12);
    if (this.strokeAge > 5) this.strokeAge = 0;
  }

  /** A finger on it: it wakes up at once. */
  notice(): void { this.drive = 1; this.energy = Math.max(this.energy, .7); }

  /** The music reached a big moment. Those that can leap do, the rest come alive and turn. */
  celebrate(leaps = true): void {
    if (this.style.leap && this.rested < this.style.leap.rest * .6) { this.drive = 1; return; }
    this.perform(leaps);
  }

  /** Asked by hand, or by a big moment: a leap where there is air above, otherwise a slow roll or a new line. */
  perform(leaps = true): void {
    this.drive = 1;
    if (leaps && this.style.leap && this.leap < 0) { this.wantLeap = true; return; }
    if (this.style.kind !== 'drift' && this.style.kind !== 'flit' && this.roll >= 1) this.roll = 0;
    else this.next();
  }

  private next(): void {
    const { acts } = this;
    this.step += 1 + (drift(this.seed + 5, this.step + .5) > .35 ? 1 : 0);
    this.act = acts[this.step % acts.length];
    this.actAge = 0;
    this.hold = 9 + 5 * (.5 + .5 * drift(this.seed + 1, this.step * 1.7));
    if (this.act === 'roll') this.roll = 0;
  }

  advance(dt: number): void {
    this.actAge += dt; this.strokeAge += dt; this.rested += dt;
    if (this.actAge > this.hold) this.next();
    this.drive *= Math.exp(-dt / 2.4);
    this.energy += (this.drive - this.energy) * (1 - Math.exp(-dt * 1.5));
    this.stroke = this.strokeAge < 3.4 ? Math.sin(Math.PI * this.strokeAge / 3.4) ** 2 : 0;
    const to = SHAPES[this.act], k = 1 - Math.exp(-dt * .55);
    for (const key of ['lift', 'reach', 'tight', 'pace'] as const) this.shape[key] += (to[key] - this.shape[key]) * k;
    if (this.roll < 1) this.roll = Math.min(1, this.roll + dt / (this.style.kind === 'play' ? 2.6 : 5.5));
    if (this.leap >= 0) {
      this.leap += dt;
      if (this.leap > this.style.leap!.seconds + 1.6) { this.leap = -1; this.rested = 0; }
    }
  }

  get pace(): number { return this.shape.pace * (.62 + .5 * this.full + .3 * this.energy + .24 * this.rise) * (1 + .1 * drift(this.seed + 9, this.angle * 1.3)); }

  /** Whether a leap asked for by the music begins now. */
  launch(): boolean {
    if (!this.wantLeap || this.leap >= 0) return false;
    this.wantLeap = false; this.leap = 0;
    return true;
  }

  /** A point `ahead` radians further along a loop that keeps changing its own outline. */
  route(centre: V3, reach: number, ahead = 0): V3 {
    const { range, kind } = this.style, s = this.shape, a = this.angle + ahead, n = this.seed;
    // Climbing, they draw together and go up; sinking, they spread and go down.
    const rx = (kind === 'flit' && range[0] > 1.5 ? range[0] : range[0] * reach) * s.tight * (1 - .22 * this.rise), rz = range[2] * (.45 + .55 * s.tight);
    // Slide between an open loop and a figure of eight as the route goes on.
    const eight = smooth(-.25, .55, drift(n + 2, a * .13));
    const x = Math.sin(a) + .2 * drift(n + 3, a * .43);
    const z = Math.cos(a) * (1 - eight) + Math.sin(2 * a) * eight * .8 + .24 * drift(n + 4, a * .37);
    const y = .7 * Math.sin(a * .63 + n) + .75 * drift(n + 6, a * .31) + s.lift + .85 * this.rise;
    // The view narrows toward the viewer, so a close pass is also a more central one.
    const depth = rz * z + s.reach, near = clamp(1 - depth / 40, .45, 1.35);
    return [centre[0] + rx * x * near, centre[1] + range[1] * y * Math.min(1, near), centre[2] + depth];
  }

  /** Radians of the route covered in one second at cruising speed. */
  rate(reach: number): number {
    const { range, speed } = this.style;
    return speed / Math.max(3, (range[0] * reach + range[2]) * .5 * (.35 + .65 * this.shape.tight));
  }
}

export interface Body { pos: V3; dir: V3; roll: number; bend: number; yawRate: number; pitchRate: number; speed: number; effort: number }

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * Swims `b` toward a goal. It can only move along its nose: to reach something behind it, it has to come about.
 * `chase` (0..1) is how urgently it follows a finger or leaves; it turns and sprints harder then.
 */
export function swim(b: Body, goal: V3, speed: number, turn: number, length: number, dt: number, chase = 0, arrive = 2, gentle = false): void {
  const to = sub(goal, b.pos), d = len(to);
  const flat = Math.hypot(to[0], to[2]);
  const yaw = Math.atan2(b.dir[2], b.dir[0]), pitch = Math.asin(clamp(b.dir[1], -1, 1));
  // Close to the goal the heading matters less than staying calm, so ease off instead of circling a point.
  const care = clamp(d / (length * .3 + .4));
  const yawError = wrap(Math.atan2(to[2], to[0]) - yaw) * care;
  const pitchError = clamp(Math.atan2(to[1], Math.max(flat, d * .35)), -.95, .95) * care - pitch;
  // A hurry makes a seal whip round. A whale stays a whale: it comes about first and sprints after.
  const nimble = clamp((turn - .15) / .6);
  const limit = turn * (1 + 3 * chase * nimble);
  const inertia = 1 - Math.exp(-dt * (2.2 + 5 * chase));
  // A moving cleaning station or feeding target can pass behind a fish.
  // Limit angular acceleration even when the shortest turn changes sign.
  const yawStep = (clamp(yawError * (1.1 + 2.4 * chase), -limit, limit) - b.yawRate) * inertia;
  const pitchStep = (clamp(pitchError * (1 + 2 * chase), -limit * .75, limit * .75) - b.pitchRate) * inertia;
  const fraction = gentle ? Math.min(1, 6 * dt / Math.max(.00001, Math.hypot(yawStep, pitchStep))) : 1;
  b.yawRate += yawStep * fraction;
  b.pitchRate += pitchStep * fraction;
  const heading = yaw + b.yawRate * dt, slope = clamp(pitch + b.pitchRate * dt, -1.1, 1.1);
  b.dir = [Math.cos(heading) * Math.cos(slope), Math.sin(slope), Math.sin(heading) * Math.cos(slope)];
  // Slow into a sharp turn, sprint when far behind.
  const facing = .5 + .5 * Math.cos(yawError), glide = .45 * (1 - .85 * chase * (1 - nimble));
  const want = speed * clamp(d / arrive, chase ? .04 : .32, 1.7 + 4.2 * chase) * (glide + (1 - glide) * facing ** (1 + 2 * chase * (1 - nimble)));
  const before = b.speed;
  const step = (want - b.speed) * (1 - Math.exp(-dt * (.9 + 4 * chase)));
  b.speed += gentle ? clamp(step, -6 * dt, 6 * dt) : step;
  b.pos = add(b.pos, scale(b.dir, b.speed * dt));
  const push = clamp((want - before) / Math.max(.3, speed), -.6, 1);
  b.effort += (clamp(.62 + .8 * push + .5 * Math.abs(b.yawRate) / Math.max(.1, turn) * .5, .3, 1.7) - b.effort) * (1 - Math.exp(-dt * 1.4));
  const curve = clamp(b.yawRate * length / (2 * Math.max(.6, b.speed)), -.3, .3);
  b.bend += (curve - b.bend) * (1 - Math.exp(-dt * 2.4));
  const bank = clamp(b.yawRate * (.5 + b.speed * .16), -.75, .75);
  b.roll += (bank - b.roll) * (1 - Math.exp(-dt * 1.9));
}

/**
 * Keeps `b` on the small loop of its own place. `loop` is the point on the loop and `along` how that point moves.
 * It glides there from anywhere and never overshoots; only then does it turn along the loop.
 */
export function dwell(b: Body & { vel?: V3 }, loop: V3, along: V3, most: number, turn: number, length: number, dt: number): void {
  const to = sub(loop, b.pos), d = len(to), v = b.vel ?? scale(b.dir, b.speed);
  const pull = scale(to, Math.min(.95, most / Math.max(d, 1e-3)));
  const want = add(pull, along), next = b.vel = add(v, scale(sub(want, v), 1 - Math.exp(-dt * 2.6)));
  b.pos = add(b.pos, scale(next, dt));
  const speed = len(next), away = smooth(.4, 2.5, d), way = add(scale(next, away), scale(along, 1 - away));
  const flat = Math.hypot(way[0], way[2]), yaw = Math.atan2(b.dir[2], b.dir[0]);
  const error = flat > .02 ? wrap(Math.atan2(way[2], way[0]) - yaw) : 0, limit = Math.max(.32, turn);
  b.yawRate += (clamp(error * 1.3, -limit, limit) - b.yawRate) * (1 - Math.exp(-dt * 2.4));
  const pitch = Math.asin(clamp(b.dir[1], -1, 1)), rise = clamp(Math.atan2(way[1], Math.max(flat, .5)), -.6, .6);
  const slope = pitch + (rise - pitch) * (1 - Math.exp(-dt * 1.4)), heading = yaw + b.yawRate * dt;
  b.dir = [Math.cos(heading) * Math.cos(slope), Math.sin(slope), Math.sin(heading) * Math.cos(slope)];
  b.pitchRate = 0; b.speed = speed;
  b.effort += (clamp(.5 + .12 * speed, .5, 1.3) - b.effort) * (1 - Math.exp(-dt * 1.4));
  b.bend += (clamp(b.yawRate * length / (2 * Math.max(1.5, speed)), -.3, .3) - b.bend) * (1 - Math.exp(-dt * 2.4));
  b.roll += (clamp(b.yawRate * .6, -.5, .5) - b.roll) * (1 - Math.exp(-dt * 1.9));
}

/** Tilts a flat animal so its back or belly, not its edge, turns to the viewer. */
export function present(dir: V3, pos: V3, cam: V3, amount: number): number {
  const side = norm(cross(dir, [0, 1, 0]));
  return amount * dot(side, norm(sub(cam, pos)));
}

/** Where a leaping animal is above its entry line, 0..1, and how far along (smooth at the water, so no snap). */
export function arc(age: number, seconds: number): number {
  return age <= 0 || age >= seconds ? 0 : Math.sin(Math.PI * age / seconds) ** 1.5;
}

/** The path a school's leader has swum. Fish further back follow the same water round each bend. */
export class Trail {
  private points: V3[] = [];
  static readonly step = .6;
  clear(): void { this.points = []; }
  push(p: V3): void {
    const last = this.points[0];
    if (last && len(sub(p, last)) > 12) this.points = [];
    if (!this.points.length || len(sub(p, this.points[0])) >= Trail.step) {
      this.points.unshift([...p]);
      if (this.points.length > 48) this.points.pop();
    }
  }
  /** The point `back` units behind the leader at `p`, and the way the water ran there. */
  at(p: V3, dir: V3, back: number): { p: V3; dir: V3 } {
    if (back <= 0 || this.points.length < 2) return { p: add(p, scale(dir, -back)), dir };
    let from = p, left = back;
    for (const q of this.points) {
      const gap = len(sub(from, q));
      if (gap > 1e-4) {
        const way = scale(sub(from, q), 1 / gap);
        if (gap >= left) return { p: add(from, scale(way, -left)), dir: way };
        left -= gap;
      }
      from = q;
    }
    const n = this.points.length, way = norm(sub(this.points[n - 2], this.points[n - 1]));
    return { p: add(from, scale(way, -left)), dir: way };
  }
}
