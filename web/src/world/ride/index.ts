// The ride: you sit with a lantern on a great animal and fly, above the clouds or deep in the sea. It plugs in where the old
// sea does (World), so the music, the timer, the mixer and every page stay the same; only the picture and the hand differ.
import type { World, WorldHost, WorldLights } from '../index';
import { noiseLattice, units } from '../gl';
import type { V3 } from '../math';
import { controls, everyFrame, FramePace } from '../pace';
import { TideInk } from '../tide';
import { FLAME } from '../parts/props-rider';
import { Company, type Pal } from './company';
import { CORNERS, countOf, ROWS, saltOf } from './earth';
import { apply, clouds, compile, forget, type GL, nextFrame, type Paint, type Target, target, turn, use, type Value } from './gl';
import { agility, Helm } from './helm';
import { Lens, Mist } from './lens';
import { type Beat, Pace } from './pace';
import type { Frame, Place, Realm, Voice } from './realm';
import { fetchRealm, homeOf, nightAt } from './realms';
import { Spray, type Trail } from './spray';
import { SHARED, shadersOf } from './shaders';
import { clamp, ease, mix, palette, SUN } from './sky';
import { type Body, type Need, Workshop } from './workshop';

/** What is under a finger: a quarter of your animal (0 head to 3 tail), an animal you meet, the ground (clouds, sand, leaves) or the open. */
export type Touched = { on: 'whale' | 'calf' | 'cloud' | 'sky'; band: number; who?: number };
/** Somebody took a place in the chord, or left it (voice null). `pan`: left -1 to right 1. */
export type Joining = (slot: number, voice: Voice | null, pan: number) => void;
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
  /** A finger steers: -1 hard left to 1 hard right, for as long as it stays. Null: you fly straight again. */
  steer(v: number | null): void;
  /** A page stands in front of the picture, 0..1: how soft and quiet the picture gets behind it. */
  veil(v: number): void;
  /** Up in one long leap. */
  breach(): void;
  /** The animal you touched joins you, or says goodbye. True: it joined. Undefined: nothing changed. */
  join(at: Touched): boolean | undefined;
  /** Where an animal you meet is on the glass, by its number in `Touched.who`. */
  where(who: number): [number, number] | undefined;
  /** Told whenever somebody joins or leaves. */
  onJoin: Joining | undefined;
  /** Who is with you now, by their place in the chord. */
  readonly with: { slot: number; voice: Voice; pan: number }[];
  /** The friends come to you, dart away, or everyone sinks and rests. */
  gather(): void;
  scatter(): void;
  settle(): void;
  /** The sun or moon: its height on its clock, 0..1, and whether the night is falling whatever the clock says. */
  sun(h: number, now?: boolean, dark?: boolean, timer?: boolean): void;
  menu(open: boolean): void;
  /** How strongly the four parts of the music sound now, each friend's note, and the beat you swim to. */
  parts(levels: readonly number[] | undefined, friends?: readonly number[], beat?: Beat): void;
  /** Flies to the place of a song. */
  go(song: string): void;
  /** Where you are, or where you are flying to. */
  readonly place: { song: string; name: string; ground: string; friends: string[]; night: boolean; sky: boolean };
  /** Your animal is here: you can touch it. */
  readonly there: boolean;
  /** How bright it is behind the words, 0..1. */
  readonly light: number;
  readonly sunAt: Spot;
  readonly lantern: Spot;
  /** You have arrived, and everybody is there. */
  readonly settled: boolean;
  /** For the tests: so many seconds later, in one picture, or in none. */
  later(seconds: number, unseen?: boolean): void;
}

/** Camera: how far it sees in, and where the horizon lies on the glass. */
const F = 1.62, HOR = .20, PITCH = Math.atan(HOR / F);
/** The camera, looking to a side by `aside`, tipped down by `down` and leaning by `roll`. Column by column. */
const viewOf = (down: number, roll: number, aside = 0) => { const c = Math.cos(down), s = Math.sin(down), a = Math.cos(roll), b = Math.sin(roll), p = Math.cos(aside), q = Math.sin(aside); return [p * a - q * b * s, p * b + q * a * s, -q * c, -b * c, a * c, s, q * a + p * b * s, q * b - p * a * s, p * c]; };
/** The middle of each quarter of a back, along the body. */
const QUARTER = [.36, .10, -.16, -.42];
/** By how well the device keeps up: pixels per point, the short side of the clouds, how many of a shoal swim, how far things stand,
 *  and pixels per point of the glass itself: a smaller picture is drawn up to it with smooth edges. */
const TIERS = [[2, 340, 1, 62, 2], [1.8, 300, .8, 54, 1.8], [1.35, 235, .5, 44, 2], [1, 165, .3, 34, 1.7]] as const;
/** How a body bends when it turns: where its stiff middle lies, how far the head goes, how far the tail. A shell only lets the head go. */
const FLEX: Record<string, V3> = { turtle: [.24, 1, 0], manta: [.12, .5, .12], eagleRay: [.10, .5, .20], dolphin: [.02, .40, .32], seal: [0, .48, .36], seaLion: [0, .50, .36], seaOtter: [0, .42, .32], flyingFish: [.05, .30, .32], whaleShark: [.02, .25, .36] };
const SUPPLE: V3 = [.02, .32, .22];
/** How far to a side it slides on the glass at the most, 1 the edge. */
const ASIDE = .5;
/** Bytes the sculpted animals may weigh on the graphics card, by how good the device is, while nobody needs them. */
const BUDGET = [128e6, 64e6, 48e6, 32e6];
/** What lies below you, in one word. */
const GROUND = { clouds: 'the clouds', reef: 'the sand', kelp: 'the leaves', deep: 'the dark below' } as const;
/** The light of your lantern, as it flies around somebody who joins you. */
const JOY: Trail = { bit: 'spark', c: [1, .70, .32], size: .045, life: 2.4, rise: .10 };
/** As `swim` in the shader: where a point of the skin is in its stroke. */
export const swims = ([x, y, z]: readonly number[], k: readonly number[], w: number, side: number): V3 => {
  const t = clamp(.35 - x), o = Math.max(0, Math.abs(z) - k[3]), u = w + .34 * Math.sin(w), v = w * .9 - o * 2.4 + .6, b = k[0] * t * t * Math.sin(u - t * 2.3) + k[0] * .05 * Math.sin(u + .5);
  return [x, y + b * (1 - side) + k[1] * o * Math.sin(v + .3 * Math.sin(v)) + o * k[1] * .12, z + b * side];
};
/** How tall you are. */
const YOU = .50;
const WORDS = 9000;
/** Seconds the picture takes to grow soft behind a page, and how often it is drawn while the page stands there. */
const VEIL = .35, QUIET = 24;

