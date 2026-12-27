// Who lives around you. Four families, and each of them is one part of the music: turned up it comes closer and brings more of its kind,
// turned down it swims off into the haze. Nobody hangs on a string: everyone swims by its own strokes, turns no faster than it can,
// bends into its turns, beats and glides, keeps clear of the others, and answers a touch the way its kind does.
import type { V3 } from '../math';
import type { Voice } from '../ride/realm';
import { turn } from '../ride/gl';
import { clamp, ease, mix } from '../ride/sky';
import { CLOUDS, UP } from './layers';

/** What a kind does when you touch it. */
export type Answer = 'dart' | 'loop' | 'swoop' | 'bow' | 'spin' | 'chase' | 'back' | 'pass';
export interface Species {
  id: string; name: string; size: number;
  /** Tail bend, wing or flipper beat, strokes (radians a second at its own pace), where the fins begin. 1: the tail beats sideways. */
  swim: readonly [number, number, number, number]; side: number;
  /** Its own pace and its fastest, metres a second; how quickly it can turn, radians a second. */
  pace: number; dash: number; agile: number;
  /** How it bends in a turn: head, tail, and where the stiff middle lies. */
  flex: V3;
  /** So many of them at the usual level. */
  many: number;
  /** 0..1: how much of the time it only glides. */
  glide: number;
  answer: Answer;
}
const sp = (id: string, name: string, size: number, swim: Species['swim'], side: number, pace: number, dash: number, agile: number, flex: V3, many: number, glide: number, answer: Answer): Species => ({ id, name, size, swim, side, pace, dash, agile, flex, many, glide, answer });
export const KIND: Record<string, Species> = {
  whaleShark: sp('whaleShark', 'whale shark', 2.7, [.19, .05, 1.1, .1], 1, 1.4, 3.6, .55, [.02, .30, .42], 1, .15, 'pass'),
  manta: sp('manta', 'manta', 1.75, [.03, .62, 1.35, .06], 0, 1.7, 4.2, .9, [.12, .45, .12], 1, .45, 'loop'),
  eagleRay: sp('eagleRay', 'eagle ray', 1.35, [.03, .62, 1.8, .06], 0, 1.8, 4.8, 1.1, [.10, .5, .20], 1, .4, 'swoop'),
  batRay: sp('batRay', 'bat ray', 1.25, [.03, .62, 1.9, .06], 0, 1.7, 4.6, 1.1, [.10, .5, .20], 1, .4, 'swoop'),
  turtle: sp('turtle', 'turtle', 1.05, [0, 1.05, 1.55, .2], 0, 1.3, 3.4, .8, [.24, 1.1, 0], 1, .5, 'bow'),
  seal: sp('seal', 'seal', 1.35, [.17, .18, 2.3, .06], 1, 2, 5.6, 2, [0, .62, .5], 1, .4, 'spin'),
  seaLion: sp('seaLion', 'sea lion', 1.5, [.05, .8, 2, .08], 0, 2.1, 6, 2, [0, .62, .5], 1, .5, 'chase'),
  divingOtter: sp('divingOtter', 'otter', 1.1, [.15, .08, 2.6, .1], 0, 1.6, 4.4, 1.9, [0, .55, .45], 1, .3, 'back'),
  parrotfish: sp('parrotfish', 'parrotfish', .60, [.13, .42, 4.2, .1], 1, 1.3, 5, 2.6, [.04, .5, .7], 3, .4, 'dart'),
  tang: sp('tang', 'blue tang', .44, [.14, .4, 4.8, .1], 1, 1.3, 5, 3, [.04, .5, .7], 6, .35, 'dart'),
  butterflyfish: sp('butterflyfish', 'butterflyfish', .42, [.12, .35, 5, .1], 1, 1.1, 4.6, 3.2, [.04, .5, .7], 4, .4, 'dart'),
  garibaldi: sp('garibaldi', 'garibaldi', .46, [.15, .4, 4.4, .1], 1, 1.2, 4.8, 2.8, [.04, .5, .7], 4, .4, 'dart'),
  rockfish: sp('rockfish', 'rockfish', .55, [.15, .35, 3.6, .1], 1, 1.1, 4.2, 2.4, [.04, .5, .7], 3, .45, 'dart'),
};
/** One part of the music, deep to bright: who carries it, and what it plays. */
export interface Family { kind: string; voice: Voice }
const f = (kind: string, voice: Voice): Family => ({ kind, voice });
export const CAST: Record<string, readonly Family[]> = {
  focus: [f('whaleShark', 'strings'), f('eagleRay', 'clarinet'), f('turtle', 'piano'), f('parrotfish', 'flute')],
  deeperfocus: [f('manta', 'strings'), f('eagleRay', 'clarinet'), f('turtle', 'piano'), f('tang', 'flute')],
  uplift: [f('manta', 'strings'), f('eagleRay', 'clarinet'), f('butterflyfish', 'piano'), f('parrotfish', 'flute')],
  recovery: [f('manta', 'strings'), f('turtle', 'clarinet'), f('butterflyfish', 'piano'), f('tang', 'flute')],
  study: [f('batRay', 'strings'), f('turtle', 'clarinet'), f('seal', 'piano'), f('garibaldi', 'flute')],
  relax: [f('seaLion', 'strings'), f('turtle', 'clarinet'), f('divingOtter', 'piano'), f('rockfish', 'flute')],
  rain: [f('batRay', 'strings'), f('turtle', 'clarinet'), f('seal', 'piano'), f('rockfish', 'flute')],
  nature: [f('seaLion', 'strings'), f('batRay', 'clarinet'), f('seal', 'piano'), f('garibaldi', 'flute')],
};
/** What a part is called, deep to bright. */
export const PART = ['deep', 'soft', 'bells', 'bright'] as const;

