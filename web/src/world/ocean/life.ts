import { foresee, makeRoom, share, shoulder } from './room';
import type { SoundAnimal } from './ensemble';
// Who lives around you. Four families, and each of them is one part of the music: turned up it comes closer and brings more of its kind,
// turned down it swims off into the haze. And others who only pass by, one after the other. Nobody hangs on a string: everyone swims by its
// own strokes, turns no faster than it can, bends into its turns, beats and glides, keeps clear of the others, and answers a touch the way
// its kind does. The stream that carries you carries them too, so they need not hurry after you: they have time to swim about, across the
// open water before you, side by side, in schools and in pairs.
import type { V3 } from '../math';
import type { Value } from '../ride/gl';
import { clamp, ease, mix } from '../ride/sky';
import { type Gait, gaitOf, hubsOf, type Moves } from './gaits';
import { type Answer, CAST, type Family, GUESTS, KIND, SEAL, type Species } from './kinds';
import { CLOUDS, UP } from './layers';

export { type Answer, CAST, type Family, KIND, type Species } from './kinds';
/** What a part is called, deep to bright. */
export const PART = ['deep', 'soft', 'bells', 'bright'] as const;

/** How many of a kind there are at a level of 0..2. Turned all the way down one stays, far off, so that it can be called back. */
export const amount = (level: number, many: number) => level < 0 ? 0 : Math.max(1, Math.round(many * (level <= 1 ? level : 1 + (level - 1) * 1.6)));

// Only the initial entrances use these bearings. Routes interpolate through
// different depths, speeds and headings from their first stroke.
const ENTRY = [-1, 1, -1, 1];
export interface Animal {
  sound?: SoundAnimal;
  wing: number;
  id: number; kind: Species; band: number; nth: number;
  /** It only passes by: it has no part, but it plays when you touch it. */
  guest: boolean;
  /** Metres east, up, south. Which way it looks, how steeply, how far it leans, how fast it swims through the water and how fast it turns. */
  p: V3; way: number; climb: number; bank: number; speed: number; rate: number; tail: number;
  /** Where its body and its fins are in their strokes, and how hard it works, 0 gliding .. 1.6. */
  stroke: number; beat: number; effort: number;
  /** Seconds since it was touched, below 0: not. To which side it breaks away. */
  hit: number; dir: number;
  /** An extra roll about its own length, and how far it stands on end. */
  roll: number; loop: number;
  /** 0..1: fins laid back, the squeeze of a jet, arms or wings open, rolled up; and how far down its body the light of a touch has run, 1 it is over. */
  laid: number; squeeze: number; spread: number; curl: number; light: number;
  leaving: boolean; age: number; glow: number; seed: number;
  /** A finger leads it: to the right, up and behind, seen from you. */
  hand: V3 | null;
  /** The one it swims with, and for how long still, in seconds. */
  mate: number; round: number;
  /** So many seconds it still dives before it swims off; so many it looks at you; and a small hop in the time of a rhythm, 1 now .. 0. */
  dive: number; looks: number; nudge: number;
  /** It is above the skin of the sea, or of the clouds. */
  over: boolean;
  /** How much of the way from you to its place is open water, 1 all of it .. .3, as it is and as the animal follows it. */
  open: number; free: number;
  /** The place it heads for, seen from you, and how fast that place moves; and how far it has given way there to somebody else. */
  goal: V3; gv: V3; yields: V3; /** How much of the stream it lets go by to fall back, 0 .. .35. */ lag: number;
  /** How it really moves through the world, metres a second, and where it was a moment ago. How much of your stream carries it, how high the ground under it is. */
  v: V3; flown: V3; carry: number; low: number;
  /** It strokes now, or it glides. A note of its own is a stronger stroke, 1 now .. 0, and before this time there is no other one. How far it has gathered itself for something. */
  working: boolean; accent: number; /** How bright its own note makes it: it grows to that softly, as a breath. */ rise: number; sung: number; coil: number; /** A finger has just landed on it, 1 now .. 0. */ felt: number;
  /** Where its head turns: to its right and up, in radians, and until when. After whom: the number of an animal, or -1 for you. Before `shy` it looks after nobody of its own accord. */
  heed: V3; minds: number; shy: number;
  /** How a bell leans, east and south. */
  tip: [number, number]; /** What trails from it, drawn out behind its way: right, up, behind as you see it. */ trail: V3;
  /** For the shader: written anew with every picture, never made anew. */
  m: Moves; u: Record<string, Value> & { C: V3; M: number[]; S: number; arc: V3; lift: number[]; ph: number };
}
/** How long each answer takes, in seconds. */
export const LASTS: Record<Answer, number> = { dart: 2.4, loop: 4.4, swoop: 3.4, bow: 4.6, spin: 3.6, chase: 3.8, back: 4.4, pass: 6.5, breach: 4.4, spyhop: 6, ink: 3.6, pulse: 3.4, curl: 3.2, school: 3.4, glide: 4.6, tilt: 5.6, lure: 5, hover: 3.2, soar: 5.6 };
/** These turn all the way round: another touch meanwhile must not begin them again from the start. */
const WHOLE = new Set<Answer>(['loop', 'spin', 'breach', 'back', 'spyhop']);
export interface Around {
  x: number; y: number; z: number; way: number; climb: number; speed: number; /** How fast you turn, radians a second. */ turn?: number; /** 0..1: so much grows here that they keep closer. */ dense?: number;
  /** Half of what you see to the sides, in metres for every metre ahead. */ wide: number; /** Half the span of the wings that carry you, in metres; 0 if it has none. */ span?: number;
  /** School size follows the stream independently of the player trim. */ density?: number;
  /** 0..2, how loud each part is. */ levels: readonly number[];
  /** 0..1, how strongly each family's own notes sound now. */ notes: readonly number[];
  /** 0 calm .. 1 full; 0..1 everybody rests; 1 or less for those who want little motion. */ full: number; rest: number; still: number;
  floor: { land(x: number, z: number): number };
  parcel?: Float32Array;
  eye?: readonly number[];
  view?: readonly number[];
  vertical?: number;
  /** You fly over the clouds: up there they are the floor, and there is no surface over anybody. */ sky?: boolean;
  /** This body has been made. Who passes by comes only then. */ has?(id: string): boolean;
}
const wrap = (a: number) => a - 2 * Math.PI * Math.round(a / (2 * Math.PI)), TAU = 2 * Math.PI;
const NONE: readonly Family[] = [], NOBODY: readonly string[] = [];
const still = (k: Species) => k.way === 'drift' || k.way === 'stand';
/** Among themselves these keep close, like one body. */
const flock = (k: Species) => k.many >= 6;
/** Which part's voice somebody has who only passes by: the larger, the deeper. */
const voiceOf = (k: Species) => k.size > 2.2 ? 0 : k.size > 1.3 ? 1 : k.size > .7 ? 2 : 3;

/** What an animal wants to do now. One for all of them, one after the other: nothing is made anew while they swim. */
const I = { x: 0, y: 0, z: 0, push: 1, quick: 1, roll: 0, loop: 0, face: NaN, slow: 0, laid: 0, squeeze: 0, spread: 0, curl: 0 };

/** How far each way of swimming lies over in a turn, and how unevenly its stroke pushes: by how much, where in the stroke, 1 by the fins or 0 by the body. */
const LEAN: Partial<Record<Gait, number>> = { cruise: .62, row: .36, fly: .66, lion: .95, four: .5, cross: .22, sail: .7, wing: .92, ribbon: .55, mola: .2, arms: .3, squid: .4, flight: .95 };
/** Who holds its fins still in a glide. */
const HOLDS = new Set<Gait>(['fly', 'four', 'wing', 'flight']);
const PUSH: Partial<Record<Gait, V3>> = { cruise: [.30, 0, 0], fly: [.85, -1.57, 1], lion: [1, 0, 1], four: [.6, -1.57, 1], wing: [.60, -1.57, 1], flight: [.35, -1.57, 1], cross: [.3, 0, 1], mola: [.25, 0, 1] };
const NEAR: V3 = [0, 0, 0];
/** How much of its own pace an animal swims to stay beside you: the stream does the rest. */
const SHARE = .46;

export class Life {
  all: Animal[] = [];
  cast: readonly Family[] = NONE;
  /** 0..1, how close each family is: it is heard as close as it is seen. */
  readonly close = [0, 0, 0, 0];
  /** Seconds a family stays right beside you, because it was called; and how far a finger draws it, as the animals follow it. */
  private drawn = [0, 0, 0, 0];
  private called = [0, 0, 0, 0];
  private pull = [0, 0, 0, 0];
  /** How many of each family you have let go, and how long nobody comes in their place. */
  private freed = [0, 0, 0, 0]; private alone = [0, 0, 0, 0];
  private elapsed = 0;
  private count = 0; private wait = 0; private time = 0; private near = 0; private fright = 0;
  /** One goes after another; and one comes to look at you. */
  private watched: { id: number; until: number } | null = null;
  private game: { a: number; b: number; until: number } | null = null; private next = 14;
  private visit = { band: -1, from: 0, side: 1 }; private visits = 35;
  private was = [0, 0, 0, 0]; private noted: readonly number[] = this.was;
  /** Who passes by here, who does so now, and since when. */
  private strangers: readonly string[] = NOBODY; private ages: readonly string[] | null = null; private turnOf = 0; private pause = 16;
  /** Where you were a moment ago. */
  private eye = { x: 0, y: 0, z: 0, way: 0, on: false }; private look = 0;
  /** How you move and turn, in the clock of the animals. */
  private flow: V3 = [0, 0, 0]; private spin = 0;
  /** Two that swim in step for a while. */
  private step2: { a: number; b: number; from: number; until: number; side: number } | null = null;
  /** How fast the last resort had to ease two bodies apart in this step, metres a second (room.ts). The tests hold it near nothing. */
  shoved = 0;
  /** Present in the interactive ocean. The historical journey has its own guests. */
  sounds?: SoundAnimal[];
  private stranger = { t: 0, side: 1, late: false, stay: 0 };

