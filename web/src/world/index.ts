// Tide: Lull's own 3D water world, written for this app in WebGL2 so it runs on any iPhone from iOS 15 and in every
// modern browser. You float in open water among drifting islands; each soundscape lives in a realm with its own
// light, plants and animals, depth sets the mood, the water answers your touch, and tilting the phone looks around.
import data from '../../../shared/garden.json';
import { type GL, type Program, FULLSCREEN_VS, program } from './gl';
import { applyCommon, type Frame, hex } from './frame';
import { COMMON } from './shaders/common';
import { type V3, add, clamp, cross, damp, invert, lookAt, mix, mix3, mul, norm, perspective, scale, smooth, sub } from './math';
import { Creatures, type Disturbance, type Group, routeAt } from './parts/creatures';
import type { Parts } from '../core/voices';
import type { Part, LayerTrims } from '../core/types';
import { WORLDS } from '../core/garden';
import { Scenery, type RealmLook } from './parts/scenery';
import { Fx, type FxLook } from './parts/fx';
import { Post } from './post';
import { MAP_LAYOUT, OceanMap } from './map';

export interface WorldSceneInput {
  place?: number; depth?: number; night?: number; glow?: number; tint?: number[]; tintAmt?: number;
  rain?: number; tempo?: number; species?: string[]; seed?: number;
  /** The realm (theme world): lagoon, coral, kelp, drift, ember, abyss, or one of the journey's eras. */
  realm?: string;
}

export interface WorldHost {
  scene?: WorldSceneInput;
  /** Quality level 0 (best) .. 3; null picks from the device. */
  level?: number | null;
  progress?: (message: string, fraction: number) => void;
  onReefFrame?: () => void;
  onLost?: (message: string) => void;
  /** Called when the world moves into a new realm, with its name, once the dive arrives. */
  onArrive?: (realm: string, name: string) => void;
}

/** The feel of each world on the ocean map, from the surface down. */
const MAP_FEEL: Record<string, string> = { coral: 'Awake', lagoon: 'Awake', kelp: 'Steady', drift: 'Calm', ember: 'Calm', abyss: 'Asleep', whales: 'Calm', cambrian: 'Steady', ediacara: 'Calm' };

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
  /** Orbit the reef in radians. Tilt remains an independent offset. */
  drag(dx: number, dy: number): void;
  start(): void;
  stop(): void;
  /** The most frames a second while the water is still: 60 (the default), 30 to save battery, 20 when asleep.
   * A touch, a dive or the map always runs at full speed for a few seconds. */
  setMaxFps(fps: number): void;
  readonly level: number;
  call(): string;
  readonly animals: string[];
  readonly realm: string;
  /** Turns the camera toward the main animal (for pictures and the "find the animal" word). */
  inspect(kind: string, yaw?: number): void;
  /** How far out you've pinched, -1 (close) through 0 (reef) to 1 (the whole ocean map). Eases there unless `now`. */
  zoom(z: number, now?: boolean): void;
  readonly zoomed: number;
  /** How dark the dive veil is right now, 0 (clear) .. ~0.9 (mid-dive). */
  readonly veiled: number;
  /** The world on the map under a screen point (-1..1, y up), or ''. */
  mapHit(nx: number, ny: number): string;
  /** Glow a world on the map while a finger is over it. */
  mapHover(id: string): void;
  /** Zoom into a world on the map: the map grows into it while the water dives there. */
  diveInto(id: string): void;
  /** The groups of animals in the water and the part of the music each one plays. */
  readonly groups: Group[];
  /** The group under a screen point (-1..1, y up), or -1. */
  groupAt(nx: number, ny: number): number;
  /** Group i swims toward the water under a screen point, and glows while you hold it (-1 lets go). */
  lead(i: number, nx: number, ny: number): void;
  hold(i: number): void;
  /** The group under the mouse lights up; -1 for none. */
  hover(i: number): void;
  /** A note of this part sounded: its animals light up. */
  cues(joining?: Part, waiting?: Part[]): void;
  note(voice: Part): void;
  /** Where group i is on screen (-1..1, y up), or null. */
  groupScreen(i: number): { x: number; y: number; r: number } | null;
  /** How lit group i is from its last note, 0..1. */
  groupFlash(i: number): number;
  /** Group i's mood: roam, curious or rest. */
  groupMood(i: number): string;
  /** Each group's route loop on screen (-1..1, y up), points behind the camera left out. */
  routePaths(): [number, number][][];
  /** How each part's animals feel and where they swim, for the music. */
  lives(): import('../core/voices').Lives;
  /** The soundscape's layer levels and your trims: which part each group plays and how loud (dim when silent). */
  setMix(layers: LayerTrims, trims: LayerTrims, parts?: Parts): void;
  destroy(): void;
}

/** A realm as written in shared/garden.json. The journey's eras add ancient plants and, at the top, the sky. */
interface Realm {
  name: string; deep: string; mid: string; top: string; accent: string;
  rays: number; stars: number; vent: number; fog: number;
  islands: number; islandStyle: string; kelp: number; coral: number; anemone: number;
  snow: number; plankton: number; bubbles: number; sparks: number; siphon: number; jellies: number;
  school: string; schoolSize: number;
  fronds?: number; crinoids?: number;
  /** 1 where the sky shows through the surface (the last era, "Us"). */
  sky?: number;
  /** How far the camera tips its gaze upward here, radians. */
  lookUp?: number;
}
const REALMS = data.realms as unknown as Record<string, Realm>;
export const REALM_IDS = Object.keys(REALMS);
export const realmName = (id: string): string => REALMS[id]?.name ?? id;

export { canRunWorld } from './support';