/** How many of a kind there are at a level of 0..2. Turned all the way down one stays, far off, so that it can be called back. */
export const amount = (level: number, many: number) => level < 0 ? 0 : Math.max(1, Math.round(many * (level <= 1 ? level : 1 + (level - 1) * 1.6)));

/** Where a family keeps, seen from you: side, up, ahead (negative), close by; and how wide it spreads. */
const STATION: { at: V3; wide: V3 }[] = [
  { at: [-1.75, 1.05, -4.6], wide: [1.5, .5, 1.9] }, { at: [1.55, .75, -3.2], wide: [1.1, .5, 1.6] },
  { at: [-1.25, .15, -1.9], wide: [.9, .5, 1.5] }, { at: [1.25, .25, -2.4], wide: [.75, .5, .95] },
];
export interface Animal {
  id: number; kind: Species; band: number; nth: number;
  /** Metres east, up, south. Which way it looks, how steeply, how far it leans, how fast it is and how fast it turns. */
  p: V3; way: number; climb: number; bank: number; speed: number; rate: number; tail: number;
  /** Where it is in its stroke, and how hard it works, 0 gliding .. 1.6. */
  stroke: number; effort: number;
  /** Seconds since it was touched, below 0: not. To which side it breaks away. */
  hit: number; dir: number;
  /** An extra roll about its own length, and a loop. */
  roll: number; loop: number;
  leaving: boolean; age: number; glow: number; seed: number;
}
/** How long each answer takes, in seconds. */
export const LASTS: Record<Answer, number> = { dart: 2.4, loop: 4.2, swoop: 3.4, bow: 4.6, spin: 3.6, chase: 3.8, back: 4.4, pass: 6 };
export interface Around {
  x: number; y: number; z: number; way: number; climb: number; speed: number; /** How fast you turn, radians a second. */ turn?: number; /** 0..1: so much grows here that they keep closer. */ dense?: number;
  /** Half of what you see to the sides, in metres for every metre ahead. */ wide: number;
  /** 0..2, how loud each part is. */ levels: readonly number[];
  /** 0..1, how strongly each family's own notes sound now. */ notes: readonly number[];
  /** 0 calm .. 1 full; 0..1 everybody rests; 1 or less for those who want little motion. */ full: number; rest: number; still: number;
  floor: { land(x: number, z: number): number };
  /** You fly over the clouds: up there they are the floor, and there is no surface over anybody. */ sky?: boolean;
}
const wrap = (a: number) => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));
const NONE: readonly Family[] = [];

export class Life {
  all: Animal[] = [];
  cast: readonly Family[] = NONE;
  /** 0..1, how close each family is: it is heard as close as it is seen. */
  readonly close = [0, 0, 0, 0];
  /** Seconds a family stays right beside you, because it was called. */
  private called = [0, 0, 0, 0];
  private pull = [0, 0, 0, 0];
  private count = 0; private wait = 0; private time = 0; private near = 0; private fright = 0;
  private game: { a: number; b: number; until: number } | null = null; private next = 14;
  private was = [0, 0, 0, 0];