  private entered = 0;
  /** Another song: whoever has a part in it stays and takes it, the others swim off. */
  play(song: string): void {
    // A new destination clears the old animals, but the swim clock keeps running.
    if (!this.all.length) {
      this.entered = this.time;
      this.wait = 0;
      this.freed.fill(0);
      this.called.fill(0);
    }
    const cast = CAST[song] ?? CAST.focus;
    this.strangers = GUESTS[song] ?? NOBODY;
    if (cast === this.cast) return;
    this.cast = cast; this.called.fill(0); this.freed.fill(0); this.pause = Math.min(this.pause, 14);
    const seen = [0, 0, 0, 0];
    for (const a of this.all) { if (a.guest || a.sound) continue; const band = cast.findIndex((q) => q.kind === a.kind.id); if (band < 0) a.leaving = true; else { a.band = band; a.nth = seen[band]++; } }
  }
  /** Others pass by than those of this place, for as long as an age or a weather wants it. Null: those of this place again. */
  guests(list: readonly string[] | null): void { if (list === this.ages) return; this.ages = list; this.turnOf = 0; this.pause = Math.min(this.pause, 2.5); for (const a of this.all) if (a.guest) a.leaving = true; }
  /** Who comes past next: its body has to be made before. */
  get coming(): string | undefined { if (this.sounds && !this.ages) return; const l = this.ages ?? this.strangers; return l.length ? l[this.turnOf % l.length] : undefined; }
  /** Everybody comes close, or darts away. */
  gather(): void { this.near = 9; this.fright = 0; this.freed.fill(0); }
  scatter(): void { this.fright = 1; this.near = 0; for (const a of this.all) if (a.hit < 0 && (a.kind.answer === 'dart' || a.kind.answer === 'school')) { a.hit = 0; a.dir = Math.random() < .5 ? -1 : 1; } }
  /** A finger drags a family closer (1) or away (-1): for as long as it lies on it. */
  lure(band: number, by: number): void { if (band >= 0) this.pull[band] = clamp(by, -1, 1); }
  of(id: number): Animal | undefined { for (const a of this.all) if (a.id === id) return a; return undefined; }
  /** Its part, or undefined. It answers in its own way, and its family comes close for a while. */
  touch(id: number): Animal | undefined {
    const a = this.of(id);
    if (!a || a.leaving) return undefined;
    if (a.hit < 0 || !WHOLE.has(a.kind.answer) && a.hit > LASTS[a.kind.answer] * .6) {
      // Whoever breaks away does it across your picture, not out of it.
      const { x, z, way } = this.eye, off = (a.p[0] - x) * Math.cos(way) + (a.p[2] - z) * Math.sin(way); a.hit = 0; a.dir = Math.abs(off) > .4 ? -Math.sign(off) : -a.dir;
    }
    a.glow = 1; a.light = 0; this.heeds(a, -1, .9); this.call(a);
    // Its own kind notices, one after the other. A school turns as one: the turn runs through it from the one you touched.
    const { answer } = a.kind;
    if (answer === 'dart' || answer === 'school' || answer === 'ink' || answer === 'pulse') for (const b of this.all) if (b !== a && b.kind === a.kind && b.hit < 0) {
      const d = Math.hypot(b.p[0] - a.p[0], b.p[1] - a.p[1], b.p[2] - a.p[2]);
      if (d < (answer === 'dart' ? 1.6 : answer === 'ink' ? 1.2 : 6)) { b.hit = -.001 - d * (answer === 'pulse' ? .28 : .07); b.dir = a.dir; b.light = 1; }
    }
    return a;
  }
  /** Its family comes close, and stays for a while. */
  call(a: Animal): void { if (a.sound) return; if (a.guest) this.stranger.stay = 9; else this.called[a.band] = 30; }
  /** It swims off for good. Nobody takes its place for so many seconds, unless you call. */
  letGo(a: Animal, seconds: number): void { a.leaving = true; a.looks = 0; if (!a.guest) { this.freed[a.band]++; this.alone[a.band] = seconds; } }
  /** Two of them swim round each other for so many seconds. */
  circle(a: Animal, b: Animal, seconds: number): void { a.mate = b.id; b.mate = a.id; a.round = b.round = seconds; }

  private make(kind: Species, band: number, nth: number, guest: boolean, p: V3, way: number, speed: number): Animal {
    const id = this.count++, seed = (id * .618) % 1, m: Moves = { gait: gaitOf(kind.gait), K: [0, 0, kind.side, 0], wave: kind.wave, act: [0, 0, 0, 0], hub: kind.hub ?? hubsOf(kind.body, kind.gait), ph: seed * 6.28 }, lift = [0, 0, 0, 0];
    const a: Animal = { wing: .25, id, kind, band, nth, guest, p, way, climb: 0, bank: 0, speed, rate: 0, tail: 0, stroke: seed * 6.28, beat: seed * 4, effort: .6, hit: -9, dir: seed < .5 ? -1 : 1, roll: 0, loop: 0, laid: 0, squeeze: 0, spread: 0, curl: 0, light: 1, leaving: false, age: 0, glow: 0, rise: 0, seed, hand: null, mate: -1, round: 0, dive: 0, looks: 0, nudge: 0, over: false, open: 1, free: 1, goal: [0, 0, 0], gv: [0, 0, 0], yields: [0, 0, 0], lag: 0, v: [this.flow[0], this.flow[1], this.flow[2]], flown: [p[0], p[1], p[2]], carry: 1, low: -1e3, working: seed > .5, accent: 0, sung: 0, coil: 0, felt: 0, heed: [0, 0, 0], minds: -1, shy: this.time + 3 + 9 * seed, tip: [0, 0], trail: [0, 0, 0], m,
      u: { gait: m.gait, K: m.K, wave: m.wave, act: m.act, hub: m.hub, ph: 0, M: pose(0, 0, 0), C: [0, 0, 0], S: kind.size * (.89 + .22 * seed), lift, A: 1, arc: [0, 0, 0], bow: [0, 0], turnHead: [0, 0, 0], dry: kind.gait === 'flight' ? 1 : 0 } };
    seen(p, this.eye, a.goal); a.goal[1] -= this.eye.y; this.all.push(a); return a;
  }
  /** Somebody new is not put where somebody is already: the nearest free water beside it. */
  private place(a: Animal, o: Around): void {
    const x = a.p[0], y = a.p[1], z = a.p[2], floor = o.sky ? CLOUDS - .6 : o.floor.land(x, z) + .8, top = o.sky ? CLOUDS + 14 : a.kind.gait === 'flight' ? UP + 6 : UP - .6;
    for (let i = 0; i < 48; i++) {
      const r = .16 * i * (.5 + .5 * a.u.S), w = i * 2.4; a.p[0] = x + r * Math.cos(w); a.p[1] = clamp(y + r * Math.sin(w * 1.7) * .8, Math.min(floor, top), top); a.p[2] = z + r * Math.sin(w);
      const at = seen(a.p, o, NEAR); if (at[2] > -2.4 && at[2] < 3 && Math.abs(at[0]) < 1 + .15 * a.u.S || !a.sound && !a.guest && at[0] * ENTRY[a.band] < .5) continue;
      if (!this.all.some((b) => b !== a && b.kind.way !== 'stand' && Math.hypot(b.p[0] - a.p[0], b.p[1] - a.p[1], b.p[2] - a.p[2]) < .56 * (a.u.S + b.u.S))) break;
    }
    seen(a.p, o, a.goal); a.goal[1] -= o.y; a.flown[0] = a.p[0]; a.flown[1] = a.p[1]; a.flown[2] = a.p[2];
  }
  /** The one that carried you until now, as large as it was: it dives away under you and swims off. */
  release(kind: Species, size: number, p: V3, way: number, climb: number, bank: number, speed: number, stroke: number, beat: number): void {
    const a = this.make(kind, voiceOf(kind), 0, true, p, way, speed - speed * clamp(1 - .62 * kind.pace / Math.max(.3, speed))); a.leaving = true; a.dive = 3; a.climb = climb; a.bank = bank; a.stroke = stroke; a.beat = beat; a.u.S = size; a.effort = 1;
  }
  private arrive(band: number, o: Around): void {
    // The very first ones are beside you already. Later ones come out of the haze ahead, or past you from behind.
    const kind = KIND[this.cast[band].kind], id = this.count, seed = (id * .618) % 1, side = ENTRY[band], first = this.time - this.entered < 2, s = Math.sin(o.way), c = Math.cos(o.way), behind = id % 3 !== 0 || this.open(o, o.x + 22 * s, o.y + 1, o.z - 22 * c) <= .9;
    const a = this.make(kind, band, this.many(band), false, [o.x, o.y, o.z], o.way, kind.pace * .62); I.push = 1; I.slow = I.laid = I.roll = 0; this.course(a, o);
    const lx = first ? I.x : side * (behind ? 2.6 + .3 * kind.size : 4 + 2 * seed), lz = first ? I.z : behind ? 6 + kind.size : -20, x = o.x + c * lx - s * lz, z = o.z + s * lx + c * lz;
    a.p[0] = x; a.p[1] = clamp(o.y + I.y, (o.sky ? CLOUDS - 1 : o.floor.land(x, z)) + .8, o.sky ? CLOUDS + 14 : UP - .8); a.p[2] = z; this.place(a, o);
  }
  /** Rock and hills take the room between you and somebody out there: then its place is nearer to you, in the open water. */
  private open(o: Around, x: number, y: number, z: number): number {
    if (!o.sky) for (let k = 1; k > .3; k -= .2) { const dx = (x - o.x) * k, dz = (z - o.z) * k; if (Math.max(o.floor.land(o.x + dx, o.z + dz), o.floor.land(o.x + dx * .6, o.z + dz * .6)) < y + .9) return k; }
    return o.sky ? 1 : .3;
  }
  private many(band: number): number { let n = 0; for (const a of this.all) if (!a.sound && a.band === band && !a.leaving && !a.guest) n++; return n; }