const QUALITY = [
  { scale: 1.0, particles: 4200, fish: 128, bloom: 5, detail: 1 },
  { scale: 0.75, particles: 3000, fish: 104, bloom: 3, detail: 0.8 },
  { scale: 0.62, particles: 2000, fish: 84, bloom: 2, detail: 0.55 },
  { scale: 0.5, particles: 1200, fish: 64, bloom: 0, detail: 0.35 },
];

// Art direction in linear light. The middle colour fills most of a phone, so
// reserve the brightest tones for the surface. Azimuth varies the direction
// of the shafts and the lit side of animals and reefs together.
const WATER: Record<string, [deep: string, middle: string, top: string, sunX: number]> = {
  lagoon:   ['#031f3d', '#007f95', '#86fbe0', -0.22],
  coral:    ['#071c42', '#116ca4', '#ffdfba',  0.32],
  kelp:     ['#062827', '#376e44', '#e1ce80', -0.44],
  drift:    ['#071732', '#345d92', '#b2faff',  0.12],
  ember:    ['#160c1e', '#471726', '#cb6336', -0.42],
  abyss:    ['#04061b', '#211354', '#5341a8',  0.23],
  dawn:     ['#120d13', '#063338', '#29827d', -0.06],
  ediacara: ['#112030', '#365558', '#b5cd9b', -0.41],
  cambrian: ['#082133', '#115b63', '#98e3c2',  0.38],
  devonian: ['#0e2533', '#42695d', '#ffd993', -0.28],
  mesozoic: ['#0b1835', '#295082', '#a5caff',  0.18],
  whales:   ['#041831', '#115380', '#7acff7', -0.15],
  surface:  ['#111932', '#38547e', '#ffad87',  0.28],
};

