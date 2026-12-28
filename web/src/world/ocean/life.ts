import { makeRoom } from './room';
import type { SoundAnimal } from './ensemble';
// Who lives around you. Four families, and each of them is one part of the music: turned up it comes closer and brings more of its kind,
// turned down it swims off into the haze. And others who only pass by, one after the other. Nobody hangs on a string: everyone swims by its
// own strokes, turns no faster than it can, bends into its turns, beats and glides, keeps clear of the others, and answers a touch the way
// its kind does. The stream that carries you carries them too, so they need not hurry after you: they have time to swim about, across the
// open water before you, side by side, in schools and in pairs.
import type { V3 } from '../math';
import type { Value } from '../ride/gl';
import { clamp, ease, mix } from '../ride/sky';
import { gaitOf, hubsOf, type Moves } from './gaits';
import { type Answer, CAST, type Family, GUESTS, KIND, type Species } from './kinds';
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
  /** For the shader: written anew with every picture, never made anew. */
  m: Moves; u: Record<string, Value> & { C: V3; M: number[]; S: number; arc: V3; lift: number[]; ph: number };
}
/** How long each answer takes, in seconds. */
export const LASTS: Record<Answer, number> = { dart: 2.4, loop: 4.4, swoop: 3.4, bow: 4.6, spin: 3.6, chase: 3.8, back: 4.4, pass: 6.5, breach: 4.4, spyhop: 6, ink: 3.6, pulse: 3.4, curl: 3.2, school: 3.4, glide: 4.6, tilt: 5.6, lure: 5, hover: 3.2, soar: 5.6 };
/** These turn all the way round: another touch meanwhile must not begin them again from the start. */
const WHOLE = new Set<Answer>(['loop', 'spin', 'breach', 'back', 'spyhop']);
export interface Around {
  x: number; y: number; z: number; way: number; climb: number; speed: number; /** How fast you turn, radians a second. */ turn?: number; /** 0..1: so much grows here that they keep closer. */ dense?: number;
  /** Half of what you see to the sides, in metres for every metre ahead. */ wide: number;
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
/** Among themselves these keep close, like one body. */
const flock = (k: Species) => k.many >= 6;
/** Which part's voice somebody has who only passes by: the larger, the deeper. */
const voiceOf = (k: Species) => k.size > 2.2 ? 0 : k.size > 1.3 ? 1 : k.size > .7 ? 2 : 3;

/** What an animal wants to do now. One for all of them, one after the other: nothing is made anew while they swim. */
const I = { x: 0, y: 0, z: 0, push: 1, quick: 1, roll: 0, loop: 0, face: NaN, slow: 0, laid: 0, squeeze: 0, spread: 0, curl: 0 };

export class Life {
  all: Animal[] = [];
  cast: readonly Family[] = NONE;
  /** 0..1, how close each family is: it is heard as close as it is seen. */
  readonly close = [0, 0, 0, 0];
  /** Seconds a family stays right beside you, because it was called. */
  private outside = [0, 0, 0, 0];
  private called = [0, 0, 0, 0];
  private pull = [0, 0, 0, 0];
  /** How many of each family you have let go, and how long nobody comes in their place. */
  private freed = [0, 0, 0, 0]; private alone = [0, 0, 0, 0];
  private elapsed = 0;
  private count = 0; private wait = 0; private time = 0; private near = 0; private fright = 0;
  /** One goes after another; and one comes to look at you. */
  private game: { a: number; b: number; until: number } | null = null; private next = 14;
  private visit = { band: -1, from: 0, side: 1 }; private visits = 35;
  private was = [0, 0, 0, 0];
  /** Who passes by here, who does so now, and since when. */
  private strangers: readonly string[] = NOBODY; private ages: readonly string[] | null = null; private turnOf = 0; private pause = 16;
  /** Where you were a moment ago. */
  private eye = { x: 0, z: 0, way: 0 }; private look = 0;
  /** Present in the interactive ocean. The historical journey has its own guests. */
  sounds?: SoundAnimal[];
  private stranger = { t: 0, side: 1, late: false, stay: 0 };