  step(dt: number, o: Around): void {
    this.elapsed += dt * (.88 + .24 * o.full) * o.still;
    this.time += dt; this.near = Math.max(0, this.near - dt); this.fright *= Math.exp(-dt * .5); this.wait -= dt; this.look++;
    this.current(dt, o);
    const s = Math.sin(o.way), c = Math.cos(o.way), hold = this.near > 0 ? 1 : 0;
    for (let b = 0; b < 4; b++) {
      this.called[b] = Math.max(0, this.called[b] - dt); if (this.freed[b] && (this.alone[b] -= dt) < 0) this.freed[b] = 0;
      const lv = clamp(o.levels[b] ?? 1, 0, 2), drift = .06 * Math.sin(this.time * (.075 + .013 * b) + b * 1.9);
      const to = clamp((lv <= 1 ? .80 * lv : .80 + .16 * (lv - 1)) + (lv > .05 ? drift : 0) + .34 * hold + (this.called[b] > 0 && lv > .02 ? .30 : 0) + .5 * this.pull[b] - .6 * this.fright);
      this.close[b] += (to - this.close[b]) * Math.min(1, dt * (Math.abs(this.pull[b]) > 0 ? 3 : .7));
      this.drawn[b] += (this.pull[b] - this.drawn[b]) * Math.min(1, dt * 4);
    }
    // Bring each active voice into view before adding schoolmates.
    if (this.sounds && this.wait <= 0) for (let b = 0; b < this.cast.length; b++) {
      if (o.levels[b] <= .01 || this.freed[b] || this.many(b)) continue;
      this.arrive(b, o);
      this.wait = .04;
      break;
    }
    // More or fewer of them: one after the other, never all at once.
    if (this.wait <= 0) for (let b = 0; b < this.cast.length; b++) {
      const kind = KIND[this.cast[b].kind], mine = this.many(b), want = this.sounds && o.levels[b] <= .01 ? 0 : Math.max(0, amount(o.levels[b] ?? 1, kind.many * (o.density ?? 1)) - this.freed[b]);
      if (mine < want) { this.arrive(b, o); this.wait = this.time - this.entered < 2 ? 0 : kind.many > 2 ? .35 : 1.1; break; }
      if (mine > want) { let last: Animal | undefined; for (const a of this.all) if (!a.sound && a.band === b && !a.leaving && !a.guest && (!last || a.nth >= last.nth)) last = a; last!.leaving = true; this.wait = .4; break; }
    }
    this.noted = o.notes; if (this.sounds) this.accompany(o, s, c);
    this.together(dt, o); this.greets(o);
    this.passing(dt, o, s, c);
    for (const a of this.all) this.swim(a, dt, o, s, c);
    share(this.all, dt);
    this.shoved = makeRoom(this.all, o, dt) / dt;
    // Whoever has gone far enough is forgotten.
    let n = 0; for (const a of this.all) if (!a.leaving || a.age < 1 || Math.hypot(a.p[0] - o.x, a.p[2] - o.z) < 30) this.all[n++] = a; this.all.length = n;
    for (let b = 0; b < 4; b++) this.was[b] = o.notes[b] ?? 0;
  }
  /** How you really move, in the clock the animals live by: the stream that carries you is the one that carries them. */
  private current(dt: number, o: Around): void {
    const e = this.eye, dx = o.x - e.x, dy = o.y - e.y, dz = o.z - e.z, by = wrap(o.way - e.way), far = Math.hypot(dx, dy, dz);
    // The first picture, or you have been set down somewhere else.
    if (!e.on || far > Math.max(1.5, 14 * dt) || Math.abs(by) > .5) { this.flow[0] = Math.sin(o.way) * Math.cos(o.climb) * o.speed; this.flow[1] = Math.sin(o.climb) * o.speed; this.flow[2] = -Math.cos(o.way) * Math.cos(o.climb) * o.speed; this.spin = o.turn ?? 0; }
    else { this.flow[0] = dx / dt; this.flow[1] = dy / dt; this.flow[2] = dz / dt; this.spin = by / dt; }
    e.x = o.x; e.y = o.y; e.z = o.z; e.way = o.way; e.on = true;
  }
  private accompany(o: Around, s: number, c: number) {
    for (const a of this.all) if (a.sound && !a.leaving) {
      const current = this.sounds!.find(x => x.kind === a.kind.id && x.level > .01);
      if (!current || this.ages) a.leaving = true;
      else a.sound = current;
    }
    if (this.ages) return;
    for (const sound of this.sounds!) {
      const kind = KIND[sound.kind];
      if (!kind || sound.level <= .01 || !kind.glass && o.has && !o.has(kind.body)) continue;
      let n = 0;
      for (const a of this.all) if (a.sound === sound && !a.leaving) n++;
      if (n >= sound.many) continue;
      const index = this.sounds!.indexOf(sound), side = index % 2 ? 1 : -1;
      const off = side * (1.9 + .3 * (index % 4)) + .55 * Math.sin(n * 2.4);
      const z = (this.time - this.entered < 2 ? -9 : -14) + .72 * Math.cos(n * 1.7);
      const a = this.make(kind, index % 4, n, false,
        [o.x + c * off - s * z, kind.gait === 'flight' && !o.sky ? UP + 2.2 : Math.min(o.y + 1.9 + .3 * Math.sin(n * 2.9), o.sky ? CLOUDS + 8 : UP - .5), o.z + s * off + c * z],
        o.way + side * .5, kind.pace);
      a.sound = sound; this.place(a, o);
    }
  }

  /** The sounds of nature swim further out, behind the four who play: one sees who they are, and they never stand before anybody. */
  private followSound(a: Animal, sound: SoundAnimal, sky = false) {
    const index = this.sounds!.indexOf(sound), side = index % 2 ? 1 : -1, big = a.kind.size;
    const t = this.time * (.09 + .006 * index) + index * 2.4;
    const k = a.nth * 2.39996 + t * .52, q = (a.nth + .5) / sound.many;
    const radius = Math.sqrt(Math.max(0, 4 * q * (1 - q))) * (sound.many > 1 ? 1 : 0);
    I.x = side * (1.75 + 1.0 * Math.sin(t)) + radius * Math.cos(k) * .85;
    I.y = 1.75 + .55 * Math.sin(t * .82) + (sound.many > 1 ? (q - .5) * 1.65 : 0) + .1 * big;
    I.z = -6.6 - .35 * big - 2.5 * (1 - sound.level / 2) - (3.9 + .25 * big) * Math.cos(t * 1.6) + radius * Math.sin(k);
    if (a.kind.id === 'starling') {
      // A turning wave travels through the flock. The two halves
      // shear and fold together as a single moving cloud.
      const fold = this.time * .62 - q * 2.1;
      I.x += Math.sin(fold) * (1.7 - q) + .5 * Math.sin(k);
      I.y += .75 * Math.cos(fold + k * .08);
      I.z += 1.5 * Math.sin(fold + q);
    }
    if (a.kind.id === 'pelican') I.y -= 1.25 + .35 * Math.sin(t);
    if (sound.id === 'rain') I.y += .5 + .7 * Math.sin(this.time * .55 + q * 2.5);
    if (sound.id === 'waves') I.y += .5 * Math.sin(this.time * .9 + q * 2);
    // Over the sea they are spread through the whole sky: some far out and small, some low before the water, some high.
    if (sky) { I.x = I.x * 1.35 + side * .5; I.y += [-3.1, 1.9, -1.2, 3.1, .4, 4.0][index % 6] + .8 * Math.sin(this.time * .11 + index * 2 + a.nth); I.z = I.z * 1.25 - 2.6 - 1.7 * (index % 3) - (sound.many > 1 ? .5 * a.nth : 0); }
  }