const BACKDROP_FS = `#version 300 es
${COMMON}
uniform mat4 uInvViewProj;
uniform float uKelpCanopy;
uniform float uSky;   // 0..1: how much of the world above shows through the surface
uniform float uDawn;  // 0 deep night .. 1 sunrise

// The world above, seen through Snell's window: every direction in the sky squeezed into a circle overhead.
// d is the direction out of the water (y up). Night fades into dawn; on the far shore a city glows, a lighthouse
// turns, a satellite crosses and now and then a rocket climbs: the newest thing life has learned to do.
vec3 skyAbove(vec3 d) {
  float el = max(d.y, 0.0);
  float az = atan(d.z, d.x);
  vec3 night = mix(vec3(0.010, 0.016, 0.045), vec3(0.03, 0.05, 0.12), 1.0 - el);
  vec3 dawnTop = vec3(0.18, 0.32, 0.62), dawnLow = vec3(1.0, 0.55, 0.28);
  float sunAz = 0.6;
  float toSun = 0.5 + 0.5 * cos(az - sunAz);
  vec3 dawn = mix(dawnLow * (0.55 + 0.6 * toSun), dawnTop, smoothstep(0.0, 0.55, el));
  vec3 c = mix(night, dawn, uDawn);
  // the sun coming up, a soft disc on the horizon
  vec3 sunD = normalize(vec3(cos(sunAz), mix(-0.08, 0.06, uDawn), sin(sunAz)));
  float s = max(dot(d, sunD), 0.0);
  c += vec3(1.0, 0.7, 0.4) * (pow(s, 90.0) * 2.5 + pow(s, 8.0) * 0.35) * smoothstep(0.2, 0.9, uDawn);
  // stars and the moon, fading as the sky brightens
  float dark = 1.0 - smoothstep(0.15, 0.75, uDawn);
  vec3 sp = d * 150.0, cell = floor(sp), f = fract(sp) - 0.5;
  float h = hash1(cell);
  c += vec3(0.85, 0.9, 1.0) * step(0.985, h) * smoothstep(0.38, 0.0, length(f)) * (0.6 + 0.4 * sin(uTime * (1.0 + h * 3.0) + h * 50.0)) * dark * smoothstep(0.05, 0.3, el) * 1.6;
  vec3 moonD = normalize(vec3(-0.5, 0.62, -0.6));
  float m = dot(d, moonD);
  c += vec3(0.95, 0.93, 0.85) * (smoothstep(0.9993, 0.9996, m) * (0.85 + 0.15 * vnoise(d * 300.0)) * 1.6 + pow(max(m, 0.0), 40.0) * 0.12) * (0.35 + 0.65 * dark);
  // a satellite sliding across
  float st = fract(uTime / 70.0);
  vec3 satD = normalize(vec3(cos(st * 3.0 - 1.5), 0.5 + 0.35 * sin(st * 3.14), sin(st * 3.0 - 1.5)));
  c += vec3(1.0) * smoothstep(0.99996, 1.0, dot(d, satD)) * dark * 3.0;
  // a rocket climbing on a thin bright trail, about once a minute
  float rt = fract(uTime / 58.0);
  if (rt < 0.5) {
    float k = rt / 0.5;
    float ra = -2.2;
    vec2 base = vec2(ra, 0.0);
    vec2 here = vec2(az, el);
    vec2 head = base + vec2(k * 0.22 + k * k * 0.18, k * 0.75);
    vec2 pa = here - base, ba = head - base;
    float hh = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
    float line = length(pa - ba * hh);
    float trail = smoothstep(0.012, 0.0, line) * hh * (1.0 - k * 0.6);
    float flame = smoothstep(0.02, 0.0, length(here - head));
    c += vec3(1.0, 0.78, 0.5) * (trail * 0.9 + flame * 4.0) * (1.0 - smoothstep(0.85, 1.0, k));
  }
  // the far shore: hills, and a city along the water
  float land = 0.035 + 0.05 * fbm(vec3(az * 2.2, 0.0, 1.0)) + 0.03 * smoothstep(0.4, 0.9, sin(az * 1.3 + 0.7));
  float under = 1.0 - smoothstep(land - 0.004, land, el);
  vec3 hill = mix(vec3(0.004, 0.006, 0.014), vec3(0.09, 0.07, 0.09), uDawn);
  c = mix(c, hill, under);
  float cityBand = smoothstep(0.2, 0.75, cos(az + 2.5));
  vec2 g = vec2(az * 260.0, el * 420.0);
  float lit = step(0.8, hash1(vec3(floor(g), 3.0))) * under * step(el, land * 0.9) * cityBand;
  lit *= 0.7 + 0.3 * sin(uTime * 0.5 + hash1(vec3(floor(g), 9.0)) * 30.0);
  c += vec3(1.0, 0.72, 0.38) * lit * (1.2 - uDawn * 0.8);
  c += vec3(1.0, 0.6, 0.3) * cityBand * exp(-el * 30.0) * 0.12 * (1.0 - uDawn * 0.5);
  // the lighthouse on its point, its beam sweeping round
  float lhAz = 1.9;
  float lh = smoothstep(0.012, 0.0, abs(az - lhAz)) * step(el, land + 0.02) * (1.0 - under * 0.6);
  float beamA = uTime * 0.6;
  float facing = pow(max(cos(beamA - lhAz + 3.14159), 0.0), 18.0);
  c += vec3(1.0, 0.92, 0.7) * (lh * (0.8 + 2.0 * facing) + exp(-abs(az - lhAz) * 40.0) * exp(-el * 25.0) * facing * 0.8) * (1.0 - uDawn * 0.6);
  float sweep = pow(max(cos(az - (lhAz + sin(beamA) * 1.2)), 0.0), 120.0) * exp(-abs(el - land - 0.01) * 60.0);
  c += vec3(0.9, 0.85, 0.65) * sweep * 0.5 * (1.0 - uDawn);
  return c;
}

vec3 withSky(vec3 c, vec3 d) {
  float up = d.y;
  // the surface ripples, which bends the window's edge and shakes the picture through it
  float a = atan(d.z, d.x);
  vec2 rp = d.xz * 6.0;
  vec2 rip = vec2(vnoise(vec3(rp, uTime * 0.5)), vnoise(vec3(rp + 7.0, uTime * 0.5))) - 0.5;
  float rim = 0.012 * sin(a * 9.0 + uTime * 0.7) + 0.008 * sin(a * 23.0 - uTime * 1.3) + rip.x * 0.016;
  float u2 = up + rim;
  // Snell's window: the whole sky squeezed into a cone overhead, its rim at the critical angle
  float win = smoothstep(0.68, 0.715, u2);
  if (win <= 0.0) return c;
  // refraction, shaped so the horizon (shore, city, lighthouse) gets a band of its own just inside the rim
  vec2 hz = normalize(d.xz + rip * 0.08);
  float t = clamp((u2 - 0.70) / 0.30, 0.0, 1.0);
  float el = pow(t, 1.5) * 1.5707;
  vec3 air = vec3(hz.x * cos(el), sin(el), hz.y * cos(el));
  vec3 sky = skyAbove(air);
  // through a little water and a moving surface: a touch dimmer at the rim, bright ripples of light
  float edge = smoothstep(0.69, 0.95, up);
  sky *= 0.55 + 0.45 * edge;
  sky += vec3(0.7, 0.85, 1.0) * pow(max(rip.y + 0.3, 0.0), 3.0) * 0.18 * (0.3 + uDawn);
  float near = 1.0 - smoothstep(8.0, 30.0, uSurf);
  vec3 outc = mix(c, sky * 1.15, win * near * uSky) + vec3(0.25, 0.45, 0.6) * (1.0 - edge) * win * near * uSky * 0.12;
  // a small boat rocking on the surface overhead, dark against the bright window, its wake trailing behind
  vec2 hit = d.xz / max(d.y, 0.05) * uSurf;
  float ba = 0.45 + sin(uTime * 0.21) * 0.05;
  vec2 q = mat2(cos(ba), -sin(ba), sin(ba), cos(ba)) * (hit - vec2(0.24, -3.72) - vec2(sin(uTime * 0.13), cos(uTime * 0.11)) * 0.3);
  float hull = length(vec2(q.x / 0.93, q.y / (0.32 - 0.18 * smoothstep(0.35, 0.93, q.x))));
  // A squared stern and paired oars seen through the moving water.
  float boat = (1.0 - smoothstep(0.94, 1.0, hull)) * smoothstep(-0.73, -0.68, q.x);
  float span = abs(q.y);
  float stroke = q.x + 0.13 + span * (0.32 + 0.12 * sin(uTime * 0.9));
  float width = 0.016 + 0.046 * smoothstep(0.58, 0.69, span);
  float oars = (1.0 - smoothstep(width, width + 0.012, abs(stroke))) * (1.0 - smoothstep(0.84, 0.88, span));
  boat = max(boat, oars) * step(0.0, d.y);
  float trail = abs(abs(q.y) + 0.21 * q.x + 0.045 * sin(q.x * 15.0 + uTime * 1.8));
  float wake = (1.0 - smoothstep(0.0, 0.11, trail)) * smoothstep(0.7, 1.0, -q.x) * (1.0 - smoothstep(1.0, 3.2, -q.x));
  outc += vec3(0.6, 0.75, 0.85) * wake * 0.52 * near * uSky * win;
  return mix(outc, vec3(0.012, 0.02, 0.03), boat * near * uSky * 0.99);
}
// A rippled ceiling in perspective. Compress the waves into the horizon
// and let them dissolve underwater instead of drawing a hard waterline.
// Three broad openings in a drifting surface mat. Project rays along the
// sun vector, then feather them with narrow gaps between the canopy blades.
float kelpOpenings(float x) {
  return exp(-pow((x + 0.24) * 23.0, 2.0))
       + 0.78 * exp(-pow((x + 0.08) * 34.0, 2.0))
       + 0.65 * exp(-pow((x - 0.12) * 28.0, 2.0));
}
vec3 openWater(vec3 d) {
  vec3 c = water(d);
  float t = uTime;
  float reach = exp(-uSurf * 0.033);
  float facing = max(0.0, dot(uSunDir, d));
  float pool = pow(facing, 9.0);
  vec3 light = mix(uTop, vec3(0.88, 1.0, 0.98), 0.38);
  if (d.y > 0.10 && uRays > 0.2) {
    vec2 q = d.xz / max(0.1, d.y) * vec2(5.1, 8.5) + uCam.xz * 0.042;
    float swell = vnoise(vec3(q * 0.59, t * 0.075));
    q += vec2(1.4, 2.6) * swell;
    float waves = vnoise(vec3(q, t * 0.12)) * 0.66
                + vnoise(vec3(q * 2.34 + t * 0.055, 8.0)) * 0.23 + vnoise(vec3(q * 5.6, t * 0.14)) * 0.11;
    float lace = 1.0 - smoothstep(0.0, 0.088, abs(waves - 0.56));
    float sun = smoothstep(0.46, 0.78, waves);
    // Low sun through the shallow swell, with narrow broken reflections.
    float sunset = max(0.0, uTop.r - uTop.b) * reach;
    float glint = pow(max(0.0, dot(d, normalize(vec3(0.17, 0.42, -1.0)))), 96.0);
    c += vec3(1.0,0.68,0.27) * sunset * glint * (1.7 + 5.0 * lace + sun);
    float surface = smoothstep(0.1, 0.52, d.y) * reach;
    c *= 1.0 - surface * (0.6 - 0.55 * swell);
    c += light * surface * (0.14 + pool) * (0.12 + uLight)
        * (0.65 * sun + 0.38 * lace + 0.72 * smoothstep(0.67, 0.83, waves));
  }
  // A bundle of light seen through moving gaps in the swell. Project
  // perpendicular to the sun so each beam fans out from the same opening.
  if (uRays > 0.0) {
    float x = (d.x - d.y * uSunDir.x / uSunDir.y) / (1.18 - d.y * 0.86);
    float beam = vnoise(vec3(x * 13.0, t * 0.058, 5.0));
    float strands = vnoise(vec3(x * 55.0, t * 0.085, 1.0));
    float haze = smoothstep(-0.51, 0.45, d.y) * (0.15 + 0.85 * pool);
    c += light * haze * uRays * (0.04 + uLight) * beam * beam * (0.17 + strands * 0.58);
  }
  if (uKelpCanopy > 0.0) {
    float sway = sin(t * 0.19 + d.z * 4.0) * 0.021;
    float x = (d.x + 0.55 * d.y) / (0.87 - 0.43 * d.y) + sway;
    float beams = kelpOpenings(x);
    float filaments = 0.65 + 0.35 * sin(x * 171.0 + t * 0.54);
    float fade = smoothstep(-0.84, 0.44, d.y);
    c += mix(vec3(0.09, 0.56, 0.45), vec3(1.0, 0.92, 0.52), fade)
       * beams * filaments * fade * (0.12 + uLight * 0.66) * uKelpCanopy;
    if (d.y > 0.17) {
      vec2 mat = d.xz / d.y;
      float ribs = 0.5 + 0.5 * sin(mat.x * 23.0 + mat.y * 3.0 + sin(mat.y * 11.0 - t * 0.3));
      float blades = vnoise(vec3(mat * vec2(5.8, 2.1), t * 0.053));
      float cover = smoothstep(0.37, 0.66, blades * 0.73 + ribs * 0.27) * (1.0 - clamp(beams, 0.0, 1.0));
      c = mix(c, vec3(0.018, 0.052, 0.031) + ribs * vec3(0.046, 0.058, 0.021),
              cover * smoothstep(0.17, 0.47, d.y) * 0.85 * uKelpCanopy);
      c += vec3(1.0,0.83,0.45) * beams * pow(ribs, 12.0) * smoothstep(0.3, 0.75, d.y) * 0.46 * uKelpCanopy;
    }
  }
  if (uStars > 0.0) {
    // In deep water a slow veil of bioluminescence takes the place of sunlight.
    vec3 p = d * vec3(3.2, 5.0, 3.2) + vec3(0.0, 0.008 * t, 0.0);
    float veil = vnoise(p + 1.5 * vnoise(p * 0.56));
    float band = smoothstep(0.34, 0.87, veil) * smoothstep(-0.45, 0.46, d.y);
    c += mix(uTop, uAccent, 0.38) * band * uStars * (0.11 + 0.025 * uBreath);
    vec3 cell = d * 96.0;
    float h = hash1(floor(cell));
    float star = step(0.993, h) * (1.0 - smoothstep(0.0, 0.29, length(fract(cell) - 0.5)));
    c += uAccent * star * (0.28 + 0.09 * sin(t * 0.54 + h * 128.0)) * uStars;
  }
  return c;
}
in vec2 vUv; out vec4 o;
void main() {
  vec4 a = uInvViewProj * vec4(vUv * 2.0 - 1.0, -1.0, 1.0);
  vec4 b = uInvViewProj * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
  vec3 d = normalize(b.xyz / b.w - a.xyz / a.w);
  vec3 c = openWater(d);
  if (uSky > 0.001) c = withSky(c, d);
  o = vec4(c, 1.0);
}`;

