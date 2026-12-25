// The ride: you sit with a lantern on a humpback whale above the clouds, and her calf flies beside you. It plugs in where
// the sea does (World), so the music, the timer, the mixer and every page stay the same; only the picture and the hand differ.
import type { World, WorldHost, WorldLights } from '../index';
import { units } from '../gl';
import { controls, everyFrame, FramePace } from '../pace';
import { TideInk } from '../tide';
import type { V3 } from '../math';
import { model } from '../parts/flesh';
import type { Cast } from '../parts/sculpt';
import { apply, clouds, compile, type GL, nextFrame, type Paint, sprite, type Target, target, turn, use, type Value } from './gl';
import { SHADERS } from './shaders';
import { clamp, ease, mix, NIGHT, palette, SUN } from './sky';

/** What is under a finger: a quarter of the whale (0 head to 3 tail), her calf, the clouds or the open sky. */
export type Touched = { on: 'whale' | 'calf' | 'cloud' | 'sky'; band: number };
export interface Spot { x: number; y: number; r: number }
/** What the hand and the few words on the ride ask of the picture. Points are -1..1 across the glass, y up. */
export interface RideView {
  pick(nx: number, ny: number): Touched;
  /** A finger has landed: light, a ring over the clouds, a dolphin out of them. */
  touched(at: Touched, nx: number, ny: number, strength?: number): void;
  /** A finger draws light on the sky; null when it lifts. */
  finger(nx: number | null, ny?: number): void;
  /** How high the whale flies, 0 deep in the clouds (calm) to 1 (full). */
  height(v: number): void;
  /** She leans into a turn: a new song. */
  bank(dir: number): void;
  /** Up out of the clouds in one long leap, or the calf alone. */
  breach(calf?: boolean): void;
  /** The calf and the dolphins come to you, dart away, or everyone sinks and rests. */
  gather(): void;
  scatter(): void;
  settle(): void;
  /** The sun or moon: its height on its clock, 0..1, and whether the night is falling whatever the clock says. */
  sun(h: number, now?: boolean, dark?: boolean): void;
  menu(open: boolean): void;
  /** How strongly the four parts of the music sound now. */
  parts(levels: readonly number[] | undefined): void;
  readonly night: boolean;
  /** How bright the sky behind the words is, 0..1. */
  readonly light: number;
  readonly sunAt: Spot;
  readonly lantern: Spot;
}

/** Camera: how far it sees in, where the horizon lies on the glass, and how long the whale is. */
const F = 1.62, HOR = .20, LEN = 3.7;
const pitch = Math.atan(HOR / F), cp = Math.cos(pitch), sp = Math.sin(pitch), VIEW = [1, 0, 0, 0, cp, sp, 0, -sp, cp];
const WHALE = { k: [.34, .5, 1.15, .1], back: .098, seat: .16 }, DOLPHIN = [.42, .1, 3.2, .08];
/** The middle of each quarter of her back, along the body. */
const QUARTER = [.36, .10, -.16, -.42];
/** By how well the device keeps up: pixels per point, and the short side of the cloud picture. */
const TIERS = [[2, 340], [1.8, 300], [1.35, 235], [1, 165]] as const;
const WORDS = 9000;