  /** Now and then two of them play: one goes after the other, they circle, or swim a while in step. And one after the other comes to look at you.
   *  Seldom, and seldomer the calmer it is: something that happens all the time is not looked at. */
  private together(dt: number, o: Around): void {
    const calm = 1 + 1.1 * clamp(1 - o.full * 2) + 2.5 * o.rest + 2 * (1 - o.still), busy = this.time - this.visit.from < 11;
    if ((this.next -= dt / calm) < 0) {
      this.next = 13 + Math.random() * 9; this.game = null;
      if (o.rest > .6 || busy) { this.next = 4; return; }
      const free = (a: Animal) => !a.sound && !a.leaving && !a.guest && a.hit < 0 && a.mate < 0 && !a.hand && a.kind.way !== 'drift' && a.kind.way !== 'stand' && a.kind.size < 3.2 && this.visit.band !== a.band;
      const from = Math.floor(Math.random() * this.all.length), a = this.all.find((q, i) => i >= from && free(q)) ?? this.all.find(free);
      // The nearest one that suits it, not somebody across the whole picture.
      let b: Animal | undefined, least = 7; if (a) for (const q of this.all) { if (q === a || !free(q) || (q.band - a.band) % 2 || q.kind.size > a.kind.size * 2.4 || a.kind.size > q.kind.size * 2.4) continue; const d = Math.hypot(q.p[0] - a.p[0], q.p[1] - a.p[1], q.p[2] - a.p[2]); if (d < least) { least = d; b = q; } }
      if (a && b) { const alike = Math.abs(Math.log(a.kind.size / b.kind.size)), w = Math.random(); this.heeds(a, b.id, 2); this.heeds(b, a.id, 2.4); if (alike < .6 && w < .34) this.circle(a, b, 9); else if (w < .72) this.pace(a, b, 12); else this.game = { a: a.id, b: b.id, until: this.time + 4.2 }; }
    }
    if (this.game && this.time > this.game.until) this.game = null;
    if ((this.visits -= dt / calm) < 0) {
      this.visits = 30 + Math.random() * 14; let next = -1;
      for (let j = 1; j <= 4 && next < 0; j++) { const b = (this.visit.band + j + 4) % 4; if (this.cast[b] && o.levels[b] > .01 && KIND[this.cast[b].kind].way !== 'stand' && KIND[this.cast[b].kind].size < 3.4) next = b; }
      this.visit.band = o.rest < .7 ? next : -1; this.visit.from = this.time; this.visit.side = ENTRY[Math.max(0, next)];
    }
  }
  /** Two of them swim side by side in one stroke for a while. */
  private pace(a: Animal, b: Animal, seconds: number): void { const [first, second] = a.kind.size >= b.kind.size ? [a, b] : [b, a]; this.step2 = { a: first.id, b: second.id, from: this.time, until: this.time + seconds, side: 0 }; }
  /** It turns its head after somebody: another animal by its number, you: -1. */
  heeds(a: Animal, whom: number, seconds: number): void { if (a.heed[2] < this.time || whom < 0) { a.minds = whom; a.heed[2] = this.time + seconds; } }
  /** A finger lies on it: it feels that at once, before it is clear what the finger wants. */
  notice(a: Animal): void { a.glow = Math.max(a.glow, .85); if (a.light >= 1) a.light = 0; a.minds = -1; a.heed[2] = this.time + 1.8; a.felt = 1; }
  /** Who is worth a look from you now: whoever comes to see you, or swims past quite near. */
  get visitor(): Animal | undefined { return this.watched && this.time < this.watched.until ? this.of(this.watched.id) : undefined; }
  private greets(o: Around): void {
    const v = this.visit, w = this.watched; if (w && this.time < w.until + 4.5 + 5 * o.rest) return;
    let best: Animal | undefined, least = 3.4; for (const a of this.all) { if (a.leaving || a.kind.way === 'stand') continue; const visits = v.band === a.band && !a.nth && !a.sound && !a.guest && this.time - v.from > 1.5 && this.time - v.from < 8; seen(a.p, o, NEAR); const d = visits ? .1 : Math.hypot(NEAR[0], NEAR[1] - o.y, NEAR[2]) - .3 * a.kind.size; if (NEAR[2] < .4 && d < least) { least = d; best = a; } }
    this.watched = best ? { id: best.id, until: this.time + 2.4 + best.seed } : { id: -1, until: this.time - 4 };
  }
  /** Nobody needs a reason to look up when somebody swims past. */
  private notices(a: Animal, dt: number, o: Around): void {
    const { heed } = a; let yaw = 0, up = 0;
    if (heed[2] > this.time) {
      const b = a.minds >= 0 ? this.of(a.minds) : undefined, x = b ? b.p[0] : a.minds < 0 ? o.x : NaN, y = b ? b.p[1] : o.y + .5, z = b ? b.p[2] : o.z;
      if (x === x) { yaw = clamp(wrap(Math.atan2(x - a.p[0], a.p[2] - z) - a.way), -1.25, 1.25); up = clamp(Math.atan2(y - a.p[1], Math.max(.4, Math.hypot(x - a.p[0], z - a.p[2]))), -.7, .7); }
    } else if ((this.look + a.id * 7) % 23 === 0 && a.shy < this.time && o.rest < .8) {
      for (const b of this.all) { if (b === a || b.sound && a.sound || b.kind === a.kind && flock(a.kind)) continue; const dx = b.p[0] - a.p[0], dy = b.p[1] - a.p[1], dz = b.p[2] - a.p[2], d = Math.hypot(dx, dy, dz); if (d < 1.1 + 1.3 * (a.u.S + b.u.S) && (dx * (b.v[0] - a.v[0]) + dz * (b.v[2] - a.v[2])) < 0) { this.heeds(a, b.id, 1.4 + 1.2 * a.seed); a.shy = this.time + 6 + 7 * a.seed; break; } }
    }
    const k = Math.min(1, dt * (a.felt > .1 || a.hit >= 0 && a.hit < .5 || a.hand ? 10 : 2.6 / (.7 + .3 * a.kind.size))); heed[0] += (yaw - heed[0]) * k; heed[1] += (up - heed[1]) * k;
  }
  /** Those who only pass by: one kind at a time, across the picture or past you from behind, and off into the haze. */
  private passing(dt: number, o: Around, s: number, c: number): void {
    const g = this.stranger; let here = false; for (const a of this.all) if (a.guest && !a.leaving) here = true;
    if (here) {
      if (g.stay > 0) g.stay -= dt; if (g.stay <= 0 || g.t < .3 || g.t > .62) g.t += dt / 26;
      if (g.t > 1) for (const a of this.all) if (a.guest) a.leaving = true;
      return;
    }
    const kind = KIND[this.coming ?? '']; if (!kind) return;
    if ((this.pause -= dt) > 0 || o.rest > .5 || !kind.glass && !(o.has?.(kind.body) ?? true)) return;
    // Whoever has a part here is no stranger, and nothing grows on the clouds or on a floor far below.
    const stands = kind.way === 'stand', ahead = 15, by = o.way + clamp((o.turn ?? 0) * ahead / Math.max(1, o.speed) * .5, -.7, .7), ax = o.x + Math.sin(by) * ahead, az = o.z - Math.cos(by) * ahead; this.turnOf++;
    if (this.cast.some((f) => f.kind === kind.id) || stands && (o.sky || Math.abs(o.floor.land(ax, az) - o.y) > 5)) return;
    this.pause = 15 + Math.random() * 16; g.t = 0; g.side = Math.random() < .5 ? -1 : 1; g.late = !stands && kind.pace > 1 && (Math.random() < .4 || this.open(o, o.x + s * 14 + c * g.side * 5, o.y + 1.2, o.z - c * 14 + s * g.side * 5) < 1); g.stay = 0;
    const n = flock(kind) ? Math.min(8, kind.many) : Math.min(3, kind.many);
    for (let i = 0; i < n; i++) {
      if (stands) { const x = ax + c * g.side * (1.1 + i * 1.7), z = az + s * g.side * (1.1 + i * 1.7) - i * 1.4; this.make(kind, voiceOf(kind), i, true, [x, o.floor.land(x, z), z], i * 2, 0); continue; }
      this.path(0, kind, i); const x = o.x + c * I.x - s * I.z, z = o.z + s * I.x + c * I.z;
      this.place(this.make(kind, voiceOf(kind), i, true, [x, clamp(o.y + I.y, (o.sky ? CLOUDS - 1 : o.floor.land(x, z)) + .8, o.sky ? CLOUDS + 14 : UP - .8), z], o.way + (g.late ? 0 : -g.side * 1.2), kind.pace), o);
    }
  }
  /** The way of somebody who passes by, 0 in the haze .. 1 gone again: behind the four who stay, or over them. */
  private path(t: number, kind: Species, nth: number): void {
    const { side, late } = this.stranger, q = 2 * t - 1, big = Math.max(0, kind.size - 1.6);
    if (late) { const e = ease(t); I.x = side * mix(3.6 + .4 * big, -2.2, e); I.y = 1.5 + .4 * big + 1.3 * t; I.z = mix(6, -17, e * .85 + .15 * t); } else { I.x = side * (5.4 - 10.8 * t); I.y = 1.9 + .3 * big + .4 * Math.sin(t * 5); I.z = -6.4 - .9 * big - 10 * q * q; }
    this.beside(kind, nth);
  }
  /** The place of one in its school or behind the first of a pair. */
  private beside(k: Species, nth: number): void {
    if (!nth) return;
    if (k.many === 2) { I.x += k.size * .55 * (nth % 2 ? 1 : -1); I.y -= k.size * .16; I.z += k.size * .60 * nth; return; }
    const r = Math.sqrt(nth) * k.size * .84, w = nth * 2.4; I.x += r * Math.cos(w) * .95; I.y += r * Math.sin(w) * .62; I.z += k.size * (.34 * nth ** .8 + .3 * Math.sin(w * 1.7));
  }

  /** The way of a companion beside you. On each side there are two of them, and they take turns: while one drifts forward past the other, that one lets
   *  itself fall back, one above and one below. Often one stays behind your shoulder for a moment, and comes past you again. Over it lies a slow
   *  weaving of its own, so that one sees its side and not only its tail. Nobody has a seat. */
  private course(a: Animal, o: Around): void {
    const { kind, band, nth, seed } = a, S = kind.size, sign = ENTRY[band], side = band & 1, second = band >> 1, shoal = flock(kind), goose = kind.id === 'goose';
    // A school follows the way of its first one a little later: so a turn runs through it.
    const t = this.elapsed - (goose ? .07 * nth : shoal ? .13 * nth : nth ? .35 * nth : 0), glide = kind.gait === 'wing', big = Math.max(0, S - 1.9), lead = band * 1.9;
    const w = TAU * t / (43 + 6 * side) + .42 * Math.sin(t * .067 + side * 2.3) + side * 1.7 + second * Math.PI + 1.2, wide = clamp(o.wide / .32, .8, 2.3);
    const round = Math.round(w / TAU), off = w - round * TAU, behind = (round + band) % 3 !== 1 && S < 3.4 && kind.way !== 'drift' && !goose ? Math.exp(-((off / .72) ** 2)) : 0;
    const ahead = .5 - .5 * Math.cos(w), rise = Math.sin(w);
    I.z = -1.35 + .7 * clamp(1.5 - S) - .42 * big - (2.7 + .25 * big) * ahead + 2.7 * behind - 7.5 * (1 - Math.max(this.close[band], .8 * Math.exp((this.entered - this.time) / 7))) ** 2 + .28 * Math.sin(t * .21 + lead) + 1.0 * Math.max(0, this.drawn[band]) + 2.5 * Math.min(0, this.drawn[band]);
    // The weaving is as quick as it can turn: a fish every few seconds, a whale hardly at all.
    const own = TAU / (6.6 + 2.5 * S), front = ease(clamp(ahead * 1.5 - .1)), swing = Math.sin(t * own + lead + .7 * Math.sin(t * own * .37 + lead)), half = .32 * wide * (5.0 - I.z);
    // Beside you it keeps clear of you; further ahead it has the open water before you, and swims wide bows there.
    const inner = mix(1.16 + .17 * S, .46 + .08 * S, front) + (glide ? .10 * S : 0), outer = Math.max(inner + .15, half - .24 * S - .10), mid = mix(inner, outer, .52), bow = Math.min((outer - inner) * .5, SHARE * kind.pace * .92 / own);
    I.x = sign * (mid + bow * swing + behind * (.16 + .06 * S) - .22 * Math.max(0, this.drawn[band]));
    I.y = .52 + .13 * S - .16 * big + .13 * (-1.35 - I.z) + (.52 + .06 * S) * rise * (1 - .4 * behind) + .15 * Math.sin(t * own * 1.31 + lead * 2) + (glide ? .30 : 0) - (second ? 0 : .10);
    // Past the wings of the one that carries you they swim over them, not through them.
    if (o.span) I.y += .42 * o.span * Math.exp(-(((I.z + .1) / (1.0 + .3 * S)) ** 2));
    if (goose) {
      const count = Math.max(1, this.many(band)), lead_ = this.time / 21;
      const slot = (leader: number) => { const rank = (nth + count - leader % count) % count, row = Math.ceil(rank / 2); return (rank % 2 ? 1 : -1) * row; };
      const f = Math.floor(lead_), blend = ease(clamp(((lead_ - f) - .72) / .28)), old = slot(f), next = slot(f + 1), row = mix(Math.abs(old), Math.abs(next), blend);
      I.x = 1.48 + (I.x - 1.6) * .5 + mix(old, next, blend) * .80; I.z += .98 * row - 2.2; I.y += .35 + row * .13 + Math.sin(blend * Math.PI) * (old ? -.28 : .65);
    } else if (shoal) this.beside(kind, nth);
    else if (nth) {
      // Two or three of a kind keep loosely together, none in the way of the first.
      const q = nth * 2.4 + band + .5 * Math.sin(t * .13 + nth), r = S * (.62 + .30 * Math.sqrt(nth)) + .12; I.x += sign * r * (.35 + .75 * Math.cos(q)); I.y += r * .72 * Math.sin(q); I.z -= S * (S > 1.9 ? 1.25 : .30 + .42 * nth) * (nth % 2 ? 1 : -.8); if (S > 1.9) I.y += .16 * S;
    }
    if (kind.id === 'tern') {
      // It stands in the wind, tips over, falls, and climbs again.
      const phase = (t * .080 + seed) % 1, hover = ease(clamp((phase - .37) / .16)) * (1 - ease(clamp((phase - .62) / .06)));
      I.y += 1.16 * hover - .95 * Math.sin(Math.PI * clamp((phase - .64) / .26)); I.slow = .84 * hover; I.push = 1 + 1.55 * Math.sin(Math.PI * clamp((phase - .65) / .21));
    }
    // Seals and otters never lie quite level: they roll a little from side to side as they go.
    if (kind.wave === SEAL) I.roll = .18 * Math.sin(t * .47 + lead) * (1 - .5 * o.rest) * o.still;
    if (kind.way === 'porpoise') I.y += .26 * Math.sin(t * .95 + nth * .7);
    if (o.dense) I.z *= 1 - .16 * o.dense;
    // Behind you is the eye that sees all this: nobody large or slow drifts in front of it.
    I.z = Math.min(I.z, kind.way === 'drift' ? -1.5 : nth ? .3 : 1.3);
    if (o.sky && !goose) this.airborne(a, t, sign);
    this.visiting(a, glide);
  }
  /** In the air there is more room than in the sea: everybody has a height of their own, some under you before the sea and some up in the light, and the
   *  smaller ones keep a loose company, each on its own wind. */
  private airborne(a: Animal, t: number, sign: number): void {
    const { band, nth, seed } = a; I.y = I.y * .6 + [-1.05, .2, 1.45, 1.0][band] + .75 * Math.sin(t * .13 + band * 2.3 + nth * 1.7);
    I.z = I.z * 1.12 - .35 * band;
    if (nth) { I.x += sign * (.55 * nth + .5 * Math.sin(t * .19 + nth * 2.1 + seed * 3)); I.y += (nth % 2 ? 1 : -1) * (.75 + .35 * nth); I.z -= 1.5 * nth + .7 * Math.sin(t * .16 + nth * 1.3); }
  }
  /** Followers too, and whoever gives way, stay on the outside of you: only further ahead is the water before you open to them. */
  private outside(a: Animal, x: number, z: number, q: number, wide: number): number {
    // Nor does anybody give way so far that it is out of the picture.
    const most = Math.max(.6, wide * (4.7 - z) - .08 * Math.min(1.5, a.kind.size) + .20 * Math.max(0, a.kind.size - 1.8)); if (!a.guest && !a.hand) x = clamp(x, -most, most);
    if (a.hand || a.guest || a.sound || q >= 0 || a.mate >= 0 || a.kind.id === 'goose' && a.nth || this.visit.band === a.band && !a.nth && this.time - this.visit.from < 12) return x;
    const sign = ENTRY[a.band]; return sign * Math.max(mix(Math.min(1.0 + .15 * a.kind.size, most), .10 + .18 * a.kind.size + .22 * Math.max(0, a.kind.size - 2.2), ease(clamp((-2.1 - z) / 1.7))), x * sign);
  }
  /** One comes to look at you, each in its way: a ray sails over you, a turtle tips its shell, a seal rolls, the others come close beside you and turn their head. */
  private visiting(a: Animal, glide: boolean): void {
    const { kind, band, nth } = a, v = this.visit, u = (this.time - v.from) / (glide ? 12 : 10); if (v.band !== band || nth || u <= 0 || u >= 1 || a.hit >= 0 || a.mate >= 0) return;
    const e = ease(clamp(Math.min(u, 1 - u) * 3.2)), S = kind.size;
    I.x = mix(I.x, v.side * (glide ? mix(1.7, .38, Math.sin(Math.PI * ease(u))) : .98 + .24 * S), e); I.y = mix(I.y, glide ? 2.55 + .24 * S : .85 + .14 * S, e); I.z = mix(I.z, glide ? -1.5 - .2 * S : -1.7 - .32 * S, e);
    if (u > .16 && u < .7) this.heeds(a, -1, .5);
    if (kind.answer === 'spin' || kind.gait === 'lion' || kind.answer === 'back') { I.roll = TAU * ease(clamp((u - .34) / .36)) * v.side; if (u > .72) I.roll = 0; }
    if (kind.gait === 'fly') I.roll = v.side * .42 * e;
    if (!glide) I.laid = e * .25;
  }