interface Look {
  deep: V3; mid: V3; top: V3; accent: V3; light: number; rays: number; stars: number; vent: number; fog: number;
  sky: number; dawn: number; lookUp: number; sunX: number;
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
  const initialLevel = level;
  say('Filling the water…', 0.1);
  await frameNow();
  const post = new Post(gl, QUALITY[level].bloom);
  const backdrop: Program = program(gl, FULLSCREEN_VS, BACKDROP_FS, 'backdrop');
  const emptyVao = gl.createVertexArray()!;
  say('Growing the reefs…', 0.35);
  await frameNow();
  const scenery = new Scenery(gl);
  let creatures: Creatures;
  let fx: Fx;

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
  let dragYaw = 0, dragPitch = 0, elevation = 0;
  let cam: V3 = [0, scene.depth, 0];
  const dive = { t: -1, from: 0, to: 0, dir: 0, swapped: true, dur: 1.85, sideways: false };
  let flash = 0, veilNow = 0;
  let look: Look = lookFor(scene);
  let shownLook: Look = look;
  const disturb: Disturbance[] = [];
  let frameMs = 16, slowFor = 0, fastFor = 0;
  // the frame cap: idle water needs fewer frames; a finger, a dive or the map gets all of them
  let maxFps = 60, lastTouch = -99, nextDrawMs = 0, lastCap = 0;
  let inspectT = -99;
  // the last frame's view, so a touch lands where you see it
  let lastFwd: V3 = [0, 0, -1], lastFov = 80, stageDist = 30;