interface Mesh { va: WebGLVertexArrayObject; count: number }
interface Leap { x: number; z: number; t: number; side: number; slow: number }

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
  const [paint, noise] = await Promise.all([compile(gl, SHADERS), clouds(gl)]);
  say('Flying up…', .7);
  const you = sprite(gl, 256, 300, rider), none = gl.createVertexArray()!, calmly = matchMedia('(prefers-reduced-motion: reduce)');

  // The animals are sculpted beside the page; until they are there the sky is already flying.
  let whale: Mesh | undefined, dolphin: Mesh | undefined;
  const mesh = (c: Cast): Mesh => {
    const va = gl.createVertexArray()!;
    gl.bindVertexArray(va);
    ([[c.pos, 3], [c.nrm, 3], [c.ao, 1]] as const).forEach(([data, size], i) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, size, gl.FLOAT, false, 0, 0);
    });
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, c.idx, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    return { va, count: c.idx.length };
  };
  model('humpback', [.2], ([c]) => { if (!lost) whale = mesh(c); });
  model('dolphin', [.14], ([c]) => { if (!lost) dolphin = mesh(c); });

  // ---- how everything stands now, and where it is going
  let time = 0, last = 0, asp = 1, cloudy: Target | undefined, drawn = 0, maxFps = 30, awake = -9, stage = host.scene?.mode ?? 'ocean';
  let sunH = .56, sunGo = .56, dark = 0, darkGo = 0, day = NIGHT.has(stage) ? 0 : 1, dayGo = day;
  let go = 0, lean = 0, leanGo = 0, camx = 0, high = 0, highGo = 0, far = 0, farGo = 0, rise = 0;
  let calm = 0, calmGo = 0, breath = 0, menu = 0, menuGo = 0, rest = 0, restGo = 0, near = 0, nearUntil = 0, next = 3;
  let up = -1, calfUp = -1, calfAway = 0, ring = [0, 0, 0, 0], tilt = [0, 0], tiltGo = [0, 0], light = .56;
  const glow = [0, 0, 0, 0], music = [0, 0, 0, 0], leaps: Leap[] = [], trail: { x: number; y: number; t: number }[] = [];
  let finger: [number, number] | null = null, lantern: Spot = { x: 0, y: -.2, r: .1 }, sunAt: Spot = { x: .3, y: .5, r: .2 };
  let cam: V3 = [0, 1.95, 5.1], body = { C: [0, -.42, 0] as V3, M: turn(Math.PI / 2, 0, 0), S: LEN }, baby = { C: [1.2, -.3, -1.4] as V3, S: LEN * .4 };
  const wake = () => { awake = time; };
  const leap = (x: number, z: number, slow = 1) => { if (leaps.length < 5) leaps.push({ x, z, t: 0, side: Math.random() < .5 ? 1 : -1, slow }); };
  const place = (w: readonly number[]) => {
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
  const ink = new TideInk(gl), scene = gl.createTexture()!, pool = { prog: paint.pool.p, u: Object.fromEntries(Object.entries(paint.pool.u).map(([k, [at]]) => [k, at])), use() { gl.useProgram(paint.pool.p); } };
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
  const shine = (x: number, y: number, r: number, c: number[]) => { add(); draw(paint.glow, { box: [x, y, r, r], asp, roll: 0, c }, true); };
  const toward = (a: number, b: number, k: number) => a + (b - a) * Math.min(1, k);

  function move(dt: number) {
    time += dt;
    const still = calmly.matches ? .35 : 1;
    sunH = toward(sunH, sunGo, dt * 2.4); dark = toward(dark, darkGo, dt * .5); day = toward(day, dayGo, dt * .7);
    light = day * (1 - dark) * sunH;
    high = toward(high, highGo, dt * 1.5); far = toward(far, farGo, dt * 4); menu = toward(menu, menuGo, dt * 4);
    calm = toward(calm, calmGo, dt * 1.5); if (calm < .002) calm = 0;
    rest = toward(rest, restGo, dt * .7); if (restGo && rest > .97) restGo = 0;
    leanGo *= Math.exp(-dt * .8); lean += (leanGo - lean) * dt * 1.6;
    near = toward(near, time < nearUntil ? 1 : 0, dt * 1.6); calfAway = toward(calfAway, 0, dt * .35);
    if (whale) rise = Math.min(1, rise + dt / 3.2);
    if (up >= 0 && (up += dt / 5.4) > 1) up = -1;
    if (calfUp >= 0 && (calfUp += dt / 3) > 1) calfUp = -1;
    for (let i = 0; i < 4; i++) glow[i] *= Math.exp(-dt * .9);
    tilt = tilt.map((v, i) => toward(v, tiltGo[i], dt * 5));
    ring[2] += dt * 4.2; ring[3] *= Math.exp(-dt * .55);
    // The clouds repeat every 1000, so a whole night of flying stays as sharp as the first minute.
    go = (go + dt * (1.45 + .5 * music[0] + .5 * high) * (1 - .45 * rest)) % 1000;
    if ((next -= dt) < 0) { next = 7 + Math.random() * 8; if (rest < .3 && !calmGo) leap((Math.random() < .5 ? -1 : 1) * (2 + Math.random() * 1.6), -4 - Math.random() * 5); }
    for (const l of leaps) l.t += dt / (2.3 * l.slow);
    for (let i = leaps.length - 1; i >= 0; i--) if (leaps[i].t >= 1) leaps.splice(i, 1);
    while (trail.length && time - trail[0].t > .9) trail.shift();
    while (leaving.length && time >= leaving[0].at) { const l = leaving.shift()!; told?.(l.id, l.u, l.v); }
    if (told && !leaving.length && time > gone) { const t = told; lights.wipe(); t(-1, 0, 0); }

    // Her own slow rise and fall, or your breath; then how high the music flies, and one long leap.
    const sway = Math.sin(time * .32) * still, bob = mix(.10 * Math.sin(time * .55) * still, (breath - .45) * .95, calm);
    const jump = up < 0 ? 0 : Math.sin(Math.PI * clamp(up * 1.25 - .25)) * 1.55 - .45 * Math.sin(Math.PI * clamp(up * 4)), slope = up < 0 ? 0 : Math.cos(Math.PI * clamp(up * 1.25 - .25)) * .5 * clamp((up - .16) * 8) * clamp((1 - up) * 6) - .22 * Math.sin(Math.PI * clamp(up * 4));
    const y = -.42 + bob + high * (high < 0 ? .42 : .62) - .35 * rest + jump * (calmly.matches ? .4 : 1) - 2.4 * (1 - ease(rise));
    camx += (lean * 1.1 + sway * .10 - camx) * dt * 1.2;
    const dist = 5.1 * (far > 0 ? 1 + .75 * far : 1 + .27 * far);
    cam = [camx + tilt[0] * 1.6, 1.95 * (.45 + .55 * dist / 5.1) + .35 * bob + .22 * high + .3 * Math.max(0, jump) - tilt[1] * .8, dist];
    body = { C: [sway * .14 + lean * .5, y, 0], M: turn(Math.PI / 2 - lean * .35, .05 * Math.cos(time * .55) * still + calm * .08 * (breath - .5) + (highGo - high) * .16 + slope, -lean * .45 + .035 * sway), S: LEN };
    const hop = calfUp < 0 ? 0 : Math.sin(Math.PI * calfUp) * 1.25;
    // The calf stays above the clouds and inside a narrow screen, however low its mother flies.
    baby.C = [mix(1.08, .95, near) + .07 * Math.sin(time * .41) + lean * .7 + calfAway * 1.5, Math.max(-.2, y * .6 + .22) + .09 * Math.sin(time * .73 + 1) + hop + .12 * near - 2.2 * (1 - ease(rise)), mix(-1.35, -.55, near) + .3 * Math.sin(time * .29) - calfAway * 3];
  }

  function picture() {
    const [dpr, short] = TIERS[pace.tier], px = Math.min(dpr, devicePixelRatio || 1), w = Math.max(2, Math.round(canvas.clientWidth * px)), h = Math.max(2, Math.round(canvas.clientHeight * px));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    asp = w / h;
    const k = Math.min(1, short / Math.min(w, h));
    if (!cloudy || drawn !== w * 1e5 + h + pace.tier) { if (cloudy) { gl.deleteTexture(cloudy.tex); gl.deleteFramebuffer(cloudy.fb); } cloudy = target(gl, w * k, h * k, half); drawn = w * 1e5 + h + pace.tier; }
    const P = palette(light), night = 1 - ease(light / .34), lx = Math.min(.30 * asp, .4), ly = mix(SUN[0], SUN[1], sunH), sun = ray(lx, ly);
    sunAt = { x: lx / asp, y: ly, r: .1 };
    const seat = apply(body.M, [WHALE.seat * body.S, (WHALE.back + .02 * Math.sin(time * WHALE.k[2])) * body.S, 0]).map((v, i) => v + body.C[i]);
    const at = place([seat[0], seat[1] + .23, seat[2]]), size = .235 * at[2], lampX = at[0] + size * .70, lampY = at[1] + size * .47;
    const com: Record<string, Value> = { asp, F, V: VIEW, cam, T: time, go, night, sun, ...P, song: ring, lamp: [seat[0] + .17, seat[1] + .34, seat[2]], N: noise };
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, cloudy.fb); gl.viewport(0, 0, cloudy.w, cloudy.h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); draw(paint.cloud, com);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h); draw(paint.sky, com); over(); draw(paint.soft, { asp, I: cloudy.tex });
    gl.enable(gl.DEPTH_TEST); gl.clear(gl.DEPTH_BUFFER_BIT); gl.depthFunc(gl.LEQUAL);
    // Depth first, then light: no far fin shines through a near one.
    const animal = (m: Mesh, u: Record<string, Value>) => { for (const deep of [true, false]) { gl.colorMask(!deep, !deep, !deep, !deep); use(gl, paint.body, { ...com, ...u }); gl.bindVertexArray(m.va); gl.drawElements(gl.TRIANGLES, m.count, gl.UNSIGNED_INT, 0); } };
    if (dolphin) for (const l of leaps) {
      const u = l.t;
      animal(dolphin, { K: DOLPHIN.map((v, i) => v * [.62, .8, 1, 1][i]), ph: time, M: turn(Math.PI / 2 - l.side * .35, Math.cos(Math.PI * u), 0), C: [l.x + l.side * u * .7, -1.9 + Math.sin(Math.PI * u) * 2.7, l.z - u * 2.4], S: LEN * .26, kind: 3, lift: [0, 0, 0, 0], A: 1 });
    }
    if (whale && rise > 0) {
      const K = [WHALE.k[0] * .62, WHALE.k[1] * .8, WHALE.k[2], WHALE.k[3]], shown = glow.map((v, i) => Math.min(1.5, v + .30 * music[i] * (.4 + .6 * night)));
      const nod = calfUp < 0 ? .1 * Math.sin(time * .73 + 2.4) : Math.cos(Math.PI * calfUp) * .8;
      animal(whale, { K: [K[0] * 1.15, K[1] * 1.1, K[2] * 1.55, K[3]], ph: time + 2, M: turn(Math.PI / 2 - lean * .4 + .10 * Math.sin(time * .3), nod, -lean * .5 + .12 * Math.sin(time * .5) + (calfUp < 0 ? 0 : 6.283 * ease(calfUp))), C: baby.C, S: baby.S, kind: 0, lift: shown.map((v) => v * .6), A: 1 });
      animal(whale, { K, ph: time, M: body.M, C: body.C, S: body.S, kind: 0, lift: shown, A: 1 });
    }
    gl.disable(gl.DEPTH_TEST);
    const here = ease(rise * 1.6 - .5), flame = .8 + .12 * Math.sin(time * 5) * Math.sin(time * 3.1) + menu * .5, dim = mix(1, .8, night), r = -lean * .45;
    over(); draw(paint.stamp, { box: [at[0], at[1], size * .853, size], asp, roll: r, I: you, a: here, tint: [dim, dim, dim] }, true);
    shine(lampX, lampY, .10 + .10 * night + .08 * menu, [flame * here, .62 * flame * here, .26 * flame * here]);
    lantern = { x: lampX / asp, y: lampY, r: Math.max(.05, size) };
    // The line a finger draws, with the light just above it.
    for (const p of trail) { const a = 1 - (time - p.t) / .9; shine(p.x * asp, p.y, .02 + .035 * a, [a * a * .5, a * a * .38, a * a * .2]); }
    if (finger) shine(finger[0] * asp, finger[1], .11, [.9, .68, .36]);
    if (count) {
      add(); gl.bindVertexArray(wordsVa);
      if (sent !== count) { gl.bindBuffer(gl.ARRAY_BUFFER, wordBuffer); gl.bufferSubData(gl.ARRAY_BUFFER, sent * 16, words, sent * 4, (count - sent) * 4); sent = count; }
      const c = P.lit.map((v) => v * .55 + .4);
      use(gl, paint.smoke, { asp, T: time, px: h / 900, to: [lx * .4, HOR + .02], c }); gl.bindVertexArray(wordsVa); gl.drawArrays(gl.POINTS, 0, count);
    }
    page(w, h);
    gl.bindVertexArray(null);
  }

  function frame(now: number) {
    if (!running) return;
    raf = requestAnimationFrame(frame);
    const busy = time - awake < 3 || calm > 0 || up >= 0 || Math.abs(sunGo - sunH) > .01 || menuGo > 0 || count > 0 || !!controls.look?.moving;
    if (!pace.due(now, busy, maxFps)) return;
    const dt = last ? clamp((now - last) / 1000, .001, .05) : .016; last = now;
    move(dt); picture();
    for (const run of everyFrame) run(now);
  }

  const ride: RideView = {
    pick(nx, ny) {
      const x = nx * asp, y = ny;
      if (whale && rise > .4) {
        const c = place(baby.C), slack = .045;
        if (Math.hypot(x - c[0], y - c[1]) < .30 * baby.S * c[2] + slack) return { on: 'calf', band: 2 };
        const on = (q: number, up = 0) => place(apply(body.M, [q * body.S, up * body.S, 0]).map((v, k) => v + body.C[k]));
        const her = QUARTER.some((q, i) => {
          const p = on(q), wide = [.17, .25, .15, .17][i] * body.S * p[2];
          return Math.hypot((x - p[0]) / (wide + slack), (y - p[1]) / (wide * .62 + slack)) < 1;
        });
        // Seen from behind her head is only a narrow strip. A finger gets four equal parts, from the top of her down to the tail.
        const top = on(.3, WHALE.back)[1], end = on(-.44)[1];
        if (her) return { on: 'whale', band: clamp(Math.floor((top - y) / (top - end) * 4), 0, 3) };
      }
      return y < HOR - .03 ? { on: 'cloud', band: 2 } : { on: 'sky', band: 3 };
    },
    touched(at, nx, ny, strength = 1) {
      wake();
      const x = nx * asp;
      if (at.on === 'whale') { glow[at.band] = Math.max(glow[at.band], 1.15 * strength); const p = apply(body.M, [QUARTER[at.band] * body.S, 0, 0]); ring = [body.C[0] + p[0], body.C[2] + p[2], 0, strength]; }
      else if (at.on === 'calf') { glow[at.band] = Math.max(glow[at.band], .7); ring = [baby.C[0], baby.C[2], 0, .8 * strength]; ride.breach(true); }
      else {
        const r = ray(x, ny), t = r[1] < -.01 ? clamp((-.4 - cam[1]) / r[1], 3, 16) : 0;
        if (!t) { ring = [0, 0, 0, .55 * strength]; return; }
        const to = [cam[0] + r[0] * t, cam[2] + r[2] * t];
        ring = [to[0], to[1], 0, .8 * strength];
        if (strength > .5) leap(to[0], to[1]);
      }
    },
    finger(nx, ny = 0) { wake(); finger = nx === null ? null : [nx, ny]; if (finger) trail.push({ x: finger[0], y: finger[1], t: time }); },
    height(v) { const to = (clamp(v) - .5) * 2; if (Math.abs(to - highGo) > .002) { if (rise > 0) wake(); highGo = to; } if (rise === 0) high = to; },
    bank(dir) { wake(); leanGo = dir; },
    breach(calf) { wake(); if (calf) { if (calfUp < 0) calfUp = 0; } else if (up < 0) up = 0; },
    gather() { wake(); nearUntil = time + 9; restGo = 0; ring = [body.C[0], 0, 0, 1]; [-2.1, 2.3, -3].forEach((x, i) => leap(x, -3 - i * 1.3, 1 + i * .22)); },
    scatter() { wake(); calfAway = 1; nearUntil = 0; [[-1.6, -2.5], [1.9, -3], [-2.8, -4.5], [3, -5]].forEach(([x, z], i) => leap(x, z, .72 + i * .06)); },
    settle() { wake(); restGo = 1; },
    sun(h, now, dusk = false) { if (Math.abs(h - sunGo) > .004) wake(); sunGo = clamp(h); if (now) sunH = sunGo; darkGo = dusk ? 1 : 0; if (now && dusk) dark = 1; },
    menu(open) { wake(); menuGo = open ? 1 : 0; },
    parts(levels) { for (let i = 0; i < 4; i++) music[i] += ((levels?.[i] ?? 0) - music[i]) * .22; },
    get night() { return dayGo === 0; },
    get light() { return light; },
    get sunAt() { return sunAt; },
    get lantern() { return lantern; },
  };

  const world: World & { ride: RideView } = {
    ride, lights, groups: [], animals: ['humpback', 'dolphin'], realm: 'ride',
    get stage() { return stage; }, get level() { return pace.tier; }, zoomed: 0, veiled: 0,
    setScene(s) { if (s.mode && s.mode !== stage) { stage = s.mode; dayGo = NIGHT.has(stage) ? 0 : 1; wake(); } },
    setLevel() {}, stir() {}, touch: () => null, drag() {}, inspect() {}, focus() {}, zoom() {}, mapHit: () => '', mapHover() {}, diveInto() {},
    groupAt: () => -1, lead() {}, hold() {}, hover() {}, cues() {}, note() {}, groupScreen: () => null, groupFlash: () => 0, groupMood: () => 'roam', routePaths: () => [], lives: () => ({}), setMix() {},
    call() { ride.breach(true); return 'Whale calf'; },
    look(yaw, down) { tiltGo = [clamp(yaw, -.6, .6), clamp(down, -.4, .4)]; },
    reach(to, now) { if (to !== undefined) { farGo = clamp(to, -1, 1); if (now) far = farGo; wake(); } return farGo; },
    setMaxFps(fps) { maxFps = clamp(Math.round(fps), 10, 60); },
    start() { if (running || lost) return; running = true; last = 0; pace.restart(); raf = requestAnimationFrame(frame); },
    stop() { running = false; cancelAnimationFrame(raf); },
    stats: () => ({ level: pace.tier, crisp: 0, frameMs: pace.frameMs, width: canvas.width, height: canvas.height, fps: pace.fps, animals: whale ? 2 + leaps.length : 0, maxAnimals: 7, groups: 0, medianMs: pace.frameMs, medianCpuMs: 0 }),
    destroy() { running = false; cancelAnimationFrame(raf); lost = true; gl.getExtension('WEBGL_lose_context')?.loseContext(); },
  };
  if (lost) throw new Error('lost');
  move(.016); picture();
  host.onReefFrame?.();
  await nextFrame();
  say('Ready', 1);
  return world;
}