  /** What it does because it was touched, as its kind does it. `u`: 0 now .. 1 it is over. First it gathers itself, for as long as a breath: a great one
   *  longer than a small one. Then it does what it does, and then it lets the way run out. */
  private answer(a: Animal, o: Around, q: number): void {
    const { kind, dir } = a, side = Math.sign(I.x) || dir, ready = clamp(.16 + .07 * kind.size, .16, .5) / LASTS[kind.answer];
    if (q < ready) { const e = Math.sin(Math.PI * .5 * q / ready); I.push = .5; I.laid = .5 * e; I.slow = Math.max(I.slow, .3 * e); I.squeeze = kind.way === 'jet' ? .35 * e : 0; I.roll = -.16 * dir * e; a.coil = e; return; }
    const u = (q - ready) / (1 - ready), wave = Math.sin(Math.PI * u); a.coil *= .8;
    switch (kind.answer) {
      case 'hover':
        I.y += 1.2 * wave; I.slow = wave; I.push = .24 + 1.7 * ease(clamp((u - .62) / .20));
        I.quick *= 1.4; I.spread = .72 * wave; break;
      case 'soar':
        I.x += dir * Math.sin(TAU * u); I.y += wave * 1.65;
        I.z -= .9 * wave; I.roll = .42 * dir * wave; I.spread = wave; break;
      // It snaps round and is gone, thinks better of it, and comes to look at you.
      case 'dart': if (u < .20) { I.face = o.way + dir * 1.25; I.push = 3.4; I.quick *= 3; I.laid = 1; } else { I.x = mix(I.x, side * (.75 + .3 * kind.size), wave); I.z = mix(I.z, -1.9, wave); I.push = 1.6; if (u > .45) this.heeds(a, -1, .4); } break;
      // All of them at once, like one hand that turns over, and round in a wide bow.
      case 'school': if (u < .20) { I.face = o.way + dir * 1.5; I.push = 3; I.quick *= 2.4; I.laid = .8; } else { const w = dir * (1.9 - (u - .2) * 6.2); I.x += 1.3 * Math.sin(w); I.z -= 1.0 * Math.cos(w); I.push = 1.8; I.quick *= 1.5; } break;
      // One great backward loop, its white belly to the light.
      case 'loop': I.loop = TAU * ease(u); I.push = 1.25; I.quick *= .3; I.slow = Math.sqrt(wave); break;
      case 'swoop': I.y += 1.9 * wave - .7 * Math.sin(TAU * u); I.x += dir * 1.2 * Math.sin(TAU * u); I.push = 1.9; I.quick *= 1.5; break;
      // Right up to your side, and it tips its shell to look at you.
      case 'bow': I.x = side * (1.0 + .24 * kind.size); I.z = -1.3 - .5 * Math.max(0, kind.size - 1.2); I.y = .70 + .25 * wave; I.push = 1.8; I.roll = side * .8 * ease(wave * 1.3); this.heeds(a, -1, .4); break;
      // Once around you, turning about itself, as seals play.
      case 'spin': { const w = TAU * ease(u); I.x = mix(I.x, side * (1.55 - .55 * Math.sin(w)), wave); I.y = .75 + .8 * Math.sin(w) * wave; I.z = mix(I.z, -2.3 - .8 * wave, clamp(wave * 2)); I.push = 1.9; I.quick *= 1.5; I.roll = TAU * ease(clamp((u - .1) * 1.5)) * dir; if (u > .7) this.heeds(a, -1, .4); break; }
      // Ahead of you, over to the other side, and back.
      case 'chase': I.x = side * mix(1.6, -1.6, ease(clamp(u * 1.8))) * (u > .75 ? mix(1, -1, ease((u - .75) * 4)) : 1); I.y = .2 + 1.0 * Math.sin(Math.PI * clamp(u * 1.8)); I.z = -3.9; I.push = 2.3; I.quick *= 1.5; break;
      // On its back, its paws on its belly.
      case 'back': I.roll = Math.PI * ease(clamp(u * 4)) * (1 - ease(clamp((u - .75) * 4))) * dir; I.z = -2.2; I.y = .85; I.push = .9; I.laid = 1; break;
      // The great one comes over you, and its shade with it.
      case 'pass': I.x *= .45; I.y = 1.9 + .24 * kind.size; I.z = mix(I.z, -2.6 - .5 * kind.size, wave); I.push = 1.6; break;
      // Up on end with strong strokes, over onto its side, and it falls back.
      case 'breach': { const up = ease(clamp(u * 5)) * (1 - ease(clamp((u - .30) * 4.6))), over = Math.sin(Math.PI * clamp((u - .24) * 1.6)); I.loop = 1.15 * up - .85 * over * clamp((u - .40) * 5); I.roll = 1.5 * dir * over; I.push = u < .34 ? (1.4 + .38 * kind.size) / kind.pace : .9; I.quick *= u < .45 ? .5 : 1.5; I.slow = clamp(u * 5) * clamp((1 - u) * 4); I.laid = over; I.x *= .8; break; }
      // It stands on its tail, turns, and looks at you.
      case 'spyhop': { const up = ease(clamp(u * 4)) * ease(clamp((1 - u) * 4)); I.loop = 1.32 * up; I.slow = up; I.push = .5; I.quick *= .5; I.x = side * (.95 + .2 * kind.size); I.y = .8 + .1 * kind.size; I.z = -2.2 - .3 * kind.size; this.heeds(a, -1, .4); break; }
      // A cloud of ink, one strong jet, and from further off it looks whether you are still there.
      case 'ink': if (u < .17) { I.face = o.way + dir * .85; I.push = 2.6; I.quick *= 3; I.squeeze = 1 - u * 3; I.slow = 1; } else { I.x *= .85; I.y += .5 * wave; I.spread = .75 * wave; I.push = 1.2; if (u > .4) this.heeds(a, -1, .4); } break;
      case 'pulse': I.y += .7 * wave; I.push = 2; break;
      // It rolls itself up, waits, and opens again.
      case 'curl': I.curl = ease(clamp(u * 5)) * (1 - ease(clamp((u - .55) * 3))); I.laid = I.curl; I.push = .4; I.slow = I.curl; I.z = mix(I.z, -2.3, wave); break;
      // Its wings open and it sails away on them, over you and down again.
      case 'glide': I.spread = ease(clamp(u * 6)) * ease(clamp((1 - u) * 5)); I.y += 1.5 * wave; I.x += dir * 1.1 * Math.sin(TAU * u); I.push = 2.2; I.roll = -.5 * dir * Math.sin(TAU * u); break;
      // Slowly it lays itself on its side, as if it sunned itself.
      case 'tilt': I.roll = 1.25 * dir * ease(clamp(wave * 1.5)); I.x *= .8; I.z = mix(I.z, -2.6, wave); I.y += .3 * wave; I.push = 1.3; break;
      // It turns to you, comes, and holds its small lamp up.
      case 'lure': I.x = side * 1.0; I.y = .6; I.z = -1.9 - .4 * (1 - wave); if (u > .15 && u < .75) { I.face = o.way + side * -2.2; I.slow = 1; I.push = .4; } a.glow = Math.max(a.glow, wave); break;
    }
  }

