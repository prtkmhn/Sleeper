// Living light. A few hundred small lights that can be a word, a shoal, a great breathing jellyfish
// or the stars of the sleeping deep. Everything is worked out here and drawn in one call.
import { type GL, type Mesh, type Program, draw, freeMesh, mesh, program, update } from '../gl';
import { applyCommon, type Frame } from '../frame';
import { type V3, Rand, clamp, mix, smooth } from '../math';

/** Numbers for each light: place, size | the way it is stretched, how bright | gold 0, sea 1, violet 2 | mote 0, fish 1. */
export const STRIDE = 10;
const VS = `#version 300 es
layout(location=0) in vec2 aCorner;
layout(location=1) in vec4 aAt; layout(location=2) in vec4 aWay; layout(location=3) in vec2 aKind;
uniform mat4 uViewProj; uniform vec2 uViewport; uniform float uLens; uniform float uTime; uniform float uBoost;
out vec2 vQ; out vec4 vShape; out vec2 vKind;
void main() {
  vec4 a = uViewProj*vec4(aAt.xyz - aWay.xyz*.5, 1.), b = uViewProj*vec4(aAt.xyz + aWay.xyz*.5, 1.);
  float w = .5*(a.w + b.w);
  if (min(a.w, b.w) < .5 || aWay.w < .003) { gl_Position = vec4(2., 2., 2., 1.); return; }
  vec2 dir = (b.xy/b.w - a.xy/a.w)*uViewport*.5;
  float len = length(dir); dir = len > .01 ? dir/len : vec2(1., 0.);
  float r = aAt.w*uLens/w, dim = min(1., r/.75); r = max(r, .75);
  float halo = 3.4*r, x = aCorner.x*(len*.5 + halo), y = aCorner.y*halo;
  vec4 p = mix(a, b, .5);
  gl_Position = p + vec4((dir*x + vec2(-dir.y, dir.x)*y)*2./uViewport*p.w, 0., 0.);
  vQ = vec2(x, y); vShape = vec4(len*.5, r, uBoost*aWay.w*dim*dim*smoothstep(1.5, 5., w), fract(aAt.w*917.)*6.28);
  vKind = aKind;
}`;
const FS = `#version 300 es
precision highp float;
uniform float uTime;
in vec2 vQ; in vec4 vShape; in vec2 vKind; out vec4 o;
void main() {
  float L = vShape.x, r = vShape.y;
  vec2 q = vQ;
  float along = clamp(q.x/max(L, r), -1., 1.);
  // A tail that beats, and a body that is narrow before it.
  q.y += vKind.y*r*.8*smoothstep(.3, -1., along)*sin(uTime*7. + vShape.w + along*2.);
  float body = mix(1., mix(.32 + .5*smoothstep(-.62, -1., along), 1., smoothstep(-.6, .25, along)), vKind.y);
  float d = length(vec2(max(0., abs(q.x) - L), q.y/body))/r;
  float core = exp(-d*d*1.7), halo = exp(-d*1.35)*.3*(1. - smoothstep(2.4, 3.4, d));
  vec3 gold = vec3(1., .6, .2), sea = vec3(.12, .8, 1.), violet = vec3(.56, .26, 1.);
  vec3 c = vKind.x < 1. ? mix(gold, sea, vKind.x) : mix(sea, violet, min(1., vKind.x - 1.));
  o = vec4((mix(c, vec3(1.), .34*core*core)*core + c*halo)*vShape.z, 0.);
  if (o.r + o.g + o.b < .003) discard;
}`;

