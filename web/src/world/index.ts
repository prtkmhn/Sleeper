import { controls, everyFrame, FramePace } from './pace';
import './reef.css';
import { shoal, shoalUnder } from './parts/env-shoal';
import type { SceneryHit } from './parts/env-ray';
export type { SceneryHit } from './parts/env-ray';
// Tide: Lull's own 3D water world, written for this app in WebGL2 so it runs on any iPhone from iOS 15 and in every
// modern browser. You float in open water among drifting islands; each soundscape lives in a realm with its own
// light, plants and animals, depth sets the mood, the water answers your touch, and tilting the phone looks around.
import { resolveStage, stock, type Ensemble, type Mix } from './stage/cast';
import type { Stage } from '../core/stage';
import { WAVES } from './waves';
import { tile, RELIEF } from './tile';
import { linkBatch, noiseLattice, units } from './gl';
import { Shafts } from './shafts';
import { Shadows } from './sun';
import { gpuTimer } from './timer';
import { dawnSea, engineFor, lighting, particles, seaOf, stormSea } from './stage/look';
import { sunrise } from './shaders/sky-look';
import { Dolly, Spring } from './stage/camera';
import data from '../../../shared/garden.json';
import { type GL, type Program, FULLSCREEN_VS, program } from './gl';
import { applyCommon, type Frame, hex } from './frame';
import { BACKDROP_FS, setBackdrop } from './shaders/backdrop';
import { type V3, add, clamp, cross, damp, invert, lookAt, mix, mix3, mul, norm, perspective, project, scale, smooth, sub } from './math';
import type { Rows } from './parts/places';
import { Creatures, type Disturbance, type Group, routeAt } from './parts/creatures';
import type { Parts } from '../core/voices';
import { type SongSection, weatherAt } from '../dsp/score';
import type { Part, LayerTrims } from '../core/types';
import { STAGE_WORLDS, STAGES, WORLD_NAME, stagesIn } from '../core/stage';
import { Scenery, type RealmLook } from './parts/scenery';
import { Fx, type FxLook } from './parts/fx';
import { Splashes } from './parts/splash';
import { Lights } from './parts/lights';
import type { Stroke } from '../core/shapes';
import { Post } from './post';
import { MAP_LAYOUT, OceanMap } from './map';