  /** Another song: whoever has a part in it stays and takes it, the others swim off. */
  play(song: string): void {
    const cast = CAST[song] ?? CAST.focus;
    if (cast === this.cast) return;
    this.cast = cast; this.called.fill(0);
    const seen = [0, 0, 0, 0];
    for (const a of this.all) { const band = cast.findIndex((q) => q.kind === a.kind.id); if (band < 0) a.leaving = true; else { a.band = band; a.nth = seen[band]++; } }
  }
  /** Everybody comes close, or darts away. */
  gather(): void { this.near = 9; this.fright = 0; }
  scatter(): void { this.fright = 1; this.near = 0; for (const a of this.all) if (a.hit < 0 && a.kind.answer === 'dart') { a.hit = 0; a.dir = Math.random() < .5 ? -1 : 1; } }
  /** A finger drags a family closer (1) or away (-1): for as long as it lies on it. */
  lure(band: number, by: number): void { this.pull[band] = clamp(by, -1, 1); }
  /** Its part, or undefined. It answers in its own way, and its family comes close for a while. */
  touch(id: number): Animal | undefined {
    const a = this.all.find((q) => q.id === id);
    if (!a || a.leaving) return undefined;
    if (a.hit < 0 || a.hit > LASTS[a.kind.answer] * .6) { a.hit = 0; a.dir = -a.dir; }
    a.glow = 1; this.called[a.band] = 30;
    // Its own kind notices, one after the other.
    if (a.kind.answer === 'dart') for (const b of this.all) if (b !== a && b.band === a.band && b.hit < 0 && Math.hypot(b.p[0] - a.p[0], b.p[1] - a.p[1], b.p[2] - a.p[2]) < 1.6) { b.hit = -.001 - .12 * b.nth; b.dir = a.dir; }
    return a;
  }

  private arrive(band: number, o: Around): void {
    const kind = KIND[this.cast[band].kind], id = this.count++, seed = (id * .618) % 1, side = STATION[band].at[0] < 0 ? -1 : 1, first = this.time < 2;
    // Out of the haze ahead, or past you from behind; the very first ones are there already.
    const behind = id % 3 === 2, lx = first ? STATION[band].at[0] : side * (behind ? 3.2 : 5 + 3 * seed), lz = first ? STATION[band].at[2] - 1 - 1.4 * seed : behind ? 8 : -24, s = Math.sin(o.way), c = Math.cos(o.way), x = o.x + c * lx - s * lz, z = o.z + s * lx + c * lz;
    this.all.push({ id, kind, band, nth: this.all.filter((a) => a.band === band && !a.leaving).length, p: [x, clamp(o.y + .6 + seed, (o.sky ? CLOUDS - 1 : o.floor.land(x, z)) + .8, o.sky ? CLOUDS + 14 : UP - .8), z], way: o.way + (first || behind ? 0 : side * -2.6), climb: 0, bank: 0, speed: behind ? o.speed + 2 : kind.pace, rate: 0, tail: 0, stroke: seed * 6.28, effort: .6, hit: -9, dir: seed < .5 ? -1 : 1, roll: 0, loop: 0, leaving: false, age: 0, glow: 0, seed });
  }