/** Where the eye is and what it sees: a point u, v of the glass lies at eye + ahead*far + (right*u + up*v)*wide*far. */
export interface Glass { eye: V3; ahead: V3; right: V3; up: V3; wide: number; middle: V3; time: number }
const onGlass = (g: Glass, u: number, v: number, far: number): V3 => {
  const k = g.wide * far;
  return [0, 1, 2].map((i) => g.eye[i] + g.ahead[i] * far + (g.right[i] * u + g.up[i] * v) * k) as V3;
};
/** Slow swirls of the water, cheap enough for every light. */
const swirl = (p: number, a: number, b: number, t: number) => Math.sin(a * .31 + t * .7 + p) + Math.sin(b * .47 - t * .5 + p * 1.7) * .6;

interface Figure { readonly count: number; done: boolean; step(dt: number, g: Glass, out: Float32Array, at: number): void }

const NEAR = 13;
/** Words and drawings: light in the water where the finger was. Let go, every letter becomes a small shoal and swims off. */
export class Writing implements Figure {
  count = 0; done = false;
  private u: Float32Array; private v: Float32Array; private group: Uint16Array; private born: Float32Array; private seed: Float32Array;
  private p: Float32Array; private w: Float32Array; private leaves: number[] = []; private middle: number[][] = [];
  private t = 0; private going = -1; private fade = -1; private heard = 0; private told?: (n: number, x: number, y: number) => void;
  constructor(readonly most: number, private r: Rand) {
    this.u = new Float32Array(most); this.v = new Float32Array(most); this.group = new Uint16Array(most); this.born = new Float32Array(most);
    this.seed = new Float32Array(most); this.p = new Float32Array(most * 3); this.w = new Float32Array(most * 3);
  }
  get free(): boolean { return this.going >= 0; }
  /** One light at u, v. `wait` seconds until it comes; without a wait it is there at once, under the finger. */
  put(u: number, v: number, group: number, wait = -1): boolean {
    if (this.count >= this.most || this.free) return false;
    const i = this.count++;
    this.u[i] = u; this.v[i] = v; this.group[i] = group; this.seed[i] = this.r.next();
    this.born[i] = wait < 0 ? -this.t - 1 : this.t + wait;
    return true;
  }
  wipe(): void { this.count = 0; }
  /** Each letter leaves in its turn, and `told` hears of it; -1 when the last is far away. */
  letGo(told?: (n: number, x: number, y: number) => void): void {
    const groups = Math.max(1, ...this.group.subarray(0, this.count)) + 1, gap = Math.min(.5, 5 / groups);
    this.leaves = Array.from({ length: groups }, (_, k) => this.t + .5 + k * gap);
    this.middle = Array.from({ length: groups }, () => [0, 0, 0]);
    for (let i = 0; i < this.count; i++) { const m = this.middle[this.group[i]]; m[0] += this.u[i]; m[1] += this.v[i]; m[2]++; }
    for (const m of this.middle) { m[0] /= m[2] || 1; m[1] /= m[2] || 1; }
    this.going = this.t; this.told = told; this.heard = 0;
  }
  /** Quickly out of the way. */
  leave(): void { this.fade = this.t; }
  step(dt: number, g: Glass, out: Float32Array, at: number): void {
    const t = this.t += dt, { p, w } = this;
    while (this.free && this.heard < this.leaves.length && t >= this.leaves[this.heard]) {
      const m = this.middle[this.heard]; if (m[2]) this.told?.(this.heard, m[0], m[1]); this.heard++;
    }
    if (this.free && this.told && this.heard >= this.leaves.length && t - this.leaves[this.leaves.length - 1] > 7.5) { this.told(-1, 0, 0); this.told = undefined; }
    const gone = this.fade >= 0 ? 1 - smooth(0, .7, t - this.fade) : 1, side = g.right, up = g.up, far = g.ahead;
    let last = 0;
    for (let i = 0; i < this.count; i++) {
      const k = i * 3, o = at + i * STRIDE, s = this.seed[i], n = this.group[i], quick = this.born[i] < 0;
      const age = quick ? t + this.born[i] + 1 : t - this.born[i], home = onGlass(g, this.u[i], this.v[i], NEAR);
      if (age <= 0) { out[o + 7] = 0; continue; }
      if (age <= dt * 1.5 || p[k] === 0 && p[k + 1] === 0) {
        // A letter gathers itself out of the water below it.
        const a = s * 6.283, d = quick ? .05 : 2.2 + 2.6 * s;
        for (let c = 0; c < 3; c++) { p[k + c] = home[c] + (side[c] * Math.cos(a) + up[c] * (quick ? Math.sin(a) : -1.2 - Math.abs(Math.sin(a)))) * d; w[k + c] = 0; }
      }
      const free = this.free ? t - this.leaves[n] : -1;
      let fish = 0, away = 0, light: number, size: number;
      if (free <= 0) {
        const stiff = 26, slack = 8.5;
        for (let c = 0; c < 3; c++) {
          const sway = (swirl(s * 6.3, p[k] + c * 3, p[k + 1], t) * (side[c] + up[c] * .7)) * .035;
          w[k + c] += ((home[c] + sway - p[k + c]) * stiff - w[k + c] * slack) * dt; p[k + c] += w[k + c] * dt;
        }
        light = (.62 + .2 * Math.sin(t * 1.7 + s * 6.3 + this.u[i] * 3)) * (quick ? 1 + 1.4 * Math.exp(-age * 3) : smooth(0, .5, age));
        size = .036 + .022 * s;
      } else {
        // First they play round each other where the letter was, then the whole shoal turns to the dark and goes.
        away = smooth(1.6, 5.2, free + s * .8);
        const m = this.middle[n], turn = free * 1.25 + n * 1.9, wide = (.5 + 3.1 * smooth(0, 2.6, free)) * (.45 + .9 * ((s * 13) % 1));
        const c0 = onGlass(g, m[0] * (1 - .25 * smooth(0, 4, free)), m[1] + .12 * Math.sin(free * .8 + n), NEAR + 3 * smooth(0, 3, free));
        const speed = mix(5, 9, away) * (.8 + .4 * s);
        for (let c = 0; c < 3; c++) {
          const ring = c0[c] + (side[c] * Math.cos(turn + s * 5) + up[c] * Math.sin(turn * .8 + s * 7) * .6 + far[c] * Math.sin(turn + s * 5) * .8) * wide;
          const off = g.eye[c] + far[c] * 95 + side[c] * (Math.sin(n * 2.4) * 26 + (s - .5) * 26) + up[c] * (Math.cos(n * 1.7) * 9 - 4 + (s * 7 % 1 - .5) * 16);
          let way = (ring - p[k + c]) * (1 - away) * 2.4 + (off - p[k + c]) * .12 * away;
          way += (swirl(s * 9, p[k + ((c + 1) % 3)], p[k + ((c + 2) % 3)], t * 1.6)) * .8;
          w[k + c] += (way - w[k + c]) * (1 - Math.exp(-dt * 2.6));
        }
        const v = Math.hypot(w[k], w[k + 1], w[k + 2]) || 1, cap = Math.min(1, speed / v);
        for (let c = 0; c < 3; c++) p[k + c] += w[k + c] * cap * dt;
        fish = smooth(0, .9, free);
        light = (1 - smooth(9, 13, free)) * (.62 + .3 * Math.sin(t * 2.2 + s * 20));
        size = .036 + .045 * fish * (1 + away) + .022 * s;
      }
      last = Math.max(last, light);
      const v = Math.hypot(w[k], w[k + 1], w[k + 2]) || 1, long = fish * (.3 + .2 * s) * (1 + away) + Math.min(.3, v * .03) * (1 - fish);
      out[o] = p[k]; out[o + 1] = p[k + 1]; out[o + 2] = p[k + 2]; out[o + 3] = size;
      out[o + 4] = w[k] / v * long; out[o + 5] = w[k + 1] / v * long; out[o + 6] = w[k + 2] / v * long; out[o + 7] = light * gone;
      out[o + 8] = .12 * s + fish * 1.7 * ((n * .381 + s * .16) % 1); out[o + 9] = fish;
    }
    this.done = gone <= 0 || this.free && last <= 0 && t - this.going > 3;
  }
}

