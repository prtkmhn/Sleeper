// Tide: Lull's own 3D water world, written for this app in WebGL2 so it runs on any iPhone from iOS 15 and in every
// modern browser. You float in open water among drifting islands; each soundscape lives in a realm with its own
// light, plants and animals, depth sets the mood, the water answers your touch, and tilting the phone looks around.
import data from '../../../shared/garden.json';
import { type GL, type Program, FULLSCREEN_VS, program } from './gl';
import { applyCommon, type Frame, hex } from './frame';
import { COMMON } from './shaders/common';
import { type V3, add, clamp, cross, damp, invert, lookAt, mix, mix3, mul, norm, perspective, scale, smooth } from './math';
import { Creatures, type Disturbance } from './parts/creatures';
import { Scenery, type RealmLook } from './parts/scenery';
import { Fx, type FxLook } from './parts/fx';
import { Post } from './post';

export interface WorldSceneInput {
  place?: number; depth?: number; night?: number; glow?: number; tint?: number[]; tintAmt?: number;
  rain?: number; tempo?: number; species?: string[]; seed?: number;
  /** The realm (theme world): lagoon, coral, kelp, drift, ember or abyss. */
  realm?: string;
}

export interface WorldHost {
  scene?: WorldSceneInput;
  /** Quality level 0 (best) .. 3; null picks from the device. */
  level?: number | null;
  progress?: (message: string, fraction: number) => void;
  onLost?: (message: string) => void;
  /** Called when the world moves into a new realm, with its name, once the dive arrives. */
  onArrive?: (realm: string, name: string) => void;
}

export type TouchPhase = 'tap' | 'move' | 'hold' | 'release';

export interface World {
  setScene(s: WorldSceneInput): void;
  /** breath 0..1 and a beat pulse 0..1 from the music, every frame. */
  setLevel(breath: number, beat: number): void;
  /** Stir the water at a screen point (-1..1) with strength s. */
  stir(nx: number, ny: number, s: number): void;
  /** A finger on the water at a screen point (-1..1). */
  touch(nx: number, ny: number, phase: TouchPhase): void;
  /** Where the phone is pointing, from the gyro: yaw and pitch in radians, 0 when held as at the start. */
  look(yaw: number, pitch: number): void;
  start(): void;
  stop(): void;
  readonly level: number;
  readonly animals: string[];
  readonly realm: string;
  /** Turns the camera toward the main animal (for pictures and the "find the animal" word). */
  inspect(kind: string, yaw?: number): void;
  destroy(): void;
}

type Realm = typeof data.realms.lagoon;
const REALMS = data.realms as Record<string, Realm>;
export const REALM_IDS = Object.keys(REALMS);
export const realmName = (id: string): string => REALMS[id]?.name ?? id;

export { canRunWorld } from './support';

const QUALITY = [
  { scale: 1.0, particles: 9000, fish: 600, bloom: 5, detail: 1 },
  { scale: 0.8, particles: 6000, fish: 420, bloom: 5, detail: 0.8 },
  { scale: 0.65, particles: 3500, fish: 260, bloom: 4, detail: 0.55 },
  { scale: 0.5, particles: 2000, fish: 150, bloom: 0, detail: 0.35 },
];

const BACKDROP_FS = `#version 300 es
${COMMON}
uniform mat4 uInvViewProj;
in vec2 vUv; out vec4 o;
void main() {
  vec4 a = uInvViewProj * vec4(vUv * 2.0 - 1.0, -1.0, 1.0);
  vec4 b = uInvViewProj * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
  vec3 d = normalize(b.xyz / b.w - a.xyz / a.w);
  o = vec4(water(d), 1.0);
}`;

interface Look {
  deep: V3; mid: V3; top: V3; accent: V3; light: number; rays: number; stars: number; vent: number; fog: number;
}

function guessLevel(gl: GL): number {
  const dbg = gl.getExtension('WEBGL_debug_renderer_info');
  const r = String(dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
  if (/swiftshader|llvmpipe|software/i.test(r)) return 3;
  const phone = /iPhone|iPad|Android|Mobile/i.test(navigator.userAgent) || Math.min(screen.width, screen.height) < 700;
  return phone ? 1 : 0;
}

const frameNow = () => new Promise<void>((r) => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(() => r()) : setTimeout(r, 0)));