  step(dt: number, o: Around): void {
    this.time += dt; this.near = Math.max(0, this.near - dt); this.fright *= Math.exp(-dt * .5); this.wait -= dt;
    const s = Math.sin(o.way), c = Math.cos(o.way), hold = this.near > 0 ? 1 : 0;
    for (let b = 0; b < 4; b++) {
      this.called[b] = Math.max(0, this.called[b] - dt);
      const lv = clamp(o.levels[b] ?? 1, 0, 2), drift = .13 * Math.sin(this.time * (.075 + .013 * b) + b * 1.9);
      const to = clamp((lv <= 1 ? .74 * lv : .74 + .22 * (lv - 1)) + (lv > .05 ? drift : 0) + .34 * hold + (this.called[b] > 0 && lv > .02 ? .30 : 0) + .5 * this.pull[b] - .6 * this.fright);
      this.close[b] += (to - this.close[b]) * Math.min(1, dt * (Math.abs(this.pull[b]) > 0 ? 3 : .7));
    }
    // More or fewer of them: one after the other, never all at once.
    if (this.wait <= 0) for (let b = 0; b < this.cast.length; b++) {
      const kind = KIND[this.cast[b].kind], mine = this.all.filter((a) => a.band === b && !a.leaving), want = amount(o.levels[b] ?? 1, kind.many);
      if (mine.length < want) { this.arrive(b, o); this.wait = this.time < 2 ? 0 : kind.many > 2 ? .35 : 1.1; break; }
      if (mine.length > want) { mine[mine.length - 1].leaving = true; this.wait = .4; break; }
    }
    // Now and then two of them play: one goes after the other.
    if ((this.next -= dt) < 0 && o.rest < .3) {
      this.next = 11 + Math.random() * 14;
      const who = this.all.filter((a) => !a.leaving && a.hit < 0), a = who[Math.floor(Math.random() * who.length)], b = who.filter((q) => q !== a && q.kind.size < (a?.kind.size ?? 0) * 1.6 && q.kind.id !== 'whaleShark')[0];
      this.game = a && b && a.kind.id !== 'whaleShark' ? { a: a.id, b: b.id, until: this.time + 5 } : null;
    }
    if (this.game && this.time > this.game.until) this.game = null;
    for (const a of this.all) this.swim(a, dt, o, s, c);
    this.all = this.all.filter((a) => !a.leaving || a.age < 1 || Math.hypot(a.p[0] - o.x, a.p[2] - o.z) < 30);
    for (let b = 0; b < 4; b++) this.was[b] = o.notes[b] ?? 0;
  }