const RIBS = 26, THREADS = 18;
/** A jellyfish as big as the view, spun from threads of light. It breathes, and you breathe with it. */
export class Breather implements Figure {
  done = false; b = 0; private t = 0; private fade = -1; private seed: Float32Array; private past = new Float32Array(64); private head = 0; private clock = 0; private flow = 0;
  private bell: number; private rows: number; private rim: number; private arms: number; private a = [0, 0, 0]; private z = [0, 0, 0];
  constructor(readonly count: number, r: Rand) {
    this.seed = Float32Array.from({ length: count * 2 }, () => r.next());
    this.rows = Math.floor(count * .44 / RIBS); this.bell = this.rows * RIBS; this.rim = this.bell + Math.floor(count * .3 / THREADS) * THREADS; this.arms = this.rim + Math.floor(count * .035) * 4;
  }
  leave(): void { if (this.fade < 0) this.fade = this.t; }
  /** How open it was a moment ago: what hangs below follows late. */
  private ago(s: number): number { const x = Math.min(62, s * 20), i = Math.floor(x), k = x - i; return this.past[(this.head - i + 64) % 64] * (1 - k) + this.past[(this.head - i + 63) % 64] * k; }
  /** A rib of the bell at v, 0 the crown .. 1 the rim. It opens wide as it fills, and folds in at the rim as it lets go. */
  private rib(a: number, v: number, p: number[]): void {
    const open = this.ago(v * .3), wide = Math.sin(v * 1.62) * (.56 + .44 * open) * (1 - .24 * (1 - open) * v ** 4) * (1 + .035 * v * v * Math.sin(a * 13));
    p[0] = Math.cos(a) * wide; p[1] = Math.cos(v * 1.5) * (.82 - .2 * open) - .06 + .035 * v * Math.sin(a * 3 + this.t * .9); p[2] = Math.sin(a) * wide;
  }
  /** A long thread from the rim. */
  private thread(a: number, d: number, n: number, p: number[]): void {
    const open = this.ago(.3 + d * 1.7), wide = (.5 + .44 * open) * (1 - .42 * d), w = d * (.13 + .05 * Math.sin(n));
    p[0] = Math.cos(a) * wide + w * Math.sin(this.t * .7 + n * 1.3 - d * 4.4); p[1] = -.02 - d * (1.5 + .5 * Math.sin(n * 2.7)) * (1.06 - .12 * open); p[2] = Math.sin(a) * wide + w * Math.cos(this.t * .6 + n - d * 3.6);
  }
  /** The frilled arms in the middle. */
  private arm(n: number, d: number, p: number[]): void {
    const a = n * 1.571 + .5 + d * 2.4 + this.t * .12, w = .05 + .085 * Math.abs(Math.sin(d * 11 + n)) * (1 - .5 * d);
    p[0] = Math.cos(a) * w + .09 * d * Math.sin(this.t * .62 + n - d * 4); p[1] = .34 - d * 1.25 + .07 * this.ago(d); p[2] = Math.sin(a) * w;
  }
  step(dt: number, g: Glass, out: Float32Array, at: number): void {
    const t = this.t += dt, b = this.b, was = this.ago(.1), { a: p, z: q } = this;
    for (this.clock += dt; this.clock > .05; this.clock -= .05) this.past[this.head = (this.head + 1) % 64] = b;
    this.flow += clamp((b - was) * 3, -1, 1) * dt * .55;
    const come = smooth(0, 3.6, t), alive = this.fade >= 0 ? 1 - smooth(0, 2.4, t - this.fade) : 1; this.done = alive <= 0;
    const FAR = 21, unit = Math.min(g.wide, .6) * FAR * .8;
    const mid = onGlass(g, 0, .26 / Math.max(.7, Math.min(1.6, g.wide * 2.2)) + .05 * b, FAR), tilt = .34 + .05 * Math.sin(t * .23), ct = Math.cos(tilt), st = Math.sin(tilt), lean = .07 * Math.sin(t * .31);
    const loose = 1 - come + (1 - alive) * 1.2;
    for (let i = 0; i < this.count; i++) {
      const o = at + i * STRIDE, s = this.seed[i * 2], r = this.seed[i * 2 + 1];
      let light: number, tone: number, size: number;
      if (i < this.bell) {
        const n = Math.floor(i / RIBS), a = (i % RIBS) / RIBS * 6.283 + t * .035, v = (n + .5) / this.rows;
        if (n === this.rows - 1) { this.rib(a, 1, p); this.rib(a + 6.283 / RIBS, 1, q); light = .45 + .4 * b; tone = 1.9; size = .026; }
        else {
          const m = n / (this.rows - 1), e = (n + 1.04) / (this.rows - 1);
          this.rib(a, m, p); this.rib(a, e, q);
          // Light runs down the ribs as you breathe in, and back up as you breathe out.
          const run = Math.exp(-((((v * .8 - this.flow + 9) % 1) - .5) ** 2) * 40);
          light = .15 + .16 * b + run * (.35 + .75 * b); tone = .55 + 1.15 * v; size = .022 + .016 * run;
        }
      } else if (i < this.rim) {
        const k = i - this.bell, n = k % THREADS, all = (this.rim - this.bell) / THREADS, d = Math.floor(k / THREADS), a = n / THREADS * 6.283 + .2 + t * .035;
        this.thread(a, d / all, n, p); this.thread(a, (d + 1.04) / all, n, q);
        const run = Math.exp(-((((d / all * .7 - this.flow + n * .13 + 9) % 1) - .5) ** 2) * 60);
        light = (.34 + 1.1 * run) * (1 - d / all) ** .7 * (.5 + .5 * b); tone = 1.7 - .9 * d / all; size = .018 + .016 * run;
      } else if (i < this.arms) {
        const k = i - this.rim, n = k % 4, all = (this.arms - this.rim) / 4, d = k >> 2;
        this.arm(n, d / all, p); this.arm(n, (d + 1.04) / all, q);
        light = (.4 - .28 * d / all) * (.35 + .65 * b); tone = .02 + .5 * d / all; size = .034;
      } else {
        // The water itself: in with the breath to a warm heart, and out again.
        const k = i - this.arms, a = s * 6.283 + t * .1 * (r - .5), e = r * 2 - 1, c = Math.sqrt(1 - e * e), glow = k < 7, open = this.ago(.2 * s);
        const far = glow ? .05 + .02 * k : k % 4 ? mix(1.35 + 1.1 * s, .2 + .3 * s, open) : .06 + .2 * s;
        for (const w of [p, q]) { w[0] = Math.cos(a) * c * far; w[2] = Math.sin(a) * c * far; w[1] = .32 + e * far * .7; }
        if (glow) { light = .012 + .035 * b; tone = k < 5 ? .05 : 1.5; size = .34 + .3 * b; }
        else { light = k % 4 ? .1 + .6 * open * (1 - .4 * s) : .3 + .8 * b; tone = k % 4 ? .15 + .85 * (1 - open) : 0; size = k % 4 ? .022 + .014 * s : .04; }
      }
      // It comes together out of the sea, and goes back into it.
      const late = Math.max(0, loose - .3 * s) * 2.6, dx = late * Math.cos(s * 40), dy = late * (r - .75), dz = late * Math.sin(s * 40), whole = 1 - .85 * Math.min(1, late * 2);
      const x = (p[0] + q[0]) / 2, y = (p[1] + q[1]) / 2, z = (p[2] + q[2]) / 2 + dz, X = x + lean * y + dx, Y = y + dy, sx = (q[0] - p[0]) * whole, sy = (q[1] - p[1]) * whole, sz = (q[2] - p[2]) * whole;
      const y2 = Y * ct - z * st, z2 = Y * st + z * ct, sy2 = sy * ct - sz * st, sz2 = sy * st + sz * ct;
      for (let c = 0; c < 3; c++) {
        out[o + c] = mid[c] + (g.right[c] * X + g.up[c] * y2 - g.ahead[c] * z2) * unit;
        out[o + 4 + c] = (g.right[c] * sx + g.up[c] * sy2 - g.ahead[c] * sz2) * unit;
      }
      // The far side of the glass is fainter.
      out[o + 3] = size * unit; out[o + 7] = .6 * light * alive * smooth(0, .7, come * 1.5 - s * .5) * (.62 + .38 * clamp(.5 + z * 1.2)); out[o + 8] = tone; out[o + 9] = 0;
    }
  }
}