export interface WorldSceneInput {
  place?: number; depth?: number; night?: number; glow?: number; tint?: number[]; tintAmt?: number;
  rain?: number; tempo?: number; species?: string[]; seed?: number;
  /** The realm (theme world): lagoon, coral, kelp, drift, ember, abyss, or one of the journey's eras. */
  realm?: string;
  /** Round 5: the stage (sound) id, the mode id; see core/stage.ts. Picks the cast, look and props. */
  mode?: string;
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

export type TouchPhase = 'tap' | 'move' | 'hold' | 'release';

export interface World {
  setScene(s: WorldSceneInput): void;
  /** breath 0..1 and a beat pulse 0..1 from the music, every frame. */
  setLevel(breath: number, beat: number): void;
  /** Stir the water at a screen point (-1..1) with strength s. */
  stir(nx: number, ny: number, s: number): void;
  /** A finger on the water at a screen point (-1..1). */
  touch(nx: number, ny: number, phase: TouchPhase): SceneryHit | null;
  /** Where the phone is pointing, from the gyro: yaw and pitch in radians, 0 when held as at the start. */
  look(yaw: number, pitch: number): void;
  /** Turn the view, in radians. Letting go lets it coast. Tilt remains an independent offset. */
  drag(dx: number, dy: number): void;
  /** A hand is on the view: it stops where you hold it. */
  grip?(on: boolean): void;
  /** Swim: forward, right and up, each -1..1, until set back to 0. */
  travel?(ahead: number, side: number, up: number): void;
  /** One stroke forward (or back), from the wheel. */
  stroke?(amount: number): void;
  /** Swim to whatever is under a screen point. */
  swimTo?(nx: number, ny: number): void;
  /** Swim back to the seat in front of the orchestra. */
  goHome?(): void;
  /** Whether you have swum away from that seat or turned from it. */
  readonly roaming?: boolean;
  start(): void;
  stop(): void;
  /** Living light: words, drawings and a breath, made of small lights in the water. u and v: -1..1 across the glass, up is plus. */
  readonly lights?: WorldLights;
  /** Only on the ride above the clouds (world/ride): what its hand and its few words ask of the picture. */
  readonly ride?: import('./ride').RideView;
  /** The most frames a second while the water is still: 60 (the default), 30 to save battery, 20 when asleep.
   * A touch, a dive or the map always runs at full speed for a few seconds. */
  setMaxFps(fps: number): void;
  readonly level: number;
  call(): string;
  readonly animals: string[];
  readonly realm: string;
  /** Turns the camera toward the main animal (for pictures and the "find the animal" word). */
  inspect(kind: string, yaw?: number): void;
  /** Round 5: the camera follows group i (the real "find an animal"); -1 lets go. */
  focus(i: number): void;
  guide?(x:number,y:number):void;
  /** Version 2 of the touch: the animals answer at once, and the close view stays until you leave it. */
  lively?(on:boolean):void;
  /** A quiet sea: softer, slower waves and less drifting about. The animals keep their own pace. */
  quiet?(on:boolean):void;
  /** A finger on group i. `tap`: it was a tap, so it turns to you. */
  greet?(i:number,tap:boolean):void;
  /** Up close: calls the animal right up to you, 0..1. */
  nearer?(k:number):void;
  playPose?(kind:'choir'|'duet'):void;
  readonly close?: number;
  /** Round 5: the stage (mode id) on screen now. */
  readonly stage: string;
  stats(): { level: number; crisp: number; frameMs: number; width: number; height: number; fps: number; animals: number; maxAnimals: number; groups: number; medianMs: number; gpuMs?: Partial<Record<string, number>>; medianCpuMs: number };
  /** How far out you've pinched, -1 (close) through 0 (reef) to 1 (the whole ocean map). Eases there unless `now`. */
  zoom(z: number, now?: boolean): void;
  readonly zoomed: number;
  /** How far back you sit, 0 (the seat) to 1 (the whole reef), and down to -1 (right in among them) in version 2. Eases there and stays until you change it. */
  reach?(to?: number, now?: boolean): number;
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
  outline?(i:number): {x:number;y:number;rx:number;ry:number;angle:number} | null;
  groupAt(nx: number, ny: number, reach?: number): number;
  /** Group i swims toward the water under a screen point, and glows while you hold it (-1 lets go). */
  lead(i: number, nx: number, ny: number): void;
  hold(i: number): void;
  /** Takes these groups in hand at a screen point: they swim round it, or stream after it as it moves. Returns those that came. */
  gather?(groups: number[], nx: number, ny: number): number[];
  /** Opens the hand. */
  release?(linger?: boolean): void;
  /** The rows of the nine places on the glass, high to low, and whether group i lives at one. */
  readonly rows?: Rows;
  placed?(i: number): boolean;
  /** Two groups swim together for a while. */
  pair?(a: number, b: number): void;
  /** Group i darts apart. */
  scatter?(i: number): void;
  /** Everyone sinks and slows for a while. */
  settle?(): void;
  /** Silence group i's glow and send it off, or bring it back. */
  mute?(i: number, on: boolean, way?: readonly [number, number]): void;
  /** Brightness of group i, 0..2, following its volume. */
  dim?(i: number, amount: number): void;
  /** Group i shows off once: a leap, a roll or a burst of speed. */
  perform?(i: number): void;
  /** The group under the mouse lights up; -1 for none. */
  hover(i: number): void;
  /** A note of this part sounded: its animals light up. */
  cues(joining?: Part, waiting?: Part[]): void;
  note(voice: Part): void;
  /** How full the song is, 0..1, and which part of its story it is in: the sea fills, brightens and moves with it. */
  song?(full: number, section?: SongSection, rise?: number, peaks?: number): void;
  /** Group i swims to the middle and is lit while it plays a solo; -1 lets it flow on. */
  hero?(i: number): void;
  /** You are pointing here (-1..1, y up): animals come over, look and follow for a while. */
  attend?(nx: number, ny: number): void;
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

export interface WorldLights {
  /** One light where the finger is, or `wait` seconds from now. Lights of one group leave together. */
  put(u: number, v: number, group: number, wait?: number): void;
  wipe(): void;
  /** Every group becomes a shoal and swims away. `told` as each one leaves, and with -1 when all are far. */
  letGo(told?: (group: number, u: number, v: number) => void): void;
  /** A drawing comes alive, out of the water where it was drawn, or already at home there. */
  wake(strokes: readonly Stroke[], born: boolean): boolean;
  /** Drawn animals leave for the open sea. */
  free(): void;
  readonly drawn: number;
  /** A finger at a screen point: a drawn animal there bursts into light and is whole again. */
  touch(nx: number, ny: number): boolean;
  /** The great jellyfish, 0 breathed out .. 1 breathed in; null lets it go. */
  breathe(b: number | null): void;
  /** How far the sea has sunk into sleep, 0..1, and the animals its stars may show. */
  sink(deep: number, outlines?: () => number[][]): void;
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
export const realmName = (id: string): string => WORLD_NAME[id as keyof typeof WORLD_NAME] ?? REALMS[id]?.name ?? id;

export { canRunWorld } from './support';

const REEF_SCALE = [.94,.68,.54,.45];
/** The songs that end in the dark. */
/** How far the camera sits from the reef, times the closest seat that fits it: at rest, and all the way out. */
const REST = 1.2, FAR = 1.8, NEAR = .78;
const bedtime = new Set(['sleep', 'lullaby', 'hibernation']);
const QUALITY = [
  { scale: 1.0, particles: 4200, fish: 128, bloom: 5, detail: 1 },
  { scale: 0.75, particles: 3000, fish: 104, bloom: 3, detail: 0.8 },
  { scale: 0.62, particles: 2000, fish: 84, bloom: 2, detail: 0.55 },
  { scale: 0.5, particles: 1200, fish: 64, bloom: 1, detail: 0.35 },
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
  ediacara: ['#1d404c', '#6a9f95', '#dcf0c0', -0.41],
  cambrian: ['#082133', '#115b63', '#98e3c2',  0.38],
  devonian: ['#0e2533', '#42695d', '#ffd993', -0.28],
  mesozoic: ['#0b1835', '#295082', '#a5caff',  0.18],
  whales:   ['#041831', '#115380', '#7acff7', -0.15],
  surface:  ['#111932', '#38547e', '#ffad87',  0.28],
};


interface Look {
  deep: V3; mid: V3; top: V3; accent: V3; light: number; rays: number; stars: number; vent: number; fog: number;
  sky: number; dawn: number; lookUp: number; sunX: number;
}

function phoneScreen(): boolean {
  return /iPhone|iPad|Android|Mobile/i.test(navigator.userAgent) || Math.min(screen.width, screen.height) < 700;
}

function guessLevel(gl: GL): number {
  const dbg = gl.getExtension('WEBGL_debug_renderer_info');
  const r = String(dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
  if (/swiftshader|llvmpipe|software/i.test(r)) return 3;
  return phoneScreen() ? 1 : 0;
}

const frameNow = () => new Promise<void>((r) => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(() => r()) : setTimeout(r, 0)));

export async function createWorld(canvas: HTMLCanvasElement, host: WorldHost): Promise<World> {
  const maybe = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
  if (!maybe) throw new Error('no-webgl2');
  const gl: GL = maybe;
  const say = (t: string, f: number) => host.progress?.(t, f);
  const dev = import.meta.env.DEV ? new URLSearchParams(location.search) : undefined;
  const timer = import.meta.env.DEV && !dev?.has('sceneryStage') ? gpuTimer(gl) : undefined;
  const frozen = dev?.has('freeze') ? clamp(Number(dev.get('freeze')) || 0, 0, 600) : null;
  const debug = import.meta.env.DEV ? ['','shadow','caustic','normal','ao','shafts','light','absorb'].indexOf(dev?.get('view') ?? '') : 0;
  let replay = true;
  const override = import.meta.env.DEV ? new URLSearchParams(location.search).get('detail') : null;
  let level = override === 'medium' ? 2 : override === 'low' ? 3 : override === 'high' ? 0 : host.level ?? guessLevel(gl);
  level = clamp(Math.round(level), 0, 3);
  const phone = phoneScreen();
  const pace = new FramePace(level, host.level != null || override === 'medium' || override === 'low' || override === 'high', phone && level === 1 ? 2 : 0);
  say('Filling the water…', 0.1);
  await frameNow();
  const noise = noiseLattice(gl);
  const reefLinks = linkBatch(gl);
  const bait = shoal(gl);
  let waveTile: ReturnType<typeof tile> | undefined;
  let waveSize = 0;
  let relief: ReturnType<typeof tile> | undefined;
  // Compile once, including on cold starts outside Focus. Allocate the
  // tile targets only when entering the reef, keeping links out of dives.
  const reliefProgram = program(gl,FULLSCREEN_VS,RELIEF,'rock detail');
  const waveProgram = program(gl,FULLSCREEN_VS,WAVES,'wave tile');
  const shafts = new Shafts(gl);
  const shadows = new Shadows(gl);
  const post = new Post(gl, QUALITY[level].bloom);
  let backdrop: Program;
  let reefSky: Program | undefined;
  const emptyVao = gl.createVertexArray()!;
  say('Growing the reefs…', 0.35);
  await frameNow();

  let mixState: Mix = { layers: {}, trims: {}, parts: {} };
  let syncMix = (m: Mix) => creatures.setMix(m.layers, m.trims, m.parts);
  let creatures: Ensemble;
  let fx: Fx;

  // ---------------------------------------------------------------- state
  let scene: Required<WorldSceneInput> = {
    place: 0, depth: -8, night: 0, glow: 0.3, tint: [0.2, 0.6, 0.9], tintAmt: 0.1, rain: 0, tempo: 1, species: ['dolphin'], seed: 1, realm: 'lagoon', mode: host.scene?.realm ? '' : 'focus',
    ...host.scene,
  } as Required<WorldSceneInput>;
  function normalizeScene() {
    const stage = resolveStage(scene.mode, scene.realm);
    if (stage) {
      scene.realm = stage.world;
      scene.depth = { abyss: -80, kelp: -22, lagoon: -6, coral: -2 }[stage.world];
    }
    return stage;
  }
  let activeStage = normalizeScene();
  // When Wake Up last started, in the dark.
  let nightfall = performance.now() * .001;
  const firstReef = !!engineFor(activeStage?.id, dev?.get('engine'));
  const scenery: Scenery & { setStage?(s: Stage | null): void; note?(p: Part): void } = new Scenery(gl,firstReef);
  let shown = { realm: scene.realm, depth: scene.depth, key: '' };
  let breath = 0.3, beat = 0, beatS = 0;
  let running = false, raf = 0, lost = false;
  let time = 0, last = 0;
  let yaw = 0, pitch = 0;                     // where the camera looks by itself
  let gyro = { yaw: 0, pitch: 0, ty: 0, tp: 0 };
  let dragYaw = 0, dragPitch = 0, elevation = 0;
  /** How far away the hand holds its animals, 0 when it is empty. */
  let handDepth = 0;
  let pulledX = 0, pulledY = 0, spin = 0, gripped = false;
  // Swimming: the eye leaves its seat, and `walk` carries it back smoothly.
  let roam = false, roamK = 0, eye: V3 = [0, 0, 0], swimming: V3 = [0, 0, 0], walk: V3 = [0, 0, 0];
  let thrust: V3 = [0, 0, 0], goal: V3 | null = null, startPitch = 0, startElevation = 0;
  const splash = new Splashes(gl), lights = new Lights(gl);
  // What the living light does to the sea around it: the hush while you write or breathe, the breath itself, and how deep asleep it is.
  let hushTo = 0, hush = 0, air = .4, airOn = 0, sunkTo = 0, sunk = 0, outlines: () => number[][] = () => [];
  let cam: V3 = [0, scene.depth, 0];
  const dive = { t: -1, from: 0, to: 0, dir: 0, swapped: true, dur: 1.85, sideways: false };
  let flash = 0, veilNow = 0;
  /** The weather of the song: how far the storm has come, and when lightning last lit it. */
  let section: SongSection | undefined, storm = 0, boltAt = -99, dusk = 0;
  let look: Look = lookFor(scene);
  let shownLook: Look = look;
  const disturb: Disturbance[] = [];
  let poke: readonly [number, number, number] = [0, 0, -99], rise = 0;
  // Both the school simulation and the water shader read only the newest
  // four events. Bound at insertion even if rendering pauses during input.
  function remember<T>(events: T[], event: T) {
    if (events.length === 4) events.shift();
    events.push(event);
  }
  let drawnWidth = 0, drawnHeight = 0;
  // the frame cap: idle water needs fewer frames; a finger, a dive or the map gets all of them
  let maxFps = 60, lastTouch = -99;
  const intervals = new Float32Array(180), costs = new Float32Array(180);
  let samples = 0, animals = 0, maxAnimals = 0;
  const median = (values: Float32Array) => {
    const sorted = values.slice(0, Math.min(samples, values.length)).sort();
    return sorted[sorted.length >> 1] ?? 0;
  };
  const dolly = new Dolly();
  // How full the song is, what the water shows of it, and the soloist's light.
  let full = .5, fullness = .5, lamp = 0, lampAt = [.5, .5, .5];
  let focused = -1, focusStart = 0;
  let ripple: V3 = [0,0,-100];
  let contactAt=0, fromZoom=0, zoom=0, still=false;
  const follow = [new Spring(), new Spring(), new Spring()];
  // the last frame's view, so a touch lands where you see it
  let lastFwd: V3 = [0, 0, -1], lastFov = 80, stageDist = 30;

  function lookFor(s: Required<WorldSceneInput>): Look {
    const stage = resolveStage(s.mode, s.realm);
    if (stage) return lighting(stage);
    const R = REALMS[s.realm] ?? REALMS.lagoon;
    const bandIdx = s.depth > -12 ? 0 : s.depth > -30 ? 1 : s.depth > -70 ? 2 : 3;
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

  function terrainFor(realm: string, depth: number) {
    const R = REALMS[realm] ?? REALMS.lagoon;
    const seed = (scene.seed | 0) + Math.round(-depth)*13 + REALM_IDS.indexOf(realm)*101;
    const style = R.islandStyle as RealmLook['islandStyle'];
    return {seed, terrain:{islands:R.islands, islandStyle:style, kelp:R.kelp, coral:R.coral,
      anemone:R.anemone, accent:R.accent, realm, fronds:R.fronds, crinoids:R.crinoids}};
  }

  function rebuild(reefOnly = false): void {
    const R = REALMS[shown.realm] ?? REALMS.lagoon;
    scenery.enhanced = !!engineFor(activeStage?.id, dev?.get('engine'));
    if (reefOnly || shown.key !== keyOf()) shadows.dirty = true;
    if (import.meta.env.DEV) replay = true;
    const q = QUALITY[level];
    const {seed,terrain} = terrainFor(shown.realm,shown.depth);
    if (reefOnly || shown.key !== keyOf()) {
      scenery.setStage?.(activeStage);
      const open = !scenery.setStage && activeStage && (activeStage.world === 'coral' || activeStage.world === 'abyss');
      scenery.build({...terrain, islands: open ? 0 : R.islands}, shown.depth - (open ? 22 : 0), seed, q.detail);
    }
    if (reefOnly) {
      shown.key = keyOf();
      return;
    }
    const fxLook: FxLook = { realm: shown.realm, snow: R.snow, plankton: R.plankton, bubbles: R.bubbles + scene.rain * 0.4, sparks: R.sparks };
    const motes = activeStage ? particles(activeStage) : fxLook;
    for (const key of ['snow','plankton','bubbles','sparks'] as const)
      motes[key] = Math.max(motes[key], fxLook[key]);
    const acc = activeStage?.world === 'abyss' ? hex(activeStage.look.palette[3]) : hex(R.accent);
    fx.build({ ...motes, jellies: Math.max(R.jellies,scene.species.includes('jelly') ? 1 : 0), siphon: R.siphon },
      mix3(acc, [.7,.85,1], .5), mix3(acc, [1,.55,.85], .5), seed, q.detail);
    const origin: V3 = [0, shown.depth, 0];
    if (activeStage) {
      creatures.enhanced = scenery.enhanced;
      syncMix = stock(creatures, activeStage, origin, seed, q.detail, mixState);
    } else {
      // An era keeps its animals until the next one is in view, new players do not restock it.
      syncMix = m => creatures.setMix(m.layers, m.trims, m.parts, true);
      syncMix(mixState);
      creatures.populate(scene.species.filter((s) => s !== 'jelly'), R.school, Math.round(q.fish * R.schoolSize), origin, seed, q.detail);
    }
    shown.key = keyOf();
  }

  // Adapt pixel cost and particle count live. Only change geometry at the next
  // dive, so a slow frame can't restart the loops or move a held animal.
  function keyOf(): string { return `${resolveStage(scene.mode, scene.realm)?.id ?? ''}|${scene.realm}|${scene.depth}|${scene.species.join(',')}|${scene.seed}`; }

  /** Starts the move to the scene's new place: a dive between depths, or a drift sideways within one. */
  let departure: V3 = veilColor(shownLook);
  function startDive(): void {
    if (dive.t >= 0 && !dive.swapped) return; // the dive under way will arrive at the newest place
    const sideways = !!activeStage && scene.realm === shown.realm && scene.depth === shown.depth;
    departure = veilColor(shownLook);
    dive.t = 0; dive.swapped = false; dive.sideways = sideways;
    dive.dir = sideways ? 1 : scene.depth < shown.depth ? 1 : -1;
  }

  // the ocean map over the water
  const map = new OceanMap(canvas.parentElement);
  canvas.after(map.canvas);
  map.setIslands(STAGE_WORLDS.map((id) => ({
    id, name: WORLD_NAME[id], feel: '', songs: stagesIn(id), sounds: stagesIn(id).map(s => STAGES[s].name), x: MAP_LAYOUT[id].x, y: MAP_LAYOUT[id].y,
    deep: REALMS[id].deep, mid: REALMS[id].mid, top: REALMS[id].top, accent: REALMS[id].accent,
  })));
  let zoomTo = 0, distance = 0;
  let reachTo = 0, reached = 0, lively = false;
  // Eased, so the sea settles instead of switching.
  let quietTo = 0, quiet: number | undefined, seaTime = 0;

  // ---------------------------------------------------------------- the frame
  function frame(nowMs: number, reefOnly = false): void {
    if (lost || (!running && !reefOnly)) return;
    if (!reefOnly) raf = requestAnimationFrame(frame);
    // Ignore tiny sensor corrections while the water is at rest.
    if (Math.hypot(gyro.ty - gyro.yaw, gyro.tp - gyro.pitch) > .012) lastTouch = time;
    const busy = gripped || !!lights.writing || handDepth > 0 || roam && Math.hypot(...swimming) > .05 || Math.abs(spin) > .02 ||
      // Version 2 stays up close for as long as you like, so once nobody touches it, it rests like the wide sea.
      focused >= 0 && (!lively || time - contactAt < 20) || time - focusStart < 1.5 || dive.t >= 0 || Math.abs(distance - zoomTo) > .002 || Math.abs(reached - reachTo) > .002 ||
      map.zoom > 0 || time - lastTouch < 3 || !!controls.look?.moving;
    if (!reefOnly) {
      // A dive owns its geometry until the handoff. Changing detail midway
      // would invalidate the incoming mesh and start the builder over.
      if (!pace.due(nowMs, busy, maxFps, dive.t >= 0)) return;
      level = pace.tier;
    }
    if (!reefOnly) for (const run of everyFrame) run(nowMs);
    if (controls.look?.moving) lastTouch = Math.max(lastTouch, time - 2.4);
    const started = performance.now();
    const realDt = last ? (nowMs - last) / 1000 : 1 / 60;
    const dt = Math.min(0.05, realDt);
    last = nowMs;
    time += dt;
    quiet = quiet === undefined ? quietTo : damp(quiet, quietTo, .8, dt);
    seaTime += dt * (1 - .5 * quiet);
    if (import.meta.env.DEV && frozen !== null) { time = seaTime = frozen; beat = beatS = 0; breath = .3; }
    scenery.touch[3] *= Math.exp(-dt * 2.4);
    const led = creatures.handAt, open = scenery.hand[3];
    if (led) scenery.hand = [led[0], led[1], led[2], open + (1 - open) * (1 - Math.exp(-dt * 2.2))];
    else scenery.hand[3] = open * Math.exp(-dt * 1.3);
    beatS = Math.max(beat, beatS * Math.exp(-dt * 5));
    distance = damp(distance, zoomTo, zoomTo === 1 || distance > 0.55 ? 4 : 10, dt);
    if (Math.abs(distance - zoomTo) < 0.002) distance = zoomTo;
    reached = damp(reached, reachTo, 5, dt);
    if (Math.abs(reached - reachTo) < 0.002) reached = reachTo;
    map.zoom = clamp((distance - 0.56) / 0.44);
    map.current = MAP_LAYOUT[scene.realm] ? scene.realm : map.current;
    if (map.zoom === 0 && zoomTo === 0) map.focus = map.current;
    map.draw(dt, beatS, controls.look);
    flash = Math.max(0, flash - dt * 2.5);

    // dives and drifts between realms
    let slide = 0, veil = 0, offY = 0, rush = 0;
    veilNow = 0;
    if (dive.t >= 0) {
      // Real time, not the capped step: a slow or throttled browser must still arrive in
      // a few seconds instead of sitting for a minute behind the veil.
      dive.t += Math.min(0.5, realDt);
      if (!dive.swapped) {
        const target = resolveStage(scene.mode,scene.realm);
        if (target && engineFor(target.id,dev?.get('engine'))) {
          const {seed,terrain} = terrainFor(scene.realm,scene.depth);
          if (!scenery.approach(target,terrain,scene.depth,seed,QUALITY[level].detail)) {
            dive.t = Math.min(dive.t,dive.dur*.499);
          }
        } else scenery.cancelArrival();
      }
      const p = clamp(dive.t / dive.dur);
      veil = Math.sin(p * Math.PI) ** 2 * (dive.sideways ? .14 : 1);
      veilNow = veil;
      if (!dive.swapped && p >= 0.5) {
        dive.swapped = true;
        shown = { realm: scene.realm, depth: scene.depth, key: '' };
        focused = -1; fromZoom = zoom = 0;
        samples = maxAnimals = 0;
        activeStage = normalizeScene();
        if (!dive.sideways) shownLook = look;
        if (!dive.sideways) {
          dragYaw = yaw = dragPitch = elevation = spin = roamK = 0;
          roam = false; goal = null; walk = [0, 0, 0]; swimming = [0, 0, 0];
          dolly.cut();
        } else world.goHome?.(); // a swum-away camera would leave the next song's animals off screen
        splash.clear();
        rebuild();
        if (!dive.sideways) cam = [cam[0], shown.depth, cam[2]];
        host.onArrive?.(scene.realm, realmName(scene.realm));
      }
      const e = p < 0.5 ? smooth(0, 0.5, p) : smooth(1, 0.5, p);
      if (dive.sideways) slide = (p < .5 ? -1 : 1) * e * 3.2;
      else offY = (p < 0.5 ? -1 : 1) * e * 16 * dive.dir;
      rush = dive.sideways ? 0 : Math.sin(p * Math.PI) * dive.dir;
      if (p >= 1) dive.t = -1;
    }
    if (dive.t < 0 && shown.key !== keyOf()) startDive();
    // colours ease toward the current look, outside dives too (night, rain, mood colour)
    if (dive.t < 0 || dive.swapped || dive.sideways) {
      const k = 1 - Math.exp(-Math.min(.25, realDt) * 1.8);
      shownLook = {
        deep: mix3(shownLook.deep, look.deep, k), mid: mix3(shownLook.mid, look.mid, k), top: mix3(shownLook.top, look.top, k),
        accent: mix3(shownLook.accent, look.accent, k), light: mix(shownLook.light, look.light, k), rays: mix(shownLook.rays, look.rays, k),
        stars: mix(shownLook.stars, look.stars, k), vent: mix(shownLook.vent, look.vent, k), fog: mix(shownLook.fog, look.fog, k),
        sunX: mix(shownLook.sunX, look.sunX, k), sky: mix(shownLook.sky, look.sky, k), dawn: mix(shownLook.dawn, look.dawn, k * 0.5), lookUp: mix(shownLook.lookUp, look.lookUp, k * 0.6),
      };
    }
    const L = frozen === null ? shownLook : look;

    // Fit the full width of both currents plus turning room, even on tall phones.
    // A gentle arc preserves the left/right order of the animals as you watch.
    const W = canvas.clientWidth || canvas.width || 1, H = canvas.clientHeight || canvas.height || 1;
    const aspect = W / H;
    dolly.step(activeStage?.look.camera ?? '', time, frozen === null ? dt : 20);
    const seatLens = Math.tan((dolly.lens - 20 * smooth(.46, 1, aspect)) * Math.PI / 360);
    // Zooming out moves the seat back and opens the lens a little, so the far reef never sinks into the haze.
    const fov = 2 * Math.atan(seatLens * (1 + reached * (reached < 0 ? .36 : .3)));
    lastFov = fov * 180 / Math.PI;
    const back = reached < 0 ? mix(REST, NEAR, -reached) : mix(REST, FAR, reached);
    const R = Math.max(36, 17.7 / (seatLens * aspect)) * back * (1 + distance * 0.55);
    gyro.yaw = damp(gyro.yaw, gyro.ty, 6, dt); gyro.pitch = damp(gyro.pitch, gyro.tp, 6, dt);
    // Follow the accumulating target, so releasing a drag coasts to a stop.
    if (pulledX || pulledY) {
      // In your seat the drag spins the reef; while you swim it turns your head.
      const sign = roam ? -1 : 1;
      dragYaw += sign * pulledX;
      dragPitch = clamp(dragPitch - sign * pulledY, roam ? -1.15 : -.6, roam ? 1.1 : .95);
      spin = mix(spin, clamp(sign * pulledX / Math.max(dt, .008), -3.4, 3.4), .45);
      pulledX = pulledY = 0;
    } else if (gripped) spin *= Math.exp(-dt * 16);
    else { dragYaw += spin * dt; spin *= Math.exp(-dt * 1.7); }
    if (!lively && focused >= 0 && time - contactAt > 10) world.focus(-1);
    const phase=clamp((time-focusStart)/(still?.32:lively?.6:1.08));
    const glide=still ? Number(phase>=.5) : smooth(0,1,phase);
    if(still && phase<1) veil=Math.max(veil,Math.sin(phase*Math.PI)**2);
    zoom=mix(fromZoom,focused>=0?1:0,glide);
    yaw = damp(yaw, dragYaw, 13, dt);
    elevation = damp(elevation, dragPitch, 11, dt);
    const orbit = yaw + dolly.bearing;
    const stage: V3 = [0, shown.depth, 0];
    // The first reef-only frame paints before the animals exist.
    const glance = frozen !== null || reefOnly ? null : creatures.glance();
    const aim: V3 = glance ? add(stage, glance) : stage;
    const angle = elevation + Math.max(0, distance) ** 2 * 0.57 + reached * .09;
    const radius = R * Math.cos(angle);
    const base: V3 = [Math.sin(orbit) * radius, shown.depth + dolly.height + R * Math.sin(angle), Math.cos(orbit) * radius];
    // The waterline of the shore stages sits at one height in the world, so it stays put as you look up or swim.
    const shoreline = activeStage?.world === 'coral' ? .612 : activeStage?.id === 'nature' ? .668 : 0;
    const lens = Math.tan(fov / 2), seat = shown.depth + dolly.height;
    const slope = Math.tan(Math.atan((2 * shoreline - 1) * lens) - Math.atan(dolly.height / R) + L.lookUp * .42);
    const waterHeight = seat + R * slope;
    const lid = shoreline ? waterHeight - 1.6 : shown.realm === 'abyss' ? shown.depth + 40 : Math.max(shown.depth + 24, -1.2);
    const clearOf = (p: V3): V3 => {
      const far = Math.hypot(p[0], p[2]), most = 58 * back, keep = far > most ? most / far : 1, x = p[0] * keep, z = p[2] * keep;
      const low = reefOnly ? -Infinity : creatures.ground(x, z) + 1.7;
      return [x, Math.min(Math.max(p[1], low), Math.max(low, lid)), z];
    };
    if (frozen === null) base.splice(0, 3, ...clearOf(base));
    if (!roam && (goal || thrust.some(Boolean) || swimming.some(v => Math.abs(v) > .4))) {
      roam = true; eye = add(base, walk); startPitch = pitch; startElevation = elevation;
    }
    if (roam) {
      const side = norm(cross(lastFwd, [0, 1, 0]));
      let want = scale(add(add(scale(lastFwd, thrust[0]), scale(side, thrust[1])), [0, thrust[2], 0]), 11);
      if (goal) {
        const way = sub(goal, eye), left = Math.hypot(...way);
        if (left < 1.2 || thrust.some(Boolean)) goal = null;
        else want = scale(way, Math.min(12, left * 1.1) / left);
      }
      swimming = swimming.map((v, i) => damp(v, want[i], goal || thrust.some(Boolean) ? 2.4 : 1.5, dt)) as V3;
      const speed = Math.hypot(...swimming);
      if (speed > .3) {
        // Slow down before rock or coral and slip over the top of it.
        const hit = scenery.ray?.cast(eye, scale(swimming, 1 / speed), undefined, time, current, breath);
        const gap = hit ? Math.hypot(...sub(hit.p, eye)) : 99;
        const ease = clamp((gap - 1.8) / 3.5);
        eye = add(eye, add(scale(swimming, dt * ease), [0, (1 - ease) * Math.min(speed, 5) * dt, 0]));
      }
      eye = clearOf(eye);
      walk = sub(eye, base);
    } else {
      walk = walk.map(v => damp(v, 0, 1.7, dt)) as V3;
      swimming = swimming.map(v => damp(v, 0, 4, dt)) as V3;
    }
    roamK = damp(roamK, roam ? 1 : 0, roam ? 6 : 1.7, dt);
    const toAim = norm(sub(aim, base));
    const seatPitch = Math.asin(clamp(toAim[1], -0.9, 0.9)) + Math.sin(time * 0.05) * 0.008 * dolly.sway + L.lookUp * (shown.realm === 'surface' ? 1.68 : 0.42);
    pitch = mix(seatPitch - elevation * .19, startPitch - (elevation - startElevation), roamK);
    const straight = -orbit, turned = Math.atan2(toAim[0], -toAim[2]) - straight;
    const ly = straight + (turned - 2 * Math.PI * Math.round(turned / (2 * Math.PI))) * (1 - roamK) + gyro.yaw, lp = clamp(pitch + gyro.pitch, -1.35, 1.35);
    const fwd: V3 = norm([Math.sin(ly) * Math.cos(lp), Math.sin(lp), -Math.cos(ly) * Math.cos(lp)]);
    const right = norm(cross(fwd, [0, 1, 0]));
    const bob: V3 = [Math.sin(time * 0.071) * 0.8, Math.sin(time * 0.13) * 0.4 + breath * 0.25 + (air - .4) * airOn * 1.5, Math.cos(time * 0.057) * 0.8];
    // the parallax: the camera also slides with the tilt, so near things move more than far ones
    const par = add(scale(right, gyro.yaw * 4), [0, -gyro.pitch * 2.5, 0]);
    cam = add(add(add(add(base, walk), [0, offY, 0]), scale(bob, dolly.sway)), par);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const engine = engineFor(activeStage?.id, dev?.get('engine'));
    storm = damp(storm, weatherAt(activeStage?.id, section), .3, dt);
    // Bedtime songs take the light down with them, slowly enough that nobody sees it go.
    dusk = damp(dusk, section === 'settle' && bedtime.has(activeStage?.id ?? '') ? 1 : 0, .06, dt);
    // One soft double flicker, slow enough to be easy on the eyes.
    const since = time - boltAt, bolt = storm * (Math.exp(-(((since - .12) / .1) ** 2)) * .55 + (since > .3 ? 1 - Math.exp(-(since - .3) * 14) : 0) * Math.exp(-Math.max(0, since - .3) * 2.6));
    if (!activeStage?.sunrise) nightfall = started * .001;
    const sea = activeStage?.sunrise ? dawnSea(seaOf(activeStage.id), sunrise(started * .001 - nightfall)) : stormSea(seaOf(activeStage?.id), activeStage?.id === 'nature' ? storm : 0, bolt);
    if (!!engine !== canvas.hasAttribute('data-reef-light')) {
      canvas.toggleAttribute('data-reef-light', !!engine);
    }
    // Avoid undersampling 1x displays any further. Put the savings on
    // dense phones into frame time and keep two samples on silhouettes.
    // A phone that keeps up gets sharper, one step at a time.
    const crisp = level === 1 && dpr === 2 ? Number(dev?.get('crisp') ?? pace.crisp) : 0;
    const sc = (engine && phone && level === 1 && dpr === 2 ? .62
      : engine ? REEF_SCALE[level] : QUALITY[level].scale) + crisp * .12;
    const cw = Math.max(1, Math.round(W * dpr * sc)), ch = Math.max(1, Math.round(H * dpr * sc));
    // The final colour pass used to shade over twice as many pixels as the
    // scene on phones. Keep a small margin for the fine water ribbon. Text,
    // icons and touch effects are separate overlays at their own pixel ratio.
    const out = phone && level > 0 ? Math.min(dpr, 1.5 + crisp * .25) : dpr;
    const outW = Math.round(W * out), outH = Math.round(H * out);
    if (canvas.width !== outW || canvas.height !== outH) { canvas.width = outW; canvas.height = outH; }
    drawnWidth = cw; drawnHeight = ch;
    post.resize(cw, ch, QUALITY[level].bloom,engine && level>0 && !crisp ? level+1 : level);
    // Steer swimmers relative to the wide shot. Otherwise the foreground
    // swimmer chases our close-up camera, causing runaway feedback.
    const wideCam = cam;
    // Stay inside the wide camera's clearance. The animal meets us in
    // open water, so a turn around a rock never pulls the eye through it.
    const target=zoom>0;
    const framing=target ? clearOf(add(cam,scale(fwd,zoom*1.2))) : cam;
    // The lens narrows as we come close, so the sea behind draws near too.
    const shotLens=lens*(1-.27*zoom);
    lastFov=2*Math.atan(shotLens)*180/Math.PI;
    cam=cam.map((v,i)=>v+follow[i].step(framing[i]-v,dt,14)) as V3;
    lastFwd = fwd; stageDist = Math.hypot(cam[0] - stage[0], cam[1] - stage[1], cam[2] - stage[2]);
    const view = lookAt(cam, add(cam, fwd), [0, 1, 0]);
    const proj = perspective(2 * Math.atan(shotLens), aspect, 0.1, 420);
    const viewProj = mul(proj, view);
    lastViewProj = viewProj;
    const lineNdc = Math.tan(clamp(Math.atan((waterHeight - (cam[1] - offY)) / R) - lp, -1.5, 1.5)) / shotLens;
    const split = shoreline && lineNdc < 1.06 ? clamp((lineNdc + 1) / 2, .02, 1.03) : 0;
    const f: Frame = {
      engine, sea, level, debug,
      proof: import.meta.env.DEV && frozen!==null,
      time, dt, cam, fwd, view, proj, viewProj, invViewProj: invert(viewProj),
      shore: shoreline ? { eye: [Math.sin(orbit) * R, seat, Math.cos(orbit) * R], ahead: [-Math.sin(orbit), 0, -Math.cos(orbit)], slope } : undefined,
      sunDir: engine ? norm([sea.way, .89, -.28]) : norm([L.sunX, 0.73, -0.86]), deep: L.deep, mid: L.mid, top: L.top, accent: L.accent,
      light: L.light, rays: L.rays, stars: L.stars, vent: L.vent, fog: L.fog, surf: Math.max(3, -shown.depth - offY), beat: beatS, breath, poke, rise, calm: quiet, seaTime,
      width: cw, height: ch, pixelRatio: dpr * sc, close: zoom,
    };
    if (import.meta.env.DEV && f.proof) {
      const view=canvas.dataset.proof;
      if(view==='mask') f.debug=8;
      if(view==='peak') f.debug=9;
    }
    lastFrame = f;
    current = [Math.sin(time * 0.05) * 0.6, 0, Math.cos(time * 0.04) * 0.5];
    // update
    while (disturb.length && time - disturb[0].t > 3) disturb.shift();
    if (!reefOnly) {
      while (fx.stirs.length && time - fx.stirs[0].t > 4) fx.stirs.shift();
      fx.rush = rush;
      creatures.tempo(scene.tempo ?? 1);
      creatures.back = back;
      if (target || offY) {
        // While the camera dives in, the animals already wait where it will come to rest.
        const restCam = sub(wideCam, [0, offY, 0]), wideView = lookAt(restCam, add(restCam, fwd), [0,1,0]);
        const wideProj = perspective(fov, aspect, 0.1, 420), wideVP = mul(wideProj, wideView);
        creatures.update(dt, { ...f, cam: restCam, view: wideView, proj: wideProj, viewProj: wideVP, invViewProj: invert(wideVP) }, disturb);
      } else if (import.meta.env.DEV && frozen !== null) {
        if (replay) {
          const count = Math.max(1, Math.ceil(frozen * 30));
          const pose = { ...f, dt: frozen / count };
          for (let i = 1; i <= count; i++) {
            pose.time = i * pose.dt;
            creatures.update(pose.dt, pose, []);
          }
          replay = false;
        }
      } else creatures.update(dt, f, disturb);
      creatures.framePlayers(f,focused,glide,zoom);
    }
    // draw
    if (engine) {
      if (!relief) {
        relief = tile(gl,1024,units.uRelief,reliefProgram);
        relief.paint(0);
      }
      timer?.begin('shadow');
      const size = level===0 ? 512 : level===1 ? 256 : 128;
      if(!waveTile || waveSize!==size) {
        waveTile?.destroy();
        waveSize=size;
        waveTile=tile(gl,size,units.uWaves,waveProgram);
      }
      waveTile.paint(seaTime);
      shadows.render(f,stage, depth => scenery.cast(depth), depth => {
        if (!reefOnly) creatures.render(depth, scene.glow, true);
      });
    }
    post.begin();
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    const glow = scene.glow;
    const voidWater = !scenery.setStage && activeStage &&
      ((activeStage.world === 'coral' && activeStage.id !== 'skipping') || activeStage.look.props.some(p => p.startsWith('no floor')));
    timer?.begin('scenery');
    if (!voidWater) {
      if(post.msaa) gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
      scenery.render(f, glow, current, !!post.msaa);
      if(post.msaa) gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    }
    // Open water fills only what the reef left empty: it is drawn at the far end of the depth range.
    timer?.begin('sky');
    gl.depthMask(false); gl.depthRange(1, 1);
    const sky = engine && reefSky ? reefSky : backdrop;
    const dress = (p: Program) => {
      p.use(); applyCommon(gl, p, f);
      setBackdrop(gl, p, { realm: shown.realm, stage: activeStage?.id ?? '', sky: L.sky, dawn: L.dawn, time, beat: beatS, breath });
    };
    dress(sky);
    if(sky.u.uSplit) gl.uniform1f(sky.u.uSplit, 0);
    gl.bindVertexArray(emptyVao); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.depthMask(true); gl.depthRange(0, 1);
    timer?.begin('creatures');
    if (!reefOnly && activeStage)
      bait.render(f, shown.depth, shown.realm === 'abyss', Math.round(180 * QUALITY[level].detail * (.1 + 1.9 * fullness) * (1 - .5 * quiet)));
    if (!reefOnly) {
      // Translate the live swimmers in clip space. No second crowd during a handoff.
      if (slide) {
        const shifted = proj.slice();
        shifted[8] -= slide;
        creatures.render({ ...f, proj: shifted, viewProj: mul(shifted, view) }, glow);
      } else creatures.render(f, glow);
    }
    timer?.begin('fx');
    if (!voidWater && !(import.meta.env.DEV && debug>0)) scenery.renderPlumes(f);
    if (!reefOnly && !(import.meta.env.DEV && debug>0)) fx.render(f, current, glow, QUALITY[level].particles / QUALITY[0].particles, fullness, storm);
    const shoreKind = activeStage?.world === 'coral' ? stagesIn('coral').indexOf(activeStage.id) + 1 : 0;
    timer?.begin('shore');
    // Its program may still be linking while the first reef frames show.
    if (split && backdrop.u.uSplit) {
      gl.disable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      // The air above may be painted by another program than the water: it needs the time and the hour of day too.
      if (sky === backdrop) backdrop.use(); else dress(backdrop);
      gl.uniform1f(backdrop.u.uEngine, 0); // only the strip above the waterline, not the water again
      gl.uniform1f(backdrop.u.uSea, shoreKind);
      gl.uniform2f(backdrop.u.uStorm, activeStage?.id === 'nature' ? storm : 0, bolt);

      gl.uniform1f(backdrop.u.uSplit, split);
      const across = 2 * Math.atan(shotLens * aspect);
      gl.uniform2f(backdrop.u.uPan, ly / across, 2 * Math.PI / across);
      // Maximum swell is 1.63 * .0267 plus the .05 underside of the wave in shoreline().
      const bottom = Math.max(0, Math.floor(ch * (split - .095)));
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(0, bottom, cw, ch - bottom);
      gl.bindVertexArray(emptyVao);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.disable(gl.SCISSOR_TEST);
      gl.disable(gl.BLEND);
    }
    if (shoreKind === 4) scenery.renderStones(f, split);
    if (split && !reefOnly && !slide) {
      // The shore is painted over the water, so bodies in the air go on top of it.
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
      gl.enable(gl.SCISSOR_TEST);
      const row = Math.round(ch * (split - .004));
      gl.scissor(0, row, cw, Math.max(1, ch - row));
      creatures.render(f, glow, false, true);
      gl.disable(gl.SCISSOR_TEST);
      for (const s of creatures.splashes) { splash.add(s.p, s.s, time); remember(fx.stirs, { p: s.p, t: time }); }
      splash.render(f);
    }
    creatures?.splashes.splice(0);
    hushTo = lights.jelly ? 1 : lights.writing ? lights.writing.free ? 1 : .94 : 0;
    hush = damp(hush, hushTo, 1.6, dt); airOn = damp(airOn, lights.jelly ? 1 : 0, 1.2, dt); air = lights.jelly?.b ?? damp(air, .4, 1, dt);
    sunk = Math.abs(sunkTo - sunk) < .02 ? sunkTo : damp(sunk, sunkTo, .7, dt);
    // The sea goes dark around the lights, and they stay as bright as they were.
    const dim = mix(1, .1, sunk ** 1.4) * (1 - .86 * hush) * (1 + .3 * (air - .4) * airOn);
    if (!reefOnly) {
      lights.sink(sunk, 1 - .8 * hush, level, outlines);
      lights.step(dt, { eye: cam, ahead: fwd, right, up: cross(right, fwd), wide: shotLens * aspect, middle: [0, shown.depth - (split ? 4 : 0), 0], time });
      lights.render(f, Math.min(7, .92 / dim));
    }
    const deepWater = activeStage?.world === 'abyss';
    fullness = damp(fullness, full, .8, dt);
    const star = focused>=0 ? focused : creatures.soloist, at = star < 0 ? null : creatures.screenOf(viewProj, star);
    if (at) {
      const next = [.5 + .5 * at.x, .5 + .5 * at.y, clamp(at.r * 2, .3, .5)];
      lampAt = lamp < .02 ? next : lampAt.map((v, i) => damp(v, next[i], 4, dt));
    }
    lamp = damp(lamp, at ? 1 : 0, 1.4, dt);
    // Quiet water is dimmer water. The middle of the range is the stage as it was painted.
    const lift = dim * (activeStage ? mix(.6, 1.26, fullness) * (1 - .5 * dusk) * (activeStage.id === 'nature' ? 1 - .12 * storm : 1 + .22 * bolt) : 1);
    if (import.meta.env.DEV) post.raw = canvas.hasAttribute('data-raw') || f.debug===8 ||
      (debug>0 && debug!==5);
    post.msaa?.resolve();
    const integrate = engine && level < 3 && (debug===0 || debug===5);
    if (integrate) {
      timer?.begin('shafts');
      shafts.render(f,post.scene!,post.hdr);
    }
    timer?.begin('post');
    post.finish(time, {
      tide: reefOnly ? null : controls.look, css: [W, H],
      shadowLift: activeStage?.id==='relax' ? 1 : activeStage?.id==='sleep' ? 2 : 0,
      engine, shafts: integrate ? (debug===5 ? 2 : 1) : 0,
      close: zoom, spot: zoom>0 ? [.5,.5,.24,.72*zoom] : [...lampAt, lamp * .85],
      sea: shoreKind, split, ripple, threshold: deepWater ? .24 : .85,
      mist: L.mid, density: !engine && activeStage ? L.fog * 1.48 : 0,
      rays: engine ? 0 : L.rays, sunX: L.sunX, tint: !engine && activeStage ? mix3(L.top, L.accent, .4) : undefined,
      bloom: lift * (engine ? (deepWater ? .34 : .075) : deepWater ? .48 + .22 * glow : .19 + .11 * glow), exposure: lift * (activeStage?.id === 'hibernation' ? .22+.28*zoom : deepWater ? .66 + 2 * L.light : .73 + .14 * L.light), veil: Math.max(veil, Math.min(0.85, map.zoom * 1.4)), veilColor: dive.t < 0 ? veilColor(L) :
        mix3(departure, veilColor(look), smooth(0.12, 0.88, dive.t / dive.dur)),
      wobble: 0.38 + L.vent * 0.55, aberr: phone && level > 0 ? 0 : .18, grain: 0.017, flash: flash * 0.045,
    }, canvas.width, canvas.height);
    if(!reefOnly && activeStage) creatures.rememberBodies(viewProj);
    timer?.end();
    if (!reefOnly) {
      // Submitted animals are a conservative upper bound including any outside the frustum.
      animals = creatures.groups.reduce((sum,g) => sum + g.visible, 0);
      maxAnimals = Math.max(animals, maxAnimals);
      intervals[samples % intervals.length] = realDt * 1000;
      costs[samples++ % costs.length] = performance.now() - started;
    }
  }
  let current: V3 = [0.5, 0, 0.3];
  let lastViewProj: Float32Array | null = null, lastFrame: Frame | null = null;
  /** Background life under a point of the glass: it lights up. The part it sings, and where the ripple starts. */
  function smallLife(nx: number, ny: number, open: boolean): { part?: Part; at?: V3; x: number; y: number } | undefined {
    if (!lastViewProj || !lastFrame) return;
    const w = canvas.clientWidth, h = canvas.clientHeight, near = creatures.poke(lastViewProj, nx, ny, w, h);
    if (near) return { ...near, x: nx, y: ny };
    // Drawn life sings with its own kind, or shares out the parts of this song.
    const all = creatures.groups, sings = (n: number, id = '') => (all.find(g => g.id === id) ?? all[n % (all.length || 1)])?.voice as Part | undefined;
    const drawn = fx.under(lastFrame, nx, ny, w, h);
    if (drawn) {
      // The light spreads from the animal itself, a little to the side of the finger, so it always slips away from the touch.
      const dx = (nx - drawn.x) * w, dy = (ny - drawn.y) * h, k = Math.min(1, .06 * h / (Math.hypot(dx, dy) || 1));
      return { part: sings(drawn.n, drawn.kind), x: drawn.x + (nx - drawn.x) * k, y: drawn.y + (ny - drawn.y) * k };
    }
    // In dim water the distant shoals are barely there: a tap is for the water, they only swerve.
    const far = open && activeStage && lastFrame.light >= .7 ? shoalUnder(lastFrame, shown.depth, shown.realm === 'abyss', nx, ny, w, h) : -1;
    return far < 0 ? undefined : { part: sings(far), x: nx, y: ny };
  }

  function veilColor(L: Look): V3 { return [0, 1, 2].map((i) => Math.pow(Math.min(1, L.mid[i] * 1.4 + L.deep[i] * 0.4), 1 / 2.2)) as V3; }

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
      if (s.mode && !s.realm) scene.realm = resolveStage(s.mode, '')?.world ?? scene.realm;
      normalizeScene();
      look = lookFor(scene);
      if (keyOf() !== shown.key) {
        // An initial host selection made before the first live frame isn't a dive.
        if (!last && !samples && dive.t<0) {
          activeStage=normalizeScene();
          shown={realm:scene.realm,depth:scene.depth,key:''};
          shownLook=look;
          rebuild();
        } else startDive();
      }
    },
    setLevel(b, bt) { breath = clamp(b); beat = clamp(bt); },
    stir(nx, ny, s) {
      lastTouch = time;
      const p = pointAt(nx, ny, stageDist * 0.8);
      ripple = [.5+.5*nx,.5+.5*ny,time];
      remember(fx.stirs, { p, t: time });
      remember(disturb, { p, t: time, s: Math.max(0.3, s) });
      scenery.touch = [p[0], p[1], p[2], Math.min(1, s * 2)];
    },
    touch(nx, ny, phase) {
      lastTouch = time;
      if (map.zoom > .1 && phase !== 'release') return null;
      const ray = norm(sub(pointAt(nx, ny, 1), cam));
      const ceiling = shown.realm === 'abyss' ? undefined : Math.max(cam[1]+4, shown.depth+15);
      const hit = scenery.ray?.cast(cam, ray, ceiling, time, current, breath);
      const p = hit?.p ?? pointAt(nx,ny);
      const kind = hit?.kind ?? 'water';
      const strength = phase === 'move' ? .7 : 1;
      if (phase === 'tap' || phase === 'hold') fx.contact = { p, t: time, kind };
      if (phase === 'tap') {
        ripple = [.5+.5*nx,.5+.5*ny,time];
        if (activeStage?.id === 'skipping') scenery.skip();
        fx.touch = { p, t: time };
        remember(fx.stirs, { p, t: time }); remember(disturb, { p, t: time, s: 1.2 });
        scenery.touch = [p[0], p[1], p[2], 1];
        flash = 1;
        const small = smallLife(nx, ny, kind === 'water');
        poke = [small?.x ?? nx, small?.y ?? ny, time];
        if (small) {
          if (small.at) remember(disturb, { p: small.at, t: time, s: 1.2 });
          return { kind: 'crystal', x: nx, y: ny, strength: .55, part: small.part };
        }
      } else if (phase === 'move') {
        if (fx.stirs.length === 0 || time - fx.stirs[fx.stirs.length - 1].t > 0.12) remember(fx.stirs, { p, t: time });
        remember(disturb, { p, t: time, s: 0.6 });
        scenery.touch = [p[0], p[1], p[2], 0.7];

      } else if (phase === 'hold') {
        scenery.touch = [p[0], p[1], p[2], 1];
        fx.hold = [p[0], p[1], p[2], 1];
      } else {
        fx.hold = [0, 0, 0, 0];
        return null;
      }
      return { kind, x: nx, y: ny, strength };
    },
    drag(dx, dy) {
      if(focused>=0) return;
      pulledX += dx; pulledY += dy;
      lastTouch = time;
    },
    grip(on) { gripped = on; lastTouch = time; },
    travel(ahead, side, up) { thrust = [clamp(ahead, -1, 1), clamp(side, -1, 1), clamp(up, -1, 1)]; world.focus(-1); lastTouch = time; },
    stroke(amount) {
      world.focus(-1); goal = null; lastTouch = time;
      swimming = add(swimming, scale(lastFwd, clamp(amount, -1, 1) * 7));
      const speed = Math.hypot(...swimming);
      if (speed > 16) swimming = scale(swimming, 16 / speed);
    },
    swimTo(nx, ny) {
      world.focus(-1); lastTouch = time;
      const ray = norm(sub(pointAt(nx, ny, 1), cam));
      const hit = scenery.ray?.cast(cam, ray, undefined, time, current, breath);
      const far = hit ? Math.max(0, Math.hypot(...sub(hit.p, cam)) - 7) : 22;
      goal = add(cam, scale(ray, Math.min(30, far)));
    },
    goHome() {
      world.focus(-1); roam = false; goal = null; thrust = [0, 0, 0]; swimming = [0, 0, 0]; spin = 0; lastTouch = time;
      dragYaw -= 2 * Math.PI * Math.round(dragYaw / (2 * Math.PI)); yaw -= 2 * Math.PI * Math.round((yaw - dragYaw) / (2 * Math.PI));
      dragYaw = dragPitch = 0;
    },
    get roaming() { return roam || Math.abs(Math.sin(dragYaw / 2)) > .35; },
    lights: {
      put(u, v, group, wait) { lastTouch = time; world.focus(-1); lights.pen(level).put(u, v, group, wait); },
      wipe() { lights.wipe(); },
      letGo(told) { lastTouch = time; lights.writing?.letGo(told); },
      wake(strokes, born) { lastTouch = time; return lights.wake(strokes, level, born); },
      free() { lights.free(); },
      get drawn() { return lights.drawn.length; },
      touch(nx, ny) {
        if (!lastFrame || map.zoom > .1) return false;
        for (const d of lights.drawn) {
          const [x, y, w] = project(lastFrame.viewProj, d.place), r = d.reach / Math.max(1, w), P = lastFrame.proj;
          if (w < 1 || Math.hypot((nx - x) / (r * P[0]), (ny - y) / (r * P[5])) > 1) continue;
          lastTouch = time; d.touch(); remember(disturb, { p: [...d.place], t: time, s: .8 });
          return true;
        }
        return false;
      },
      breathe(b) { if (b !== null && !lights.jelly) { world.focus(-1); lastTouch = time; } lights.breathe(b, level); },
      sink(deep, shapes) { sunkTo = clamp(deep); if (shapes) outlines = shapes; },
    },
    look(y, p) { gyro.ty = clamp(y, -0.9, 0.9); gyro.tp = clamp(p, -0.6, 0.6); },
    setMaxFps(fps) { maxFps = clamp(Math.round(fps), 10, 60); },
    start() { if (running || lost) return; running = true; last = 0; pace.restart(); raf = requestAnimationFrame(frame); },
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
    reach(to, now) {
      if (to !== undefined) {
        lastTouch = time;
        reachTo = clamp(to, lively ? -1 : 0);
        if (now) reached = reachTo;
      }
      return reachTo;
    },
    get veiled() { return veilNow; },
    mapHit(nx, ny) { return map.zoom > 0.6 ? map.hit(nx, ny) : ''; },
    mapHover(id) { map.highlight(id); },
    diveInto(id) {
      const next = STAGE_WORLDS.find(w => w === id);
      if (!next) return;
      world.goHome!();
      map.focus = id;
      map.highlight('');
      zoomTo = 0;
      if (next !== scene.realm) world.setScene({ realm: next, mode: stagesIn(next)[0] });
    },
    get groups() { return creatures.groups; },
    mute(i, on, way) { creatures.mute(i, on, way); },
    dim(i, amount) { creatures.dim(i, amount); },
    outline(i) { return lastViewProj ? creatures.outline(lastViewProj,i,canvas.clientWidth,canvas.clientHeight) : null; },
    groupAt(nx, ny, reach) { return lastViewProj && map.zoom < 0.1 ? creatures.groupAt(lastViewProj, nx, ny, canvas.clientWidth, canvas.clientHeight, reach && reach * (1 + .3 * Math.max(0, reached))) : -1; },
    lead(i, nx, ny) {
      lastTouch = time;
      const g = creatures.groupPos(i);
      if (!g) return;
      const dist = clamp(Math.hypot(g[0] - cam[0], g[1] - cam[1], g[2] - cam[2]), 7, 90);
      creatures.lead(i, pointAt(nx, ny, dist));
    },
    hold(i) { lastTouch = time; creatures.selected = i; },
    gather(groups, nx, ny) {
      lastTouch = time;
      const able = groups.filter(i => creatures.canGather(i)), g = able.length ? creatures.groupPos(able[0]) : null;
      if (!g) return [];
      if (!handDepth) handDepth = clamp(Math.hypot(g[0] - cam[0], g[1] - cam[1], g[2] - cam[2]), 15, 30);
      creatures.gather(able, pointAt(nx, ny, handDepth));
      return able;
    },
    release(linger) { handDepth = 0; creatures.release(linger); },
    guide(x,y){lastTouch=time;creatures.guide(x,y);},
    lively(on) { lively = on; creatures.setLively(on); if (!on) reachTo = Math.max(0, reachTo); },
    quiet(on) { quietTo = +on; },
    greet(i, tap) { lastTouch = time; creatures.greet(i, tap); },
    nearer(k) { lastTouch = time; creatures.nearer = clamp(k); },
    playPose(kind){lastTouch=time;creatures.playPose(kind);},
    perform(i) { lastTouch = time; creatures.perform(i); },
    hover(i) { creatures.hover = i; contactAt=time; if(i>=0)lastTouch=time; },
    cues(joining, waiting) { creatures.cues(joining, waiting); },
    note(v) { if (v === 'thunder') boltAt = time; creatures.note(v); scenery.note?.(v); },
    song(level, part, up = 0, peaks = 0) { full = clamp(level); section = part; rise += (up - rise) * .02; creatures.song(full, part, up, peaks); },
    get rows() { return creatures.rows; },
    placed(i) { return creatures.placed(i); },
    pair(a, b) { lastTouch = time; creatures.pair(a, b); },
    scatter(i) {
      lastTouch = time;
      const p = creatures.groupPos(i);
      if (p) remember(disturb, { p: [...p], t: time, s: 1.6 });
      creatures.scatter(i);
    },
    settle() { lastTouch = time; creatures.settle(); },
    hero(i) { lastTouch = time; creatures.feature(i); },
    attend(nx, ny) {
      if (map.zoom > .1) return;
      lastTouch = time;
      creatures.attend(cam, norm(sub(pointAt(nx, ny, 1), cam)));
    },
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
    setMix(layers, trims, parts) { mixState = { layers, trims, parts: parts ?? {} }; syncMix(mixState); },
    get close() { return focused; },
    focus(i) {
      if (focused !== i) {
        contactAt=time;fromZoom=zoom;focusStart=time;
        still=matchMedia('(prefers-reduced-motion: reduce)').matches;
        creatures.still=still; creatures.nearer=0;
      }
      focused = i >= 0 && creatures.groupPos(i) ? i : -1;
      lastTouch = time;
    },
    stats: () => ({
      level: pace.tier, crisp: pace.crisp, frameMs: pace.frameMs, width: drawnWidth, height: drawnHeight, fps: pace.fps,
      gpuMs: timer?.ms, samples: post.msaa?.count ?? 0, scenery: { ...scenery.counts(), ...fx.counts(), baitfish: activeStage ? Math.round(180 * QUALITY[level].detail) : 0 }, animals, maxAnimals, groups: creatures.groups.length, medianMs: median(intervals), medianCpuMs: median(costs) }),
    get stage() { return activeStage?.id ?? ''; },
    inspect(kind, y) { dragYaw = y ?? 0; dragPitch = 0; zoomTo = 0; world.focus(kind === 'none' ? -1 : 0); },
    destroy() {
      world.stop();
      canvas.removeAttribute('data-reef-light');
      waveTile?.destroy(); relief?.destroy(); shafts?.destroy(); shadows.destroy(); creatures.freeDepth(); timer?.destroy();
      bait.destroy(); scenery.destroy(); creatures.clear(); splash.destroy(); lights.destroy(); fx.destroy(); post.destroy(); map.destroy();
      gl.deleteProgram(reliefProgram.prog);
      gl.deleteProgram(waveProgram.prog);
      gl.deleteTexture(noise);
      if(reefSky) gl.deleteProgram(reefSky.prog);
      gl.deleteProgram(backdrop.prog);
      gl.deleteVertexArray(emptyVao);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
  // The first reef frame doesn't need the coast, aurora or legacy skies.
  // Link those alongside the swimmers before allowing a dive.
  const fullSky = () => program(gl, FULLSCREEN_VS, BACKDROP_FS, 'backdrop');
  if (!firstReef) backdrop = fullSky();
  else {
    reefSky = program(gl,FULLSCREEN_VS,BACKDROP_FS.replace('#version 300 es','#version 300 es\n#define REEF_PASS'),'reef sky');
  }
  // The reef geometry creates no further programs. Vents in other
  // realms may enqueue a plume shader, so finish those builds first.
  const terrain = scenery.prepare(() => rebuild(true));
  if (!firstReef) await terrain;
  const reefReady = reefLinks();
  const animalLinks = linkBatch(gl);
  creatures = new Creatures(gl);
  if (firstReef) backdrop = fullSky();
  scenery.prepareTerrain(!firstReef);
  fx = new Fx(gl, 9000);
  // Start work now, but defer even a synchronous fallback status check
  // until after the first complete reef has been presented.
  gl.flush();
  await Promise.all([reefReady, terrain]);
  // Without an explicit starting scene leave the loading artwork visible
  // until the caller has had a chance to supply the real selection.
  const preview = !!(host.scene?.realm || host.scene?.mode);
  if (preview) frame(performance.now(), true);
  host.onReefFrame?.();
  // Present a complete reef while the remaining links finish.
  await frameNow();
  await frameNow();
  say('Waking the animals…', 0.6);
  await animalLinks(() => {
    if (preview && frozen === null) frame(performance.now(), true);
  });
  last=0;
  rebuild();
  say('Ready', 1);
  return world;
}

export default createWorld;