  private swim(a: Animal, dt: number, o: Around, s: number, c: number): void {
    const { kind, seed, p, goal, gv, flown } = a, t = this.time, k6 = seed * TAU, still = kind.way === 'drift', { u } = a, S = kind.size;
    a.age += dt; if (a.rise > a.glow) a.glow += (a.rise + .06 - a.glow) * Math.min(1, dt * 7); else { a.rise = 0; a.glow *= Math.exp(-dt * 1.1); } a.light = Math.min(1, a.light + dt * .8); a.accent *= Math.exp(-dt * 1.5); a.felt *= Math.exp(-dt * 3.2);
    I.push = 1; I.quick = kind.agile; I.roll = I.loop = I.slow = I.laid = I.squeeze = I.curl = 0; I.face = NaN; I.spread = kind.gait === 'sail' && o.sky ? .85 : 0;
    if (kind.way === 'stand') { this.stand(a, dt, o, s, c); return; }
    // ---- where it would like to be, seen from you
    if (a.sound) this.followSound(a, a.sound, o.sky); else if (a.guest) this.path(Math.min(1, this.stranger.t + .05), kind, a.nth); else this.course(a, o);
    const room = Math.max(.5, o.wide * (4.9 - I.z) - .22 * Math.min(S, 1.9)); if (!a.guest || a.hit >= 0) I.x = clamp(I.x, -room, room);
    if (a.hit > -5) a.hit += dt;
    const T = LASTS[kind.answer], q = a.hit / T; if (q >= 1) a.hit = -9; else if (q >= 0) { this.answer(a, o, q); const most = Math.max(.5, o.wide * (4.9 - I.z) - .24 * S); I.x = clamp(I.x, -most, most); if (a.guest) I.z = clamp(I.z, -9, -1.2); } else a.coil *= Math.exp(-dt * 6);
    if (kind.gait === 'flight') {
      const lift = .5 + .5 * Math.sin(.4 * (p[0] + p[2]) + t * .3);
      I.y += .22 * lift + .14 * Math.sin(t * .71 + k6);
      if (a.sound && !o.sky) { I.y = UP - o.y + 1.7 + .5 * I.y; I.z = -9.6 + 6.8 * Math.sin(t * .16 + k6); I.x += 1.9 * Math.cos(t * .27 + k6); }
    }
    let loose = 0; const mate = a.mate >= 0 ? this.of(a.mate) : undefined;
    if (a.mate >= 0) {
      a.round -= dt; if (!mate || mate.leaving || a.leaving || a.round <= 0) a.mate = -1;
      // They circle in the open water before you, each with the other in its eye.
      else if (q < 0 && !a.hand) { const first = a.id < mate.id, r = .34 + .30 * (S + mate.kind.size), w = t * clamp(Math.min(kind.pace, mate.kind.pace) * .80 / r, .36, 1.5) + (first ? 0 : Math.PI), e = ease(clamp(a.round)); const mid = (a.band - mate.band) % 2 ? 0 : ENTRY[a.band] * Math.max(0, Math.min(.66 * r + .62, o.wide * (9.4 + .7 * r) - .66 * r)); I.x = mix(I.x, mid + .66 * r * Math.cos(w), e); I.y = mix(I.y, 1.35 + .3 * Math.sin(w * .5 + (first ? 0 : 2)), e); I.z = mix(I.z, -4.4 - .7 * r + 1.1 * r * Math.sin(w), e); I.push = 1.3; I.quick *= 1.7; I.slow = Math.max(I.slow, e); I.roll += .22 * e; loose = e; }
    }
    const pace = this.step2;
    if (pace && t > pace.until) this.step2 = null;
    else if (pace && a.id === pace.b && q < 0 && !a.hand && a.mate < 0) {
      // In step: beside the other one, on the side it is on already, stroke for stroke.
      const b = this.of(pace.a); if (b && !b.leaving) { pace.side ||= Math.sign(goal[0] - b.goal[0]) || 1; const e = ease(clamp(Math.min(t - pace.from, pace.until - t) / 2.5)); I.x = mix(I.x, b.goal[0] + pace.side * (.18 + .30 * (S + b.kind.size)), e); I.y = mix(I.y, b.goal[1] + .16 * S, e); I.z = mix(I.z, b.goal[2] + .12 * S, e); I.push = 1.25; if (Math.sign(I.x) !== Math.sign(b.goal[0]) || Math.abs(I.x) < .75) I.x = Math.sign(b.goal[0] || 1) * Math.max(.75 + .15 * S, Math.abs(I.x)); if ((this.look & 63) === 0) this.heeds(a, b.id, 1); }
    }
    const game = this.game;
    if (game && q < 0 && a.mate < 0 && !a.hand) {
      if (a.id === game.a) { const b = this.of(game.b); if (b) { const back = .35 + .55 * (b.kind.size + S), to = clamp(wrap(b.way - o.way), -.9, .9); I.x = b.goal[0] - Math.sin(to) * back; I.y = b.goal[1] + .1; I.z = Math.min(-1.2 - .5 * S, b.goal[2] + Math.cos(to) * back); I.push = 1.5; I.quick *= 1.3; } }
      else if (a.id === game.b) { const w = t * 1.15; I.x += .75 * Math.cos(w); I.y += .45 * Math.sin(w * 1.3); I.push = 1.6; I.quick *= 1.3; I.z = Math.min(-2 - .5 * S, I.z - .5); }
    }
    if (a.hand) { I.x = a.hand[0]; I.y = a.hand[1]; I.z = a.hand[2]; I.push = 2.2; I.quick = kind.agile * 1.8; I.face = NaN; I.loop = I.roll = 0; }
    // One after the other they look whether the way is open: with every sixth picture is enough. And over a stone they rise in time.
    if ((this.look + a.id) % 6 === 0 && !a.leaving) {
      a.free = this.open(o, o.x + c * I.x - s * I.z, o.y + I.y, o.z + s * I.x + c * I.z);
      a.low = o.sky ? CLOUDS - 1.1 : Math.max(o.floor.land(p[0], p[2]), o.floor.land(p[0] + a.v[0] * 1.6, p[2] + a.v[2] * 1.6)); if (a.low > p[1] + 3) a.low = o.floor.land(p[0], p[2]);
    }
    a.open += (a.free - a.open) * Math.min(1, dt * 1.8);
    // When you climb or dive, what lies ahead of you lies higher or lower too.
    const lx = I.x * a.open, lz = I.z * a.open, top = (o.sky ? CLOUDS + 15 : UP - .35 - .12 * S) - o.y, foot = a.low + .55 + .22 * S - o.y;
    let ly = I.y - (a.hand ? 0 : clamp(lz, -9, 3) * Math.tan(o.climb) * .7); if (!(kind.gait === 'flight' && a.sound && !o.sky)) { ly = Math.min(ly, top); if (foot < top) ly = Math.max(ly, foot); }
    // A wish may jump, the place it heads for never does: it follows like something on a soft spring, livelier under a finger.
    const w = a.hand ? 6.5 : q >= 0 ? 4.2 : a.age < .5 ? 3 : loose > 0 || game && (a.id === game.a || a.id === game.b) ? 2.8 : 1.5, damp = a.hand ? .72 : 1, n = Math.max(1, Math.ceil(dt / .025)), h = dt / n;
    for (let j = 0; j < n; j++) for (let i = 0; i < 3; i++) { const to = i === 0 ? lx : i === 1 ? ly : lz; gv[i] += (w * w * (to - goal[i]) - 2 * damp * w * gv[i]) * h; goal[i] += gv[i] * h; }
    // ---- how it gets there. The stream carries everybody as it carries you: only a part of your pace is left for them to swim.
    const U = Math.hypot(this.flow[0], this.flow[2]), base = clamp(1 - SHARE * kind.pace / Math.max(.3, U)), spin = this.spin, share_ = mix(base, 1, still ? 1 : Math.max(I.slow, a.looks > 0 ? 1 : 0)) * (1 - a.lag); a.nudge *= Math.exp(-dt * 5); a.carry += (share_ - a.carry) * Math.min(1, dt * (a.age < .1 ? 60 : 2.2));
    const rx = p[0] - o.x, rz = p[2] - o.z, gx = this.outside(a, goal[0] + (a.hand ? 0 : a.yields[0]), goal[2] + a.yields[2], q, o.wide), gy = goal[1] + (a.hand ? 0 : a.yields[1]), gz = goal[2] + (a.hand ? 0 : a.yields[2]);
    // The water at its place turns with you.
    const wx = (this.flow[0] - spin * rz) * a.carry + (o.sky ? 0 : o.parcel?.[2] ?? 0), wz = (this.flow[2] + spin * rx) * a.carry + (o.sky ? 0 : o.parcel?.[3] ?? 0), wy = this.flow[1] * a.carry;
    // Whoever is in somebody's way first gets out of it, and only then goes on to where it wanted to be.
    const alarm = a.hand ? 0 : foresee(a, this.all, NEAR), ax = alarm ? NEAR[0] : 0, ay = alarm ? NEAR[1] : 0, az = alarm ? NEAR[2] : 0;
    const keen = (a.hand ? 2.6 : q >= 0 ? a.guest ? 2 : 1.5 : .85) * (1 - .8 * alarm), ex = o.x + c * gx - s * gz - p[0], ey = o.y + gy - p[1], ez = o.z + s * gx + c * gz - p[2], far = Math.hypot(ex, ey, ez);
    let vx = this.flow[0] - spin * (s * goal[0] + c * goal[2]) + c * gv[0] - s * gv[2] + ex * keen - wx, vy = this.flow[1] + gv[1] + ey * keen * 1.15 - wy, vz = this.flow[2] + spin * (c * goal[0] - s * goal[2]) + s * gv[0] + c * gv[2] + ez * keen - wz;
    if (a.leaving) { const out = Math.sign(rx * c + rz * s) || 1, v = kind.pace * 2.3; I.push = 2; vx = (c * out * .8 + s * .6) * v; vz = (s * out * .8 - c * .6) * v; vy = a.dive > 0 ? -1.15 * v : .15; a.dive -= dt; I.face = NaN; I.slow = 0; loose = 1; }
    if (!a.hand) {
      // Nobody gives way across your path: near you that turns into up or down.
      const L = ax * c + az * s, X = (rx * c + rz * s) * ENTRY[a.band], across = a.guest || a.sound ? 0 : Math.max(0, -L * ENTRY[a.band]) * ease(clamp((1.7 + .3 * S - X) / .9)) * ENTRY[a.band];
      vx += ax + c * across; vz += az + s * across; vy += ay + Math.abs(across) * .7 * (Math.sign(ay) || 1);
      const side = a.guest || a.sound || a.mate >= 0 ? Math.sign(rx * c + rz * s) || 1 : ENTRY[a.band], qx = a.v[0] - this.flow[0], qz = a.v[2] - this.flow[2];
      shoulder(a, rx * c + rz * s, p[1] - o.y, rz * c - rx * s, qx * c + qz * s, a.v[1] - this.flow[1], qz * c - qx * s, side, NEAR, o.span); const k = (a.hit >= 0 ? .8 : 1) * (a.leaving ? .5 : 1) * (kind.gait === 'wing' && this.visit.band === a.band && !a.nth && !a.guest && this.time - this.visit.from < 12 ? .3 : 1); vx += (c * NEAR[0] - s * NEAR[2]) * k; vy += NEAR[1] * k; vz += (s * NEAR[0] + c * NEAR[2]) * k;
    }
    if (still) this.drift(a, dt, vx, vy, vz, q, wx, wy, wz);
    else {
      // ---- which way that is, and how fast. Beside you nobody turns round to fall back: it stops beating and lets the stream take it.
      const f = s * vx - c * vz, r = c * vx + s * vz, turnsBack = Math.max(loose, a.hand ? clamp((far - .7) / 1.2) : 0, q >= 0 ? .75 : 0, clamp((far - 4) / 2)), least = mix(.14 * kind.pace, -9, turnsBack); a.lag = clamp((least - f) / Math.max(.5, U), 0, .35) * (1 - turnsBack); const F = Math.max(f, least), flat = Math.hypot(F, r);
      const face = I.face === I.face, go = a.looks > 0 ? Math.atan2(o.x + s * 3 - p[0], p[2] - o.z + c * 3) : face ? I.face : flat > .12 ? o.way + Math.atan2(r, F) : a.way, by = wrap(go - a.way), quick = a.looks > 0 ? kind.agile * 2 : I.quick, most = quick * (1 + .35 * o.full); a.looks -= dt;
      // Turns like something with weight: the turn itself speeds up and slows down, slowly in a whale and at once in a fish.
      const rate = clamp(by * (face ? 2.6 : 1.9), -most, most), soft = face ? 12 : clamp(5.2 / (.65 + .5 * S), 1.5, 7) * (q >= 0 ? 1.6 : 1);
      // The fins bank first, the body follows, and the tail last.
      const lean = LEAN[kind.gait] ?? .6; a.bank += (clamp(-rate / kind.agile * lean * (.55 + .45 * clamp(a.speed / kind.pace)), -.95, .95) - a.bank) * Math.min(1, dt * 3.4 / (.6 + .42 * S));
      a.rate += (rate - a.rate) * Math.min(1, dt * soft); a.way = wrap(a.way + (a.rate + spin * a.carry) * dt); a.tail += (a.rate - a.tail) * Math.min(1, dt * 2.6 / (.7 + .3 * S));
      const forward = Math.max(0, f * Math.cos(a.way - o.way) + r * Math.sin(a.way - o.way)), steep = clamp(Math.atan2(vy, Math.max(.45 * kind.pace, forward)), -.72, .72); a.climb += (steep - a.climb) * Math.min(1, dt * 2.4 * Math.sqrt(quick) / (.75 + .25 * S));
      // ---- how fast it wants to be, and what it does for that: a burst of strokes until it is there, then a glide until it has lost enough of it.
      const cap = I.push > 1.05 || far > 3.5 || a.hand ? kind.dash * clamp(I.push * .5, .5, 1) : kind.pace * 1.5, jet = kind.way === 'jet' ? .55 + 1.3 * a.squeeze : 1;
      const want = (face ? kind.dash * (I.push > 2 ? .8 : .1) : a.looks > 0 ? kind.pace * .1 : mix(Math.min(cap, Math.max(kind.pace * (I.push < 1 ? .10 : .14), Math.hypot(forward, vy))), kind.pace * I.push * .85, I.slow * (loose ? .3 : 1))) * (1 - .22 * o.rest);
      const note = a.guest || a.sound ? 0 : Math.max(0, (o.notes[a.band] ?? 0) - this.was[a.band]) * 14; if (note > .3) this.sing(a, Math.min(1, note));
      const loss = 1 / (.95 + .55 * S), slack = Math.min(.34, kind.pace * (.05 + .20 * kind.glide)) * (1 - .5 * alarm); if (a.speed < want - slack || a.accent > .55) a.working = true; else if (a.speed > want + slack * .8) a.working = false;
      const effort = (a.working ? clamp(.52 + .9 * (want - a.speed) / kind.pace + .30 * a.accent + .16 * Math.abs(a.rate) / kind.agile + (kind.gait === 'flight' ? .8 * Math.max(0, a.climb) : 0), .45, 1.6) : .09 + .10 * Math.abs(a.rate) / kind.agile) * (1 - .35 * o.rest) * (1 - .7 * I.curl) * (I.push < 1 ? .5 + .5 * I.push : 1);
      a.effort += (effort - a.effort) * Math.min(1, dt * (effort > a.effort ? 4.5 : 1.8) / (.7 + .3 * S));
      // One stroke pushes, and between two of them the water takes some of the speed again.
      const beat = PUSH[kind.gait], push = beat ? 1 + beat[0] * Math.sin(a.beat * beat[2] + a.m.ph * (1 - beat[2]) + beat[1]) : 1, hurry = clamp((want - a.speed) / kind.pace - .5) * (1.3 + I.push);
      a.speed = clamp(a.speed + ((a.effort * 1.42 * kind.pace * push * jet - a.speed) * loss + Math.max(0, want - a.speed) * hurry - Math.max(0, a.speed - want - slack * 1.6) * (1.2 + 2.4 * I.slow)) * dt, 0, kind.dash);
      // ---- and there it is
      a.loop = kind.answer === 'loop' && q >= 0 ? I.loop : a.loop + wrap(I.loop - a.loop) * Math.min(1, dt * 6);
      const up = a.climb + a.loop, l = Math.cos(up) * a.speed * dt; p[0] += Math.sin(a.way) * l + wx * dt; p[2] += -Math.cos(a.way) * l + wz * dt; p[1] += (Math.sin(up) * a.speed + 1.1 * a.nudge + wy) * dt;
      // Whoever has swum out of the picture finds a helpful stream there, that nobody sees.
      if (!a.leaving && !a.guest) { const X = (p[0] - o.x) * c + (p[2] - o.z) * s, Z = (p[2] - o.z) * c - (p[0] - o.x) * s, out = Math.abs(X) - Math.max(.5, o.wide * (4.75 - Z) + .2 * S + .12 * Math.max(0, S - 2)); if (out > 0) { const k = -Math.sign(X) * Math.min(2 + .2 * S, out * 3) * dt; p[0] += c * k; p[2] += s * k; } }
    }
    this.notices(a, dt, o); this.strokes(a, dt);
    const low = (o.sky ? CLOUDS - 1.1 : o.floor.land(p[0], p[2])) + .30 + .16 * S, deep = low - p[1];
    // Out of a wall it comes back to you, and whoever leaves is gone behind it.
    if (deep > 1.6) { if (!a.leaving) { const k = Math.min(1, dt * 1.6); p[0] += (o.x - p[0]) * k; p[2] += (o.z - p[2]) * k; } } else if (deep > 0) p[1] += Math.min(deep * dt * 6, Math.max(1.2, Math.abs(this.flow[1]) + .8) * dt);
    // A breach may go through the skin of the sea; everybody else stays below it.
    if (!o.sky && kind.gait === 'flight' && a.sound) p[1] = Math.max(UP + .7, p[1]);
    else if (!o.sky) { const top = UP - .25 - .1 * S + (kind.answer === 'breach' && a.hit >= 0 ? 1 + .5 * S : 0); if (p[1] > top) p[1] = Math.max(top, p[1] - 7 * dt); }
    // Take the short way across the seam when a full roll finishes.
    a.roll = wrap(a.roll + wrap(I.roll - a.roll) * Math.min(1, dt * 9 / (.8 + .25 * S)));
    if (dt > 0) for (let i = 0; i < 3; i++) { a.v[i] += ((p[i] - flown[i]) / dt - a.v[i]) * Math.min(1, dt * 8); flown[i] = p[i]; }
    u.ph = a.m.ph;
  }
  /** Its own part has a note: one stroke stronger than the others, and a light that runs down its body. Not with every one of them. */
  private sing(a: Animal, how: number): void {
    if (a.sung > this.time) return; a.sung = this.time + 1.1 + .9 * a.seed; a.accent = Math.max(a.accent, .45 + .55 * how); a.rise = .30 + .35 * how; if (a.light >= 1) a.light = -.35;
  }
  /** Jellies and all who are carried. A bell pushes along its own axis, coasts, and sinks a little: it steers by tipping over to where it wants to go. */
  private drift(a: Animal, dt: number, vx: number, vy: number, vz: number, q: number, wx: number, wy: number, wz: number): void {
    const { kind, p, tip } = a, comb = kind.id === 'combJelly' || kind.id === 'siphonophore', S = Math.min(2, kind.size), flat = Math.hypot(vx, vz), top = a.hand ? 3.2 : a.leaving ? kind.dash : kind.dash * 1.5, e = Math.min(1, top / Math.max(.01, flat));
    const note = a.guest || a.sound ? 0 : Math.max(0, (this.noted[a.band] ?? 0) - this.was[a.band]) * 14; if (note > .3) this.sing(a, Math.min(1, note));
    // Its lean, sideways as you see it: slow, as something soft turns.
    const lean = clamp(flat * .95, 0, comb ? 1.05 : .72) / Math.max(.05, flat), k = Math.min(1, dt * (q >= 0 || a.hand ? 2.2 : .8) / (.6 + .4 * S)); tip[0] += (vx * lean - tip[0]) * k; tip[1] += (vz * lean - tip[1]) * k;
    const ph = a.stroke / TAU % 1, squeeze = comb ? .35 : ph < .32 ? Math.sin(Math.PI * ph / .32) ** 2 : 0, power = clamp(.55 + 1.1 * vy + .8 * flat + .5 * a.accent, .35, 1.7) * (a.hand ? 1.4 : 1), l = 1 / Math.hypot(1, tip[0], tip[1]);
    a.effort += ((q >= 0 ? 1.5 : .45 + .55 * power) - a.effort) * Math.min(1, dt * 2);
    // `rate`, `tail` and `climb`: how fast it goes through the water east, south and up. Most of the way across the stream does.
    const thrust = squeeze * power * (.95 + .4 * S) * (comb ? .5 : 1), drag = .85, sink = comb ? .10 : .18 + .03 * S, near = Math.min(1, dt * 1.5);
    a.rate += (vx * e - a.rate) * near + tip[0] * l * thrust * .35 * dt; a.tail += (vz * e - a.tail) * near + tip[1] * l * thrust * .35 * dt;
    a.climb += (thrust * l * .95 - a.climb * drag - sink * (vy > .25 ? .3 : 1) + (vy - a.climb) * (a.hand || q >= 0 ? 2.2 : .75)) * dt; a.speed = Math.abs(a.climb);
    p[0] += (a.rate + wx) * dt; p[2] += (a.tail + wz) * dt; p[1] += (a.climb + wy + 1.1 * a.nudge) * dt; a.way = wrap(a.way + dt * (.10 + .05 * Math.sin(a.stroke * .38)) * a.dir);
  }
  /** Whoever stands on the ground only sways, and curls up under a finger. You swim past it. */
  private stand(a: Animal, dt: number, o: Around, s: number, c: number): void {
    if (a.hit > -5) a.hit += dt; const u = a.hit / LASTS[a.kind.answer]; if (u >= 1) a.hit = -9;
    I.laid = u >= 0 && u < 1 ? ease(clamp(u * 6)) * (1 - ease(clamp((u - .5) * 2.2))) : 0; a.laid += (I.laid - a.laid) * Math.min(1, dt * 7);
    a.stroke += dt * a.kind.swim[2]; a.beat += dt * a.kind.swim[3]; a.m.ph = a.u.ph = a.stroke; a.m.K[0] = a.kind.swim[0]; a.m.K[3] = a.beat; a.m.act[0] = a.laid;
    if ((a.p[0] - o.x) * s - (a.p[2] - o.z) * c < -4) a.leaving = true;
  }