/** The stars of the deep: plankton that comes out as the sea falls asleep, and gathers into the animals it knows. */
export class Stars implements Figure {
  done = false; deep = 0; bright = 1; private t = 0; private seed: Float32Array; private field: number; private shape: number[][] = []; private next: number[][] | null = null; private k = 0; private show = 0;
  constructor(readonly count: number, r: Rand, private outlines: () => number[][]) {
    this.seed = Float32Array.from({ length: count * 4 }, () => r.next()); this.field = Math.floor(count * .4);
  }
  step(dt: number, g: Glass, out: Float32Array, at: number): void {
    const t = this.t += dt, S = this.seed, on = smooth(.25, .75, this.deep) * this.bright, FAR = 60;
    // Half a minute to come, a minute to stay, and then the next animal.
    this.k += dt; const cycle = this.k / 80;
    if (!this.shape.length && on > .1 || cycle >= 1) { this.next = this.outlines(); this.shape = this.next; this.k = 0; }
    this.show = smooth(.02, .22, cycle) * (1 - smooth(.82, .98, cycle)) * smooth(.45, .8, this.deep) * this.bright;
    const wide = Math.min(.62, g.wide * .62) / g.wide;
    for (let i = 0; i < this.count; i++) {
      const o = at + i * STRIDE, a = S[i * 4], b = S[i * 4 + 1], c = S[i * 4 + 2], d = S[i * 4 + 3], star = i >= this.field && this.shape.length > 0;
      let u = (a * 2 - 1) * 1.25, v = (b * 2 - 1) * 1.25 / Math.min(1, g.wide * 1.2), far = 34 + 40 * d, light = on * (.16 + .7 * c ** 4), size = .05 + .13 * c ** 5;
      u += .02 * Math.sin(t * .05 + d * 6.3); v += ((t * .0022 * (1 + c) + b) % 1) * .1;
      if (star) {
        const p = this.shape[Math.floor((i - this.field) * this.shape.length / (this.count - this.field))], back = .5 - p[0], k = this.show;
        const x = p[0] * wide * 1.5 + .05 * Math.sin(t * .04), y = .34 / Math.min(1, g.wide * 1.35) + (p[1] + .05 * back * back * 2 * Math.sin(3.4 * back - t * .5)) * wide * 1.5;
        u = mix(u, x, k); v = mix(v, y, k); far = mix(far, FAR, k); light = mix(light, .6 + .75 * c * c, k) * Math.max(on, k * .9); size = mix(size, .045 + .11 * c ** 3, k);
      }
      const p = onGlass(g, u, v, far);
      out[o] = p[0]; out[o + 1] = p[1]; out[o + 2] = p[2]; out[o + 3] = size * far / 34; out[o + 4] = out[o + 5] = out[o + 6] = 0;
      out[o + 7] = light * (.75 + .25 * Math.sin(t * (.6 + d) + a * 40)); out[o + 8] = star ? .8 + .3 * d : .9 + .9 * d * d; out[o + 9] = 0;
    }
  }
}

