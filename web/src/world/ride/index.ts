// The ride: you sit with a lantern on a great animal and fly, above the clouds or deep in the sea. It plugs in where the old
// sea does (World), so the music, the timer, the mixer and every page stay the same; only the picture and the hand differ.
import type { World, WorldHost, WorldLights } from '../index';
import { units } from '../gl';
import type { V3 } from '../math';
import { controls, everyFrame, FramePace } from '../pace';
import { coatOf, dress, freeCoat, model } from '../parts/flesh';
import { formOf } from '../parts/forms';
import type { Mesh } from '../gl';
import type { Cast } from '../parts/sculpt';
import { TideInk } from '../tide';
import { apply, clouds, compile, type GL, nextFrame, type Paint, sprite, type Target, target, turn, use, type Value } from './gl';
import type { Frame, Place, Realm } from './realm';
import { fetchRealm, homeOf } from './realms';
import { SHARED, shadersOf } from './shaders';
import { clamp, ease, mix, palette, SUN } from './sky';

/** What is under a finger: a quarter of your animal (0 head to 3 tail), a friend beside it, the ground (clouds, sand, leaves) or the open. */
export type Touched = { on: 'whale' | 'calf' | 'cloud' | 'sky'; band: number; who?: number };
export interface Spot { x: number; y: number; r: number }
/** What the hand and the few words on the ride ask of the picture. Points are -1..1 across the glass, y up. */
export interface RideView {
  pick(nx: number, ny: number): Touched;
  /** A finger has landed: light, a ring over the ground, a guest out of it. */
  touched(at: Touched, nx: number, ny: number, strength?: number): void;
  /** A finger draws light; null when it lifts. */
  finger(nx: number | null, ny?: number): void;
  /** How high you fly, 0 low (calm) to 1 (full). */
  height(v: number): void;
  /** Leans into a turn: a new song. */
  bank(dir: number): void;
  /** Up in one long leap, or only a friend. */
  breach(friend?: number): void;
  /** The friends come to you, dart away, or everyone sinks and rests. */
  gather(): void;
  scatter(): void;
  settle(): void;
  /** The sun or moon: its height on its clock, 0..1, and whether the night is falling whatever the clock says. */
  sun(h: number, now?: boolean, dark?: boolean): void;
  menu(open: boolean): void;
  /** How strongly the four parts of the music sound now. */
  parts(levels: readonly number[] | undefined): void;
  /** Flies to the place of a song. */
  go(song: string): void;
  /** Where you are, or where you are flying to. */
  readonly place: { song: string; name: string; friends: string[]; night: boolean; sky: boolean };
  /** How bright it is behind the words, 0..1. */
  readonly light: number;
  readonly sunAt: Spot;
  readonly lantern: Spot;
  /** You have arrived, and everybody is there. */
  readonly settled: boolean;
  /** For the tests: so many seconds later, in one picture. */
  later(seconds: number): void;
}

/** Camera: how far it sees in, and where the horizon lies on the glass. */
const F = 1.62, HOR = .20;
const pitch = Math.atan(HOR / F), cp = Math.cos(pitch), sp = Math.sin(pitch), VIEW = [1, 0, 0, 0, cp, sp, 0, -sp, cp];
/** The middle of each quarter of a back, along the body. */
const QUARTER = [.36, .10, -.16, -.42];
/** By how well the device keeps up: pixels per point, the short side of the ground picture, and how many of a shoal swim. */
const TIERS = [[2, 340, 1], [1.8, 300, .8], [1.35, 235, .5], [1, 165, .3]] as const;
const WORDS = 9000;

/** A sculpted animal in its painted skin, and what was measured on it. */
interface Body { mesh: Mesh; skin: WebGLTexture; bump: WebGLTexture; eye: readonly number[]; look3: V3; iris: V3; wide: number[]; top(x: number): number }
/** One part of the world with its shaders ready, and the place of one song in it. */
interface Stage { song: string; realm: Realm; place: Place; paint: Record<string, Paint> }
interface Guest { x: number; z: number; t: number; side: number; slow: number }

/** You from behind, wrapped in a blanket, with a lantern on a stick. */
const rider = (g: CanvasRenderingContext2D) => {
  const c = g.createLinearGradient(20, 0, 80, 0); c.addColorStop(0, '#141a2c'); c.addColorStop(.72, '#2b3350'); c.addColorStop(1, '#8a6a4a'); g.fillStyle = c;
  g.beginPath(); g.moveTo(12, 112); g.quadraticCurveTo(16, 62, 40, 54); g.quadraticCurveTo(60, 54, 68, 76); g.quadraticCurveTo(76, 96, 78, 112); g.quadraticCurveTo(45, 119, 12, 112); g.fill();
  g.beginPath(); g.ellipse(43, 42, 13, 14.5, .1, 0, 7); g.fill();
  g.strokeStyle = '#1a1c28'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(66, 92); g.lineTo(84, 24); g.quadraticCurveTo(86, 18, 91, 20); g.stroke();
  g.fillStyle = '#ffe0a0'; g.beginPath(); g.ellipse(91, 31, 6.5, 8.5, 0, 0, 7); g.fill();
};