export async function createWorld(canvas: HTMLCanvasElement, host: WorldHost): Promise<World> {
  const maybe = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
  if (!maybe) throw new Error('no-webgl2');
  const gl: GL = maybe;
  const say = (t: string, f: number) => host.progress?.(t, f);
  let level = host.level ?? guessLevel(gl);
  level = clamp(Math.round(level), 0, 3);
  say('Filling the water…', 0.1);
  await frameNow();
  const post = new Post(gl, QUALITY[level].bloom);
  const backdrop: Program = program(gl, FULLSCREEN_VS, BACKDROP_FS, 'backdrop');
  const emptyVao = gl.createVertexArray()!;
  say('Growing the reefs…', 0.35);
  await frameNow();
  const scenery = new Scenery(gl);
  say('Waking the animals…', 0.6);
  await frameNow();
  const creatures = new Creatures(gl);
  const fx = new Fx(gl, QUALITY[0].particles);
  say('Letting the light in…', 0.85);
  await frameNow();

  // ---------------------------------------------------------------- state
  let scene: Required<WorldSceneInput> = {
    place: 0, depth: -8, night: 0, glow: 0.3, tint: [0.2, 0.6, 0.9], tintAmt: 0.1, rain: 0, tempo: 1, species: ['dolphin'], seed: 1, realm: 'lagoon',
    ...host.scene,
  } as Required<WorldSceneInput>;
  let shown = { realm: scene.realm, depth: scene.depth, key: '' };
  let breath = 0.3, beat = 0, beatS = 0;
  let running = false, raf = 0, lost = false;
  let time = 0, last = 0;
  let yaw = 0, pitch = 0;                     // where the camera looks by itself
  let gyro = { yaw: 0, pitch: 0, ty: 0, tp: 0 };
  let dragYaw = 0;
  let cam: V3 = [0, scene.depth, 0];
  const dive = { t: -1, from: 0, to: 0, dir: 0, swapped: true, dur: 3.4, sideways: false };
  let flash = 0;
  let look: Look = lookFor(scene);
  let shownLook: Look = look;
  const disturb: Disturbance[] = [];
  let frameMs = 16, slowFor = 0, fastFor = 0;
  let inspectT = -99;

  function lookFor(s: Required<WorldSceneInput>): Look {
    const R = REALMS[s.realm] ?? REALMS.lagoon;
    const bandIdx = s.depth > -12 ? 0 : s.depth > -30 ? 1 : s.depth > -60 ? 2 : 3;
    const light = [1, 0.62, 0.3, 0.12][bandIdx] * (1 - s.night * 0.65);
    const tint: V3 = [s.tint[0] ?? 0.2, s.tint[1] ?? 0.6, s.tint[2] ?? 0.9].map((v) => Math.pow(v, 2.2)) as V3;
    const k = s.tintAmt;
    const dark = 0.25 + 0.75 * light;
    return {
      deep: mix3(hex(R.deep), tint, k * 0.5),
      mid: scale(mix3(hex(R.mid), tint, k), 0.4 + 0.6 * dark),
      top: scale(mix3(hex(R.top), tint, k * 0.6), 0.35 + 0.65 * dark),
      accent: hex(R.accent),
      light,
      rays: R.rays * (1 - s.rain * 0.5),
      stars: R.stars + [0, 0, 0.25, 0.5][bandIdx] * s.night,
      vent: R.vent,
      fog: R.fog * (1 + bandIdx * 0.15) * (1 + s.rain * 0.4),
    };
  }

  function rebuild(): void {
    const R = REALMS[shown.realm] ?? REALMS.lagoon;
    const q = QUALITY[level];
    const floor = shown.depth <= -60;
    const seed = (scene.seed | 0) + Math.round(-shown.depth) * 13 + REALM_IDS.indexOf(shown.realm) * 101;
    const style = R.islandStyle as RealmLook['islandStyle'];
    scenery.build({ islands: R.islands, islandStyle: style, kelp: R.kelp, coral: R.coral, anemone: R.anemone, accent: R.accent, mid: R.mid }, shown.depth, floor, seed, q.detail);
    const hasJelly = scene.species.includes('jelly');
    const fxLook: FxLook = { snow: R.snow, plankton: R.plankton, bubbles: R.bubbles + scene.rain * 0.4, sparks: R.sparks, jellies: Math.max(R.jellies, hasJelly ? 1 : 0), siphon: R.siphon, rays: R.rays };
    const acc = hex(R.accent);
    fx.build(fxLook, mix3(acc, [0.7, 0.85, 1], 0.5), mix3(acc, [1, 0.55, 0.85], 0.5), seed, q.detail);
    const fwd: V3 = [Math.sin(yaw), 0, -Math.cos(yaw)];
    creatures.populate(scene.species.filter((s) => s !== 'jelly'), R.school, Math.round(q.fish * R.schoolSize), [0, shown.depth, 0], fwd, seed, q.detail);
    shown.key = keyOf();
  }

  function keyOf(): string { return `${scene.realm}|${scene.depth}|${scene.species.join(',')}|${scene.seed}|${level}`; }

  /** Starts the move to the scene's new place: a dive between depths, or a drift sideways within one. */
  function startDive(): void {
    if (dive.t >= 0 && !dive.swapped) return; // the dive under way will arrive at the newest place
    const sideways = scene.depth === shown.depth;
    dive.t = 0; dive.swapped = false; dive.sideways = sideways;
    dive.dir = sideways ? 1 : scene.depth < shown.depth ? 1 : -1;
  }

  rebuild();
  say('Ready', 1);

  // ---------------------------------------------------------------- the frame
  function frame(nowMs: number): void {
    if (!running || lost) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, last ? (nowMs - last) / 1000 : 1 / 60);
    last = nowMs;
    time += dt;
    adapt(dt);
    beatS = Math.max(beat, beatS * Math.exp(-dt * 5));
    flash = Math.max(0, flash - dt * 2.5);

    // dives and drifts between realms
    let veil = 0, offY = 0, offX = 0, rush = 0;
    if (dive.t >= 0) {
      dive.t += dt;
      const p = clamp(dive.t / dive.dur);
      veil = Math.sin(p * Math.PI) ** 2 * 0.92;
      if (!dive.swapped && p >= 0.5) {
        dive.swapped = true;
        shown = { realm: scene.realm, depth: scene.depth, key: '' };
        shownLook = look;
        rebuild();
        cam = [cam[0], shown.depth, cam[2]];
        host.onArrive?.(scene.realm, realmName(scene.realm));
      }
      const e = p < 0.5 ? smooth(0, 0.5, p) : smooth(1, 0.5, p);
      if (dive.sideways) offX = (p < 0.5 ? 1 : -1) * e * 22 * dive.dir;
      else offY = (p < 0.5 ? -1 : 1) * e * 16 * dive.dir;
      rush = dive.sideways ? 0.4 : Math.sin(p * Math.PI) * dive.dir;
      if (p >= 1) dive.t = -1;
    }
    if (dive.t < 0 && shown.key !== keyOf()) {
      if (shown.key.endsWith(`|${level}`)) startDive(); else rebuild(); // a quality change rebuilds in place
    }
    // colours ease toward the current look, outside dives too (night, rain, mood colour)
    if (dive.t < 0 || dive.swapped) {
      const k = 1 - Math.exp(-dt * 1.2);
      shownLook = {
        deep: mix3(shownLook.deep, look.deep, k), mid: mix3(shownLook.mid, look.mid, k), top: mix3(shownLook.top, look.top, k),
        accent: mix3(shownLook.accent, look.accent, k), light: mix(shownLook.light, look.light, k), rays: mix(shownLook.rays, look.rays, k),
        stars: mix(shownLook.stars, look.stars, k), vent: mix(shownLook.vent, look.vent, k), fog: mix(shownLook.fog, look.fog, k),
      };
    }
    const L = shownLook;

    // the camera floats, turns slowly to look around, and follows the phone's tilt
    gyro.yaw = damp(gyro.yaw, gyro.ty, 6, dt); gyro.pitch = damp(gyro.pitch, gyro.tp, 6, dt);
    dragYaw = damp(dragYaw, 0, 0.15, dt);
    yaw += dt * 0.018 * scene.tempo;
    if (time - inspectT < 6) {
      const h = creatures.heroPos();
      if (h) { const want = Math.atan2(h[0] - cam[0], -(h[2] - cam[2])); yaw += angleDiff(want, yaw) * (1 - Math.exp(-dt * 1.5)); }
    }
    pitch = Math.sin(time * 0.05) * 0.06 + 0.04;
    const ly = yaw + dragYaw + gyro.yaw, lp = clamp(pitch + gyro.pitch, -1.1, 1.1);
    const fwd: V3 = norm([Math.sin(ly) * Math.cos(lp), Math.sin(lp), -Math.cos(ly) * Math.cos(lp)]);
    const right = norm(cross(fwd, [0, 1, 0]));
    const bob: V3 = [Math.sin(time * 0.071) * 2.2, Math.sin(time * 0.13) * 0.6 + breath * 0.35, Math.cos(time * 0.057) * 2.2];
    // the parallax: the camera also slides with the tilt, so near things move more than far ones
    const par = add(scale(right, gyro.yaw * 2.4), [0, -gyro.pitch * 1.6, 0]);
    cam = add(add([offX * Math.cos(yaw), shown.depth + offY, offX * Math.sin(yaw)], bob), par);
    const W = canvas.clientWidth || canvas.width || 1, H = canvas.clientHeight || canvas.height || 1;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const sc = QUALITY[level].scale;
    const cw = Math.max(1, Math.round(W * dpr * sc)), ch = Math.max(1, Math.round(H * dpr * sc));
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) { canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); }
    post.resize(cw, ch, QUALITY[level].bloom);
    const aspect = cw / ch;
    const fov = (aspect < 1 ? 70 : 58) * Math.PI / 180;
    const view = lookAt(cam, add(cam, fwd), [0, 1, 0]);
    const proj = perspective(fov, aspect, 0.1, 420);
    const viewProj = mul(proj, view);
    const f: Frame = {
      time, dt, cam, fwd, view, proj, viewProj, invViewProj: invert(viewProj),
      sunDir: norm([0.35, 1, 0.25]), deep: L.deep, mid: L.mid, top: L.top, accent: L.accent,
      light: L.light, rays: L.rays, stars: L.stars, vent: L.vent, fog: L.fog, surf: -cam[1], beat: beatS, breath,
      width: cw, height: ch, pixelRatio: dpr * sc,
    };
    current = [Math.sin(time * 0.05) * 0.6, 0, Math.cos(time * 0.04) * 0.5];
    // update
    while (disturb.length && time - disturb[0].t > 3) disturb.shift();
    while (fx.stirs.length && time - fx.stirs[0].t > 4) fx.stirs.shift();
    fx.rush = rush;
    creatures.update(dt, f, disturb);
    // draw
    post.begin();
    gl.disable(gl.DEPTH_TEST); gl.depthMask(false);
    backdrop.use(); applyCommon(gl, backdrop, f);
    gl.bindVertexArray(emptyVao); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    const glow = scene.glow;
    scenery.render(f, glow, current);
    creatures.render(f, glow);
    fx.render(f, current, glow, [1, 0.75, 0.5, 0.3][level]);
    post.finish(time, {
      bloom: 0.55 + 0.35 * glow, exposure: 1.05 + 0.25 * L.light, veil, veilColor: veilColor(L), wobble: 1, aberr: 1, grain: 0.035, flash: flash * 0.35,
    }, canvas.width, canvas.height);
  }
  let current: V3 = [0.5, 0, 0.3];

  function veilColor(L: Look): V3 { return [0, 1, 2].map((i) => Math.pow(Math.min(1, L.mid[i] * 1.4 + L.deep[i] * 0.4), 1 / 2.2)) as V3; }
  function angleDiff(a: number, b: number): number { let d = a - b; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; }

  /** Drops quality when frames run slow for two seconds, and raises it again after a long smooth stretch. */
  function adapt(dt: number): void {
    if (host.level != null) return;
    frameMs = frameMs * 0.95 + dt * 1000 * 0.05;
    if (frameMs > 26 && level < 3) { slowFor += dt; fastFor = 0; if (slowFor > 2) { level++; slowFor = 0; } }
    else if (frameMs < 13 && level > 0) { fastFor += dt; slowFor = 0; if (fastFor > 12) { level--; fastFor = 0; } }
    else { slowFor = 0; fastFor = Math.max(0, fastFor - dt); }
  }

  /** The point in the water under a screen position, `dist` metres out. */
  function pointAt(nx: number, ny: number, dist = 9): V3 {
    const f = norm([Math.sin(yaw + dragYaw + gyro.yaw), Math.sin(pitch + gyro.pitch), -Math.cos(yaw + dragYaw + gyro.yaw)]);
    const right = norm(cross(f, [0, 1, 0])), up = cross(right, f);
    const W = canvas.clientWidth || 1, H = canvas.clientHeight || 1, aspect = W / H;
    const t = Math.tan(((aspect < 1 ? 70 : 58) * Math.PI) / 360);
    const d = norm(add(f, add(scale(right, nx * t * aspect), scale(up, ny * t))));
    return add(cam, scale(d, dist));
  }

  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; cancelAnimationFrame(raf); host.onLost?.('context-lost'); });

  const world: World = {
    setScene(s) {
      scene = { ...scene, ...s } as Required<WorldSceneInput>;
      look = lookFor(scene);
      if (keyOf() !== shown.key && shown.key.endsWith(`|${level}`)) startDive();
    },
    setLevel(b, bt) { breath = clamp(b); beat = clamp(bt); },
    stir(nx, ny, s) {
      const p = pointAt(nx, ny, 8);
      fx.stirs.push({ p, t: time });
      disturb.push({ p, t: time, s: Math.max(0.3, s) });
      scenery.touch = [p[0], p[1], p[2], Math.min(1, s * 2)];
    },
    touch(nx, ny, phase) {
      const p = pointAt(nx, ny, phase === 'hold' ? 7 : 9);
      if (phase === 'tap') {
        fx.stirs.push({ p, t: time }); disturb.push({ p, t: time, s: 1.2 });
        fx.touch = { p, t: time };
        scenery.touch = [p[0], p[1], p[2], 1];
        creatures.call(p);
        flash = 1;
      } else if (phase === 'move') {
        if (fx.stirs.length === 0 || time - fx.stirs[fx.stirs.length - 1].t > 0.12) fx.stirs.push({ p, t: time });
        disturb.push({ p, t: time, s: 0.6 });
        scenery.touch = [p[0], p[1], p[2], 0.7];
        dragYaw += nx * 0.002;
      } else if (phase === 'hold') {
        fx.hold = [p[0], p[1], p[2], 1];
        creatures.call(p);
      } else {
        fx.hold = [0, 0, 0, 0];
        scenery.touch = [scenery.touch[0], scenery.touch[1], scenery.touch[2], 0];
      }
    },
    look(y, p) { gyro.ty = clamp(y, -0.9, 0.9); gyro.tp = clamp(p, -0.6, 0.6); },
    start() { if (running || lost) return; running = true; last = 0; raf = requestAnimationFrame(frame); },
    stop() { running = false; cancelAnimationFrame(raf); },
    get level() { return level; },
    get animals() { return creatures.animals; },
    get realm() { return shown.realm; },
    inspect(kind, y) { if (y !== undefined) yaw = y; if (kind !== 'none') inspectT = time; },
    destroy() {
      world.stop();
      scenery.destroy(); creatures.clear(); fx.destroy(); post.destroy();
      gl.deleteVertexArray(emptyVao);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
  return world;
}

export default createWorld;