  function lookFor(s: Required<WorldSceneInput>): Look {
    const R = REALMS[s.realm] ?? REALMS.lagoon;
    const bandIdx = s.depth > -12 ? 0 : s.depth > -30 ? 1 : s.depth > -60 ? 2 : 3;
    const light = [1, 0.62, 0.3, 0.12][bandIdx] * (1 - s.night * 0.65);
    const tint: V3 = [s.tint[0] ?? 0.2, s.tint[1] ?? 0.6, s.tint[2] ?? 0.9].map((v) => Math.pow(v, 2.2)) as V3;
    const k = s.tintAmt * 0.3;
    const [deep, mid, top, sunX] = WATER[s.realm] ?? WATER.lagoon;
    const dark = 0.25 + 0.75 * light;
    return {
      deep: mix3(hex(deep), tint, k * 0.08), sunX,
      mid: scale(mix3(hex(mid), tint, k), 0.4 + 0.6 * dark),
      top: scale(mix3(hex(top), tint, k * 0.6), 0.35 + 0.65 * dark),
      accent: hex(R.accent),
      light,
      rays: R.rays * (1 - s.rain * 0.5),
      stars: R.stars + [0, 0, 0.25, 0.5][bandIdx] * s.night,
      vent: R.vent,
      fog: R.fog * 0.76 * (1 + bandIdx * 0.15) * (1 + s.rain * 0.4),
      sky: R.sky ?? 0, dawn: 1 - s.night, lookUp: R.lookUp ?? 0,
    };
  }

  function rebuild(reefOnly = false): void {
    const R = REALMS[shown.realm] ?? REALMS.lagoon;
    const q = QUALITY[level];
    const seed = (scene.seed | 0) + Math.round(-shown.depth) * 13 + REALM_IDS.indexOf(shown.realm) * 101;
    const style = R.islandStyle as RealmLook['islandStyle'];
    if (reefOnly || shown.key !== keyOf()) scenery.build({ islands: R.islands, islandStyle: style, kelp: R.kelp, coral: R.coral, anemone: R.anemone, accent: R.accent, realm: shown.realm, fronds: R.fronds, crinoids: R.crinoids }, shown.depth, seed, q.detail);
    if (reefOnly) {
      shown.key = keyOf();
      return;
    }
    const hasJelly = scene.species.includes('jelly');
    const fxLook: FxLook = { realm: shown.realm, snow: R.snow, plankton: R.plankton, bubbles: R.bubbles + scene.rain * 0.4, sparks: R.sparks, jellies: Math.max(R.jellies, hasJelly ? 1 : 0), siphon: R.siphon };
    const acc = hex(R.accent);
    fx.build(fxLook, mix3(acc, [0.7, 0.85, 1], 0.5), mix3(acc, [1, 0.55, 0.85], 0.5), seed, q.detail);
    creatures.populate(scene.species.filter((s) => s !== 'jelly'), R.school, Math.round(q.fish * R.schoolSize), [0, shown.depth, 0], seed, q.detail);
    shown.key = keyOf();
  }

  // Adapt pixel cost and particle count live. Only change geometry at the next
  // dive, so a slow frame can't restart the loops or move a held animal.
  function keyOf(): string { return `${scene.realm}|${scene.depth}|${scene.species.join(',')}|${scene.seed}`; }

  /** Starts the move to the scene's new place: a dive between depths, or a drift sideways within one. */
  let departure: V3 = veilColor(shownLook);
  function startDive(): void {
    if (dive.t >= 0 && !dive.swapped) return; // the dive under way will arrive at the newest place
    const sideways = scene.depth === shown.depth;
    departure = veilColor(shownLook);
    dive.t = 0; dive.swapped = false; dive.sideways = sideways;
    dive.dir = sideways ? 1 : scene.depth < shown.depth ? 1 : -1;
  }