  private swim(a: Animal, dt: number, o: Around, s: number, c: number): void {
    const { kind, seed } = a, t = this.time, st = STATION[a.band], near = this.close[a.band], small = kind.many > 2, k6 = seed * 6.283;
    a.age += dt; a.glow *= Math.exp(-dt * 1.1);
    // ---- where it would like to be, seen from you
    const ring = small ? Math.sqrt((a.nth + .5) / amount(o.levels[a.band] ?? 1, kind.many)) : a.nth * .75, turnd = a.nth * 2.4 + k6 * .3 + t * (small ? .16 : .05) * (.6 + o.full) * o.still;
    let lz = mix(-11.5, st.at[2], near) * (o.dense ? 1 - .22 * o.dense : 1) + Math.sin(turnd) * st.wide[2] * ring + .7 * Math.sin(t * .11 + k6) * o.still, lx = st.at[0] * (1 + (1 - near) * .9) + Math.cos(turnd) * st.wide[0] * ring + .25 * Math.sin(t * .17 + k6 * 2) * o.still;
    const room = Math.max(.5, o.wide * (5.2 - lz) - .42 * kind.size); lx = clamp(lx, -room, room);
    // Nobody swims into your animal.
    if (Math.abs(lx) < .75 + .3 * kind.size && lz > -2.4 && lz < 2.2) lx = Math.sign(lx || st.at[0]) * (.75 + .3 * kind.size);
    let ly = st.at[1] + (small ? .55 * Math.sin(turnd * 1.7 + a.nth) * st.wide[1] : a.nth * .5) + .16 * Math.sin(t * .23 + k6) * o.still, push = 1, quick = kind.agile, roll = 0, loop = 0, face: number | null = null;
    // ---- what it does because it was touched, as its kind does it
    if (a.hit > -5) a.hit += dt;
    const T = LASTS[kind.answer], u = a.hit / T;
    if (u >= 1) a.hit = -9;
    else if (u >= 0) {
      const wave = Math.sin(Math.PI * u);
      if (kind.answer === 'dart') { // It snaps round and is gone, thinks better of it, and comes to look at you.
        if (u < .22) { face = o.way + a.dir * 1.15; push = 3.4; quick *= 3; } else { lx *= .62; lz = mix(lz, -1.6, wave); push = 1.5; }
      } else if (kind.answer === 'loop') { loop = 6.2832 * ease(u); push = 1.25; quick *= .3; // One great backward loop, its white belly to the light.
      } else if (kind.answer === 'swoop') { ly += 1.9 * wave - .7 * Math.sin(6.283 * u); lx += a.dir * 1.2 * Math.sin(6.283 * u); push = 1.7; quick *= 1.4;
      } else if (kind.answer === 'bow') { lx = Math.sign(st.at[0]) * (.85 + .3 * kind.size); lz = -.9; ly = .45 + .25 * wave; push = 1.5; roll = Math.sign(st.at[0]) * .75 * ease(wave * 1.3); // Right up to your side, and it tips its shell to look at you.
      } else if (kind.answer === 'spin') { const w = 6.283 * ease(u); lx = Math.cos(w) * 1.5 * Math.sign(st.at[0]); ly = .35 + .95 * Math.sin(w); lz = -1.4 - .8 * wave; push = 2.1; quick *= 1.6; roll = 6.2832 * ease(clamp((u - .1) * 1.7)) * a.dir; // Once around you, turning about itself, as seals play.
      } else if (kind.answer === 'chase') { lx = Math.sign(st.at[0]) * mix(1.6, -1.6, ease(clamp(u * 1.8))) * (u > .75 ? mix(1, -1, ease((u - .75) * 4)) : 1); ly = .2 - 1.0 * Math.sin(Math.PI * clamp(u * 1.8)); lz = -1.9; push = 2.3; quick *= 1.5;
      } else if (kind.answer === 'back') { roll = 3.1416 * ease(clamp(u * 4)) * (1 - ease(clamp((u - .75) * 4))) * a.dir; lz = -1.7; ly = .75; push = .9;
      } else { lx = st.at[0] * .45; ly = 1.75 + .2 * wave; lz = -2.6; push = 1.5; } // The great one comes over you, and its shade with it.
    }
    const game = this.game;
    let tx = o.x + c * lx - s * lz, ty = o.y + ly, tz = o.z + s * lx + c * lz, w_ = o.turn ?? 0, vx = Math.sin(o.way) * o.speed - w_ * (s * lx + c * lz), vz = -Math.cos(o.way) * o.speed + w_ * (c * lx - s * lz);
    if (game && u < 0 && a.id === game.a) { const b = this.all.find((q) => q.id === game.b); if (b) { tx = b.p[0] - Math.sin(b.way) * .9; ty = b.p[1] + .1; tz = b.p[2] + Math.cos(b.way) * .9; push = 1.35; quick *= 1.3; } }
    if (game && u < 0 && a.id === game.b) { const w = t * 1.7; tx += c * Math.cos(w) * .9; tz += s * Math.cos(w) * .9; ty += .5 * Math.sin(w * 1.3); push = 1.4; quick *= 1.3; }
    if (a.leaving) { const out = Math.sign((a.p[0] - o.x) * c + (a.p[2] - o.z) * s) || 1; tx = a.p[0] + c * out * 9 + s * 5; tz = a.p[2] + s * out * 9 - c * 5; ty = a.p[1] + .4; vx = vz = 0; push = 1.2; }
    // ---- which way that is, and how fast: it swims there, it is not carried
    let wx = vx + (tx - a.p[0]) * .75, wy = (ty - a.p[1]) * .75, wz = vz + (tz - a.p[2]) * .75;
    for (const b of this.all) {
      if (b === a) continue;
      const dx = a.p[0] - b.p[0], dy = a.p[1] - b.p[1], dz = a.p[2] - b.p[2], d = Math.hypot(dx, dy, dz) + 1e-4, room_ = .42 * (kind.size + b.kind.size) + (small && !(b.kind.many > 2) ? .35 : 0);
      if (d < room_) { const q = (room_ / d - 1) * 1.5; wx += dx * q; wy += dy * q; wz += dz * q; }
    }
    const flat = Math.hypot(wx, wz), go = face ?? (flat > .12 ? Math.atan2(wx, -wz) : a.way), off = wrap(go - a.way), most = quick * (1 + .35 * o.full);
    // Turns like something with weight: the turn itself speeds up and slows down.
    const rate = clamp(off * 2.6, -most, most); a.rate += (rate - a.rate) * Math.min(1, dt * (face === null ? 3.2 : 12)); a.way = wrap(a.way + a.rate * dt); a.tail += (a.rate - a.tail) * Math.min(1, dt * 2.2);
    const steep = clamp(Math.atan2(wy, Math.max(.5, flat)), -.8, .8); a.climb += (steep - a.climb) * Math.min(1, dt * 1.7 * Math.sqrt(quick));
    const sees = Math.max(.2, Math.cos(off)), want = face !== null ? kind.dash * .8 : Math.min(kind.dash * Math.max(1, push * .7), Math.max(kind.pace * .35, Math.hypot(flat, wy) * sees)) * (1 - .35 * o.rest);
    // A loop is one tight ring beside you, in the stream that carries both of you.
    const rings = loop > 0 ? Math.sin(Math.PI * u) ** .5 : 0;
    const had = a.speed; if (rings) a.speed += (kind.pace * 1.05 - a.speed) * Math.min(1, dt * 3); else a.speed += (want - a.speed) * Math.min(1, dt * (want > a.speed ? 1.3 + push : .9));
    // ---- how hard it works for that: a burst of strokes, then a glide. A note of its own is one strong stroke.
    const burst = Math.sin(t * (1.1 + .5 * seed) + k6) > kind.glide * 2 - 1 ? 1 : .12, work = clamp((a.speed - had) / Math.max(dt, .001) * .5) + clamp(a.speed / kind.pace - .9) * .35, note = Math.max(0, (o.notes[a.band] ?? 0) - this.was[a.band]) * 14;
    const effort = clamp(Math.max(burst * .62, work + .35 * push - .2) + note + .25 * Math.abs(a.rate) / kind.agile, .10, 1.6) * (1 - .4 * o.rest); a.effort += (effort - a.effort) * Math.min(1, dt * (effort > a.effort ? 5 : 1.6));
    if (note > .25) a.glow = Math.max(a.glow, Math.min(.8, note));
    a.stroke += dt * kind.swim[2] * (.42 + .55 * Math.min(2.4, a.speed / kind.pace)) * (.45 + .6 * a.effort);
    // ---- and there it is
    a.loop = loop; a.roll += (roll - a.roll) * Math.min(1, dt * 9); if (u < 0 && Math.abs(a.roll) > 3.2) a.roll -= Math.sign(a.roll) * 6.2832;
    a.bank += (clamp(-a.rate * (.35 + .16 * a.speed), -1.05, 1.05) - a.bank) * Math.min(1, dt * 3);
    const steepest = a.climb + loop, f_ = Math.cos(steepest) * a.speed * dt; a.p[0] += Math.sin(a.way) * f_; a.p[2] -= Math.cos(a.way) * f_; a.p[1] += Math.sin(steepest) * a.speed * dt;
    if (rings) {
      // Wherever it was when you touched it: the ring is flown inside your picture.
      const side = (a.p[0] - o.x) * c + (a.p[2] - o.z) * s, ahead = (a.p[0] - o.x) * s - (a.p[2] - o.z) * c, wide = Math.max(.4, o.wide * (5.2 + ahead) - .85 * kind.size), slip = (clamp(side, -wide, wide) - side) * 3 * rings;
      a.p[0] += (vx * rings + c * slip) * dt; a.p[2] += (vz * rings + s * slip) * dt;
    }
    const low = o.floor.land(a.p[0], a.p[2]) + .30 + .16 * kind.size; if (a.p[1] < low) a.p[1] += (low - a.p[1]) * Math.min(1, dt * 6); if (!o.sky) { const top = UP - .25 - .1 * kind.size; if (a.p[1] > top) a.p[1] = Math.max(top, a.p[1] - 7 * dt); }
  }
}