  /** Its strokes, as the shader draws them: fins that are laid back when it hurries, arms that open and close, wings that hold still in a glide. */
  private strokes(a: Animal, dt: number): void {
    const { kind, m, u } = a, [tail, fin, rt, rf] = kind.swim, k = Math.min(1, dt * 7), fast = a.speed / kind.pace, e = a.effort, { gait } = kind;
    let laid = I.laid, squeeze = I.squeeze, spread = I.spread;
    if (gait === 'row' || gait === 'fly' || gait === 'four' || gait === 'cross') laid = Math.max(laid, clamp((fast - 1.7) / 1.3) * (gait === 'row' ? 1 : .6)); else if (gait === 'lion') laid = Math.max(laid, clamp(1 - e * 1.7) * .8); else if (gait === 'cruise') laid = Math.max(laid, clamp((fast - 1.2) / 2) * .6);
    laid = Math.max(laid, .35 * a.felt);
    const tempo = 1.08 - .16 * a.seed;
    a.stroke += dt * rt * tempo * (kind.way === 'drift' ? 1.22 + .36 * e : (.53 + .52 * Math.min(2.4, fast)) * (.52 + .65 * e));
    // Wings and flippers beat while it works. Then they finish their stroke and lie out still in the glide.
    const left = TAU - ((a.beat % TAU) + TAU) % TAU, holds = !a.working && a.hit < 0 && HOLDS.has(gait) ? clamp((left - .08) * 1.1) * .9 : 1;
    a.beat += dt * rf * tempo * (.40 + .60 * Math.min(1.8, fast)) * (.40 + .62 * e) * holds;
    if (kind.sail) spread = a.hit >= 0 ? 0 : clamp(fast - .8);
    if (kind.way === 'jet') { const f = a.beat / TAU % 1; squeeze = Math.max(squeeze, f < .28 ? Math.sin(Math.PI * f / .28) * Math.min(1, .4 + e) : 0); spread = Math.max(spread, (f > .62 ? Math.sin(Math.PI * (f - .62) / .38) * .42 : .05) * (1 - squeeze)); }
    a.laid = mix(a.laid, laid, k); a.squeeze = mix(a.squeeze, squeeze, Math.min(1, dt * 14)); a.spread = mix(a.spread, spread, Math.min(1, dt * 5)); a.curl = mix(a.curl, I.curl, k);
    // Turned about by the finger: the free fins of a fish keep rowing, the wings of a ray lie still in a glide.
    const sung = 1 + .32 * a.accent;
    m.K[0] = tail * (gait === 'row' ? .14 + 1.26 * Math.min(1.08, e) + .13 * a.laid : .16 + 1.04 * e) * sung; m.K[1] = fin * (.20 + .82 * Math.min(1.2, e)) * (1 - .6 * a.curl) * sung; m.K[3] = a.beat;
    // The stroke down is the strong one and the quicker one: a tail that swings like a pendulum moves nobody.
    m.ph = a.stroke + (kind.side || still(kind) ? 0 : .26 * Math.sin(a.stroke + .4));
    m.act[0] = a.laid; m.act[1] = Math.max(a.squeeze, a.curl * .9); m.act[2] = a.spread * (1 - a.curl); m.act[3] = clamp(a.rate / kind.agile, -1, 1) * (kind.way === 'drift' ? 0 : 1);
    if (gait === 'flight') {
      const lift = .5 + .5 * Math.sin(.4 * (a.p[0] + a.p[2]) + this.time * .3);
      const beating = clamp(a.effort * 1.5 - .28);
      const target = fin * (.065 + (kind.answer === 'soar' ? 1 - I.spread : 1) * .84 * Math.max(beating, kind.answer === 'hover' ? I.spread : 0) + .14 * Math.abs(a.rate) - .047 * lift);
      m.K[1] = mix(a.wing, clamp(target, .025, .97), Math.min(1, dt * 3.2));
      a.wing = m.K[1];
    }
    if (kind.way === 'drift') return;
    // The eye goes first, and further than the head can.
    const gaze = u.turnHead as number[], [toSide, toTop] = a.heed;
    gaze[0] = mix(gaze[0], clamp(.75 * toSide + .10 * Math.sin(a.age * .61 + a.seed * TAU), -.9, .9), k);
    gaze[1] = mix(gaze[1], .035 * Math.sin(a.age * .89 + a.seed * 6.) + .22 * toTop, k);
    gaze[2] = a.seed;
    const snap = a.hit >= 0 && a.hit < .5 && (kind.answer === 'dart' || kind.answer === 'school') ? 1.5 : 1, [mid, head, tail_] = kind.flex, roll = 1.9 * a.curl * a.dir, arc = u.arc as number[]; arc[0] = clamp(head * clamp(a.rate / kind.agile, -1.2, 1.2) * snap + Math.min(.62, .16 + head) * toSide * (1 - Math.min(1, Math.abs(a.roll))), -1.1, 1.1) + roll; arc[1] = tail_ * clamp(a.tail / kind.agile, -1.2, 1.2) * snap - roll; arc[2] = mid;
  }
}

