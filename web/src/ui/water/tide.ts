import { resting } from '../../night/rest';
import { controls, everyFrame } from '../../world/pace';
import { TIDE_DROPS, TIDE_N, type TideLook } from '../../world/tide';
import type { V3 } from '../../world/math';

/** A value on a spring: it overshoots a little when `loose`, and lands without a bounce when not. */
class Spring {
  v = 0;
  constructor(public x: number, private stiff: number, private loose = 1) {}
  to(goal: number, dt: number): number {
    // Small steps keep it steady when a frame comes late.
    for (let left = dt; left > 0; left -= 1 / 120) {
      const h = Math.min(left, 1 / 120);
      this.v += ((goal - this.x) * this.stiff - this.v * 2 * Math.sqrt(this.stiff) * this.loose) * h;
      this.x += this.v * h;
    }
    return this.x;
  }
  far(goal: number, near: number): boolean { return Math.abs(goal - this.x) > near || Math.abs(this.v) > near * 6; }
}

const rgb = (hex: string): V3 => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as V3;
const blend = (a: V3, b: V3, k: number): V3 => a.map((x, i) => x + (b[i] - x) * k) as V3;
const INK: V3 = [.012, .05, .078];

/** The surface is a string of points: each is pulled level by its neighbours, so a push runs off as a wave. */
const offset = new Float32Array(TIDE_N), speed = new Float32Array(TIDE_N);
const still = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };

const tide = new Spring(0, 58, .86), solid = new Spring(0, 40), light = new Spring(0, 26), glass = new Spring(0, 40), reach = new Spring(170, 40);
const bead = new Spring(.5, 260, .8), held = new Spring(0, 220, .7), beadSize = new Spring(0, 120, .8), swell = new Spring(.3, 12);
const press = Array.from({ length: TIDE_DROPS }, () => new Spring(0, 420, .34));
const size = Array.from({ length: TIDE_DROPS }, () => new Spring(0, 150, .62));

const look: TideLook = {
  heights: new Float32Array(TIDE_N), solid: 0, reach: 170, light: 0, glass: 0, bead: [0, 0, 0],
  shallow: rgb('#0b2f42'), deep: rgb('#041521'), glow: rgb('#ffe6b0'), drops: new Float32Array(TIDE_DROPS * 4), moving: true,
};
let goalShallow = look.shallow, goalDeep = look.deep, goalGlow = look.glow;

/** What the screen asks of the water. Everything else follows from it. */
export const want = {
  /** The line at rest, and the two ends of the slider on it, in CSS pixels. */
  line: 0, left: 24, right: 366,
  value: .5, holding: false, playing: false,
  /** Nobody has touched the screen for a while: the water sinks out of the picture. */
  ebb: false,
  /** The simple look: the line lies almost flat, and at rest all of it sinks away, the drops too. */
  easy: false,
  /** Something is happening in the sea itself: the controls are under water, whatever else is going on. */
  away: false,
  /** On the ride there are no controls to carry: the water only comes up under an open page. */
  ride: false,
  /** An open menu lifts the water to this height; null when none is open. */
  menu: null as number | null,
  /** A menu being pulled down, in pixels. */
  pull: 0,
  /** The moon of the timer throws its light on the water here; null when there is none. */
  lamp: null as number | null,
  /** The ocean map: the water and its drops stay, the light on the line goes out. */
  map: false,
  drops: Array.from({ length: TIDE_DROPS }, () => ({ x: 0, y: 0, r: 0, down: false })),
};

let W = 390, H = 844, last = 0, awake = false;
const at = (x: number) => Math.max(0, Math.min(TIDE_N - 1, x / W * (TIDE_N - 1)));

/** The height of the surface at x, in CSS pixels from the top. */
export function surface(x: number): number {
  const f = at(x), i = Math.floor(f), k = f - i, h = look.heights;
  return h[i] * (1 - k) + h[Math.min(TIDE_N - 1, i + 1)] * k;
}

/** The height of the water without its waves. */
export const level = () => tide.x;

/** A push on the water at x: down when positive. It runs off to both sides. */
export function push(x: number, force: number, width = 26): void {
  if (still.matches) return;
  if (want.easy) force *= .3;
  for (let i = 0; i < TIDE_N; i++) speed[i] += force * Math.exp(-(((i / (TIDE_N - 1) * W - x) / width) ** 2));
}

/** One wave across the whole screen, the way the song went. */
export function sweep(dir: 1 | -1): void {
  if (still.matches) return;
  for (let i = 0; i < TIDE_N; i++) {
    const x = i / (TIDE_N - 1) * W, from = dir > 0 ? W * .92 : W * .08;
    speed[i] -= (want.easy ? 120 : 330) * Math.exp(-(((x - from) / 34) ** 2));
  }
}

export function palette(deep: string, mid: string, accent: string): void {
  // The water of the controls is always dark enough to read on, whatever the song's own colours are.
  goalShallow = blend(blend(INK, rgb(mid), .5), rgb(deep), .22).map((v) => v * .84) as V3;
  goalDeep = blend(INK, rgb(deep), .24).map((v) => v * .62) as V3;
  goalGlow = blend(rgb(accent), [1, .93, .76], .42);
}