/** Seen from you: a place in the world, east, up and south, as right, up and behind. */
export const seen = (p: V3, o: { x: number; z: number; way: number }): V3 => { const s = Math.sin(o.way), c = Math.cos(o.way), x = p[0] - o.x, z = p[2] - o.z; return [c * x + s * z, p[1], c * z - s * x]; };
/** How a body lies that looks `by` to the right of your way, steeply up by `nod`, rolled by `roll`. */
export function pose(by: number, nod: number, roll: number): number[] {
  const m = turn(Math.PI / 2, nod, roll), s = Math.sin(by), c = Math.cos(by);
  for (let k = 0; k < 9; k += 3) { const x = m[k], z = m[k + 2]; m[k] = c * x - s * z; m[k + 2] = s * x + c * z; }
  return m;
}
/** What the shader is told about its stroke and its bend. */
export const strokeOf = (a: Animal): readonly number[] => { const [t, w, r, z] = a.kind.swim; return [t * (.25 + .95 * a.effort), w * (.35 + .75 * Math.min(1.2, a.effort)), r, z]; };
export const bendOf = (a: Animal): V3 => { const { flex, agile } = a.kind, snap = a.hit >= 0 && a.kind.answer === 'dart' && a.hit < .5 ? 1.5 : 1; return [flex[1] * clamp(a.rate / agile, -1.2, 1.2) * snap, flex[2] * clamp(a.tail / agile, -1.2, 1.2) * snap, flex[0]]; };