/** Seen from you: a place in the world, east, up and south, as right, up and behind. */
export const seen = (p: V3, o: { x: number; z: number; way: number }, to: V3 = [0, 0, 0]): V3 => { const s = Math.sin(o.way), c = Math.cos(o.way), x = p[0] - o.x, z = p[2] - o.z; to[0] = c * x + s * z; to[1] = p[1]; to[2] = c * z - s * x; return to; };
/** How a body lies that looks `by` to the right of your way, steeply up by `nod`, rolled by `roll`. */
export function pose(by: number, nod: number, roll: number, m: number[] = new Array<number>(9)): number[] {
  const s = Math.sin(by), c = Math.cos(by), sn = Math.sin(nod), cn = Math.cos(nod), sr = Math.sin(roll), cr = Math.cos(roll);
  // First as if it looked away from you, then turned to its own way.
  m[0] = -c * sn * sr + s * cn; m[1] = sn * cr; m[2] = -s * sn * sr - c * cn;
  m[3] = -c * cn * sr - s * sn; m[4] = cn * cr; m[5] = -s * cn * sr + c * sn;
  m[6] = c * cr; m[7] = sr; m[8] = s * cr; return m;
}
/** A bell lies as it leans, its crown to where it pushes, and turns slowly about itself. */
function bell(a: Animal, way: number): void {
  const M = a.u.M, s = Math.sin(way), c = Math.cos(way), sway = .13 * Math.sin(a.stroke * .25 + a.seed * 9), x = c * a.tip[0] + s * a.tip[1] + sway, z = c * a.tip[1] - s * a.tip[0] + .6 * sway, l = 1 / Math.hypot(x, 1, z), ux = x * l, uz = z * l;
  let e = Math.cos(a.way), g = -Math.sin(a.way), f = 0; const d = e * ux + g * uz; e -= d * ux; f -= d * l; g -= d * uz; const n = 1 / Math.hypot(e, f, g); e *= n; f *= n; g *= n;
  M[0] = e; M[1] = f; M[2] = g; M[3] = ux; M[4] = l; M[5] = uz; M[6] = f * uz - g * l; M[7] = g * ux - e * uz; M[8] = e * l - f * ux;
  a.trail[0] = .8 * (c * a.rate + s * a.tail); a.trail[1] = clamp(.30 * a.climb, -.2, .3); a.trail[2] = .8 * (c * a.tail - s * a.rate);
}
/** Where it is and how it lies in your picture now, and how brightly it glows. `glow`: what the light and its own notes give. */
export function dress(a: Animal, o: { x: number; z: number; way: number }, glow: number): Animal['u'] {
  // The four who play carry a little more light than the others: so one finds them, also in the dark.
  // Whoever pulls itself along by its flippers dips its head with every pull.
  const { u } = a, lift = u.lift as number[], g = Math.min(1.4, glow + a.glow + (a.sound || a.guest ? 0 : a.kind.lamps ? .42 : .26)) * .5, nod = a.kind.gait === 'fly' || a.kind.gait === 'four' || a.kind.gait === 'lion' ? -.085 * a.m.K[1] * Math.cos(a.beat - .5) : 0; seen(a.p, o, u.C); pose(wrap(a.way - o.way), a.climb + a.loop + nod, a.bank + a.roll, u.M);
  if (a.kind.glass && a.kind.id !== 'siphonophore') bell(a, o.way);
  // The light of a touch runs down its body, from the head on.
  for (let i = 0; i < 4; i++) { const d = a.light * 6 - i - .5; lift[i] = g + (a.light < 1 ? .55 * Math.exp(-d * d) : 0); }
  return u;
}