/** How many lights each thing may use, by what the phone can carry. */
export const LIGHTS = [{ word: 1500, line: 240, fill: 220, jelly: 1700, stars: 460 }, { word: 1200, line: 190, fill: 180, jelly: 1400, stars: 360 }, { word: 900, line: 150, fill: 140, jelly: 1100, stars: 280 }, { word: 700, line: 120, fill: 110, jelly: 900, stars: 220 }];

export class Lights {
  writing?: Writing; jelly?: Breather; stars?: Stars;
  private fading: Figure[] = []; private p?: Program; private m?: Mesh; private data = new Float32Array(0); private live = 0; private r = new Rand(4711);
  constructor(private gl: GL) {}
  /** Whether anything here moves for a person who is watching it. */
  get busy(): boolean { return !!this.writing || !!this.jelly || this.fading.length > 0; }
  get count(): number { return this.live; }

  pen(level: number): Writing { return this.writing && !this.writing.free ? this.writing : this.writing = new Writing(LIGHTS[level].word, this.r); }
  private retire(f: Breather | Writing): void { f.leave(); this.fading.push(f); }
  wipe(): void { if (this.writing && !this.writing.free) this.retire(this.writing); this.writing = undefined; }
  breathe(b: number | null, level: number): void {
    if (b === null) { if (this.jelly) this.retire(this.jelly); this.jelly = undefined; return; }
    this.jelly ??= new Breather(LIGHTS[level].jelly, this.r); this.jelly.b = b;
  }
  sink(deep: number, bright: number, level: number, outlines: () => number[][]): void {
    if (deep <= .2) { this.stars = undefined; return; }
    this.stars ??= new Stars(LIGHTS[level].stars, this.r, outlines); this.stars.deep = deep; this.stars.bright = bright;
  }