  // the ocean map over the water
  const map = new OceanMap(canvas.parentElement);
  canvas.after(map.canvas);
  map.setIslands(Object.keys(MAP_LAYOUT).filter((id) => REALMS[id] && (WORLDS as string[]).includes(id)).map((id) => ({
    id, name: REALMS[id].name, feel: MAP_FEEL[id] ?? '', x: MAP_LAYOUT[id].x, y: MAP_LAYOUT[id].y,
    deep: REALMS[id].deep, mid: REALMS[id].mid, top: REALMS[id].top, accent: REALMS[id].accent,
  })));
  let zoomTo = 0, distance = 0;

  // ---------------------------------------------------------------- the frame
  function frame(nowMs: number, reefOnly = false): void {
    if (lost || (!running && !reefOnly)) return;
    if (!reefOnly) raf = requestAnimationFrame(frame);
    const busy = dive.t >= 0 || Math.abs(distance - zoomTo) > 0.002 || map.zoom > 0 || time - lastTouch < 3;
    const cap = busy ? 60 : maxFps;
    // Accumulate the deadline so non-divisible refresh rates (e.g. 90 Hz)
    // don't halve motion speed. A touch always gets an immediate frame.
    const interval = 1000 / cap;
    if (cap !== lastCap) {
      lastCap = cap;
      nextDrawMs = nowMs;
      frameMs = interval;
      slowFor = fastFor = 0;
    }
    if (nowMs + 1 < nextDrawMs) return;
    nextDrawMs = Math.max(nextDrawMs + interval, nowMs + 1);
    const realDt = last ? (nowMs - last) / 1000 : 1 / 60;
    const dt = Math.min(0.05, realDt);
    last = nowMs;
    time += dt;
    adapt(dt, interval);
    beatS = Math.max(beat, beatS * Math.exp(-dt * 5));
    distance = damp(distance, zoomTo, zoomTo === 1 || distance > 0.55 ? 4 : 10, dt);
    if (Math.abs(distance - zoomTo) < 0.002) distance = zoomTo;
    map.zoom = clamp((distance - 0.48) / 0.52);
    map.current = MAP_LAYOUT[scene.realm] ? scene.realm : map.current;
    if (map.zoom === 0 && zoomTo === 0) map.focus = map.current;
    map.draw(dt, beatS);
    flash = Math.max(0, flash - dt * 2.5);

    // dives and drifts between realms
    let veil = 0, offY = 0, offX = 0, rush = 0;
    veilNow = 0;
    if (dive.t >= 0) {
      // Real time, not the capped step: a slow or throttled browser must still arrive in
      // a few seconds instead of sitting for a minute behind the veil.
      dive.t += Math.min(0.5, realDt);
      const p = clamp(dive.t / dive.dur);
      veil = Math.sin(p * Math.PI) ** 2;
      veilNow = veil;
      if (!dive.swapped && p >= 0.5) {
        dive.swapped = true;
        shown = { realm: scene.realm, depth: scene.depth, key: '' };
        shownLook = look;
        dragYaw = yaw = dragPitch = elevation = 0;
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
    if (dive.t < 0 && shown.key !== keyOf()) startDive();
    // colours ease toward the current look, outside dives too (night, rain, mood colour)
    if (dive.t < 0 || dive.swapped) {
      const k = 1 - Math.exp(-dt * 1.2);
      shownLook = {
        deep: mix3(shownLook.deep, look.deep, k), mid: mix3(shownLook.mid, look.mid, k), top: mix3(shownLook.top, look.top, k),
        accent: mix3(shownLook.accent, look.accent, k), light: mix(shownLook.light, look.light, k), rays: mix(shownLook.rays, look.rays, k),
        stars: mix(shownLook.stars, look.stars, k), vent: mix(shownLook.vent, look.vent, k), fog: mix(shownLook.fog, look.fog, k),
        sunX: mix(shownLook.sunX, look.sunX, k), sky: mix(shownLook.sky, look.sky, k), dawn: mix(shownLook.dawn, look.dawn, k * 0.5), lookUp: mix(shownLook.lookUp, look.lookUp, k * 0.6),
      };
    }
    const L = shownLook;

    // Fit the full width of both currents plus turning room, even on tall phones.
    // A gentle arc preserves the left/right order of the animals as you watch.
    const W = canvas.clientWidth || canvas.width || 1, H = canvas.clientHeight || canvas.height || 1;
    const aspect = W / H;
    lastFov = 62 + 20 * smooth(1, 0.46, aspect);
    const fov = lastFov * Math.PI / 180;
    const R = Math.max(36, 17.7 / (Math.tan(fov / 2) * aspect)) * (1 + distance * 0.55);
    gyro.yaw = damp(gyro.yaw, gyro.ty, 6, dt); gyro.pitch = damp(gyro.pitch, gyro.tp, 6, dt);
    // Follow the accumulating target, so releasing a drag coasts to a stop.
    yaw = damp(yaw, dragYaw, 9, dt);
    elevation = damp(elevation, dragPitch, 9, dt);
    const orbit = yaw;
    const stage: V3 = [0, shown.depth, 0];
    // The first reef-only frame paints before the animals exist.
    const glance = reefOnly ? null : creatures.glance();
    let aim: V3 = glance ? add(stage, glance) : stage;
    if (!reefOnly && time - inspectT < 12) {
      // "find the animal": the view turns to the lead animal for a while, then settles back
      const h = creatures.heroPos(), w = Math.sin(clamp((time - inspectT) / 12) * Math.PI);
      if (h) aim = add(stage, scale(sub(h, stage), w));
    }
    const angle = elevation + Math.max(0, distance) ** 2 * 0.57;
    const radius = R * Math.cos(angle);
    const base: V3 = [Math.sin(orbit) * radius, shown.depth + 8 + R * Math.sin(angle), Math.cos(orbit) * radius];
    const toAim = norm(sub(aim, base));
    pitch = Math.asin(clamp(toAim[1], -0.9, 0.9)) + Math.sin(time * 0.05) * 0.008 + L.lookUp * (shown.realm === 'surface' ? 1.68 : 0.42);
    const ly = Math.atan2(toAim[0], -toAim[2]) + gyro.yaw, lp = clamp(pitch + gyro.pitch - elevation * 0.19, -1.35, 1.35);
    const fwd: V3 = norm([Math.sin(ly) * Math.cos(lp), Math.sin(lp), -Math.cos(ly) * Math.cos(lp)]);
    const right = norm(cross(fwd, [0, 1, 0]));
    const bob: V3 = [Math.sin(time * 0.071) * 0.8, Math.sin(time * 0.13) * 0.4 + breath * 0.25, Math.cos(time * 0.057) * 0.8];
    // the parallax: the camera also slides with the tilt, so near things move more than far ones
    const par = add(scale(right, gyro.yaw * 4), [0, -gyro.pitch * 2.5, 0]);
    cam = add(add(add(base, [offX * Math.cos(yaw), offY, -offX * Math.sin(yaw)]), bob), par);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const sc = QUALITY[level].scale;
    const cw = Math.max(1, Math.round(W * dpr * sc)), ch = Math.max(1, Math.round(H * dpr * sc));
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) { canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); }
    post.resize(cw, ch, QUALITY[level].bloom);
    lastFwd = fwd; stageDist = Math.hypot(cam[0] - stage[0], cam[1] - stage[1], cam[2] - stage[2]);
    const view = lookAt(cam, add(cam, fwd), [0, 1, 0]);
    const proj = perspective(fov, aspect, 0.1, 420);
    const viewProj = mul(proj, view);
    lastViewProj = viewProj;
    const f: Frame = {
      time, dt, cam, fwd, view, proj, viewProj, invViewProj: invert(viewProj),
      sunDir: norm([L.sunX, 0.73, -0.86]), deep: L.deep, mid: L.mid, top: L.top, accent: L.accent,
      light: L.light, rays: L.rays, stars: L.stars, vent: L.vent, fog: L.fog, surf: Math.max(3, -shown.depth - offY), beat: beatS, breath,
      width: cw, height: ch, pixelRatio: dpr * sc,
    };
    current = [Math.sin(time * 0.05) * 0.6, 0, Math.cos(time * 0.04) * 0.5];
    // update
    while (disturb.length && time - disturb[0].t > 3) disturb.shift();
    if (!reefOnly) {
      while (fx.stirs.length && time - fx.stirs[0].t > 4) fx.stirs.shift();
      fx.rush = rush;
      creatures.update(dt, f, disturb);
    }
    // draw
    post.begin();
    gl.disable(gl.DEPTH_TEST); gl.depthMask(false);
    backdrop.use(); applyCommon(gl, backdrop, f);
    gl.uniform1f(backdrop.u.uKelpCanopy, shown.realm === 'kelp' ? 1 : 0);
    if (backdrop.u.uSky) gl.uniform1f(backdrop.u.uSky, L.sky);
    if (backdrop.u.uDawn) gl.uniform1f(backdrop.u.uDawn, L.dawn);
    gl.bindVertexArray(emptyVao); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    const glow = scene.glow;
    scenery.render(f, glow, current);
    if (!reefOnly) creatures.render(f, glow);
    scenery.renderPlumes(f);
    if (!reefOnly) fx.render(f, current, glow, QUALITY[level].particles / QUALITY[0].particles);
    post.finish(time, {
      bloom: 0.28 + 0.18 * glow, exposure: 0.84 + 0.23 * L.light, veil: Math.max(veil, Math.min(0.85, map.zoom * 1.4)), veilColor: dive.t < 0 ? veilColor(L) :
        mix3(departure, veilColor(look), smooth(0.12, 0.88, dive.t / dive.dur)),
      wobble: 0.38 + L.vent * 0.55, aberr: 0.18, grain: 0.017, flash: flash * 0.045,
    }, canvas.width, canvas.height);
  }
  let current: V3 = [0.5, 0, 0.3];
  let lastViewProj: Float32Array | null = null;