/** As `curve` in the shader: where a point goes when the body bends into a turn. */
export const curves = ([x, y, z]: readonly number[], arc: readonly number[], bow: readonly number[] = NONE2): V3 => {
  const f = Math.max(0, x - arc[2]), b = Math.max(0, arc[2] - x), h = Math.max(0, y) ** 2;
  return [x - 2 * (arc[0] * f - arc[1] * b) * z + bow[0] * h, y, z + arc[0] * f * f + arc[1] * b * b + bow[1] * h];
};
const NONE2 = [0, 0], NONE3 = [0, 0, 0], NONE4 = [0, 0, 0, 0];
/** One part of the world with its shaders ready, and the place of one song in it. */
interface Stage { song: string; realm: Realm; place: Place; paint: Record<string, Paint> }
interface Guest { x: number; z: number; t: number; side: number; slow: number }
interface Flock { z: number; side: number; y: number }

export async function createRide(canvas: HTMLCanvasElement, host: WorldHost): Promise<World & { ride: RideView }> {
  const maybe = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'low-power' });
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
  // The grain in every painted skin comes from here.
  const lattice = noiseLattice(gl);
  let time = 0, heading = host.scene?.mode ?? 'ocean';
  // The animals are sculpted beside the page; until they are there you already fly.
  const shop = new Workshop(gl, { twice: best < 2, budget: BUDGET[best], clock: () => time, live: () => running }), bodies = shop.bodies;
  /** Who is needed in a place, the first ones first, each with a skin as fine as it is large on this glass. */
  const crewOf = ({ realm, place: p }: Pick<Stage, 'realm' | 'place'>): Need[] => {
    const high = Math.min(2400, Math.max(canvas.clientWidth, canvas.clientHeight, 400) * Math.min(TIERS[best][0], devicePixelRatio || 1)), metre = F / 4.75 * high / 2, lite = best > 1, me = p.carrier, { along, below } = { along: .65, below: .5 };
    const near = (size: number, most: number) => Math.round(clamp(size * metre * 1.05, 110, most)), out: Need[] = [];
    if (!me.own) out.push({ id: me.id, details: [.6], fit: { most: lite ? 26000 : 45000, along, below }, wide: Math.round(clamp(me.size * metre * 1.3, 420, 1800)), rough: { id: me.id, details: [.3], fit: { most: 9000, along, below }, wide: 340 } });
    out.push({ id: 'rider', details: [lite ? .7 : 1], wide: Math.round(clamp(YOU * metre * 2.3, 130, 420)), rough: { id: 'rider', details: [.4], wide: 110 } });
    const friends = p.friends.filter((f) => !f.own).map((f) => ({ id: f.id, details: [.16], fit: { most: lite ? 5000 : 9000, along: .8, below }, wide: near(f.size, 560) }));
    out.push(...friends.slice(0, 1));
    for (const x of p.props ?? realm.props ?? []) out.push({ id: x.id, details: [x.near, x.far], fit: { below: .6 }, wide: Math.round((x.paint ?? 420) * clamp(high / 1519 * .85, .4, 1)), most: lite ? 4e5 : 9e5 });
    out.push(...friends.slice(1));
    for (const x of p.shoals ?? []) out.push({ id: x.id, details: [.05], fit: { along: .8, below }, wide: Math.min(160, near(x.size * 1.4, 160)) });
    out.push({ id: p.guest.id, details: [.12], fit: { most: 6000, along: .8, below }, wide: near(p.guest.size, 360) });
    return out;
  };
  const made = new Map<string, Promise<{ realm: Realm; paint: Record<string, Paint> }>>(), fetched = new Map<string, Promise<Realm>>();
  const placeOf = (realm: Realm, song: string): Place => ({ night: nightAt(song), ...(realm.places[song] ?? Object.values(realm.places)[0]) });
  /** The place of a song: its part of the world is fetched and made ready the first time you go there. While its shaders are made, its animals are sculpted already. */
  const find = async (song: string): Promise<Stage> => {
    const id = homeOf(song);
    let r = fetched.get(id);
    if (!r) { r = fetchRealm(id); r.catch(() => { fetched.delete(id); }); fetched.set(id, r); }
    const realm = await r, place = placeOf(realm, song);
    if (heading === song && !lost) shop.want(crewOf({ realm, place }));
    let m = made.get(id);
    if (!m) { m = compile(gl, shadersOf(realm)).then((paint) => ({ realm, paint })); m.catch(() => { made.delete(id); }); made.set(id, m); }
    return { song, realm, paint: (await m).paint, place };
  };
  const [shared, noise, first] = await Promise.all([compile(gl, SHARED), clouds(gl), find(heading)]);
  say('Flying up…', .7);
  const edged = !soft || host.level != null, lens = new Lens(gl, shared, half, edged), none = gl.createVertexArray()!, mist = new Mist(gl, shared, none), calmly = matchMedia('(prefers-reduced-motion: reduce)');
  /** The same lens for the small picture behind an open page. It is only made once a page opens. */
  let little: Lens | undefined;

  /** Whoever nobody needs any more goes once the memory is full. Your friends stay with you wherever you go. */
  const farewell = (stay: Stage) => { shop.keep(new Set([...crewOf(stay).map((n) => n.id), ...company.pals.map((p) => p.who.id)])); };
  const company = new Company(), swim = new Pace(), spray = new Spray(gl);
  let owed = 0, owedLow = 0, here = first, coming: Stage | undefined;
  const present = () => !!here.place.carrier.own || bodies.has(here.place.carrier.id);

  // ---- how everything stands now, and where it is going
  let last = 0, asp = 1, veiled: (Target & { of: number })[] = [], maxFps = 30, awake = -9;
  let sunH = .56, sunGo = .56, dark = 0, darkGo = 0, day = here.place.night ? 0 : 1;
  const helm = new Helm();
  let go = 0, way = 0, hand: number | null = null, follow = 0, climb = 0, camx = 0, high = 0, highGo = 0, far = 0, farGo = 0, wind: V3 = [0, 0, 0], V = viewOf(PITCH, 0), roll = 0;
  /** How the body bends now, and how you do: head, tail, stiff middle; forward and to the side. */
  let arc: V3 = [0, 0, 0], sit = { M: turn(Math.PI / 2, 0, 0), bow: [0, 0] as readonly number[] };
  /** 1: your animal is out of sight, on the way to or from another place. Diving: into another part of the world, 1 down, -1 up. */
  let under = 1, diving = 0, look = [...here.place.look], old = here, blend = 1, foam: V3 = [...here.realm.veil];
  let calm = 0, calmGo = 0, breath = 0, rest = 0, restGo = 0, near = 0, nearUntil = 0, next = 3;
  let up = -1, away = 0, ring = [0, 0, 0, 0], tilt = [0, 0], tiltGo = [0, 0], light = .56, beat: Beat | undefined, flocks: Flock[] = [];
  /** The page in front: where its veil began, where it goes, and how far it is on the way. */
  let menu = 0, menuFrom = 0, menuGo = 0, menuT = 1;
  const glow = [0, 0, 0, 0], music = [0, 0, 0, 0], notes = [0, 0, 0, 0, 0], guests: Guest[] = [], trail: { x: number; y: number; t: number }[] = [];
  let finger: [number, number] | null = null, lantern: Spot = { x: 0, y: -.2, r: .1 }, sunAt: Spot = { x: .3, y: .5, r: .2 };
  let cam: V3 = [0, 1.95, 5.1], body = { C: [0, -.42, 0] as V3, M: turn(Math.PI / 2, 0, 0), S: here.place.carrier.size };
  const flock = () => { flocks = (here.place.shoals ?? []).flatMap((x) => [0, 1].map((k) => ({ z: x.at[2] - k * 17, side: k ? -1 : 1, y: x.at[1] }))); };
  flock();
  const back = (v: readonly number[]): V3 => [0, 3, 6].map((c) => V[c] * v[0] + V[c + 1] * v[1] + V[c + 2] * v[2]) as V3;
  const ray = (x: number, y: number): V3 => { const l = Math.hypot(x / F, y / F, 1); return back([x / F / l, y / F / l, -1 / l]); };
  /** As `bend` in realm.ts. */
  const bent = (w: V3): V3 => { const z = Math.min(0, w[2] - 1); return [w[0] + wind[0] * z * z, w[1] + wind[1] * z * z, w[2]]; };
  const wake = () => { awake = time; };
  const visit = (x: number, z: number, slow = 1) => { if (guests.length < 5) guests.push({ x, z, t: 0, side: x < 0 ? -1 : 1, slow }); };
  const glass = (w: readonly number[]) => { const v = apply(V, w.map((x, i) => x - cam[i])), z = -v[2]; return [v[0] * F / z, v[1] * F / z, F / z]; };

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
    breathe(b) { calmGo = b === null ? 0 : 1; if (b !== null) breath = b; wake(); },
    // The ride has its own night: the sun goes down with the timer.
    sink() {},
  };

  // ---- the water under an open page
  const ink = new TideInk(gl), scene = gl.createTexture()!, pool = { prog: shared.pool.p, u: Object.fromEntries(Object.entries(shared.pool.u).map(([k, [at]]) => [k, at])), use() { gl.useProgram(shared.pool.p); } };
  let sceneSize = 0;
  pool.use(); gl.uniform1i(pool.u.uTide, units.uTide); gl.uniform1i(pool.u.uScene, 0);
  function page(w: number, h: number) {
    const look = controls.look, W = canvas.clientWidth, H = canvas.clientHeight;
    if (!look || Math.min(look.heights[0], look.heights[64], look.heights[127]) > H + 8) return;
    forget(gl); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, scene);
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
  const draw = (q: Paint, ...vals: Record<string, Value>[]) => { use(gl, q, ...vals); gl.bindVertexArray(none); gl.drawArrays(gl.TRIANGLES, 0, 3); };
  const add = () => { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); }, over = () => { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); };
  const shine = (x: number, y: number, r: number, c: number[]) => { if (c[0] <= 0) return; add(); use(gl, shared.glow, { box: [x, y, r, r], asp, roll: 0, c }); gl.bindVertexArray(none); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };
  const toward = (a: number, b: number, k: number) => a + (b - a) * Math.min(1, k);
  const backOf = (c: Place['carrier']) => c.back ?? bodies.get(c.id)?.top(c.seat) ?? .1;
  /** Which way the next place lies: up in the sky, or further down in the sea. */
  const DEPTH = { clouds: 0, reef: 1, kelp: 1.5, deep: 2 } as const;

  /** You leave one place out of sight, and come up in the next. */
  function travel(dt: number) {
    if (coming && under >= 1 && (coming.place.carrier.own || bodies.has(coming.place.carrier.id))) {
      old = here; here = coming; coming = undefined; blend = 0;
      if (old.realm !== here.realm) { look = [...here.place.look]; blend = 1; guests.length = 0; }
      company.pals = company.with;
      flock(); farewell(here);
    }
    const away = heading !== here.song || !present();
    // The same animal in the same part of the world flies on, and only the weather changes.
    if (away && coming && coming.realm === here.realm && coming.place.carrier.id === here.place.carrier.id && under <= 0) { old = here; here = coming; coming = undefined; blend = 0; flock(); farewell(here); return; }
    if (away && under <= 0) company.leave();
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
    high = toward(high, highGo, dt * 1.5); climb = toward(climb, highGo - high, dt * 5); far = toward(far, farGo, dt * 4);
    if (menuT < 1) { menuT = Math.min(1, menuT + dt / VEIL); menu = mix(menuFrom, menuGo, ease(menuT)); }
    calm = toward(calm, calmGo, dt * 1.5); if (calm < .002) calm = 0;
    rest = toward(rest, restGo, dt * .7); if (restGo && rest > .97) restGo = 0;
    helm.step(dt, hand, agility(me.size, me.swim[2]));
    near = toward(near, time < nearUntil ? 1 : 0, dt * 1.6); away = toward(away, 0, dt * .35);
    if (up >= 0 && (up += dt / 5.4) > 1) up = -1;
    for (let i = 0; i < 4; i++) glow[i] *= Math.exp(-dt * .9);
    tilt = tilt.map((v, i) => toward(v, tiltGo[i], dt * 5));
    ring[2] += dt * 4.2; ring[3] *= Math.exp(-dt * .55);
    swim.step(dt, beat, me.swim[2], Math.max(rest, calm * .7));
    const fast = swim.fast, speed = swim.speed;
    // The ground repeats every 1000, so a whole night of flying stays as sharp as the first minute.
    go = (go + dt * speed) % 1000; way += dt * (.25 + .05 * speed);
    // The way winds, and you lean into it: hardly at all when you glide, well over when you race.
    const winds = (.0052 * Math.sin(way * .31 + 1) + .0036 * Math.sin(way * .73)) * still, ahead = .085 * helm.view * still;
    // Where you steer the way bends as well, a little later than you do.
    wind = [winds + .0045 * helm.view * still, (.0010 * Math.sin(way * .41) + .0004) * still, 0];
    roll = toward(roll, clamp(-winds * (2 + speed * 2.6), -.13, .13) * still, dt * 1.4);
    const tip = roll - .055 * helm.view * still;
    V = viewOf(PITCH + .012 * Math.sin(time * .23) * still, tip + .006 * Math.sin(time * .37) * still, ahead);
    (here.place.shoals ?? []).forEach((x, i) => [0, 1].forEach((k) => {
      const f = flocks[i * 2 + k]; if (!f) return;
      // You overtake them, a little or a lot, and meet the next ones further on.
      f.z += dt * (.22 + .42 * speed) + away * dt * -2;
      if (f.z > 8 + x.spread[2]) { f.z = -34; f.side = -f.side; f.y = x.at[1] + (Math.random() - .3) * .8; }
    }));
    if ((next -= dt) < 0) {
      next = 7 + Math.random() * 8;
      const side = Math.random() < .5 ? -1 : 1;
      if (rest < .3 && !calmGo && under < .1 && here.place.guest.way === 'leap') visit(side * (2 + Math.random() * 1.6), -4 - Math.random() * 5);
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
    // The camera swings out a little on the other side of the turn, as if on a long rope.
    camx += (sway * .10 - winds * 26 * fast - camx) * dt * 1.2;
    const eyeX = camx - .30 * helm.view * still;
    // A slow song sits close to you. A fast one needs room: the camera falls back and lies lower.
    const from = 4.75 + 1.15 * fast + .12 * swim.push * (1 - fast), dist = from * (far > 0 ? 1 + .75 * far : 1 + .27 * far);
    cam = [eyeX + tilt[0] * 1.6, (1.95 - .25 * fast) * (.45 + .55 * dist / 5.1) + .35 * bob + .22 * high + .3 * Math.max(0, jump) - tilt[1] * .8, dist];
    // On the glass it slides to the side you steer to, whatever the view does meanwhile. There you would see it from beside, so it turns by that much more.
    const off = Math.atan(ASIDE * Math.min(asp, .62) * helm.side / F) + ahead, slid = dist * Math.tan(off) - .30 * helm.view * still, drift = helm.drift, k = calmly.matches ? .5 : 1, sharp = agility(me.size, me.swim[2]), [mid, headFar, tailFar] = FLEX[me.id] ?? SUPPLE;
    follow += (slid - follow) * Math.min(1, dt * 2.6);
    const lie = -helm.bank * (.30 + .22 * sharp) * k - drift * .045 * k + .035 * sway + roll * 2.2, turned = helm.yaw * .17 + drift * .04 + off * .8, nod = .05 * Math.cos(time * .55) * still + calm * .08 * (breath - .5) + climb * .16 + slope + .022 * Math.cos(swim.stroke) * (1 - fast * .6);
    arc = [headFar * helm.head, tailFar * helm.tail, mid];
    body = { C: [sway * .14 + slid, y + .035 * swim.push * (1 - .6 * fast), 0], M: turn(Math.PI / 2 - turned - winds * 14, nod, lie), S: me.size };
    // You sit as its back lies, and your shoulders and your head stay a little more upright, and come a moment later.
    const base = -helm.bank * (.24 + .18 * sharp) * k + roll * 1.3, tipped = slope + climb * .12;
    sit = { M: turn(Math.PI / 2 - turned - .10 * helm.head - winds * 20 + .05 * Math.sin(time * .31), -.04 - .10 * swim.fast + .02 * Math.sin(time * .9) + tipped * .8, base), bow: [-tipped * .22, base * .20 - drift * .035 * k] };
    leave(dt, me, free, jump);
    // Those you meet stay in the picture, however low you fly.
    company.step(dt, { pool: here.place.friends.filter((f) => f.own || bodies.has(f.id)), wide: asp / F, fast, near, away, lean: follow, low: Math.max(free, -.72) * .6 + .1 - 2.6 * gone_, open: under < .5 && !coming && !calmGo, still });
  }
  /** Where a point of your animal's skin is now, wherever the stroke and the turn have carried it. */
  const skinAt = (p: readonly number[]) => { const me = here.place.carrier; return apply(body.M, curves(swims(p, beatOf(me.swim), swim.stroke, me.side ?? 0), arc).map((v) => v * body.S)).map((v, i) => v + body.C[i]); };
  const beatOf = (k: readonly number[]) => [k[0] * swim.reach, k[1] * swim.reach, k[2], k[3]];
  /** What motion leaves behind: a glide hardly anything, a hard stroke a whole string of it. */
  function leave(dt: number, me: Place['carrier'], free: number, jump: number) {
    const { trail: from, stir, land } = here.realm, skin = bodies.get(me.id);
    spray.step(dt, swim.speed);
    if (up >= 0 && from) for (const [at, n] of [[.2, 34], [.97, 46]]) if (up >= at && up - dt / 5.4 < at) spray.burst(from, [body.C[0], body.C[1] + (n > 40 ? .1 : -.2), -.2], from.bit === 'puff' ? n * .5 : n, 2.4, 1.5, 1.7, from.bit === 'puff' ? .45 : 1);
    if (under > .3 || !skin) return;
    const at = skinAt;
    if (from) {
      owed += dt * (4 + 40 * swim.fast * swim.fast + 14 * swim.fast) * (.45 + 1.1 * Math.max(0, swim.push)) * (1 - .8 * Math.max(rest, calm)) * (best > 1 ? .5 : 1);
      while (owed > 1) { owed--; const p = at(skin.tips[Math.random() < .42 ? 0 : Math.random() < .72 ? 1 : 2]); spray.add(from, p.map((v) => v + (Math.random() - .5) * .10), [(Math.random() - .5) * .3, (Math.random() - .5) * .2, -.35 * swim.speed * Math.random()], 1, .55 + .45 * Math.random()); }
    }
    if (stir && land) {
      // Low over the sand every stroke lifts a little of it.
      owedLow += dt * clamp((-.55 - free) * 2.2 + jump * -.5) * (4 + 10 * swim.fast);
      while (owedLow > 1) { owedLow--; const p = at(skin.tips[Math.random() < .5 ? 0 : 1]); spray.add(stir, [p[0] * (.6 + .5 * Math.random()), Math.min(p[1], body.C[1]) - .8, p[2] + .5], [(Math.random() - .5) * .5, .12, 0], 1.2); }
    }
  }
  /** How somebody you meet lies in the water: it looks where it swims, and leans into its turns. */
  const poseOf = (p: Pal) => {
    const joy = p.hop < 0 ? 0 : ease(p.hop), ahead = Math.max(1.6, swim.speed), yaw = Math.atan2(-p.pace[0] * 1.3, ahead), nod = clamp(Math.atan2(p.pace[1] * 1.2, ahead), -.6, .6);
    return { who: p.who, C: bent([p.at[0], p.at[1] + (p.hop < 0 ? 0 : Math.sin(Math.PI * p.hop) * .55), p.at[2]]), S: p.who.size, seed: p.seed, glow: p.going === 'with' ? Math.min(1.4, .10 + p.glow + 1.1 * notes[p.slot]) : p.glow, M: turn(Math.PI / 2 + yaw - wind[0] * 14 + .07 * Math.sin(p.swim * .3 + p.seed * 6), nod + .05 * Math.sin(p.swim * .6), clamp(-p.pace[0] * .32, -.7, .7) + roll * 1.6 + .08 * Math.sin(p.swim * .4) + 6.283 * joy) };
  };

  let clear = false;
  const animal = (b: Body | undefined, u: Record<string, Value>) => {
    if (!b) return;
    gl.bindVertexArray(b.mesh.vao);
    // Where bodies fade into clouds: depth first, then light, so no far fin shines through a near one.
    if (clear) { gl.colorMask(false, false, false, false); use(gl, here.paint.bodyDeep, com, u); gl.drawElements(gl.TRIANGLES, b.mesh.count, b.mesh.indexType, 0); gl.colorMask(true, true, true, true); }
    use(gl, here.paint.body, com, b.wear, u); gl.drawElements(gl.TRIANGLES, b.mesh.count, b.mesh.indexType, 0);
  };
  /** What every shader is told, the same for one whole picture. */
  const com: Record<string, Value> = { F, dry: 0, fine: 1, arc: NONE3, bow: NONE2, N: noise, N3: units.uNoise, most: half ? 1e3 : 1 };
  /** Everybody else swims straight, and nobody else is dry. */
  const STRAIGHT = { arc: NONE3, bow: NONE2, dry: 0 };
  const cloudsFor = (i: number, w: number, h: number): Target => {
    const of = w * 1e5 + h, had = veiled[i];
    if (had?.of === of) return had;
    if (had) { gl.deleteTexture(had.tex); gl.deleteFramebuffer(had.fb); }
    forget(gl); gl.activeTexture(gl.TEXTURE0);
    const t: Target & { of: number } = { ...target(gl, w, h, half), of };
    return veiled[i] = t;
  };

  function picture() {
    const [dpr, short, crowd, sight, sharpest] = TIERS[pace.tier], have = devicePixelRatio || 1, px = Math.min(dpr, have), glassPx = Math.min(sharpest, have), W = Math.max(2, Math.round(canvas.clientWidth * glassPx)), H = Math.max(2, Math.round(canvas.clientHeight * glassPx));
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
    asp = W / H;
    forget(gl);
    // Behind an open page only a small picture is drawn, and softened: nobody can see the difference.
    const soft_ = ease((menu - .25) / .65), room = menu >= .9 ? mist.room() : undefined, w = room?.w ?? Math.round(W * px / glassPx), h = room?.h ?? Math.round(H * px / glassPx), eyes = room ? little ??= new Lens(gl, shared, half, edged) : lens;
    const k = Math.min(1, short * (room ? .5 : 1) / Math.min(W, H)), solid = !!here.realm.floor;
    clear = !solid;
    const { place, realm, paint } = here, me = place.carrier, coat = bodies.get(me.id), stops = place.stops ?? realm.stops, veil = realm.ground ? cloudsFor(room ? 1 : 0, Math.round(W * k), Math.round(H * k)) : undefined;
    let P = palette(light, stops);
    if (blend < 1) { const Q = palette(light, old.place.stops ?? old.realm.stops), t = ease(blend); P = Object.fromEntries((Object.keys(P) as (keyof typeof P)[]).map((c) => [c, P[c].map((v, i) => mix(Q[c][i], v, t)) as V3])) as unknown as typeof P; }
    const night = 1 - ease(light / .34), lx = Math.min(.30 * asp, .4), ly = mix(SUN[0], SUN[1], sunH), sun = ray(lx, ly);
    sunAt = { x: lx / asp, y: ly, r: .1 };
    const stroke = swim.stroke;
    // You sit on the skin itself, wherever the stroke has carried it.
    const seat = skinAt([me.seat, backOf(me) - .006, 0]), of = (p: readonly number[]) => apply(sit.M, curves(p, NONE3, sit.bow).map((v) => v * YOU)).map((v, i) => v + seat[i]);
    const flame = of(FLAME), lamp = glass(flame), at = glass(of([0, .55, 0]));
    Object.assign(com, P, { asp, V, cam, T: time, go, night, sun, song: ring, lamp: flame, sat: seat, look, snd: music, wind, lamps: realm.lamps ?? 0, fine: pace.tier < 2 && !room ? 1 : 0 });
    const lift = glow.map((v, i) => Math.min(1.5, v + .30 * music[i] * (.4 + .6 * night))), pals = company.pals.map(poseOf);
    const f: Frame = { gl, use: (q, vals) => use(gl, q, vals), paint, com, none, tier: pace.tier, tall: h, time, dt: 0, song: here.song, place, asp, night, light, body, pals, speed: swim.speed, fast: swim.fast, lift, music, near, away, rest, under, toGlass: glass, add, over };
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    if (veil) { gl.bindFramebuffer(gl.FRAMEBUFFER, veil.fb); gl.viewport(0, 0, veil.w, veil.h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); draw(paint.ground, com); }
    eyes.begin(w, h, pace.tier);
    if (veil) draw(paint.sky, com, { I: veil.tex });
    else if (!solid) draw(paint.sky, com);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
    if (solid) gl.disable(gl.BLEND); else over();
    if (under < 1) {
      if (!me.own) animal(coat, { K: beatOf(me.swim), side: me.side ?? 0, ph: stroke, M: body.M, C: body.C, S: body.S, lift, A: 1, arc, bow: NONE2, dry: 0 });
      animal(bodies.get('rider'), { K: [.05 + .05 * swim.fast, 0, 1, 9], side: 1, ph: time * (2.1 + 2.4 * swim.fast), M: sit.M, C: seat, S: YOU, lift: NONE4, A: 1, arc: NONE3, bow: sit.bow, dry: 1 });
    }
    use(gl, paint.body, STRAIGHT);
    pals.forEach((q, i) => {
      const p = company.pals[i], k = q.who.swim, shine_ = q.glow * .6;
      if (!q.who.own) animal(bodies.get(q.who.id), { K: beatOf(k), side: q.who.side ?? 0, ph: p.swim * k[2] + p.seed * 6, M: q.M, C: q.C, S: q.S, lift: [shine_, shine_, shine_, shine_], A: 1, ...STRAIGHT });
    });
    for (const x of place.props ?? realm.props ?? []) {
      const b = bodies.get(x.id); if (!b) continue;
      const n = countOf(x, x.sight ?? sight, pace.tier > 1 ? 7 : 11), stands = { lift: NONE4, A: 1, every: x.every, first: 0, salt: saltOf(x.id), sink: x.sink ?? .05, sway: x.sway ?? 0, tip: x.turn ?? .1, face: x.face ?? 6.2832, grown: ease((time - b.born) / 2.5), size: x.size, span: [x.from, x.to] };
      // In a soft place their feet fade into it: depth first, as with the animals.
      for (const q of clear ? [paint.propDeep, paint.prop] : [paint.prop]) {
        gl.colorMask(q === paint.prop, q === paint.prop, q === paint.prop, q === paint.prop);
        use(gl, q, com, b.wear, stands);
        for (const [m, first_, count_] of [[b.mesh, 0, n.near], [b.low ?? b.mesh, n.near, n.all - n.near]] as const) if (count_ > 0) { gl.uniform1f(q.u.first[0], first_); gl.bindVertexArray(m.vao); gl.drawElementsInstanced(gl.TRIANGLES, m.count, m.indexType, 0, count_); }
      }
    }
    if (solid) {
      gl.bindVertexArray(none);
      ROWS.forEach((r, i) => { use(gl, paint.floor, com, { step_: r.step, z0: r.from }); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, CORNERS, i ? Math.ceil((sight - 12) / r.step) : r.rows); });
      gl.depthMask(false); draw(paint.sky, com); gl.depthMask(true);
    }
    (place.shoals ?? []).forEach((x, i) => {
      const b = bodies.get(x.id), n = Math.max(3, Math.round(x.count * crowd / 2));
      if (!b) return;
      use(gl, paint.shoal, com, b.wear, { K: x.swim, side: x.side ?? 1, one: x.one ?? 0, ph: time, speed: x.speed * (.7 + swim.fast), box: x.spread, S: x.size, away, near, lift: [0, 0, music[2] * .3, music[3] * .3], A: 1 });
      gl.bindVertexArray(b.mesh.vao);
      for (const k of [0, 1]) { const q = flocks[i * 2 + k]; if (!q) continue; gl.uniform3f(paint.shoal.u.C[0], q.side * x.at[0] + follow * .7, q.y - 2.6 * ease(under), q.z); gl.drawElementsInstanced(gl.TRIANGLES, b.mesh.count, b.mesh.indexType, 0, n); }
    });
    const guest = place.guest, visitor = bodies.get(guest.id), leaps = guest.way === 'leap';
    for (const l of guests) {
      const u = l.t, arch = Math.sin(Math.PI * u), C = leaps ? [l.x + l.side * u * .7, -1.9 + arch * 2.7, l.z - u * 2.4] : [l.x + l.side * (.3 * arch + u * .9), -.75 + .55 * arch, l.z - u * 7.5];
      animal(visitor, { K: guest.swim, side: guest.side ?? 0, ph: time * (leaps ? 1 : 1.6) * guest.swim[2], M: leaps ? turn(Math.PI / 2 - l.side * .35, Math.cos(Math.PI * u), 0) : turn(Math.PI / 2 - l.side * .18 * Math.cos(Math.PI * u), .28 * Math.cos(Math.PI * u), l.side * .25 * arch), C, S: guest.size, lift: NONE4, A: leaps ? 1 : Math.min(1, u * 5, (1 - u) * 4), ...STRAIGHT });
    }
    realm.bodies?.(f);
    const eye = realm.lens ?? { near: .9, far: .7, glow: .5, shade: .4 }, ahead = glass([wind[0] * 900, wind[1] * 900, -29]), focus = Math.hypot(cam[0] - seat[0], cam[1] - seat[1], cam[2] - seat[2]), rush = swim.fast * swim.fast * (.45 + .55 * clamp(swim.speed / 6));
    eyes.end({ focus, sharp: 1.5 + .28 * body.S, near: eye.near, far: eye.far, glow: eye.glow, shade: eye.shade, dim: 1 - .15 * ease(menu / .9), speed: rush * (calmly.matches ? 0 : 1), centre: [ahead[0] / asp, ahead[1]] }, room);
    gl.disable(gl.DEPTH_TEST);
    const shown = 1 - ease(under * 2.2), burn = .8 + .12 * Math.sin(time * 5) * Math.sin(time * 3.1) + menu * .5;
    if (realm.dust) { const d = realm.dust; add(); use(gl, shared.dust, com, { c: d.c.map((v, i) => v * mix(1, P.lit[i], .6)), size: d.size, fall: d.fall, streak: Math.max(.002, swim.speed * .030 * (.25 + swim.fast)), focus, blur: .10 * eye.near, least: 1.6 / H }); gl.bindVertexArray(none); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, Math.round(d.count * (.4 + .6 * crowd))); }
    shine(lamp[0], lamp[1], .10 + .10 * night + .08 * menu, [burn * shown, .62 * burn * shown, .26 * burn * shown]);
    lantern = { x: lamp[0] / asp, y: Math.max(-.9, lamp[1]), r: Math.max(.05, YOU * .5 * at[2]) };
    realm.front?.(f);
    over(); spray.draw(shared.spray, { asp, tint: P.lit.map((v, i) => .12 + .62 * v + .3 * P.hor[i]), F, V, cam, focus, blur: .05 * eye.near, least: 1.3 / H });
    // The line a finger draws, with the light just above it.
    for (const p of trail) { const a = 1 - (time - p.t) / .9; shine(p.x * asp, p.y, .02 + .035 * a, [a * a * .5, a * a * .38, a * a * .2]); }
    if (finger) shine(finger[0] * asp, finger[1], .11, [.9, .68, .36]);
    if (diving && under > 0) {
      const to = (coming ?? here).realm.veil, glow_ = P.lit.map((v, i) => (v * .75 + P.hor[i] * .25) * to[i]) as V3;
      foam = foam.map((v, i) => toward(v, glow_[i], .06)) as V3;
      over(); draw(shared.veil, com, { v: ease(under * 1.15), way: diving, c: foam });
    } else foam = P.lit.map((v, i) => (v * .75 + P.hor[i] * .25) * realm.veil[i]) as V3;
    if (count) {
      add(); gl.bindVertexArray(wordsVa);
      if (sent !== count) { gl.bindBuffer(gl.ARRAY_BUFFER, wordBuffer); gl.bufferSubData(gl.ARRAY_BUFFER, sent * 16, words, sent * 4, (count - sent) * 4); sent = count; }
      use(gl, shared.smoke, { asp, T: time, px: (room ? h : H) / 900, to: [lx * .4, HOR + .02], c: P.lit.map((v) => v * .55 + .4) }); gl.bindVertexArray(wordsVa); gl.drawArrays(gl.POINTS, 0, count);
    }
    if (soft_ > 0) mist.lay(soft_, !!room);
    page(W, H);
    gl.bindVertexArray(null);
  }

  function frame(now: number) {
    if (!running) return;
    raf = requestAnimationFrame(frame);
    // Behind a page that stands there nobody sees how often the picture moves.
    const quiet = menuT >= 1 && menu >= .9, busy = !quiet && (time - awake < 3 || menuT < 1 || hand !== null || helm.moving || calm > 0 || up >= 0 || under > 0 || Math.abs(sunGo - sunH) > .01 || swim.fast > .45 || company.pals.some((p) => p.hop >= 0) || count > 0 || !!controls.look?.moving);
    if (!pace.due(now, busy, quiet ? Math.min(QUIET, maxFps) : maxFps, quiet)) return;
    const dt = last ? clamp((now - last) / 1000, .001, .05) : .016; last = now;
    // A little more at a time while nobody is on the glass yet.
    if (shop.tick(under >= 1 ? 3 : 1)) forget(gl);
    move(dt); picture();
    for (const run of everyFrame) run(now);
  }

  const ride: RideView = {
    pick(nx, ny) {
      const x = nx * asp, y = ny, slack = .045;
      if (under < .6) {
        let who = -1, best = 1;
        for (const p of company.pals) {
          const c = glass(bent(p.at)), size = p.who.size * c[2], d = Math.hypot(x - c[0], y - c[1]) / (.36 * size + slack);
          if (d < best && c[2] > .1) { best = d; who = p.id; }
        }
        if (who >= 0) return { on: 'calf', band: 2, who };
        const me = here.place.carrier, wide = bodies.get(me.id)?.wide ?? [.2, .25, .2, .2];
        const on = (q: number, over_ = 0) => glass(apply(body.M, curves([q, over_, 0], arc).map((v) => v * body.S)).map((v, k) => v + body.C[k]));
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
      if (at.on === 'whale') { glow[at.band] = Math.max(glow[at.band], 1.15 * strength); const p = apply(body.M, curves([QUARTER[at.band], 0, 0], arc).map((v) => v * body.S)); ring = [body.C[0] + p[0], body.C[2] + p[2], 0, strength];
        spray.burst(JOY, p.map((v, i) => v + body.C[i] + (i === 1 ? .16 * body.S : 0)), Math.round(9 * strength), .55, .35, .8, .8); }
      else if (at.on === 'calf') { const p = company.pals.find((q) => q.id === at.who); if (p) { p.glow = Math.max(p.glow, .9 * strength); ring = [p.at[0], p.at[2], 0, .7 * strength]; } }
      else {
        const r = ray(x, ny), t = r[1] < -.01 ? clamp((-.4 - cam[1]) / r[1], 3, 16) : 0;
        if (!t) { ring = [0, 0, 0, .55 * strength]; return; }
        const to = [cam[0] + r[0] * t, cam[2] + r[2] * t];
        ring = [to[0], to[1], 0, .8 * strength];
        if (strength > .5) visit(to[0], to[1]);
        const { stir, trail: from } = here.realm; if (stir ?? from) spray.burst((stir ?? from)!, [to[0], -.9, to[1]], Math.round(12 * strength), 1.1, .5, 1.3);
      }
    },
    finger(nx, ny = 0) { wake(); finger = nx === null ? null : [nx, ny]; if (finger) trail.push({ x: finger[0], y: finger[1], t: time }); },
    height(v) { const to = (clamp(v) - .5) * 2; if (Math.abs(to - highGo) > .002) { wake(); highGo = to; } if (under >= 1) high = to; },
    bank(dir) { wake(); helm.nudge(dir); },
    steer(v) { if (v === hand) return; wake(); hand = v === null ? null : clamp(v, -1, 1); },
    veil(v) { v = clamp(v); if (v === menuGo) return; wake(); menuFrom = menu; menuGo = v; menuT = 0; },
    breach() { wake(); if (up < 0) up = 0; },
    join(at) {
      if (at.on !== 'calf' || at.who === undefined) return undefined;
      wake();
      const done = company.touch(at.who);
      if (!done) return undefined;
      ring = [done.pal.at[0], done.pal.at[2], 0, 1];
      if (done.joined) spray.burst(JOY, done.pal.at, 30, 1.1, .25, 1.15);
      ride.onJoin?.(done.slot, done.joined ? done.pal.who.voice : null, clamp(done.pal.at[0] / 2, -1, 1));
      return done.joined;
    },
    where(who) { const p = company.pals.find((q) => q.id === who); if (!p) return undefined; const c = glass(bent(p.at)); return [c[0] / asp, c[1]]; },
    onJoin: undefined,
    get with() { return company.with.map((p) => ({ slot: p.slot, voice: p.who.voice, pan: clamp(p.at[0] / 2, -1, 1) })); },
    gather() { wake(); nearUntil = time + 9; restGo = 0; ring = [body.C[0], 0, 0, 1]; [-2.1, 2.3, -3].forEach((x, i) => visit(x, -3 - i * 1.3, 1 + i * .22)); },
    scatter() { wake(); away = 1; nearUntil = 0; [[-1.6, -2.5], [1.9, -3], [-2.8, -4.5], [3, -5]].forEach(([x, z], i) => visit(x, z, .72 + i * .06)); },
    settle() { wake(); restGo = 1; },
    sun(h, now, dusk = false) { if (Math.abs(h - sunGo) > .004) wake(); sunGo = clamp(h); if (now) sunH = sunGo; darkGo = dusk ? 1 : 0; if (now && dusk) dark = 1; },
    menu(open) { ride.veil(open ? 1 : 0); },
    parts(levels, friends, now) {
      for (let i = 0; i < 4; i++) music[i] += ((levels?.[i] ?? 0) - music[i]) * .22;
      for (let i = 0; i < 5; i++) notes[i] += ((friends?.[i] ?? 0) - notes[i]) * .4;
      beat = now;
    },
    go(song) {
      if (song === heading) return;
      wake(); heading = song; coming = undefined;
      if (song === here.song) { shop.want(crewOf(here)); return; }
      const from = here.realm.id, to = homeOf(song);
      diving = from === to ? 0 : DEPTH[to] > DEPTH[from] ? 1 : -1;
      find(song).then((x) => { if (heading !== song || lost) return; coming = x; }, () => { if (heading === song) heading = here.song; });
    },
    get place() { const p = (coming ?? here).place; return { song: heading, name: p.carrier.name, ground: GROUND[homeOf(heading)], friends: p.friends.map((f) => f.name), night: !!p.night, sky: homeOf(heading) === 'clouds' }; },
    get light() { return light; },
    get sunAt() { return sunAt; },
    get lantern() { return lantern; },
    get there() { return under < .4 && present(); },
    get settled() { return under <= 0 && heading === here.song && shop.done; },
    later(seconds, unseen) { if (shop.tick(1)) forget(gl); for (let t = 0; t < seconds - 1e-6; t += .05) move(Math.min(.05, seconds - t)); if (!unseen) picture(); },
  };

  const world: World & { ride: RideView } = {
    ride, lights, groups: [], animals: ['humpback', 'dolphin'], realm: 'ride',
    get stage() { return heading; }, get level() { return pace.tier; }, zoomed: 0, veiled: 0,
    // Where you fly is asked for with ride.go: the song can change while the place stays.
    setScene() {}, setLevel() {}, stir() {}, touch: () => null, drag() {}, inspect() {}, focus() {}, zoom() {}, mapHit: () => '', mapHover() {}, diveInto() {},
    groupAt: () => -1, lead() {}, hold() {}, hover() {}, cues() {}, note() {}, groupScreen: () => null, groupFlash: () => 0, groupMood: () => 'roam', routePaths: () => [], lives: () => ({}), setMix() {},
    call() { ride.gather(); return here.place.friends[0]?.name ?? ''; },
    look(yaw, down) { tiltGo = [clamp(yaw, -.6, .6), clamp(down, -.4, .4)]; },
    reach(to, now) { if (to !== undefined) { farGo = clamp(to, -1, 1); if (now) far = farGo; wake(); } return farGo; },
    setMaxFps(fps) { maxFps = clamp(Math.round(fps), 10, 60); },
    start() { if (running || lost) return; running = true; last = 0; pace.restart(); raf = requestAnimationFrame(frame); },
    stop() { running = false; cancelAnimationFrame(raf); },
    stats: () => ({ level: pace.tier, crisp: 0, frameMs: pace.frameMs, width: canvas.width, height: canvas.height, fps: pace.fps, animals: 1 + company.pals.length + guests.length, maxAnimals: 9, groups: 0, medianMs: pace.frameMs, medianCpuMs: 0 }),
    destroy() { running = false; cancelAnimationFrame(raf); lost = true; shop.stop(); lens.free(); little?.free(); mist.free(); spray.free(); delete document.documentElement.dataset.veil; gl.deleteTexture(lattice); gl.getExtension('WEBGL_lose_context')?.loseContext(); },
  };
  if (lost) throw new Error('lost');
  move(.016); picture();
  // From here on the picture grows soft by itself behind a page, and the page need not do it.
  if (mist.room()) document.documentElement.dataset.veil = '1';
  host.onReefFrame?.();
  await nextFrame();
  say('Ready', 1);
  return world;
}