  step(dt: number, g: Glass): void {
    if (this.writing?.done) this.writing = undefined;
    this.fading = this.fading.filter((f) => !f.done);
    const all: Figure[] = [this.stars, this.jelly, ...this.fading, this.writing].filter(Boolean) as Figure[];
    const need = all.reduce((n, f) => n + (f instanceof Writing ? f.most : f.count), 0);
    if (this.data.length < need * STRIDE) this.data = new Float32Array(need * STRIDE);
    let at = 0;
    for (const f of all) { f.step(dt, g, this.data, at * STRIDE); at += f.count; }
    this.live = at;
  }
  /** Lights drawn just now, for tests and measuring. */
  get seen(): Float32Array { return this.data.subarray(0, this.live * STRIDE); }

  /** `boost` keeps the lights bright when the sea around them is dimmed. */
  render(f: Frame, boost = 1): void {
    if (!this.live) return;
    const gl = this.gl;
    this.p ??= program(gl, VS, FS, 'lights');
    this.m ??= mesh(gl, [{ loc: 0, size: 2, data: new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]) }, { loc: 1, size: 4, data: new Float32Array(4), divisor: 1, dynamic: true }]);
    update(gl, this.m, 1, this.seen);
    gl.bindVertexArray(this.m.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.m.buffers[1]);
    for (const [loc, size, at] of [[1, 4, 0], [2, 4, 4], [3, 2, 8]]) {
      gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, STRIDE * 4, at * 4); gl.vertexAttribDivisor(loc, 1);
    }
    this.p.use(); applyCommon(gl, this.p, f);
    gl.uniform1f(this.p.u.uLens, f.height * f.proj[5] * .5); gl.uniform1f(this.p.u.uBoost, boost);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false); gl.enable(gl.DEPTH_TEST);
    draw(gl, this.m, gl.TRIANGLE_STRIP, this.live);
    gl.depthMask(true); gl.disable(gl.BLEND); gl.bindVertexArray(null);
  }
  destroy(): void { if (this.p) this.gl.deleteProgram(this.p.prog); if (this.m) freeMesh(this.gl, this.m); }
}