  function veilColor(L: Look): V3 { return [0, 1, 2].map((i) => Math.pow(Math.min(1, L.mid[i] * 1.4 + L.deep[i] * 0.4), 1 / 2.2)) as V3; }

  /** Drops quality when frames run slow for two seconds, and raises it again after a long smooth stretch. */
  function adapt(dt: number, budget: number): void {
    if (host.level != null) return;
    frameMs = frameMs * 0.95 + dt * 1000 * 0.05;
    // judged against the frame budget, so a frame cap is never mistaken for a slow phone
    if (frameMs > budget * 1.25 && level < 3) { slowFor += dt; fastFor = 0; if (slowFor > 2) { level++; slowFor = 0; } }
    else if (frameMs < budget * 1.04 && level > initialLevel) { fastFor += dt; slowFor = 0; if (fastFor > 12) { level--; fastFor = 0; } }
    else { slowFor = 0; fastFor = Math.max(0, fastFor - dt); }
  }

  /** The point in the water under a screen position, `dist` metres out. */
  function pointAt(nx: number, ny: number, dist = 9): V3 {
    const f = lastFwd;
    const right = norm(cross(f, [0, 1, 0])), up = cross(right, f);
    const W = canvas.clientWidth || 1, H = canvas.clientHeight || 1, aspect = W / H;
    const t = Math.tan((lastFov * Math.PI) / 360);
    const d = norm(add(f, add(scale(right, nx * t * aspect), scale(up, ny * t))));
    return add(cam, scale(d, dist));
  }

  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; cancelAnimationFrame(raf); host.onLost?.('context-lost'); });

  const world: World = {
    setScene(s) {
      scene = { ...scene, ...s } as Required<WorldSceneInput>;
      look = lookFor(scene);
      if (keyOf() !== shown.key) startDive();
    },
    setLevel(b, bt) { breath = clamp(b); beat = clamp(bt); },
    stir(nx, ny, s) {
      lastTouch = time;
      const p = pointAt(nx, ny, stageDist * 0.8);
      fx.stirs.push({ p, t: time });
      disturb.push({ p, t: time, s: Math.max(0.3, s) });
      scenery.touch = [p[0], p[1], p[2], Math.min(1, s * 2)];
    },
    touch(nx, ny, phase) {
      lastTouch = time;
      const p = pointAt(nx, ny, stageDist * (phase === 'hold' ? 0.7 : 0.8));
      if (phase === 'tap') {
        fx.stirs.push({ p, t: time }); disturb.push({ p, t: time, s: 1.2 });
        fx.touch = { p, t: time };
        scenery.touch = [p[0], p[1], p[2], 1];
        flash = 1;
      } else if (phase === 'move') {
        if (fx.stirs.length === 0 || time - fx.stirs[fx.stirs.length - 1].t > 0.12) fx.stirs.push({ p, t: time });
        disturb.push({ p, t: time, s: 0.6 });
        scenery.touch = [p[0], p[1], p[2], 0.7];

      } else if (phase === 'hold') {
        fx.hold = [p[0], p[1], p[2], 1];
      } else {
        fx.hold = [0, 0, 0, 0];
        scenery.touch = [scenery.touch[0], scenery.touch[1], scenery.touch[2], 0];
      }
    },
    drag(dx, dy) {
      inspectT = -99;
      dragYaw += dx;
      dragPitch = clamp(dragPitch + dy, -0.65, 0.62);
      lastTouch = time;
    },
    look(y, p) { gyro.ty = clamp(y, -0.9, 0.9); gyro.tp = clamp(p, -0.6, 0.6); },
    setMaxFps(fps) { maxFps = clamp(Math.round(fps), 10, 60); },
    start() { if (running || lost) return; running = true; last = 0; lastCap = 0; raf = requestAnimationFrame(frame); },
    stop() { running = false; cancelAnimationFrame(raf); },
    get level() { return level; },
    call() {
      lastTouch = time;
      const id = creatures.call();
      return (data.animalNames as Record<string, string>)[id] ?? id;
    },
    get animals() { return creatures.animals; },
    get realm() { return shown.realm; },
    zoom(z, now) {
      lastTouch = time;
      zoomTo = clamp(z, -1, 1);
      if (now) distance = zoomTo;
    },
    get zoomed() { return distance; },
    get veiled() { return veilNow; },
    mapHit(nx, ny) { return map.zoom > 0.6 ? map.hit(nx, ny) : ''; },
    mapHover(id) { map.highlight(id); },
    diveInto(id) { dragYaw = dragPitch = 0; map.focus = id; map.highlight(''); zoomTo = 0; },
    get groups() { return creatures.groups; },
    groupAt(nx, ny) { return lastViewProj && map.zoom < 0.1 ? creatures.groupAt(lastViewProj, nx, ny, canvas.clientWidth, canvas.clientHeight) : -1; },
    lead(i, nx, ny) {
      lastTouch = time;
      const g = creatures.groupPos(i);
      if (!g) return;
      const dist = clamp(Math.hypot(g[0] - cam[0], g[1] - cam[1], g[2] - cam[2]), 7, 90);
      creatures.lead(i, pointAt(nx, ny, dist));
    },
    hold(i) { lastTouch = time; creatures.selected = i; },
    hover(i) { creatures.hover = i; },
    cues(joining, waiting) { creatures.cues(joining, waiting); },
    note(v) { creatures.note(v); },
    groupScreen(i) { return lastViewProj && map.zoom < 0.1 ? creatures.screenOf(lastViewProj, i) : null; },
    groupFlash(i) { return creatures.flashOf(i); },
    groupMood(i) { return creatures.moodOf(i); },
    routePaths() {
      const m = lastViewProj;
      if (!m || map.zoom > 0.1) return [];
      return creatures.routes().map((r) => {
        const out: [number, number][] = [];
        for (let k = 0; k <= 64; k++) {
          const p = routeAt(r, (k / 64) * r.lap);
          const w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15];
          if (w < 0.5) { out.push([NaN, NaN]); continue; }
          out.push([(m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12]) / w, (m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13]) / w]);
        }
        return out;
      });
    },
    lives() { return creatures.lives(map.zoom < 0.1 ? lastViewProj : null); },
    setMix(layers, trims, parts) { creatures.setMix(layers, trims, parts ?? {}); },
    inspect(kind, y) { dragYaw = y ?? 0; dragPitch = 0; zoomTo = 0; if (kind !== 'none') inspectT = time; },
    destroy() {
      world.stop();
      scenery.destroy(); creatures.clear(); fx.destroy(); post.destroy(); map.destroy();
      gl.deleteVertexArray(emptyVao);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
  rebuild(true);
  frame(performance.now(), true);
  host.onReefFrame?.();
  // Give the compositor a paint before the animal programs can block the GPU.
  await frameNow();
  await frameNow();
  say('Waking the animals…', 0.6);
  creatures = new Creatures(gl);
  fx = new Fx(gl, 9000);
  rebuild();
  say('Ready', 1);
  return world;
}

export default createWorld;