  private entered = 0;
  /** Another song: whoever has a part in it stays and takes it, the others swim off. */
  play(song: string): void {
    // A new destination clears the old animals, but the swim clock keeps running.
    if (!this.all.length) {
      this.entered = this.time;
      this.outside.fill(0);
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
    a.glow = 1; a.light = 0; this.call(a);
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
    const a: Animal = { wing: .25, id, kind, band, nth, guest, p, way, climb: 0, bank: 0, speed, rate: 0, tail: 0, stroke: seed * 6.28, beat: seed * 4, effort: .6, hit: -9, dir: seed < .5 ? -1 : 1, roll: 0, loop: 0, laid: 0, squeeze: 0, spread: 0, curl: 0, light: 1, leaving: false, age: 0, glow: 0, seed, hand: null, mate: -1, round: 0, dive: 0, looks: 0, nudge: 0, over: false, open: 1, free: 1, m,
      u: { gait: m.gait, K: m.K, wave: m.wave, act: m.act, hub: m.hub, ph: 0, M: pose(0, 0, 0), C: [0, 0, 0], S: kind.size * (.89 + .22 * seed), lift, A: 1, arc: [0, 0, 0], bow: [0, 0], turnHead: [0, 0, 0], dry: kind.gait === 'flight' ? 1 : 0 } };
    this.all.push(a); return a;
  }
  /** The one that carried you until now, as large as it was: it dives away under you and swims off. */
  release(kind: Species, size: number, p: V3, way: number, climb: number, bank: number, speed: number, stroke: number, beat: number): void {
    const a = this.make(kind, voiceOf(kind), 0, true, p, way, speed - speed * clamp(1 - .62 * kind.pace / Math.max(.3, speed))); a.leaving = true; a.dive = 3; a.climb = climb; a.bank = bank; a.stroke = stroke; a.beat = beat; a.u.S = size; a.effort = 1;
  }
  private arrive(band: number, o: Around): void {
    const kind = KIND[this.cast[band].kind], id = this.count, seed = (id * .618) % 1, side = ENTRY[band], rank = this.many(band), first = this.time - this.entered < 2;
    // Out of the haze ahead, or past you from behind; the very first ones are there already.
    const ahead = (x: number, z: number) => this.open(o, x, o.y + 1, z) > .9, s = Math.sin(o.way), c = Math.cos(o.way), behind = id % 3 === 2 || !first && !ahead(o.x + 22 * s, o.z - 22 * c), lx = first ? side * (1.2 + seed * .85) + .58 * Math.sin(rank * 2.4) : side * (behind ? 3.2 : 5 + 3 * seed), lz = first ? -11.2 + 2.3 * band - .82 * seed - (.65 + .56 * kind.size) * rank : behind ? 8 : -22, x = o.x + c * lx - s * lz, z = o.z + s * lx + c * lz;
    this.make(kind, band, this.many(band), false, [x, clamp(o.y + .6 + seed, (o.sky ? CLOUDS - 1 : o.floor.land(x, z)) + .8, o.sky ? CLOUDS + 14 : UP - .8), z], o.way + (first || behind ? 0 : side * -2.6), behind ? kind.dash * .7 : kind.pace);
  }
  /** Rock and hills take the room between you and somebody out there: then its place is nearer to you, in the open water. */
  private open(o: Around, x: number, y: number, z: number): number {
    if (!o.sky) for (let k = 1; k > .3; k -= .2) { const dx = (x - o.x) * k, dz = (z - o.z) * k; if (Math.max(o.floor.land(o.x + dx, o.z + dz), o.floor.land(o.x + dx * .6, o.z + dz * .6)) < y + .9) return k; }
    return o.sky ? 1 : .3;
  }
  private many(band: number): number { let n = 0; for (const a of this.all) if (!a.sound && a.band === band && !a.leaving && !a.guest) n++; return n; }

  step(dt: number, o: Around): void {
    this.elapsed += dt * (.88 + .24 * o.full) * o.still;
    this.time += dt; this.near = Math.max(0, this.near - dt); this.fright *= Math.exp(-dt * .5); this.wait -= dt; this.eye.x = o.x; this.eye.z = o.z; this.eye.way = o.way; this.look++;
    const s = Math.sin(o.way), c = Math.cos(o.way), hold = this.near > 0 ? 1 : 0;
    for (let b = 0; b < 4; b++) {
      this.called[b] = Math.max(0, this.called[b] - dt); if (this.freed[b] && (this.alone[b] -= dt) < 0) this.freed[b] = 0;
      const lv = clamp(o.levels[b] ?? 1, 0, 2), drift = .13 * Math.sin(this.time * (.075 + .013 * b) + b * 1.9);
      const to = clamp((lv <= 1 ? .74 * lv : .74 + .22 * (lv - 1)) + (lv > .05 ? drift : 0) + .34 * hold + (this.called[b] > 0 && lv > .02 ? .30 : 0) + .5 * this.pull[b] - .6 * this.fright);
      this.close[b] += (to - this.close[b]) * Math.min(1, dt * (Math.abs(this.pull[b]) > 0 ? 3 : .7));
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
    if (this.sounds) this.accompany(o, s, c);
    this.together(dt, o);
    this.passing(dt, o, s, c);
    for (const a of this.all) this.swim(a, dt, o, s, c);
    if (o.eye && o.view && o.vertical) this.returnCurrent(dt, o, s, c, o.eye, o.view, o.vertical);
    makeRoom(this.all, o, s, c);
    // Whoever has gone far enough is forgotten.
    let n = 0; for (const a of this.all) if (!a.leaving || a.age < 1 || Math.hypot(a.p[0] - o.x, a.p[2] - o.z) < 30) this.all[n++] = a; this.all.length = n;
    for (let b = 0; b < 4; b++) this.was[b] = o.notes[b] ?? 0;
  }
  // Allow passes. Only when the whole family has been out of sight for
  // several seconds does the current bring one swimmer back into the arc.
  private returnCurrent(dt: number, o: Around, s: number, c: number, eye: readonly number[], v: readonly number[], vertical: number) {
    for (let b = 0; b < 4; b++) {
      let lead: Animal | undefined;
      for (const a of this.all) {
        if (a.band !== b || a.guest || a.sound || a.leaving) continue;
        const dx = a.p[0] - o.x, dz = a.p[2] - o.z;
        const x = c * dx + s * dz - eye[0], y = a.p[1] - eye[1], z = c * dz - s * dx - eye[2];
        const depth = -(v[2]*x + v[5]*y + v[8]*z);
        if (a.hand || (Math.abs(v[0]*x + v[3]*y + v[6]*z) < depth * o.wide * .92 &&
                       Math.abs(v[1]*x + v[4]*y + v[7]*z) < depth * vertical * .92)) {
          lead = undefined;
          break;
        }
        if (!lead || a.nth < lead.nth) lead = a;
      }
      this.outside[b] = lead ? this.outside[b] + dt : 0;
      if (!lead || this.outside[b] <= 3) continue;
      const p = lead.p, x = ENTRY[b] * 1.45, z = -3.6 - b * .8;
      const dx = o.x + c*x - s*z - p[0], dz = o.z + s*x + c*z - p[2];
      const dy = Math.max(o.y + .65, o.sky ? CLOUDS : o.floor.land(p[0], p[2]) + .65) - p[1];
      const flow = dt * ease(clamp((this.outside[b] - 3) / 2)) * Math.min(1.5, 2.2 / Math.max(.1, Math.hypot(dx, dy, dz)));
      p[0] += dx * flow; p[1] += dy * flow; p[2] += dz * flow;
    }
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
      const off = side * (1.7 + .3 * (index % 4)) + .55 * Math.sin(n * 2.4);
      const z = (this.time - this.entered < 2 ? -6 : -12) + .72 * Math.cos(n * 1.7);
      const a = this.make(kind, index % 4, n, false,
        [o.x + c * off - s * z, kind.gait === 'flight' && !o.sky ? UP + 2.2 : Math.min(o.y + 1.4, o.sky ? CLOUDS + 8 : UP - .5), o.z + s * off + c * z],
        o.way + side * .6, kind.pace);
      a.sound = sound;
    }
  }

  private followSound(a: Animal, sound: SoundAnimal) {
    const index = this.sounds!.indexOf(sound), side = index % 2 ? 1 : -1;
    const t = this.time * (.12 + .008 * index) + index * 2.4;
    const k = a.nth * 2.39996 + t * .52, q = (a.nth + .5) / sound.many;
    const radius = Math.sqrt(Math.max(0, 4 * q * (1 - q)));
    I.x = side * (2.05 + .65 * Math.sin(t)) + radius * Math.cos(k) * .85;
    I.y = .7 + .9 * Math.sin(t * .82) + (q - .5) * 1.65;
    I.z = -3.5 - 8 * (1 - sound.level / 2) - 1.8 * Math.cos(t) + radius * Math.sin(k);
    if (a.kind.id === 'starling') {
      // A turning wave travels through the flock. The two halves
      // shear and fold together as a single moving cloud.
      const fold = this.time * .62 - q * 2.1;
      I.x += Math.sin(fold) * (1.7 - q) + .5 * Math.sin(k);
      I.y += .75 * Math.cos(fold + k * .08);
      I.z += 1.5 * Math.sin(fold + q);
    }
    if (a.kind.id === 'pelican') I.y -= 1.25 + .35 * Math.sin(t);
    if (sound.id === 'rain') I.y += 1.5 + Math.sin(this.time * .93 + q * 2.5) * 1.8;
    if (sound.id === 'waves') I.y += Math.sin(this.time * 1.3 + q * 2) * 1.12;
  }
  /** Now and then two of them play: one goes after the other, or they circle. And one after the other comes to look at you. */
  private together(dt: number, o: Around): void {
    if (!this.sounds && (this.next -= dt) < 0 && o.rest < .3) {
      this.next = 15 + Math.random() * 8; this.game = null;
      if (this.visits < 10 || this.time - this.visit.from < 11) return;
      const free = (a: Animal) => !a.sound && !a.leaving && !a.guest && a.hit < 0 && a.mate < 0 && !a.hand && a.kind.way !== 'drift' && a.kind.way !== 'stand' && a.kind.size < 3.2;
      const from = Math.floor(Math.random() * this.all.length), a = this.all.find((q, i) => i >= from && free(q)) ?? this.all.find(free), b = a && this.all.find((q) => q !== a && free(q) && q.kind.size < a.kind.size * 1.6 && a.kind.size < q.kind.size * 1.6 * (Math.random() < .5 ? 1 : 2.5));
      if (a && b) { if (Math.abs(Math.log(a.kind.size / b.kind.size)) < .5 && Math.random() < .6) this.circle(a, b, 9); else this.game = { a: a.id, b: b.id, until: this.time + 5 }; }
    }
    if (this.game && this.time > this.game.until) this.game = null;
    if ((this.visits -= dt) < 0) {
      this.visits = 53 + Math.random() * 14;
      let next = (this.visit.band + 1) % 4;
      for (let j = 0; j < 4; j++) {
        const b = (next + j) % 4;
        if (this.cast[b] && o.levels[b] > .01 && ['turtle', 'seal', 'manta', 'eagleRay', 'seaLion'].includes(this.cast[b].kind)) {
          next = b;
          break;
        }
      }
      this.visit.band = o.rest < .5 ? next : -1;
      this.visit.from = this.time;
      this.visit.side = ENTRY[next];
    }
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
    this.pause = 15 + Math.random() * 16; g.t = 0; g.side = Math.random() < .5 ? -1 : 1; g.late = !stands && (Math.random() < .4 || this.open(o, o.x + s * 14 + c * g.side * 5, o.y + 1.2, o.z - c * 14 + s * g.side * 5) < 1); g.stay = 0;
    const n = flock(kind) ? Math.min(8, kind.many) : Math.min(3, kind.many);
    for (let i = 0; i < n; i++) {
      if (stands) { const x = ax + c * g.side * (1.1 + i * 1.7), z = az + s * g.side * (1.1 + i * 1.7) - i * 1.4; this.make(kind, voiceOf(kind), i, true, [x, o.floor.land(x, z), z], i * 2, 0); continue; }
      this.path(0, kind, i); const x = o.x + c * I.x - s * I.z, z = o.z + s * I.x + c * I.z;
      this.make(kind, voiceOf(kind), i, true, [x, clamp(o.y + I.y, (o.sky ? CLOUDS - 1 : o.floor.land(x, z)) + .8, o.sky ? CLOUDS + 14 : UP - .8), z], o.way + (g.late ? 0 : -g.side * 1.9), kind.pace);
    }
  }
  /** The way of somebody who passes by, 0 in the haze .. 1 gone again. */
  private path(t: number, kind: Species, nth: number): void {
    const { side, late } = this.stranger, q = 2 * t - 1, big = Math.max(0, kind.size - 1.6);
    if (late) { const e = ease(t); I.x = side * mix(3.4 + .4 * big, -2.6, e); I.y = .8 + .5 * big + 1.4 * t; I.z = mix(7, -17, e * .85 + .15 * t); } else { I.x = side * (6.2 - 12.4 * t); I.y = 1.25 + .3 * big + .5 * Math.sin(t * 5); I.z = -3.4 - .9 * big - 13 * q * q; }
    this.beside(kind, nth);
  }
  /** The place of one in its school or behind the first of a pair. */
  private beside(k: Species, nth: number): void {
    if (!nth) return;
    if (k.many === 2) { I.x += k.size * .55 * (nth % 2 ? 1 : -1); I.y -= k.size * .16; I.z += k.size * .60 * nth; return; }
    const r = Math.sqrt(nth) * k.size * .76, w = nth * 2.4; I.x += r * Math.cos(w) * .95; I.y += r * Math.sin(w) * .62; I.z += k.size * (.34 * nth ** .8 + .3 * Math.sin(w * 1.7));
  }

  /** Individual paths returning to the same shoulder. On
   * the return leg the family slips alongside, then overtakes the rider.
   * A school takes the leader's path with a delay proportional to rank. */
  private course(a: Animal, o: Around, t: number): void {
    const { kind, band, nth, seed } = a, shoal = flock(kind) || kind.many === 2;
    const size = kind.size, phase = shoal || kind.id === 'goose' ? band * .73 : seed * 3.7;
    const delay = kind.id === 'goose' ? .068 * nth : shoal ? .16 * nth : .43 * nth;
    const period = 30 + size * 2.7 + 1.7 * band + phase;
    const w = (this.elapsed + 1.5 - delay) * TAU / period
      + band * 1.34 + phase + .14 * Math.sin(t * .145 + phase);
    const pass = Math.cos(w), away = .5 - .5 * pass;
    const wide = clamp(o.wide / .285, .8, 2.2);
    const sign = ENTRY[band];
    const far = 6.6 * (1 - this.close[band]) ** 1.7;
    const slow = kind.way === 'drift', glide = kind.gait === 'wing';
    // Spend most of the arc just ahead, only slipping behind on
    // the tight end. Follow the same shoulder as the leader.
    const sweep = Math.sin(w * 1.31 + .65 * Math.sin(w) + phase);
    const shoulder = 1 - ease(clamp(away * 2.8));
    I.z = 1.55 - (away * .64 + .36 * (1 - shoulder)) * (7.4 + .41 * size)
      - far - .17 * size + .49 * Math.sin(t * .113 + band);
    const reach = 1.89 + .17 * size + .65 * sweep + .32 * Math.sin(w * 2.7 + seed * TAU);
    I.x = sign * mix(reach, 1.55 + .15 * size, shoulder) * wide;
    I.y = .51 + .20 * size + shoulder * (1.24 - 1.12 * Math.abs(o.climb))
      + (glide ? 1.12 : .78) * Math.sin(w * 1.67 + phase);
    if (kind.id === 'goose') {
      const count = Math.max(1, this.many(band));
      const lead = this.time / 21;
      const slot = (leader: number) => {
        const rank = (nth + count - leader % count) % count;
        const row = Math.ceil(rank / 2);
        return (rank % 2 ? 1 : -1) * row;
      };
      const f = Math.floor(lead), blend = ease(clamp(((lead - f) - .72) / .28));
      const old = slot(f), next = slot(f + 1), row = mix(Math.abs(old), Math.abs(next), blend);
      I.x = 1.04 + I.x * .56 + mix(old, next, blend) * .93;
      I.z += 1.29 * row - 1.4;
      I.y += row * .13 + Math.sin(blend * Math.PI) * (old ? -.28 : .65);
    } else if (shoal) this.beside(kind, nth);
    else if (nth) {
      I.x += .7 * Math.sin(nth * 2.4 + w);
      I.y += .59 * Math.cos(nth * 2.3 + w);
      I.z -= .34 * nth;
    }
    if (kind.id === 'tern') {
      const phase = (t * .092 + seed) % 1;
      const hover = ease(clamp((phase - .37) / .16)) * (1 - ease(clamp((phase - .62) / .10)));
      I.y += 1.16 * hover - .87 * Math.sin(Math.PI * clamp((phase - .64) / .23));
      I.slow = .84 * hover;
      I.push = 1 + 1.55 * Math.sin(Math.PI * clamp((phase - .65) / .21));
    }
    if (slow) I.y += .31 * Math.sin(t * .31 + seed * TAU);
    if (kind.way === 'porpoise') I.y += .42 * Math.sin(t * 1.35 + nth * .7);
    // Keep followers on the outside of the rider even when
    // their local school offset points inwards.
    if (kind.id !== 'goose') I.x = sign * Math.max(.82 + .14 * size, I.x * sign);
    if (o.dense) I.z *= 1 - .16 * o.dense;
    const v = this.visit, u = (t - v.from) / 10;
    if (v.band === band && nth === 0 && u > 0 && u < 1 && a.hit < 0 && a.mate < 0) {
      const e = Math.sin(Math.PI * u) ** 2;
      I.x = mix(I.x, v.side * (glide ? .35 : 1.2 + .24 * size), e);
      I.y = mix(I.y, glide ? 3.2 : .93 + .16 * size, e);
      I.z = mix(I.z, glide ? -.45 : -2.9, e);
      if (kind.id === 'seal' || kind.gait === 'lion') I.roll = TAU * ease(clamp((u - .21) / .57)) * v.side;
      if (kind.gait === 'fly') I.face = o.way - v.side * 1.2 * e;
      I.laid = e * .44;
    }
  }

  /** What it does because it was touched, as its kind does it. `u`: 0 now .. 1 it is over. */
  private answer(a: Animal, o: Around, u: number): void {
    const { kind, dir } = a, wave = Math.sin(Math.PI * u), side = Math.sign(I.x) || dir;
    switch (kind.answer) {
      case 'hover':
        I.y += 1.2 * wave; I.slow = wave; I.push = .24 + 1.7 * ease(clamp((u - .62) / .20));
        I.quick *= 1.4; I.spread = .72 * wave; break;
      case 'soar':
        I.x += dir * Math.sin(TAU * u); I.y += wave * 1.65;
        I.z -= .9 * wave; I.roll = .42 * dir * wave; I.spread = wave; break;
      // It snaps round and is gone, thinks better of it, and comes to look at you.
      case 'dart': if (u < .22) { I.face = o.way + dir * 1.25; I.push = 3.4; I.quick *= 3; I.laid = 1; } else { I.x *= .62; I.z = mix(I.z, -1.5, wave); I.push = 1.5; } break;
      // All of them at once, like one hand that turns over, and round in a wide bow.
      case 'school': if (u < .20) { I.face = o.way + dir * 1.7; I.push = 3; I.quick *= 2.4; I.laid = .8; } else { const w = dir * (1.9 - (u - .2) * 6.2); I.x += 1.5 * Math.sin(w); I.z -= 1.0 * Math.cos(w); I.push = 1.8; I.quick *= 1.5; } break;
      // One great backward loop, its white belly to the light.
      case 'loop': I.loop = TAU * ease(u); I.push = 1.25; I.quick *= .3; I.slow = Math.sqrt(wave); break;
      case 'swoop': I.y += 1.9 * wave - .7 * Math.sin(TAU * u); I.x += dir * 1.2 * Math.sin(TAU * u); I.push = 1.9; I.quick *= 1.5; break;
      // Right up to your side, and it tips its shell to look at you.
      case 'bow': I.x = side * (.80 + .26 * kind.size); I.z = -.4 - .5 * Math.max(0, kind.size - 1.2); I.y = .70 + .25 * wave; I.push = 1.8; I.roll = side * .8 * ease(wave * 1.3); break;
      // Once around you, turning about itself, as seals play.
      case 'spin': { const w = TAU * ease(u); I.x = Math.cos(w) * 1.5 * side; I.y = .35 + .95 * Math.sin(w); I.z = -1.4 - .8 * wave; I.push = 2.1; I.quick *= 1.6; I.roll = TAU * ease(clamp((u - .1) * 1.7)) * dir; break; }
      // Under you, up on the other side, and back.
      case 'chase': I.x = side * mix(1.6, -1.6, ease(clamp(u * 1.8))) * (u > .75 ? mix(1, -1, ease((u - .75) * 4)) : 1); I.y = .2 - 1.0 * Math.sin(Math.PI * clamp(u * 1.8)); I.z = -1.9; I.push = 2.3; I.quick *= 1.5; break;
      // On its back, its paws on its belly.
      case 'back': I.roll = Math.PI * ease(clamp(u * 4)) * (1 - ease(clamp((u - .75) * 4))) * dir; I.z = -1.7; I.y = .75; I.push = .9; I.laid = 1; break;
      // The great one comes over you, and its shade with it.
      case 'pass': I.x *= .3; I.y = 1.55 + .22 * kind.size; I.z = mix(I.z, -1.5 - .35 * kind.size, wave); I.push = 1.6; break;
      // Up on end with strong strokes, over onto its side, and it falls back.
      case 'breach': { const up = ease(clamp(u * 5)) * (1 - ease(clamp((u - .30) * 4.6))), over = Math.sin(Math.PI * clamp((u - .24) * 1.6)); I.loop = 1.15 * up - .85 * over * clamp((u - .40) * 5); I.roll = 1.5 * dir * over; I.push = u < .34 ? (1.4 + .38 * kind.size) / kind.pace : .9; I.quick *= u < .45 ? .5 : 1.5; I.slow = clamp(u * 5) * clamp((1 - u) * 4); I.laid = over; I.x *= .7; break; }
      // It stands on its tail, turns, and looks at you.
      case 'spyhop': { const up = ease(clamp(u * 4)) * ease(clamp((1 - u) * 4)); I.loop = 1.32 * up; I.slow = up; I.push = .5; I.face = a.way + dir * .22; I.quick *= .5; I.x = side * (.75 + .2 * kind.size); I.y = .7 + .1 * kind.size; I.z = -1.6 - .3 * kind.size; break; }
      // A cloud of ink, one strong jet, and from further off it looks whether you are still there.
      case 'ink': if (u < .17) { I.face = o.way + dir * .85; I.push = 2.6; I.quick *= 3; I.squeeze = 1 - u * 3; I.slow = 1; } else { I.x *= .7; I.y += .5 * wave; I.spread = .75 * wave; I.push = 1.2; } break;
      case 'pulse': I.y += .9 * wave; I.push = 2; break;
      // It rolls itself up, waits, and opens again.
      case 'curl': I.curl = ease(clamp(u * 5)) * (1 - ease(clamp((u - .55) * 3))); I.laid = I.curl; I.push = .4; I.slow = I.curl; I.x *= .8; I.z = mix(I.z, -1.9, wave); break;
      // Its wings open and it sails away on them, over you and down again.
      case 'glide': I.spread = ease(clamp(u * 6)) * ease(clamp((1 - u) * 5)); I.y += 1.5 * wave; I.x += dir * 1.1 * Math.sin(TAU * u); I.push = 2.2; I.roll = -.5 * dir * Math.sin(TAU * u); break;
      // Slowly it lays itself on its side, as if it sunned itself.
      case 'tilt': I.roll = 1.25 * dir * ease(clamp(wave * 1.5)); I.x *= .7; I.z = mix(I.z, -2.1, wave); I.y += .3 * wave; I.push = 1.3; break;
      // It turns to you, comes, and holds its small lamp up.
      case 'lure': I.x = side * .8; I.y = .5; I.z = -1.5 - .4 * (1 - wave); if (u > .15 && u < .75) { I.face = o.way + side * -2.2; I.slow = 1; I.push = .4; } a.glow = Math.max(a.glow, wave); break;
    }
  }

  private swim(a: Animal, dt: number, o: Around, s: number, c: number): void {
    const { kind, seed, p } = a, t = this.time, k6 = seed * TAU, still = kind.way === 'drift', { u } = a;
    a.age += dt; a.glow *= Math.exp(-dt * 1.1); a.light = Math.min(1, a.light + dt * .8);
    I.push = 1; I.quick = kind.agile; I.roll = I.loop = I.slow = I.laid = I.squeeze = I.curl = 0; I.face = NaN; I.spread = kind.gait === 'sail' && o.sky ? .85 : 0;
    if (kind.way === 'stand') { this.stand(a, dt, o, s, c); return; }
    // ---- where it would like to be, seen from you
    if (a.sound) this.followSound(a, a.sound); else if (a.guest) this.path(Math.min(1, this.stranger.t + .05), kind, a.nth); else this.course(a, o, t);
    const room = Math.max(.5, o.wide * (5.2 - I.z) - .16 * kind.size); if (!a.guest) I.x = clamp(I.x, -room, room);
    if (a.hit > -5) a.hit += dt;
    const T = LASTS[kind.answer], q = a.hit / T; if (q >= 1) a.hit = -9; else if (q >= 0) this.answer(a, o, q);
    if (kind.gait === 'flight') {
      const lift = .5 + .5 * Math.sin(.4 * (p[0] + p[2]) + t * .3);
      I.y += .28 * lift + .18 * Math.sin(t * .71 + k6);
      if (a.sound && !o.sky) {
        I.y = UP - o.y + 1.7 + .5 * I.y;
        I.z = -8.7 + 7.5 * Math.sin(t * .20 + k6);
        I.x += 2.3 * Math.cos(t * .34 + k6);
      }
    }
    // Nobody swims into your animal, and no tail hides you: whoever is that near keeps to one side.
    const clear = 1.0 + .28 * kind.size; if (Math.abs(I.x) < clear && I.z > -2.8 - .28 * kind.size && I.z < 2.2 && I.y < 1.35 + .14 * kind.size) I.x = Math.sign(I.x || ENTRY[a.band]) * clear;
    // ---- where that is in the world. The stream carries everybody: only a part of your pace is left for them to swim, by how quick they are.
    const w_ = o.turn ?? 0; let carry = clamp(1 - .62 * kind.pace / Math.max(.3, o.speed)); carry = mix(carry, 1, still ? 1 : I.slow); a.nudge *= Math.exp(-dt * 5);
    const mate = a.mate >= 0 ? this.of(a.mate) : undefined;
    if (a.mate >= 0) {
      a.round -= dt; if (!mate || mate.leaving || a.leaving || a.round <= 0) a.mate = -1;
      // They circle in the open water before you, each with the other in its eye.
      else if (q < 0 && !a.hand) { const first = a.id < mate.id, r = .30 + .30 * (kind.size + mate.kind.size), w = t * clamp(Math.min(kind.pace, mate.kind.pace) * 1.1 / r, .45, 1.7) + (first ? 0 : Math.PI), e = ease(clamp(a.round)) ; I.x = mix(I.x, r * Math.cos(w), e); I.y = mix(I.y, 1.15 + .3 * Math.sin(w * .5 + (first ? 0 : 2)), e); I.z = mix(I.z, -3.1 - .5 * r + r * Math.sin(w), e); I.push = 1.3; I.quick *= 1.6; carry = mix(carry, 1, e); I.roll += .35 * e; }
    }
    // Before it goes it turns to you once more.
    if (a.looks > 0) { a.looks -= dt; I.face = Math.atan2(o.x - s * -3 - p[0], p[2] - o.z - c * 3); I.slow = 1; I.push = .5; I.quick = kind.agile * 2; carry = 1; }
    if (a.hand) { I.x = a.hand[0]; I.y = a.hand[1]; I.z = a.hand[2]; I.push = 2.4; I.quick = kind.agile * 1.8; I.face = NaN; I.loop = I.roll = 0; }
    // One after the other they look whether the way is open: with every sixth picture is enough.
    if ((this.look + a.id) % 6 === 0 && !a.leaving) a.free = this.open(o, o.x + c * I.x - s * I.z, o.y + I.y, o.z + s * I.x + c * I.z);
    a.open += (a.free - a.open) * Math.min(1, dt * 1.8);
    // When you climb or dive, what lies ahead of you lies higher or lower too.
    let lx = I.x * a.open, lz = I.z * a.open, ly = I.y - (a.hand ? 0 : clamp(lz, -9, 3) * Math.tan(o.climb) * .7);
    let tx = o.x + c * lx - s * lz, ty = o.y + ly, tz = o.z + s * lx + c * lz; const along = Math.cos(o.climb) * o.speed, rise = Math.sin(o.climb) * o.speed, vx = s * along - w_ * (s * lx + c * lz), vz = -c * along + w_ * (c * lx - s * lz), sx = s * along * carry + (o.sky ? 0 : o.parcel?.[2] ?? 0), sz = -c * along * carry + (o.sky ? 0 : o.parcel?.[3] ?? 0);
    const game = this.game;
    if (game && q < 0 && a.mate < 0 && !a.hand) {
      if (a.id === game.a) { const b = this.of(game.b); if (b) { tx = b.p[0] - Math.sin(b.way) * (.3 + .5 * (b.kind.size + kind.size)); ty = b.p[1] + .1; tz = b.p[2] + Math.cos(b.way) * (.3 + .5 * (b.kind.size + kind.size)); I.push = 1.35; I.quick *= 1.3; } }
      else if (a.id === game.b) { const w = t * 1.7; tx += c * Math.cos(w) * .9; tz += s * Math.cos(w) * .9; ty += .5 * Math.sin(w * 1.3); I.push = 1.4; I.quick *= 1.3; }
    }
    let wx = vx - sx + (tx - p[0]) * .75, wy = rise * (1 - carry) + (ty - p[1]) * .75, wz = vz - sz + (tz - p[2]) * .75;
    if (a.leaving) { const out = Math.sign((p[0] - o.x) * c + (p[2] - o.z) * s) || 1, v = kind.pace * 1.7; wx = (c * out * .8 + s * .6) * v; wz = (s * out * .8 - c * .6) * v; wy = a.dive > 0 ? -1.15 * v : .15; a.dive -= dt; I.face = NaN; I.slow = 0; }
    // When the approach to a shoulder is shallow, bank out before
    // entering the rider's sight line. A crossing stays beyond the bow.
    if (!a.leaving) {
      const dx = p[0] - o.x, dz = p[2] - o.z;
      const side = dx*c + dz*s, z = dz*c - dx*s;
      const risk = (a.hit >= 0 ? .38 : 1) * ease(clamp((z + 4.9) / 2.6)) * ease(clamp((1.80 - Math.abs(side)) / 1.4));
      const direction = Math.sign(side || I.x || 1);
      const steer = risk * direction * Math.min(1.7, kind.pace * 1.25);
      wx += steer * c + risk * s * .97;
      wz += steer * s - risk * c * .97;
      wy += risk * (.55 + .4 * kind.size);
    }
    for (const b of this.all) {
      if (b === a) continue;
      const dx = p[0] - b.p[0], dz = p[2] - b.p[2], dy = p[1] - b.p[1], near = .54 * (a.u.S + b.u.S) + (kind.glass ? .55 : 0) + (flock(kind) !== flock(b.kind) ? .3 : 0), d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < near * near && b.id !== a.mate) { const k = (near / (Math.sqrt(d2) + 1e-4) - 1) * 4.8 * b.u.S / (a.u.S + b.u.S); wx += dx * k; wy += dy * k; wz += dz * k; }
    }
    // Slip clear of a larger swimmer by gaining height, then regain
    // the original flank before entering the rider’s foreground.
    if (!a.sound && !a.guest && !a.leaving && !a.hand && a.mate < 0 && q < 0) {
      const side = ENTRY[a.band], offset = side * ((p[0] - o.x) * c + (p[2] - o.z) * s);
      const returnToSide = ease(clamp((1.1 - offset) / 1.3)) * side;
      // Give a large, slow-turning animal a wider turning radius by
      // retaining forward momentum even when the family falls behind.
      if (!still && kind.agile < .5 && kind.size > 3) {
        const drift = Math.max(0, .16 * kind.pace - (s * wx - c * wz));
        wx += s * drift; wz -= c * drift;
      }
      wx += c * returnToSide; wz += s * returnToSide; wy += .36 * Math.abs(returnToSide);
    }
    if (still) {
      const x = (p[0] - o.x) * c + (p[2] - o.z) * s, z = (p[2] - o.z) * c - (p[0] - o.x) * s;
      const w = Math.max(.5, o.wide * (4.35 - z) + .17 * kind.size);
      const back = 2.6 * (clamp(x, -w, w) - x);
      this.drift(a, dt, wx + sx + back * c, wy, wz + sz + back * s, q);
    } else {
      // ---- which way that is, and how fast: it swims there through the stream
      const flat = Math.hypot(wx, wz), face = I.face === I.face, go = face ? I.face : flat > .12 ? Math.atan2(wx, -wz) : a.way, off = wrap(go - a.way), most = I.quick * (1 + .35 * o.full);
      // Turns like something with weight: the turn itself speeds up and slows down.
      const rate = clamp(off * 2.6, -most, most);
      // The fins bank first. The body follows, with drag on the tail.
      a.bank += (clamp(-rate * (.29 + .14 * a.speed), -.86, .86) - a.bank) * Math.min(1, dt * 5.4);
      a.rate += (rate - a.rate) * Math.min(1, dt * (face ? 12 : 3.2)); a.way = wrap(a.way + a.rate * dt); a.tail += (a.rate - a.tail) * Math.min(1, dt * 2.2);
      const steep = clamp(Math.atan2(wy, Math.max(.5, flat)), -.8, .8); a.climb += (steep - a.climb) * Math.min(1, dt * 1.7 * Math.sqrt(I.quick));
      const sees = Math.max(.25, Math.cos(off)), free = Math.max(kind.pace * .35, Math.hypot(flat, wy) * sees);
      // The strokes of an arm or of a mantle push it on by jerks.
      const jet = kind.way === 'jet' ? .55 + 1.3 * a.squeeze : 1;
      const want = (face ? kind.dash * (I.push > 2 ? .8 : .1) : Math.min(kind.dash * Math.max(1, I.push * .7), mix(free, kind.pace * I.push * .85, I.slow))) * (1 - .35 * o.rest) * jet;
      const had = a.speed; a.speed += (want - a.speed) * Math.min(1, dt * (want > a.speed ? 1.3 + I.push : .9 + 2 * I.slow));
      // ---- how hard it works for that: a burst of strokes, then a glide. A note of its own is one strong stroke.
      const burst = Math.sin(t * (1.1 + .5 * seed) + k6) > kind.glide * 2 - 1 ? 1 : .12, work = clamp((a.speed - had) / Math.max(dt, .001) * .5) + clamp(a.speed / kind.pace - .9) * .35, note = a.guest || a.sound ? 0 : Math.max(0, (o.notes[a.band] ?? 0) - this.was[a.band]) * 14;
      const effort = clamp(Math.max(burst * .62, work + .35 * I.push - .2) * (1 - .7 * I.curl) + note + .25 * Math.abs(a.rate) / kind.agile, .10, 1.6) * (1 - .4 * o.rest); a.effort += (effort - a.effort) * Math.min(1, dt * (effort > a.effort ? 5 : 1.6));
      if (note > .25) a.glow = Math.max(a.glow, Math.min(.8, note));
      // ---- and there it is

      a.loop = kind.answer === 'loop' ? I.loop : a.loop + (I.loop - a.loop) * Math.min(1, dt * 7);
      const up = a.climb + a.loop, f = Math.cos(up) * a.speed * dt; p[0] += Math.sin(a.way) * f + sx * dt; p[2] += -Math.cos(a.way) * f + sz * dt; p[1] += (Math.sin(up) * a.speed + 1.1 * a.nudge) * dt;
      if (!a.leaving && (!a.guest || I.slow > .02)) {
        // What it shows, it shows inside your picture, wherever it was when you touched it, and it comes along when you turn. And whoever has
        // swum out of the picture finds a helpful stream there that nobody sees.
        const x = (p[0] - o.x) * c + (p[2] - o.z) * s, z = (p[2] - o.z) * c - (p[0] - o.x) * s, k = I.slow, wide = Math.max(.35, o.wide * (5.2 - z) - .45 * kind.size), out = Math.abs(x) - Math.max(.5, o.wide * (4.6 - z) + .15 * kind.size);
        const slip = ((clamp(x, -wide, wide) - x) * 2.4 * k - w_ * z * k - (out > 0 ? Math.sign(x) * Math.min(1.6 + .25 * kind.size, out * 4.2) : 0)) * dt, back = ((Math.min(z, -1) - z) * 2 * k + w_ * x * k - clamp(z - .8 + (out > 0 ? .3 * kind.size : 0)) * 1.2) * dt;
        p[0] += c * slip - s * back; p[2] += s * slip + c * back;
      }
    }
    if (!a.leaving) p[1] += rise * carry * dt;
    this.strokes(a, dt);
    const low = (o.sky ? CLOUDS - 1.1 : o.floor.land(p[0], p[2])) + .30 + .16 * kind.size, deep = low - p[1];
    // Over a stone it rises. Out of a wall it comes back to you, and whoever leaves is gone behind it.
    if (deep > 1.6) { if (!a.leaving) { const k = Math.min(1, dt * 1.6); p[0] += (o.x - p[0]) * k; p[2] += (o.z - p[2]) * k; } } else if (deep > 0) p[1] += deep * Math.min(1, dt * 6);
    // A breach may go through the skin of the sea; everybody else stays below it.
    if (!o.sky && kind.gait === 'flight' && a.sound) p[1] = Math.max(UP + .7, p[1]);
    else if (!o.sky) { const top = UP - .25 - .1 * kind.size + (kind.answer === 'breach' && a.hit >= 0 ? 1 + .5 * kind.size : 0); if (p[1] > top) p[1] = Math.max(top, p[1] - 7 * dt); }
    // Take the short way across the seam when a full roll finishes.
    a.roll = wrap(a.roll + wrap(I.roll - a.roll) * Math.min(1, dt * 9));
    u.ph = a.m.ph;
  }
  /** Jellies and all who are carried: they pulse, sink a little, and stay with the water around you. */
  private drift(a: Animal, dt: number, wx: number, wy: number, wz: number, u: number): void {
    const { kind, p } = a, k = Math.min(1, dt * 1.4), v = a.hand ? 3 : a.leaving ? kind.dash : 9, l = Math.hypot(wx, wz), e = Math.min(1, v / Math.max(.01, l)), beat = kind.id === 'combJelly' ? 0 : Math.max(0, Math.sin(clamp((a.stroke % TAU - .32) / 2.1) * Math.PI)) ** 2;
    const stroke = kind.id === 'combJelly' ? .035 * Math.sin(a.stroke) : (.54 * beat - .145) * kind.size;
    // Here speed is only what lies under the pulse: its way is kept in `rate` and `tail`, metres a second east and south.
    a.rate += (wx * e - a.rate) * k; a.tail += (wz * e - a.tail) * k; a.speed += (Math.min(kind.dash, Math.abs(wy)) + .10 * beat - a.speed) * k; a.climb += (clamp(wy, -kind.dash, kind.dash) + stroke - a.climb) * Math.min(1, dt * 2);
    p[0] += a.rate * dt; p[2] += a.tail * dt; p[1] += (a.climb + 1.1 * a.nudge) * dt; a.effort = u >= 0 ? 1.5 : .6; a.way = wrap(a.way + dt * (.14 + .06 * Math.sin(a.stroke * .38)) * a.dir);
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
    const tempo = 1.08 - .16 * a.seed;
    a.stroke += dt * rt * tempo * (kind.way === 'drift' ? 1.22 + .36 * e : (.53 + .52 * Math.min(2.4, fast)) * (.52 + .65 * e));
    a.beat += dt * rf * tempo * (.40 + .60 * Math.min(1.8, fast)) * (.40 + .62 * e);
    if (kind.sail) spread = a.hit >= 0 ? 0 : clamp(fast - .8);
    if (kind.way === 'jet') { const f = a.beat / TAU % 1; squeeze = Math.max(squeeze, f < .28 ? Math.sin(Math.PI * f / .28) * Math.min(1, .4 + e) : 0); spread = Math.max(spread, (f > .62 ? Math.sin(Math.PI * (f - .62) / .38) * .42 : .05) * (1 - squeeze)); }
    a.laid = mix(a.laid, laid, k); a.squeeze = mix(a.squeeze, squeeze, Math.min(1, dt * 14)); a.spread = mix(a.spread, spread, Math.min(1, dt * 5)); a.curl = mix(a.curl, I.curl, k);
    // Turned about by the finger: the free fins of a fish keep rowing, the wings of a ray lie still in a glide.
    m.K[0] = tail * (gait === 'row' ? .24 + 1.16 * Math.min(1.08, e) + .13 * a.laid : .25 + .95 * e); m.K[1] = fin * (.22 + .80 * Math.min(1.2, e)) * (1 - .6 * a.curl); m.K[3] = a.beat; m.ph = a.stroke;
    m.act[0] = a.laid; m.act[1] = Math.max(a.squeeze, a.curl * .9); m.act[2] = a.spread * (1 - a.curl); m.act[3] = clamp(a.rate / kind.agile, -1, 1) * (kind.way === 'drift' ? 0 : 1);
    if (gait === 'flight') {
      const lift = .5 + .5 * Math.sin(.4 * (a.p[0] + a.p[2]) + this.time * .3);
      const run = Math.cos(a.age * (.69 + .56 * a.seed) + a.seed * TAU);
      const beating = clamp((run - (kind.glide * 2 - 1) + .22) * 3.5);
      const target = fin * (.065 + (kind.answer === 'soar' ? 1 - I.spread : 1) * .84 * Math.max(beating, kind.answer === 'hover' ? I.spread : 0) + .14 * Math.abs(a.rate) - .047 * lift);
      m.K[1] = mix(a.wing, clamp(target, .025, .97), Math.min(1, dt * 3.2));
      a.wing = m.K[1];
    }
    if (kind.way === 'drift') return;
    // The pupil tracks the observer briefly, longer after a touch.
    const attention = .18 + .72 * a.glow + .15 * Math.sin(a.age * .61 + a.seed * TAU);
    const gaze = u.turnHead as number[];
    gaze[0] = mix(gaze[0], attention * Math.sin(a.way - this.eye.way) * .55, k);
    gaze[1] = mix(gaze[1], .035 * Math.sin(a.age * .89 + a.seed * 6.) - .1 * attention, k);
    gaze[2] = a.seed;
    const snap = a.hit >= 0 && a.hit < .5 && (kind.answer === 'dart' || kind.answer === 'school') ? 1.5 : 1, [mid, head, tail_] = kind.flex, roll = 1.9 * a.curl * a.dir, arc = u.arc as number[]; arc[0] = head * clamp(a.rate / kind.agile, -1.2, 1.2) * snap + roll; arc[1] = tail_ * clamp(a.tail / kind.agile, -1.2, 1.2) * snap - roll; arc[2] = mid;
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
/** Where it is and how it lies in your picture now, and how brightly it glows. `glow`: what the light and its own notes give. */
export function dress(a: Animal, o: { x: number; z: number; way: number }, glow: number): Animal['u'] {
  const { u } = a, lift = u.lift as number[], g = Math.min(1.4, glow + a.glow) * .5; seen(a.p, o, u.C); pose(wrap(a.way - o.way), a.climb + a.loop, a.bank + a.roll, u.M);
  // The light of a touch runs down its body, from the head on.
  for (let i = 0; i < 4; i++) { const d = a.light * 6 - i - .5; lift[i] = g + (a.light < 1 ? .55 * Math.exp(-d * d) : 0); }
  return u;
}