const back = (v: readonly number[]): V3 => [v[0], cp * v[1] + sp * v[2], -sp * v[1] + cp * v[2]];
const ray = (x: number, y: number): V3 => { const l = Math.hypot(x / F, y / F, 1); return back([x / F / l, y / F / l, -1 / l]); };

export async function createRide(canvas: HTMLCanvasElement, host: WorldHost): Promise<World & { ride: RideView }> {
  const maybe = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'low-power' });
  if (!maybe) throw new Error('no-webgl2');
  const gl: GL = maybe, say = (text: string, f: number) => host.progress?.(text, f);
  const half = !!(gl.getExtension('EXT_color_buffer_float') ?? gl.getExtension('EXT_color_buffer_half_float'));
  gl.getExtension('OES_texture_float_linear');
  let lost = false, running = false, raf = 0;
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; running = false; cancelAnimationFrame(raf); host.onLost?.('lost'); });
  say('Flying up…', .15);
  await nextFrame();
  const info = gl.getExtension('WEBGL_debug_renderer_info'), soft = /swiftshader|llvmpipe|software/i.test(String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)));
  const phone = /iPhone|iPad|Android|Mobile/i.test(navigator.userAgent) || Math.min(screen.width, screen.height) < 700;
  const best = clamp(Math.round(host.level ?? (soft ? 3 : phone ? 1 : 0)), 0, 3), pace = new FramePace(best, host.level != null);
  const made = new Map<string, Promise<{ realm: Realm; paint: Record<string, Paint> }>>();
  /** The place of a song: its part of the world is fetched and made ready the first time you go there. */
  const find = async (song: string): Promise<Stage> => {
    const id = homeOf(song);
    let m = made.get(id);
    if (!m) { m = fetchRealm(id).then(async (realm) => ({ realm, paint: await compile(gl, shadersOf(realm)) })); m.catch(() => { made.delete(id); }); made.set(id, m); }
    const { realm, paint } = await m;
    return { song, realm, paint, place: realm.places[song] ?? Object.values(realm.places)[0] };
  };
  const [shared, noise, first] = await Promise.all([compile(gl, SHARED), clouds(gl), find(host.scene?.mode ?? 'ocean')]);
  say('Flying up…', .7);
  const you = sprite(gl, 256, 300, rider), none = gl.createVertexArray()!, calmly = matchMedia('(prefers-reduced-motion: reduce)');

  // The animals are sculpted beside the page; until they are there you already fly.
  const bodies = new Map<string, Body | undefined>();
  const wear = (id: string, c: Cast, wide: number): Body => {
    const mesh = dress(gl, formOf(id)!, c, 1, wide), coat = coatOf(mesh)!, reach = [0, 0, 0, 0], tops = new Float32Array(24).fill(-9);
    for (let i = 0; i < c.pos.length; i += 3) {
      const x = c.pos[i], q = x > .23 ? 0 : x > -.03 ? 1 : x > -.29 ? 2 : 3, at = clamp(Math.floor((x + .6) * 20), 0, 23);
      reach[q] = Math.max(reach[q], Math.abs(c.pos[i + 2]));
      if (Math.abs(c.pos[i + 2]) < .045) tops[at] = Math.max(tops[at], c.pos[i + 1]);
    }
    return { mesh, skin: coat.skin, bump: coat.bump, eye: coat.eye, look3: coat.look, iris: coat.iris, wide: reach.map((v) => clamp(v * .8, .13, .36)), top: (x) => Math.max(.02, tops[clamp(Math.floor((x + .6) * 20), 0, 23)]) };
  };
  const call = (id: string, detail: number, wide: number) => {
    if (bodies.has(id)) return;
    bodies.set(id, undefined);
    model(id, [detail], ([c]) => { if (!lost && bodies.has(id)) bodies.set(id, wear(id, c, wide)); });
  };
  const crewOf = (p: Place) => [...(p.carrier.own ? [] : [p.carrier.id]), ...p.friends.filter((f) => !f.own).map((f) => f.id), p.guest.id, ...(p.shoals ?? []).map((x) => x.id)];
  const invite = (p: Place) => {
    const paint = best > 1 ? .6 : 1;
    if (!p.carrier.own) call(p.carrier.id, .2, 1000 * paint);
    for (const f of p.friends) if (!f.own) call(f.id, .16, 560 * paint);
    call(p.guest.id, .12, 360 * paint);
    for (const x of p.shoals ?? []) call(x.id, .05, 160);
  };
  /** Whoever no place needs any more goes, and with them their memory. */
  const farewell = (stay: Place[]) => {
    const keep = new Set(stay.flatMap(crewOf));
    for (const [id, b] of bodies) if (!keep.has(id)) {
      bodies.delete(id);
      if (b) { freeCoat(gl, b.mesh); Object.values(b.mesh.buffers).forEach((x) => gl.deleteBuffer(x)); if (b.mesh.index) gl.deleteBuffer(b.mesh.index); gl.deleteVertexArray(b.mesh.vao); }
    }
  };
  let here = first, coming: Stage | undefined, heading = first.song;
  invite(here.place);
  const present = () => here.place.carrier.own || !!bodies.get(here.place.carrier.id);

  // ---- how everything stands now, and where it is going
  let time = 0, last = 0, asp = 1, veiled: Target | undefined, drawn = 0, maxFps = 30, awake = -9;
  let sunH = .56, sunGo = .56, dark = 0, darkGo = 0, day = here.place.night ? 0 : 1;
  let go = 0, lean = 0, leanGo = 0, camx = 0, high = 0, highGo = 0, far = 0, farGo = 0;
  /** 1: your animal is out of sight, on the way to or from another place. Diving: into another part of the world, 1 down, -1 up. */
  let under = 1, diving = 0, look = [...here.place.look], old = here, blend = 1, foam: V3 = [...here.realm.veil];
  let calm = 0, calmGo = 0, breath = 0, menu = 0, menuGo = 0, rest = 0, restGo = 0, near = 0, nearUntil = 0, next = 3;
  let up = -1, away = 0, ring = [0, 0, 0, 0], tilt = [0, 0], tiltGo = [0, 0], light = .56;
  const rolls = [-1, -1, -1], glow = [0, 0, 0, 0], music = [0, 0, 0, 0], guests: Guest[] = [], trail: { x: number; y: number; t: number }[] = [];
  let finger: [number, number] | null = null, lantern: Spot = { x: 0, y: -.2, r: .1 }, sunAt: Spot = { x: .3, y: .5, r: .2 };
  let cam: V3 = [0, 1.95, 5.1], body = { C: [0, -.42, 0] as V3, M: turn(Math.PI / 2, 0, 0), S: here.place.carrier.size }, friends: typeof body[] = [];
  const wake = () => { awake = time; };
  const visit = (x: number, z: number, slow = 1) => { if (guests.length < 5) guests.push({ x, z, t: 0, side: x < 0 ? -1 : 1, slow }); };
  const glass = (w: readonly number[]) => {
    const a = w[0] - cam[0], b = w[1] - cam[1], c = w[2] - cam[2], y = cp * b - sp * c, z = -(sp * b + cp * c);
    return [a * F / z, y * F / z, F / z];
  };

  // ---- words of light
  const words = new Float32Array(WORDS * 4), wordBuffer = gl.createBuffer(), wordsVa = gl.createVertexArray()!;
  gl.bindVertexArray(wordsVa); gl.bindBuffer(gl.ARRAY_BUFFER, wordBuffer); gl.bufferData(gl.ARRAY_BUFFER, words.byteLength, gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0); gl.bindVertexArray(null);
  let count = 0, sent = 0, groups: { id: number; u: number; v: number; n: number }[] = [], leaving: { at: number; id: number; u: number; v: number }[] = [], told: ((group: number, u: number, v: number) => void) | undefined, gone = 0;
  const NEVER = 1e6, EACH = 3;
  const lights: WorldLights = {
    put(u, v, group, wait = 0) {
      if (count + EACH > WORDS) return;
      wake();
      const g = groups.find((x) => x.id === group) ?? (groups.push({ id: group, u: 0, v: 0, n: 0 }), groups[groups.length - 1]);
      g.u += u; g.v += v; g.n++;
      for (let i = 0; i < EACH; i++, count++) words.set([u * asp, v * asp, time + wait, NEVER + group], count * 4);
    },
    wipe() { count = sent = 0; groups = []; leaving = []; told = undefined; },
    letGo(tell) {
      wake(); told = tell;
      // One after the other, but soon: all of it is gone in about four seconds.
      const step = Math.min(.16, 1.5 / Math.max(1, groups.length));
      leaving = groups.map((g, i) => ({ at: time + .1 + i * step, id: g.id, u: g.u / g.n, v: g.v / g.n }));
      const when = new Map(leaving.map((l) => [l.id, l.at]));
      for (let i = 0; i < count; i++) { const w = words[i * 4 + 3]; if (w >= NEVER) words[i * 4 + 3] = when.get(w - NEVER) ?? time; }
      sent = 0; gone = time + .1 + groups.length * step + 2.2;
    },
    wake: () => false, free() {}, drawn: 0, touch: () => false,
    breathe(b) { calmGo = b === null ? 0 : 1; if (b !== null) breath = b; wake(); },
    // The ride has its own night: the sun goes down with the timer.
    sink() {},
  };

  // ---- the water under an open page
  const ink = new TideInk(gl), scene = gl.createTexture()!, pool = { prog: shared.pool.p, u: Object.fromEntries(Object.entries(shared.pool.u).map(([k, [at]]) => [k, at])), use() { gl.useProgram(shared.pool.p); } };
  let sceneSize = 0;
  pool.use(); gl.uniform1i(pool.u.uTide, units.uTide);
  function page(w: number, h: number) {
    const look = controls.look, W = canvas.clientWidth, H = canvas.clientHeight;
    if (!look || Math.min(look.heights[0], look.heights[64], look.heights[127]) > H + 8) return;
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, scene);
    if (sceneSize !== w * 1e5 + h) {
      sceneSize = w * 1e5 + h;
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB8, w, h, 0, gl.RGB, gl.UNSIGNED_BYTE, null);
      for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    }
    gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 0, 0, w, h);
    gl.disable(gl.BLEND); pool.use(); ink.set(pool, look, W, H);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, scene); gl.uniform1i(pool.u.uScene, 0); gl.uniform1f(pool.u.uTime, time % 600); gl.uniform1f(pool.u.asp, asp);
    gl.bindVertexArray(none); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  // ---- one picture
  const draw = (q: Paint, vals: Record<string, Value>, quad = false) => { use(gl, q, vals); gl.bindVertexArray(none); if (quad) gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); else gl.drawArrays(gl.TRIANGLES, 0, 3); };
  const add = () => { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); }, over = () => { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); };
  const shine = (x: number, y: number, r: number, c: number[]) => { add(); draw(shared.glow, { box: [x, y, r, r], asp, roll: 0, c }, true); };
  const toward = (a: number, b: number, k: number) => a + (b - a) * Math.min(1, k);
  const backOf = (c: Place['carrier']) => c.back ?? bodies.get(c.id)?.top(c.seat) ?? .1;
  /** Which way the next place lies: up in the sky, or further down in the sea. */
  const DEPTH = { clouds: 0, reef: 1, kelp: 1.5, deep: 2 } as const;

  /** You leave one place out of sight, and come up in the next. */
  function travel(dt: number) {
    if (coming && under >= 1 && (coming.place.carrier.own || bodies.get(coming.place.carrier.id))) {
      old = here; here = coming; coming = undefined; blend = 0;
      if (old.realm !== here.realm) { look = [...here.place.look]; blend = 1; guests.length = 0; }
      farewell([here.place]);
    }
    const away = heading !== here.song || !present();
    // The same animal in the same part of the world flies on, and only the weather changes.
    if (away && coming && coming.realm === here.realm && coming.place.carrier.id === here.place.carrier.id && under <= 0) { old = here; here = coming; coming = undefined; blend = 0; farewell([here.place]); return; }
    under = clamp(under + (away ? dt / 1.3 : -dt / 2.4));
    if (under <= 0) diving = 0;
    blend = Math.min(1, blend + dt / 2.5);
    look = look.map((v, i) => toward(v, here.place.look[i], dt * 1.2));
  }

  function move(dt: number) {
    time += dt;
    travel(dt);
    const still = calmly.matches ? .35 : 1, me = here.place.carrier;
    sunH = toward(sunH, sunGo, dt * 2.4); dark = toward(dark, darkGo, dt * .5); day = toward(day, here.place.night ? 0 : 1, dt * (under > .9 ? 9 : .7));
    light = day * (1 - dark) * sunH;
    high = toward(high, highGo, dt * 1.5); far = toward(far, farGo, dt * 4); menu = toward(menu, menuGo, dt * 4);
    calm = toward(calm, calmGo, dt * 1.5); if (calm < .002) calm = 0;
    rest = toward(rest, restGo, dt * .7); if (restGo && rest > .97) restGo = 0;
    leanGo *= Math.exp(-dt * .8); lean += (leanGo - lean) * dt * 1.6;
    near = toward(near, time < nearUntil ? 1 : 0, dt * 1.6); away = toward(away, 0, dt * .35);
    if (up >= 0 && (up += dt / 5.4) > 1) up = -1;
    for (let i = 0; i < rolls.length; i++) if (rolls[i] >= 0 && (rolls[i] += dt / 3) > 1) rolls[i] = -1;
    for (let i = 0; i < 4; i++) glow[i] *= Math.exp(-dt * .9);
    tilt = tilt.map((v, i) => toward(v, tiltGo[i], dt * 5));
    ring[2] += dt * 4.2; ring[3] *= Math.exp(-dt * .55);
    // The ground repeats every 1000, so a whole night of flying stays as sharp as the first minute.
    go = (go + dt * (1.45 + .5 * music[0] + .5 * high) * (1 - .45 * rest)) % 1000;
    if ((next -= dt) < 0) {
      next = 7 + Math.random() * 8;
      const side = Math.random() < .5 ? -1 : 1;
      if (rest < .3 && !calmGo && under < .1) { if (here.place.guest.way === 'leap') visit(side * (2 + Math.random() * 1.6), -4 - Math.random() * 5); else visit(side * (1.7 + Math.random() * .9), 1.5 - Math.random() * 3, 1.5); }
    }
    for (const l of guests) l.t += dt / (2.3 * l.slow);
    for (let i = guests.length - 1; i >= 0; i--) if (guests[i].t >= 1) guests.splice(i, 1);
    while (trail.length && time - trail[0].t > .9) trail.shift();
    while (leaving.length && time >= leaving[0].at) { const l = leaving.shift()!; told?.(l.id, l.u, l.v); }
    if (told && !leaving.length && time > gone) { const t = told; lights.wipe(); t(-1, 0, 0); }

    // Its own slow rise and fall, or your breath; then how high the music flies, and one long leap.
    const sway = Math.sin(time * .32) * still, bob = mix(.10 * Math.sin(time * .55) * still, (breath - .45) * .95, calm), gone_ = ease(under);
    const jump = up < 0 ? 0 : Math.sin(Math.PI * clamp(up * 1.25 - .25)) * 1.55 - .45 * Math.sin(Math.PI * clamp(up * 4)), slope = up < 0 ? 0 : Math.cos(Math.PI * clamp(up * 1.25 - .25)) * .5 * clamp((up - .16) * 8) * clamp((1 - up) * 6) - .22 * Math.sin(Math.PI * clamp(up * 4));
    const free = -.42 + bob + high * (high < 0 ? .42 : .62) - .35 * rest + jump * (calmly.matches ? .4 : 1), y = free + (me.lift ?? 0) - 2.4 * gone_;
    camx += (lean * 1.1 + sway * .10 - camx) * dt * 1.2;
    const dist = 5.1 * (far > 0 ? 1 + .75 * far : 1 + .27 * far);
    cam = [camx + tilt[0] * 1.6, 1.95 * (.45 + .55 * dist / 5.1) + .35 * bob + .22 * high + .3 * Math.max(0, jump) - tilt[1] * .8, dist];
    body = { C: [sway * .14 + lean * .5, y, 0], M: turn(Math.PI / 2 - lean * .35, .05 * Math.cos(time * .55) * still + calm * .08 * (breath - .5) + (highGo - high) * .16 + slope, -lean * .45 + .035 * sway), S: me.size };
    // Friends stay beside you and in the picture, however low you fly.
    friends = here.place.friends.map((f, i) => {
      const p = i * 2.1, roll = rolls[i], hop = roll < 0 ? 0 : Math.sin(Math.PI * roll) * 1.25 * Math.min(1, f.size), side = Math.sign(f.at[0]) || 1;
      const C: V3 = [f.at[0] * (1 - .12 * near) + .07 * Math.sin(time * .41 + p) + lean * .7 + side * away * 1.5, Math.max(free, -.72) * .6 - .17 + f.at[1] + .09 * Math.sin(time * .73 + 1 + p) + hop + .12 * near - 2.6 * gone_, f.at[2] * (1 - .55 * near) + .3 * Math.sin(time * .29 + p) - away * 3];
      const nod = roll < 0 ? .1 * Math.sin(time * .73 + 2.4 + p) : Math.cos(Math.PI * roll) * .8;
      return { C, S: f.size, M: turn(Math.PI / 2 - lean * .4 + .10 * Math.sin(time * .3 + p) - side * away * .5, nod, -lean * .5 + .12 * Math.sin(time * .5 + p) + (roll < 0 ? 0 : 6.283 * ease(roll))) };
    });
  }

  const animal = (b: Body | undefined, u: Record<string, Value>, com: Record<string, Value>) => {
    if (!b) return;
    // Depth first, then light: no far fin shines through a near one.
    const all = { ...com, skin: b.skin, bump: b.bump, eye: b.eye, look3: b.look3, iris: b.iris, lamps: here.realm.lamps ?? 0, ...u };
    for (const deep of [true, false]) { gl.colorMask(!deep, !deep, !deep, !deep); use(gl, here.paint.body, all); gl.bindVertexArray(b.mesh.vao); gl.drawElements(gl.TRIANGLES, b.mesh.count, b.mesh.indexType, 0); }
  };

  function picture() {
    const [dpr, short, crowd] = TIERS[pace.tier], px = Math.min(dpr, devicePixelRatio || 1), w = Math.max(2, Math.round(canvas.clientWidth * px)), h = Math.max(2, Math.round(canvas.clientHeight * px));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    asp = w / h;
    const k = Math.min(1, short / Math.min(w, h)), size_ = w * 1e5 + h + pace.tier;
    if (!veiled || drawn !== size_) { if (veiled) { gl.deleteTexture(veiled.tex); gl.deleteFramebuffer(veiled.fb); } veiled = target(gl, w * k, h * k, half); drawn = size_; }
    const { place, realm, paint } = here, me = place.carrier, coat = bodies.get(me.id), stops = place.stops ?? realm.stops;
    let P = palette(light, stops);
    if (blend < 1) { const Q = palette(light, old.place.stops ?? old.realm.stops), t = ease(blend); P = Object.fromEntries((Object.keys(P) as (keyof typeof P)[]).map((c) => [c, P[c].map((v, i) => mix(Q[c][i], v, t)) as V3])) as unknown as typeof P; }
    const night = 1 - ease(light / .34), lx = Math.min(.30 * asp, .4), ly = mix(SUN[0], SUN[1], sunH), sun = ray(lx, ly);
    sunAt = { x: lx / asp, y: ly, r: .1 };
    const seat = apply(body.M, [me.seat * body.S, (backOf(me) + (me.side ? 0 : .02) * Math.sin(time * me.swim[2])) * body.S, 0]).map((v, i) => v + body.C[i]);
    const at = glass([seat[0], seat[1] + .23, seat[2]]), size = .235 * at[2], lampX = at[0] + size * .70, lampY = at[1] + size * .47;
    const com: Record<string, Value> = { asp, F, V: VIEW, cam, T: time, go, night, sun, ...P, song: ring, lamp: [seat[0] + .17, seat[1] + .34, seat[2]], look, snd: music, N: noise };
    const lift = glow.map((v, i) => Math.min(1.5, v + .30 * music[i] * (.4 + .6 * night)));
    const f: Frame = { gl, use: (q, vals) => use(gl, q, vals), paint, com, none, time, dt: 0, song: here.song, place, asp, night, light, body, friends, lift, music, near, away, rest, under, toGlass: glass, add, over };
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, veiled.fb); gl.viewport(0, 0, veiled.w, veiled.h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); draw(paint.ground, com);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h); draw(paint.sky, com); over(); draw(shared.soft, { asp, I: veiled.tex });
    gl.enable(gl.DEPTH_TEST); gl.clear(gl.DEPTH_BUFFER_BIT); gl.depthFunc(gl.LEQUAL);
    for (const x of place.shoals ?? []) {
      const b = bodies.get(x.id), n = Math.max(3, Math.round(x.count * crowd));
      if (!b) continue;
      use(gl, paint.shoal, { ...com, skin: b.skin, bump: b.bump, eye: b.eye, look3: b.look3, iris: b.iris, lamps: realm.lamps ?? 0, K: x.swim, side: x.side ?? 1, ph: time, speed: x.speed, C: [x.at[0] + lean * .4, x.at[1] - 2.6 * ease(under), x.at[2]], box: x.spread, S: x.size, away, near, lift: [0, 0, music[2] * .3, music[3] * .3], A: 1 });
      gl.bindVertexArray(b.mesh.vao); gl.drawElementsInstanced(gl.TRIANGLES, b.mesh.count, b.mesh.indexType, 0, n);
    }
    const guest = place.guest, visitor = bodies.get(guest.id), leaps = guest.way === 'leap';
    for (const l of guests) {
      const u = l.t, arc = Math.sin(Math.PI * u), C = leaps ? [l.x + l.side * u * .7, -1.9 + arc * 2.7, l.z - u * 2.4] : [l.x + l.side * (.3 * arc + u * .9), -.75 + .55 * arc, l.z - u * 7.5];
      animal(visitor, { K: guest.swim, side: guest.side ?? 0, ph: time * (leaps ? 1 : 1.6), M: leaps ? turn(Math.PI / 2 - l.side * .35, Math.cos(Math.PI * u), 0) : turn(Math.PI / 2 - l.side * .18 * Math.cos(Math.PI * u), .28 * Math.cos(Math.PI * u), l.side * .25 * arc), C, S: guest.size, lift: [0, 0, 0, 0], A: leaps ? 1 : Math.min(1, u * 5, (1 - u) * 4) }, com);
    }
    if (under < 1) {
      place.friends.forEach((q, i) => { if (!q.own) animal(bodies.get(q.id), { K: q.swim, side: q.side ?? 0, ph: time + 2 + i * 1.9, M: friends[i].M, C: friends[i].C, S: q.size, lift: [lift[q.part], lift[q.part], lift[q.part], lift[q.part]].map((v) => v * .55), A: 1 }, com); });
      if (!me.own) animal(coat, { K: me.swim, side: me.side ?? 0, ph: time, M: body.M, C: body.C, S: body.S, lift, A: 1 }, com);
    }
    realm.bodies?.(f);
    gl.disable(gl.DEPTH_TEST);
    const shown = 1 - ease(under * 2.2), flame = .8 + .12 * Math.sin(time * 5) * Math.sin(time * 3.1) + menu * .5, dim = mix(1, .8, night), r = -lean * .45;
    over(); draw(shared.stamp, { box: [at[0], at[1], size * .853, size], asp, roll: r, I: you, a: shown, tint: [dim, dim, dim] }, true);
    shine(lampX, lampY, .10 + .10 * night + .08 * menu, [flame * shown, .62 * flame * shown, .26 * flame * shown]);
    lantern = { x: lampX / asp, y: Math.max(-.9, lampY), r: Math.max(.05, size) };
    realm.front?.(f);
    // The line a finger draws, with the light just above it.
    for (const p of trail) { const a = 1 - (time - p.t) / .9; shine(p.x * asp, p.y, .02 + .035 * a, [a * a * .5, a * a * .38, a * a * .2]); }
    if (finger) shine(finger[0] * asp, finger[1], .11, [.9, .68, .36]);
    if (diving && under > 0) {
      const to = (coming ?? here).realm.veil, glow_ = P.lit.map((v, i) => (v * .75 + P.hor[i] * .25) * to[i]) as V3;
      foam = foam.map((v, i) => toward(v, glow_[i], .06)) as V3;
      over(); draw(shared.veil, { ...com, v: ease(under * 1.15), way: diving, c: foam });
    } else foam = P.lit.map((v, i) => (v * .75 + P.hor[i] * .25) * realm.veil[i]) as V3;
    if (count) {
      add(); gl.bindVertexArray(wordsVa);
      if (sent !== count) { gl.bindBuffer(gl.ARRAY_BUFFER, wordBuffer); gl.bufferSubData(gl.ARRAY_BUFFER, sent * 16, words, sent * 4, (count - sent) * 4); sent = count; }
      use(gl, shared.smoke, { asp, T: time, px: h / 900, to: [lx * .4, HOR + .02], c: P.lit.map((v) => v * .55 + .4) }); gl.bindVertexArray(wordsVa); gl.drawArrays(gl.POINTS, 0, count);
    }
    page(w, h);
    gl.bindVertexArray(null);
  }

  function frame(now: number) {
    if (!running) return;
    raf = requestAnimationFrame(frame);
    const busy = time - awake < 3 || calm > 0 || up >= 0 || under > 0 || Math.abs(sunGo - sunH) > .01 || menuGo > 0 || count > 0 || !!controls.look?.moving;
    if (!pace.due(now, busy, maxFps)) return;
    const dt = last ? clamp((now - last) / 1000, .001, .05) : .016; last = now;
    move(dt); picture();
    for (const run of everyFrame) run(now);
  }

  const ride: RideView = {
    pick(nx, ny) {
      const x = nx * asp, y = ny, slack = .045;
      if (under < .6) {
        let who = -1, best = 1;
        friends.forEach((q, i) => { const c = glass(q.C), d = Math.hypot(x - c[0], y - c[1]) / (.30 * q.S * c[2] + slack); if (d < best) { best = d; who = i; } });
        if (who >= 0) return { on: 'calf', band: here.place.friends[who].part, who };
        const me = here.place.carrier, wide = bodies.get(me.id)?.wide ?? [.2, .25, .2, .2];
        const on = (q: number, over_ = 0) => glass(apply(body.M, [q * body.S, over_ * body.S, 0]).map((v, k) => v + body.C[k]));
        const it = QUARTER.some((q, i) => { const p = on(q), r = wide[i] * body.S * p[2]; return Math.hypot((x - p[0]) / (r + slack), (y - p[1]) / (r * .62 + slack)) < 1; });
        // Seen from behind its head is only a narrow strip. A finger gets four equal parts, from the top of it down to the tail.
        const top = on(.3, backOf(me))[1], end = on(-.44)[1];
        if (it) return { on: 'whale', band: clamp(Math.floor((top - y) / (top - end) * 4), 0, 3) };
      }
      return y < HOR - .03 ? { on: 'cloud', band: 2 } : { on: 'sky', band: 3 };
    },
    touched(at, nx, ny, strength = 1) {
      wake();
      const x = nx * asp;
      if (at.on === 'whale') { glow[at.band] = Math.max(glow[at.band], 1.15 * strength); const p = apply(body.M, [QUARTER[at.band] * body.S, 0, 0]); ring = [body.C[0] + p[0], body.C[2] + p[2], 0, strength]; }
      else if (at.on === 'calf') { const q = friends[at.who ?? 0]; glow[at.band] = Math.max(glow[at.band], .9); if (q) ring = [q.C[0], q.C[2], 0, .8 * strength]; ride.breach(at.who ?? 0); }
      else {
        const r = ray(x, ny), t = r[1] < -.01 ? clamp((-.4 - cam[1]) / r[1], 3, 16) : 0;
        if (!t) { ring = [0, 0, 0, .55 * strength]; return; }
        const to = [cam[0] + r[0] * t, cam[2] + r[2] * t];
        ring = [to[0], to[1], 0, .8 * strength];
        if (strength > .5) visit(to[0], to[1]);
      }
    },
    finger(nx, ny = 0) { wake(); finger = nx === null ? null : [nx, ny]; if (finger) trail.push({ x: finger[0], y: finger[1], t: time }); },
    height(v) { const to = (clamp(v) - .5) * 2; if (Math.abs(to - highGo) > .002) { wake(); highGo = to; } if (under >= 1) high = to; },
    bank(dir) { wake(); leanGo = dir; },
    breach(friend) { wake(); if (friend !== undefined) { if (rolls[friend] < 0) rolls[friend] = 0; } else if (up < 0) up = 0; },
    gather() { wake(); nearUntil = time + 9; restGo = 0; ring = [body.C[0], 0, 0, 1]; [-2.1, 2.3, -3].forEach((x, i) => visit(x, -3 - i * 1.3, 1 + i * .22)); },
    scatter() { wake(); away = 1; nearUntil = 0; [[-1.6, -2.5], [1.9, -3], [-2.8, -4.5], [3, -5]].forEach(([x, z], i) => visit(x, z, .72 + i * .06)); },
    settle() { wake(); restGo = 1; },
    sun(h, now, dusk = false) { if (Math.abs(h - sunGo) > .004) wake(); sunGo = clamp(h); if (now) sunH = sunGo; darkGo = dusk ? 1 : 0; if (now && dusk) dark = 1; },
    menu(open) { wake(); menuGo = open ? 1 : 0; },
    parts(levels) { for (let i = 0; i < 4; i++) music[i] += ((levels?.[i] ?? 0) - music[i]) * .22; },
    go(song) {
      if (song === heading) return;
      wake(); heading = song; coming = undefined;
      if (song === here.song) return;
      const from = here.realm.id, to = homeOf(song);
      diving = from === to ? 0 : DEPTH[to] > DEPTH[from] ? 1 : -1;
      find(song).then((x) => { if (heading !== song || lost) return; invite(x.place); coming = x; }, () => { if (heading === song) heading = here.song; });
    },
    get place() { const p = (coming ?? here).place; return { song: heading, name: p.carrier.name, friends: p.friends.map((f) => f.name), night: !!p.night, sky: homeOf(heading) === 'clouds' }; },
    get light() { return light; },
    get sunAt() { return sunAt; },
    get lantern() { return lantern; },
    get settled() { return under <= 0 && heading === here.song && crewOf(here.place).every((id) => bodies.get(id)); },
    later(seconds) { for (let t = 0; t < seconds; t += .05) move(.05); picture(); },
  };

  const world: World & { ride: RideView } = {
    ride, lights, groups: [], animals: ['humpback', 'dolphin'], realm: 'ride',
    get stage() { return heading; }, get level() { return pace.tier; }, zoomed: 0, veiled: 0,
    // Where you fly is asked for with ride.go: the song can change while the place stays.
    setScene() {}, setLevel() {}, stir() {}, touch: () => null, drag() {}, inspect() {}, focus() {}, zoom() {}, mapHit: () => '', mapHover() {}, diveInto() {},
    groupAt: () => -1, lead() {}, hold() {}, hover() {}, cues() {}, note() {}, groupScreen: () => null, groupFlash: () => 0, groupMood: () => 'roam', routePaths: () => [], lives: () => ({}), setMix() {},
    call() { ride.breach(0); return here.place.friends[0]?.name ?? ''; },
    look(yaw, down) { tiltGo = [clamp(yaw, -.6, .6), clamp(down, -.4, .4)]; },
    reach(to, now) { if (to !== undefined) { farGo = clamp(to, -1, 1); if (now) far = farGo; wake(); } return farGo; },
    setMaxFps(fps) { maxFps = clamp(Math.round(fps), 10, 60); },
    start() { if (running || lost) return; running = true; last = 0; pace.restart(); raf = requestAnimationFrame(frame); },
    stop() { running = false; cancelAnimationFrame(raf); },
    stats: () => ({ level: pace.tier, crisp: 0, frameMs: pace.frameMs, width: canvas.width, height: canvas.height, fps: pace.fps, animals: 1 + friends.length + guests.length, maxAnimals: 9, groups: 0, medianMs: pace.frameMs, medianCpuMs: 0 }),
    destroy() { running = false; cancelAnimationFrame(raf); lost = true; gl.getExtension('WEBGL_lose_context')?.loseContext(); },
  };
  if (lost) throw new Error('lost');
  move(.016); picture();
  host.onReefFrame?.();
  await nextFrame();
  say('Ready', 1);
  return world;
}