function settle(dt: number): void {
  const dx = W / (TIDE_N - 1), c = Math.min(300, dx / dt * .82), pull = c * c / (dx * dx);
  for (let i = 0; i < TIDE_N; i++) {
    const l = offset[Math.max(0, i - 1)], r = offset[Math.min(TIDE_N - 1, i + 1)];
    const vl = speed[Math.max(0, i - 1)], vr = speed[Math.min(TIDE_N - 1, i + 1)];
    speed[i] += ((l + r - 2 * offset[i]) * pull - offset[i] * 22 - speed[i] * 1.5) * dt + (vl + vr - 2 * speed[i]) * .035;
  }
  for (let i = 0; i < TIDE_N; i++) offset[i] = Math.max(-46, Math.min(46, offset[i] + speed[i] * dt));
}

function frame(ms: number): void {
  const dt = Math.min(.05, Math.max(.001, (ms - last) / 1000)), t = still.matches ? 0 : ms / 1000;
  last = ms;
  if (innerWidth !== W || innerHeight !== H) { W = innerWidth; H = innerHeight; }
  const menu = want.menu !== null, sunk = want.away || want.ride, ebb = want.ebb || sunk, gone = ebb && want.easy || sunk;
  const goal = menu ? want.menu! + want.pull : ebb ? H + (gone ? 60 : -20) : want.line;
  if (!awake) { tide.x = H + 40; awake = true; }
  if (still.matches) { tide.x = goal; tide.v = 0; }
  // Under a finger it follows at once; let go and it is water again.
  if (menu && want.pull) { tide.v = 0; tide.x += (goal - tide.x) * (1 - Math.exp(-dt * 30)); } else tide.to(goal, dt);
  // A finger holding the light presses the surface in, and drags a wake behind it.
  const span = want.right - want.left, was = bead.x;
  const lamp = menu && want.lamp !== null;
  bead.to(want.value, dt);
  const beadX = lamp ? want.lamp! : want.left + bead.x * span;
  held.to(want.holding || lamp ? 1 : 0, dt);
  if (want.holding) push(beadX, 190 * dt + Math.abs(bead.x - was) * span * 2.4, 20);
  for (let left = dt; left > 1e-4; left -= 1 / 120) settle(Math.min(left, 1 / 120));
  swell.to((want.playing ? 1 : .22) * (menu ? .5 : ebb ? .55 : 1) * (want.easy ? .3 : 1), dt);
  const v = bead.x, tall = (1.5 + 10 * v ** 1.25) * swell.x;
  let stir = 0;
  for (let i = 0; i < TIDE_N; i++) {
    const u = i / (TIDE_N - 1), x = u * W;
    // Calm on the left; to the right the swell grows, and more so the fuller the song is.
    const grow = 1.1 * swell.x + tall * Math.min(1, u) ** 1.35;
    const wave = .66 * Math.sin(x * .041 - t * 1.25) + .42 * Math.sin(x * .0235 + t * .72 + 1.3) + .2 * v * Math.sin(x * .083 - t * 2.1);
    // Rising water comes up in the middle first.
    const lead = Math.max(-60, Math.min(60, tide.v * .05)) * Math.sin(Math.PI * u);
    look.heights[i] = tide.x + offset[i] + wave * grow + lead;
    stir = Math.max(stir, Math.abs(speed[i]));
  }
  look.solid = solid.to(menu ? .95 : ebb ? .74 : .88, dt);
  look.reach = reach.to(menu ? Math.max(260, (H - want.menu!) * .82) : 150, dt);
  look.light = light.to(want.playing ? 1 : .3, dt);
  look.glass = glass.to(ebb && !menu ? .5 : 1, dt);
  beadSize.to(lamp ? 3.4 : want.map || menu || ebb ? 0 : 6.6, dt);
  look.bead = [beadX, Math.max(0, beadSize.x), Math.max(0, held.x)];
  let springs = tide.far(goal, .5) || bead.far(want.value, .002) || held.far(want.holding || lamp ? 1 : 0, .02);
  want.drops.forEach((d, i) => {
    const r = menu && i > 2 || !menu && gone || want.ride && !menu ? 0 : d.r; // a menu brings three drops of its own
    press[i].to(d.down ? 1 : 0, dt); size[i].to(r, dt);
    look.drops.set([d.x, d.y, Math.max(0, size[i].x), press[i].x], i * 4);
    springs ||= press[i].far(d.down ? 1 : 0, .02) || size[i].far(r, .3);
  });
  const k = 1 - Math.exp(-dt * 2.4);
  look.shallow = blend(look.shallow, goalShallow, k); look.deep = blend(look.deep, goalDeep, k); look.glow = blend(look.glow, goalGlow, k);
  look.moving = springs || stir > 14;
  for (const f of followers) f();
}

/** Things that float on the water, moved once per drawn picture. */
export const followers = new Set<() => void>();

/** Puts the controls' water in the picture; the returned function takes it out. */
export function pour(): () => void {
  controls.look = look;
  // Where the sea cannot be drawn there are no pictures to move along with, so the water keeps its own time.
  let raf = 0;
  // Hidden, or asleep in the dark, there is nothing to see and nothing is drawn.
  const unseen = () => document.hidden || resting.on;
  const alone = () => { raf = unseen() ? 0 : requestAnimationFrame(alone); if (raf) frame(performance.now()); };
  const drawn = (ms: number) => { cancelAnimationFrame(raf); raf = 0; frame(ms); };
  const watch = setInterval(() => { if (!raf && !unseen() && performance.now() - last > 600) alone(); }, 600);
  everyFrame.add(drawn);
  return () => { clearInterval(watch); cancelAnimationFrame(raf); everyFrame.delete(drawn); if (controls.look === look) controls.look = null; };
}
