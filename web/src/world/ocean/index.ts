// The one ocean: the forest in the west, the reef in the east, the light above, the hollows below, and no wall anywhere between them.
// You ride through it as you like. It plugs in where the ride does (World, RideView), so the music, the timer and every page stay the same.
import type { World, WorldHost, WorldLights, WorldSceneInput } from '../index';
import { noiseLattice, units } from '../gl';
import type { V3 } from '../math';
import { controls, everyFrame, FramePace } from '../pace';
import { current, habitats, plantBed, sunRest, tintWorld } from './ecology';
import { TideInk } from '../tide';
import type { Spot } from '../ride';
import { curves } from '../ride/curves';
import { Contact, inView, Resolution } from './performance';
import { opening, quiet } from './opening';
import { apply, clouds, compile, forget, type GL, nextFrame, type Paint, turn, use, type Value } from '../ride/gl';
import { agility } from '../ride/helm';
import { Lens, Mist } from '../ride/lens';
import { type Beat, Pace } from '../ride/pace';
import { realm as SKY } from '../ride/realms/clouds';
import { realm as KELP } from '../ride/realms/kelp';
import { realm as REEF } from '../ride/realms/reef';
import { SHARED } from '../ride/shaders';
import { clamp, ease, mix, palette, type Palette } from '../ride/sky';
import { Spray, type Trail } from '../ride/spray';
import { type Body, type Need, Workshop } from '../ride/workshop';
import { Above, PELT } from './above';
import { Isles, sunOver } from './aloft';
import { Ages, ageOf, STAGE } from './ages';
import { BODIES, paintRain, paintWeather } from './bodies';
import { cruiseAt, MAX_ROLL, Voyage } from './passage';
import { Drive, type Pillar, type Stick } from './drive';
import { Depths, Eye, realmOf, slide, stirOf, tones, under } from './below';
import { ARCHES, around, Ground, homesFrom, isOf, type Kind, KINDS, PLACES, PLANT, songAt, type Stand, UP, wayTo } from './ground';
import { CLOUDS, layerOf } from './layers';
import { GAIT_VS, gaitOf, hubsOf } from './gaits';
import { Glass } from './glass';
import { HOME_RIDE, RIDES, type Species } from './kinds';
import { type Animal, CAST, dress, KIND, Life, pose, seen } from './life';
import { dayAt, duskAt, evening, lightUnder, moonlit } from './light';
import { Play } from './play';
import { Rider } from './rider';
import { between, Steed } from './steed';
import type { OceanView } from './view';
import { isSound, type SeaMix } from './heard';
import { effects, INSTRUMENTS, PLAYERS, skyWorld } from './ensemble';
import type { Thing } from './view';
import { rained, Weather } from './weather';
import { grows, VISTAS, shoreOf, vistaOf, setting } from './vista';
import { WORDS, Words } from './words';
import { endless, PLANTS, RING, ringsOf, SHADERS } from './water';
import { CROSS, crossing, onGlass, share, type Sight, sightOf, SPOTS, Whole } from './whole';

export type { Heard, OceanView } from './view';

const F = 1.62, PITCH = Math.atan(.20 / F), DEG = Math.PI / 180;
const ENDLESS = Object.fromEntries(Object.entries(SHARED).map(([k, [vs, fs]]) => [k, [endless(vs), endless(fs)]])) as { [K in keyof typeof SHARED]: [string, string] };
const viewOf = (down: number, roll: number, aside = 0) => { const c = Math.cos(down), s = Math.sin(down), a = Math.cos(roll), b = Math.sin(roll), p = Math.cos(aside), q = Math.sin(aside); return [p * a - q * b * s, p * b + q * a * s, -q * c, -b * c, a * c, s, q * a + p * b * s, q * b - p * a * s, p * c]; };
const QUARTER = [.36, .10, -.16, -.42];
/** Pixels per point of the scene, how far things stand, how many small ones swim, pixels per point of the glass. */
const TIERS = [[2, 58, 1, 2], [1.8, 50, .8, 1.8], [1.35, 40, .55, 2], [1, 32, .35, 1.7]] as const;
const BUDGET = [150e6, 80e6, 60e6, 40e6];
const INK: Trail = { bit: 'puff', c: [.05, .045, .075], size: .27, life: 3, rise: .02, solid: .62 }, GLINT = stirOf([0, 1, 0, 0])!;
const JOY: Trail = { bit: 'spark', c: [1, .70, .32], size: .045, life: 2.4, rise: .10 };
/** The short side of the clouds, in pixels, by how well the device keeps up. */
const CLOUDY = [340, 300, 235, 165];
const YOU = .50, VEIL = .35;
/** How far the eye really goes back; further out the whole ocean comes into the picture (whole.ts). */
const PULLED = 21;
const NONE2 = [0, 0], NONE3 = [0, 0, 0], NONE4 = [0, 0, 0, 0], /** In the first ages none of today's families is there yet (amount() in life.ts). */ UNBORN = [-1, -1, -1, -1];
/** Seen from far out nothing smaller than this is planted, in half-heights of the glass. */
const SPECK = .010;
const wrap = (a: number) => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));
const homeAt = (song: string) => PLACES[song]?.home ?? 'reef';

export async function createOcean(canvas: HTMLCanvasElement, host: WorldHost & { exhibit?: { band: number; angle: number; speed: number; zoom: number; ready(): void } }): Promise<World & { ride: OceanView }> {
  const maybe = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'low-power' });
  if (!maybe) throw new Error('no-webgl2');
  const gl: GL = maybe, say = (text: string, f: number) => host.progress?.(text, f);
  const half = !!(gl.getExtension('EXT_color_buffer_float') ?? gl.getExtension('EXT_color_buffer_half_float'));
  gl.getExtension('OES_texture_float_linear');
  let lost = false, running = false, raf = 0;
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; running = false; cancelAnimationFrame(raf); host.onLost?.('lost'); });
  say('Diving in…', .15);
  await nextFrame();
  const info = gl.getExtension('WEBGL_debug_renderer_info'), soft = /swiftshader|llvmpipe|software/i.test(String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)));
  const phone = /iPhone|iPad|Android|Mobile/i.test(navigator.userAgent) || Math.min(screen.width, screen.height) < 700;
  const best = clamp(Math.round(host.level ?? (soft ? 3 : phone ? 1 : 0)), 0, 3), pace = new FramePace(best, host.level != null), lattice = noiseLattice(gl);
  const meter = new URLSearchParams(location.search).has('measure')
    ? new (await import('./meter')).OceanMeter(gl) : undefined;
  const contact = new Contact(), resolution = new Resolution();
  let pixels = TIERS[best][0] as number;
  const voyage = new Voyage(host.scene?.song ?? host.scene?.mode ?? 'focus', host.oceanWorld);
  let time = 0, at = voyage.at;
  const shop = new Workshop(gl, { twice: best < 2, budget: BUDGET[best], clock: () => time, live: () => running || document.hidden || document.documentElement.hasAttribute('data-still') }), bodies = shop.bodies;
  // The animal you sit on is yours: it takes you everywhere, until you choose another one.
  // A sky visit borrows its carrier. The stored mount is always aquatic.
  const skyMounts = RIDES.map(({ id, name, home }) => ({ id, name, home }));
  const seaMounts = skyMounts.filter(r => r.id !== 'albatross');
  let waterRide = host.mount && host.mount !== 'albatross' ? host.mount : skyWorld(at) ? '' : HOME_RIDE[at];
  let me = new Steed(skyWorld(at) ? 'albatross' : waterRide), chosen = '', small = me.ride.size, smallWas = small, needed: ReadonlySet<string> = new Set(), seat0: V3 | null = null; const spent = new Set<string>(), rider = new Rider();

  const firstBody = (id: string): Need => ({ id, details: [.26],
    fit: { most: 6800, along: .65, below: .5, slim: 2.2 }, wide: 260 });
  const firstRider: Need = { id: 'rider', details: [.4], wide: 110 };
  const portrait = host.exhibit && KIND[CAST[at][host.exhibit.band].kind];
  if (portrait) {
    if (!portrait.glass) shop.prime([firstBody(portrait.body)]);
  } else shop.prime(me.kind.glass ? [firstRider] : [firstBody(me.kind.body), firstRider]);
  const none = gl.createVertexArray()!, above = new Above(gl, none, half), isles = new Isles(gl, none);
  const firstSky = skyWorld(at);
  const plan = opening(homeAt(at), best, ENDLESS, { ...rained(SHADERS),
    body: [GAIT_VS, PELT], hollow: [GAIT_VS, 'void main(){}'] });
  let grain!: Float32Array;
  const [paint, noise] = await Promise.all([compile(gl, plan.first), clouds(gl, a => { grain = a; }),
    firstSky ? above.load() : undefined]);
  const shared = paint;
  performance.mark('sea-programs');
  say('Diving in…', .7);
  const ground = new Ground(grain), drive = new Drive(), life = new Life(), swim = new Pace(), spray = new Spray(gl), depths = new Depths(gl), glassy = new Glass(gl, gl.createVertexArray()!, () => depths.glassy());
  const play = new Play(life, (t) => ocean.onTune?.(t));
  ground.world = at; drive.enter(at, ground); life.play(at);
  const edged = !soft || best < 3, lens = new Lens(gl, shared, half, edged), mist = new Mist(gl, shared, none), calmly = matchMedia('(prefers-reduced-motion: reduce)');
  let little: Lens | undefined;
  const whole = new Whole(gl, none);
  const pending = new Set<string>();
  function more(sources: Record<string, [string, string]>) {
    const batch: typeof sources = {};
    for (const id in sources) if (!pending.has(id) && !paint[id]) {
      pending.add(id);
      batch[id] = sources[id];
    }
    if (!Object.keys(batch).length) return;
    void compile(gl, batch).then(result => {
      if (!lost) Object.assign(paint, result);
    }).catch(error => {
      for (const id in batch) pending.delete(id);
      if (!lost) console.warn('ocean', error);
    });
  }
  function background() {
    if (lost || portrait) return;
    // The first drawing and the rough coat have priority over other scenes.
    const { blade, stem, ...local } = plan.later;
    more(local);
    if (blade && stem && homeAt(at) === 'kelp') more({ blade, stem });
    quiet(() => {
      if (lost) return;
      more(BODIES);
      quiet(() => {
        if (lost) return;
        void above.load().then(() => { if (!lost) return whole.load(); })
          .catch(error => { if (!lost) console.warn('ocean sky', error); });
      });
    });
  }
  function mapPosition(): readonly [number, number] {
    const a = SPOTS[at];
    if (!voyage.destination) return a;
    const b = SPOTS[voyage.destination], t = ease(voyage.fraction);
    return [mix(a[0], b[0], t), mix(a[1], b[1], t) - .04 * Math.sin(Math.PI * t)];
  }
  let sight_: Sight = sightOf(0, [.5, .5], [.5, .55]);

  // ---- who and what has to be made, the nearest first
  let ensemble: SeaMix | undefined;
  function assignSounds() {
    life.sounds = effects(skyWorld(at), ensemble?.color ?? 'pink', ensemble).filter(s => s.level > .01);
  }
  assignSounds();
  let openingShot = true;
  let homes: string[] = [], farGo = 0;
  let lastSea = '', requestedMount = '', requestedChange = '', requestedNext: string | undefined, requestedMap = false;
  let requestedSounds: typeof life.sounds, fromAir = false;
  const want = () => {
    if (openingShot || portrait) return;
    const out_ = farGo > .1, next = KIND[life.coming ?? ''], air = drive.aloft && drive.y > UP+8;
    if (lost || lastSea === at && requestedMount === me.ride.id && requestedChange === chosen &&
      requestedNext === life.coming && requestedMap === out_ && requestedSounds === life.sounds && air === fromAir) return;
    lastSea = at; requestedMount = me.ride.id; requestedChange = chosen;
    requestedNext = life.coming; requestedMap = out_; requestedSounds = life.sounds; fromAir = air;
    homes = homesFrom(ground, drive.x, drive.aloft ? drive.y : Math.min(drive.y, UP), drive.z);
    if (homes.includes('kelp') && !paint.blade) more({ blade: SHADERS.blade, stem: SHADERS.stem });
    const high = Math.min(2400, Math.max(canvas.clientWidth, canvas.clientHeight, 400) * Math.min(TIERS[best][0], devicePixelRatio || 1)), metre = F / 4.75 * high / 2, lite = best > 1, { along, below } = { along: .65, below: .5 }, out: Need[] = [];
    const near = (size: number, most: number) => Math.round(clamp(size * metre * 1.05, 110, most));
    for (const k of [me.kind, ...chosen ? [KIND[chosen]] : []]) if (!k.glass) out.push({ id: k.body, details: [.6, .16], fit: { most: lite ? 26000 : 48000, along, below, slim: 2.2 }, wide: Math.round(clamp(small * metre * 1.3, 420, 1800)), rough: firstBody(k.body) });
    out.push({ id: 'rider', details: [lite ? .7 : 1], wide: Math.round(clamp(YOU * metre * 2.3, 130, 420)), rough: firstRider });
    const pal = (k: Species): Need[] => k.glass || out.some((n) => n.id === k.body) ? [] : [{ id: k.body, details: [k.size > 2.4 ? .2 : .22, .11], fit: { most: k.many > 2 ? lite ? 2400 : 4400 : k.size > 2.4 ? lite ? 8000 : 14000 : lite ? 6000 : 10000, along: .8, below, slim: 2.2 }, wide: near(k.size, k.many > 2 ? 300 : k.size > 2.4 ? 760 : 560) }], pals = (CAST[at] ?? CAST.focus).map((f) => pal(KIND[f.kind])), past = next ? pal(next) : [];
    const stands = (home: string) => [...KINDS, PLANT].filter((k) => isOf(k, [home]) && grows(at, k)).map((k): Need => { const id = k.as ?? k.id, kelp = id.startsWith('kelp'), low = /^(coral|deep|moon|lantern|great|night|sleep|fire|ice|whale|weed|grass)/.test(id); return { id, details: /^coral-(terrace|fan|leather)/.test(id) ? [1, 0] : id === 'coral-pillar' ? [.45, .04] : VISTAS[at] && k.size[1] > 8 ? id === 'lantern-tree' ? [.75, .26] : [1, .4] : low ? k.size[1] > 12.5 ? (id === 'fire-chimney' ? [.37, .06] : [.7, .14]) : [.32, .04] : [kelp ? .3 : 1, kelp ? .01 : 0], fit: { below: .6 }, wide: Math.round((k.paint ?? 420) * clamp(high / 1519 * .85, .4, 1)), most: lite ? 4e5 : 9e5 }; });
    if (skyWorld(at)) out.push(...isles.needs(at, high, lite));
    out.push(...pals.flat(), ...homes.slice(0, 1).flatMap(stands), ...past, ...homes.slice(1).flatMap(stands));
    for (const { kind } of life.sounds!) if (KIND[kind]) out.push(...pal(KIND[kind]));
    if (out_) out.push(...CROSS.flatMap((c) => pal(KIND[c.id])));
    needed = new Set(out.map((n) => n.id)); shop.want(out); shop.keep(new Set([...out.map((n) => n.id), ...life.all.map((a) => a.kind.body)]));
  };
  const made = (k: Species) => k.glass ? glassy.ready : bodies.has(k.body), present = () => made(me.kind) && bodies.has('rider');

  // ---- how everything stands now, and where it is going
  /** The light of the forest: that of the place you are in, or of the one that begins next to you. */
  const heavens = () => layerOf(at) === 'sky' ? at : Object.keys(PLACES).filter((k) => PLACES[k].home === 'sky').sort((a, b) => Math.hypot(...wayTo(a, drive.x, drive.z)) - Math.hypot(...wayTo(b, drive.x, drive.z)))[0];
  above.over(heavens(), true);
  const greens = () => { const id = homeAt(at) === 'kelp' ? at : Object.keys(PLACES).filter((k) => PLACES[k].home === 'kelp').sort((a, b) => Math.hypot(...wayTo(a, drive.x, drive.z)) - Math.hypot(...wayTo(b, drive.x, drive.z)))[0]; return KELP.places[id].stops ?? KELP.stops; };
  let here = 0, last = 0, asp = 1, maxFps = 30, sunH = .56, sunGo = .56, dark = 0, darkGo = 0, drift = 0, stick: Stick | null = null, hold: Stick = { x: 0, y: 0 };
  const gaze = new Eye();
  let go = 0, run = 0, full = .5, fullGo = .5, far = 0, V = viewOf(PITCH, 0), roll = 0, kel = ground.leaves(drive.x, drive.z), look = [0, 0, 0, 0], arrive = 0, eyeY = 2, down = PITCH, lift = 0, wet = !drive.dry, day = dayAt(new Date().getHours()), dayGo = day, hour = new Date().getHours(), looked = 0;
  let highlighted: number | null = null;
  let watched: Animal | undefined, watchedTo = 0;
  let arc: V3 = [0, 0, 0], sit = { M: turn(Math.PI / 2, 0, 0), bow: [0, 0] as readonly number[] }, slidX = 0;
  let holds: readonly string[] = INSTRUMENTS;
  let calm = 0, calmGo = 0, breath = 0, rest = 0, restGo = 0, ring = [0, 0, 0, 0], tilt = [0, 0], tiltGo = [0, 0], light = .56, beat: Beat | undefined, levels: readonly number[] = [1, 1, 1, 1];
  let menu = 0, menuFrom = 0, menuGo = 0, menuT = 1, owed = 0, tint = greens(), tintOld = tint, blend = 1;
  let realm = realmOf(0, 0, 0), iced = 0;
  const glow = [0, 0, 0, 0], music = [0, 0, 0, 0], notes = [0, 0, 0, 0, 0], trail: { x: number; y: number; t: number }[] = [];
  let finger: [number, number] | null = null, lantern: Spot = { x: 0, y: -.2, r: .1 }, sunAt: Spot = { x: .3, y: .5, r: .2 }, cam: V3 = [0, 1.95, 5.1], body = { C: [0, -.42, 0] as V3, M: turn(Math.PI / 2, 0, 0), S: small };
  // A page that holds the sun: where, and how firmly, 0..1.
  let held: Parameters<NonNullable<OceanView['hold']>>[0] = null, hung = { x: 0, y: .4 }, grip = 0;
  const back = (v: readonly number[]): V3 => [0, 3, 6].map((c) => V[c] * v[0] + V[c + 1] * v[1] + V[c + 2] * v[2]) as V3;
  const ray = (x: number, y: number): V3 => { const l = Math.hypot(x / F, y / F, 1); return back([x / F / l, y / F / l, -1 / l]); };
  const wake = () => contact.wake();
  const glass = (w: readonly number[]) => { const v = apply(V, w.map((x, i) => x - cam[i])), z = -v[2]; return [v[0] * F / z, v[1] * F / z, F / z]; };
  const backOf = () => me.ride.back ?? bodies.get(me.body)?.top(me.ride.seat) ?? .1;

  // ---- what stands around you, looked up again as you swim on, one kind with every picture
  const moved = new Set<string>();
  const kinds = [...KINDS, PLANT], stands = new Map<string, { x: number; z: number; r: number; from: number; all: Stand[] }>(), pillars: Pillar[] = [];
  let turnOf = 0;
  const reachOf = (k: Kind, sight: number, dist: number) => { const most = k.size[1] * F / SPECK; return (k.home === 'deep' || k.home === 'fire' ? .8 : 1) * Math.min(most, sight + Math.max(0, dist - 6) * 1.25, k.cell < 4 ? 70 : 170); };
  function survey(k: Kind, sight: number, dist: number, all = false): boolean {
    // What belongs to another water is let go; what comes back grows, it never jumps in.
    if (!isOf(k, homes) || !grows(at, k)) { stands.delete(k.id); return false; }
    const r = reachOf(k, sight, dist), had = stands.get(k.id), step = 5 + r * .04;
    if (!all && had && Math.hypot(had.x - drive.x, had.z - drive.z) < step && had.r >= r + step && had.r < (r + step) * 1.6) return false;
    const it = had ?? { x: 0, z: 0, r: 0, from: all ? -9 : time, all: [] };
    // Everything that comes into sight before the next look is there already.
    it.x = drive.x; it.z = drive.z; it.r = r + step * 1.5; around(ground, k, it.x, it.z, it.r, it.all); stands.set(k.id, it);
    // The great things along your way stand alone, and the way itself is free: what the dice have put there makes room. Whoever you can
    // see already stays, and what has gone stays away, so nothing ever vanishes before your eyes.
    const great = !!VISTAS[at] && k.size[1] > 8;
    if (great || k.size[1] > 1.8 && !k.wall && !k.id.endsWith('arch')) for (let i = it.all.length - 1; i >= 0; i--) {
      const q = it.all[i], key = `${k.id} ${q.x.toFixed(1)} ${q.z.toFixed(1)}`; if (q.s < 1.3) continue;
      if (!moved.has(key)) { if (Math.hypot(q.x - drive.x, q.z - drive.z) < 22 && had || !(great ? drive.passage.crowds(q.x, q.z, 13 + q.s * .5, 5.5 + .62 * q.s) : drive.passage.crowds(q.x, q.z, 0, 1.3 + .42 * q.s))) continue; moved.add(key); }
      it.all.splice(i, 1);
    }
    const beside = VISTAS[at]?.wayside; if (beside) drive.passage.sights.forEach((p, i, all_) => {
      // The first way begins where you were set down.
      const o = all_[i - 1] ?? (p.index || !VISTAS[at]?.shore ? undefined : { ...PLACES[at], index: 5 }); if (!o || Math.hypot(p.x - drive.x, p.z - drive.z) > it.r + 60) return;
      const dx = p.x - o.x, dz = p.z - o.z, long = Math.hypot(dx, dz) || 1, s = dx / long, c = -dz / long;
      beside(k.id, o.index, long, (side, on, size, turned = 0) => { const X = o.x + side * c + on * s, Z = o.z + side * s - on * c; it.all.push({ x: X, z: Z, y: ground.land(X, Z) - .03 * size, a: turned, s: size, id: (o.index * .618 + Math.abs(side * .13)) % 1, t: 0 }); });
    });
    // A landmark belongs to a point on the seabed, never to the camera.
    for (const point of drive.passage.sights) {
      const { x, z, angle, index } = point;
      if (Math.hypot(x - drive.x, z - drive.z) > it.r || index % 3 === 2 && !VISTAS[at]) continue;
      const add = (side: number, distance: number, size: number, turned = 0) => {
        const X = x + side * Math.cos(angle) + distance * Math.sin(angle);
        const Z = z + side * Math.sin(angle) - distance * Math.cos(angle);
        it.all.push({ x: X, z: Z, y: ground.land(X, Z) - .03 * size, a: turned - angle,
          s: size, id: (index * .618 + Math.abs(side * .13)) % 1, t: 0 });
      };
      if (!VISTAS[at] || k.id !== habitats[at].landmark) plantBed(habitats[at], k.id, index, k.size[1], add);
      const own = VISTAS[at]?.garden; if (own) { own(k.id, index, add); continue; }
      if (k.id === 'arch' || k.id === 'deep-arch' || k.id === 'ice-arch') {
        // A short arch on a shallow shelf cannot safely span the route.
        // Keep the opening to one side rather than squeezing the lens.
        const shallow = k.id === 'arch' && (UP - .6 - ground.land(x,z)) / .83 < 16.5;
        add(index % 3 || shallow ? 17 : 0, 0, 18 + 1.4 * Math.sin(index * 1.6));
      } else if (k === PLANT || k.id === 'fire-chimney') {
        for (const sign of [-1, 1]) for (let i = 0; i < 4; i++)
          add(sign * (4 + .45 * i), i * 2 - 3, (k === PLANT ? 1.25 : 11) * (1 + .15 * Math.cos(i + index)));
      }
    }
    // An exposed crown would read as an island during a leap.
    // Scale both the visible arch and its collision volume together.
    // Forget the side taken by kelp that has left the surveyed patch.
    if (k === PLANT && sides.size) {
      for (const id of sides.keys()) if (!it.all.some(q => q.id === id)) sides.delete(id);
    }
    if (k.id === 'arch' || ARCHES.includes(k.id)) for (const arch of it.all)
      arch.s = Math.min(arch.s, Math.max(1, (UP - .6 - arch.y)/.83));
    return true;
  }
  const surveyAll = (sight: number, dist: number) => { if (moved.size > 6000) moved.clear(); for (const k of kinds) survey(k, sight, dist, true); };
  function rocks(): void {
    pillars.length = ground.moons.length = ground.arches.length = ground.columns.length = 0;
    for (const id of ['arch', 'ice-arch', 'deep-arch', 'ice-gate', 'fire-gate', 'night-bower', ...ARCHES]) {
      for (const q of stands.get(id)?.all ?? []) {
        if (Math.hypot(q.x - drive.x, q.z - drive.z) > 28) continue;
        ground.arches.push(q);
        // One that reaches up to the light, met from above: there is no way over it, so the way leads round it.
        if (drive.y < UP && drive.y > q.y + q.s * .5 && q.y + q.s * .77 + 1.5 > UP - 1.1) pillars.push({ x: q.x, z: q.z, r: q.s * .3, top: q.y + q.s * .8 });
        for (const sign of [-1, 1]) {
          const side = sign * .465 * q.s;
          pillars.push({ x: q.x + Math.cos(q.a) * side, z: q.z - Math.sin(q.a) * side, r: q.s * .205, top: q.y + q.s * .72 });
        }
      }
    }
    for (const id of ['moon-gate', 'great-ring']) for (const q of stands.get(id)?.all ?? []) {
      if (Math.hypot(q.x - drive.x, q.z - drive.z) > 34) continue;
      ground.moons.push(q);
      for (const [at_, r, top] of [[.36, .115, .84], [-.375, .07, .45]]) pillars.push({ x: q.x + Math.cos(q.a) * at_ * q.s, z: q.z - Math.sin(q.a) * at_ * q.s, r: r * q.s, top: q.y + q.s * top });
    }
    for (const k of KINDS) if (k.thick) for (const s of stands.get(k.id)?.all ?? []) if (Math.abs(s.x - drive.x) + Math.abs(s.z - drive.z) < 26 && s.s > 2) pillars.push({ x: s.x, z: s.z, r: s.s * k.thick, top: s.y + s.s * (k.thick < .3 ? .95 : .5) });
    if (drive.aloft) isles.pillars(pillars, drive.x, drive.z);
    for (const q of stands.get('coral-wall')?.all ?? []) if (Math.hypot(q.x - drive.x, q.z - drive.z) < 40) for (let i = -3; i <= 3; i++) pillars.push({ x: q.x + Math.cos(q.a) * i * .17 * q.s, z: q.z - Math.sin(q.a) * i * .17 * q.s, r: .15 * q.s, top: q.y + .6 * q.s });
    ground.columns.push(...pillars);
  }
  // ---- sheets of small fish: some out in the open, some at home over the great rocks
  const lifted = [0,0,0,0], mounted: V3 = [0,0,0];
  const nursery = ['coral-arch','coral-terrace','coral-needle','pinnacle','boulder','kelp-boulder','bommie'];
  const sheets = [0, 1, 2].map((i) => ({ p: [drive.x + (i - 1) * 9, .8 + i * .7, drive.z - 12 - i * 9] as V3, way: i * 2.1, seed: i * 1.7, scare: 0 }));

  // ---- words of light
  const words = new Words(gl), lights: WorldLights = {
    put(u, v, group, wait = 0) { wake(); words.put(u, v, group, time + wait, asp, 2 / Math.max(1, canvas.clientHeight)); },
    wipe() { words.wipe(); }, letGo(tell) { wake(); words.letGo(time, tell); },
    breathe(b) { calmGo = b === null ? 0 : 1; if (b !== null) breath = b; wake(); },
    sink() {},
  };
  // ---- the sea is the mix (weather.ts), and the Journey of Life (ages.ts)
  const weather = new Weather(), ages = new Ages();
  /** The clock of the water: it stands nearly still while a breath is held. */
  const parcel = new Float32Array(4);
  let timed = false, settling = 0;
  let tide = 0, stirs = 1, breathed = 0, morning = 0;
  function scene_(s: WorldSceneInput): void {
    const age = ageOf(s.mode); weather.outside(age < 0 ? s.weather : undefined, age < 0 ? clamp(((s.night ?? 0) - .25) / .6) : 0); morning = age < 0 ? 0 : clamp((.92 - (s.night ?? .92)) / .75);
    if (!ages.set(age, Math.hypot(drive.x - STAGE.x, drive.z - STAGE.z, drive.y))) return;
    wake(); (ocean as { guests?(list: readonly string[] | null): void }).guests?.(ages.guests); if (age < 0) { home = s.realm ?? null; return; }
    journeyFrom ??= at; drive.goal = null; drive.going = null; host.onArrive?.(s.realm ?? '', ages.name ?? '');
  }
  /** Back in your own sea: said once the last of the Journey has gone out of the picture. */
  let home: string | null = null, journeyFrom: string | null = null;
  function live(dt: number): void {
    const rate = Math.abs(breath - breathed) / dt; breathed = breath; stirs = toward(stirs, mix(1, clamp(.10 + rate * 5), calm), dt * 3); tide = (tide + dt * stirs * (1 - .72 * settling)) % 3600;
    weather.step(dt, { music, beat: beat?.beat, calm, breath });
    if (ages.step(dt, morning)) ocean.put!({ x: STAGE.x, z: STAGE.z, y: STAGE.y, way: STAGE.way });
    if (home && ages.much <= 0) { host.onArrive?.(home, ''); home = null; if (journeyFrom) { arriveIn(journeyFrom); journeyFrom = null; } }
    if (words.any) words.step(time);
  }
  // ---- the water under an open page
  const ink = new TideInk(gl), scene = gl.createTexture()!, pool = { prog: shared.pool.p, u: Object.fromEntries(Object.entries(shared.pool.u).map(([k, [a]]) => [k, a])), use() { gl.useProgram(shared.pool.p); } };
  let sceneSize = 0;
  pool.use(); gl.uniform1i(pool.u.uTide, units.uTide); gl.uniform1i(pool.u.uScene, 0);
  function page(w: number, h: number) {
    const look_ = controls.look, W = canvas.clientWidth, H = canvas.clientHeight;
    if (!look_ || Math.min(look_.heights[0], look_.heights[64], look_.heights[127]) > H + 8) return;
    forget(gl); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, scene);
    if (sceneSize !== w * 1e5 + h) {
      sceneSize = w * 1e5 + h;
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB8, w, h, 0, gl.RGB, gl.UNSIGNED_BYTE, null);
      for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    }
    gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 0, 0, w, h);
    gl.disable(gl.BLEND); pool.use(); ink.set(pool, look_, W, H);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, scene); gl.uniform1i(pool.u.uScene, 0); gl.uniform1f(pool.u.uTime, time % 600); gl.uniform1f(pool.u.asp, asp);
    gl.bindVertexArray(none); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  const toward = (a: number, b: number, k: number) => a + (b - a) * Math.min(1, k);
  /** Metres from you to the eye: close behind you, or so far out that the whole sea lies below. */
  const distOf = () => (4.75 + .9 * swim.fast + .5 * full + .12 * swim.push * (1 - swim.fast)) * (far > 0 ? Math.exp(far * 4.3) : 1 + .30 * far) * gaze.tight;

  function localCarrier() {
    if (!skyWorld(at) && !waterRide) waterRide = HOME_RIDE[at];
    const next = skyWorld(at) ? 'albatross' : waterRide;
    if (next !== me.ride.id) {
      me = new Steed(next);
      small = smallWas = me.ride.size;
      chosen = '';
      seat0 = null;
      arrive = 0;
    }
    // A new local coordinate frame opens behind the map. Nothing from
    // the old depth should be drawn at the same coordinates in the air.
    life.all.length = 0;
  }

  function arriveIn(id: string) {
    here = 0;
    at = voyage.at = ground.world = id;
    drive.enter(at, ground);
    wet = !drive.dry;
    localCarrier(); life.play(at); assignSounds();
    kel = ground.leaves(drive.x, drive.z);
    tint = tintOld = greens();
    blend = 1;
    above.over(heavens(), true);
    stands.clear(); moved.clear();
    lastSea = '';
    want();
    surveyAll(TIERS[pace.tier][1], distOf());
  }

  function move(dt: number) {
    if (voyage.advance(dt, far > .89 && whole.ready)) {
      arriveIn(voyage.at);
      ocean.onPlace?.(at);
      farGo = 0;
    }
    time += dt; here += dt; blend = Math.min(1, blend + dt / 5);
    const still = calmly.matches ? .35 : 1;
    if (present()) {
      if (!arrive && !performance.getEntriesByName('carrier-ready').length) performance.mark('carrier-ready');
      arrive = Math.min(1, arrive + dt / 1.55);
    }
    // The hour gives the light, and the time that is left takes it away.
    if (time > looked) { looked = time + 20; const d = new Date(); hour = d.getHours() + d.getMinutes() / 60; dayGo = dayAt(hour); } day = toward(day, dayGo, dt * .1);
    sunH = toward(sunH, held ? held.light : sunGo, dt * (held ? 9 : 2.4)); grip = held ? toward(grip, 1, dt * 5) : Math.max(0, toward(grip, -.01, dt * 3)); dark = toward(dark, held?.dark ? 1 : darkGo, dt * .5); light = (1 - dark) * lightUnder(day, sunH, hour) * mix(1, .30, VISTAS[at] ? settling : 0);
    full = toward(full, fullGo, dt * 1.6); far = toward(far, farGo, dt * 3.2);
    if (menuT < 1) { menuT = Math.min(1, menuT + dt / VEIL); menu = mix(menuFrom, menuGo, ease(menuT)); }
    calm = toward(calm, calmGo, dt * 1.5); if (calm < .002) calm = 0;
    settling = toward(settling, Math.max(dark, sunRest(sunH, timed)), dt * .59);
    current(parcel, tide, full * (1 - settling));
    rest = toward(rest, Math.max(restGo, settling), dt * .7); if (restGo && rest > .97) restGo = 0;
    for (let i = 0; i < 4; i++) glow[i] *= Math.exp(-dt * .9);
    for (let i = 0; i < tilt.length; i++) tilt[i] = toward(tilt[i], tiltGo[i], dt * 5); ring[2] += dt * 4.2; ring[3] *= Math.exp(-dt * .55);
    // While a breath is held everything rests in the water.
    const flows = mix(1, .12 + .88 * stirs, calm) * (1 - .64 * settling);
    swim.step(dt * flows, beat, me.rate * (.75 + .5 * full), Math.max(rest, calm * .7));
    // The stream carries you: hardly at all when it is calm, and full it is a ride.
    const x0 = drive.x, y0 = drive.y, z0 = drive.z, way0 = drive.way;
    hold.x = toward(hold.x, stick?.x ?? 0, dt * 15); hold.y = toward(hold.y, stick?.y ?? 0, dt * 15);
    rocks();
    const sightBefore = drive.passage.latest;
    drive.step(dt, { stick: calmGo ? { x: 0, y: 0 } : stick ? hold : null, cruise: cruiseAt(full) * flows, size: small, beat: me.rate, song: at, floor: ground, pillars, still });
    if (drive.dry === wet) { wet = !wet; above.hit(drive.x, drive.z, Math.sin(drive.climb) * drive.speed, small, drive.way, drive.speed); if (wet) plunge(); }
    if (sightBefore !== drive.passage.latest) {
      for (const k of kinds) if (VISTAS[at] && grows(at, k) || k.id.endsWith('arch') || k === PLANT || k.id === habitats[at].landmark || k.id === habitats[at].undergrowth || k.id === 'fire-chimney') survey(k, TIERS[pace.tier][1], distOf(), true);
    }
    slide(ground, drive, small, dt, slidX);
    drive.limitStep(x0, y0, z0, dt);
    const speed = drive.speed, helm = drive.helm, turned_ = wrap(drive.way - way0);
    go = (go + dt * speed) % 1000; run += dt * speed * (1.2 + 1.5 * full);
    kel = toward(kel, ground.leaves(drive.x, drive.z), dt * 1.2);
    const rain = PLACES[at].home === 'kelp' ? KELP.places[at].look : NONE4; for (let i = 0; i < look.length; i++) look[i] = toward(look[i], rain[i], dt * .5);
    want();
    // The sun stays behind when you turn, and then comes after you: it is never lost.
    drift = clamp((drift + turned_) * Math.exp(-dt / 2.6), -.9, .9);
    while (trail.length && time - trail[0].t > .9) trail.shift();
    live(dt);

    // ---- your animal: it leans first, then it turns, and slides to that side of the picture
    const bob = mix(.09 * Math.sin(time * .55) * still, (breath - .45) * .95, calm), sway = Math.sin(time * .32) * still, k = calmly.matches ? .5 : 1, sharp = agility(small, me.rate), [mid, headFar, tailFar] = me.kind.flex;
    const dist = distOf(), close = clamp(1 - far * 3);
    slidX = Math.tan(.5 * Math.min(asp, .62) * helm.side / F * .62) * Math.min(dist, 8) * close;
    // The broad back planes into the return dive. Its momentum
    // carries it down more steeply than the line of the spine.
    const dive = ease(clamp((-drive.climb-.23)/.61)) * ease(clamp((drive.y-UP+6)/4));
    const angle = mix(drive.climb, .53*Math.tanh(drive.climb/.53), dive);
    const lean = mix(helm.bank, helm.head, .6), lie = -lean * (.42 + .34 * sharp) * k - helm.drift * .05 * k + .035 * sway, turned = helm.side * .34 + helm.drift * .03, nod = angle + .05 * Math.cos(time * .55) * still + calm * .08 * (breath - .5) + .022 * Math.cos(swim.stroke) * (1 - swim.fast * .6);
    arc[0] = headFar * helm.head * 1.25; arc[1] = tailFar * helm.tail * 1.35; arc[2] = mid;
    if (chosen && me.up >= 1 && arrive >= 1 && made(KIND[chosen])) change(turned, nod, lie);
    me.step(dt, { stroke: swim.stroke, reach: swim.reach, fast: swim.fast, full, rest: Math.max(rest, calm * .7), speed, turn: helm.head, sky: drive.dry }); small = between(smallWas, me);
    const coming = 1 - ease(arrive);
    body.C[0] = sway*.10 + slidX;
    body.C[1] = drive.y + bob - .30*rest + .035*swim.push*(1-.6*swim.fast) - .62*coming;
    body.C[2] = coming*.88;
    pose(turned,nod+me.nod,lie,body.M);
    body.S = me.ride.size;
    // You lean before it does, bend low when it is fast, and look after whoever you touched.
    const base = -helm.bank * (.30 + .24 * sharp) * k, face = watched && time < watchedTo ? life.of(watched.id) : life.visitor, to = face && seen(face.p, drive);
    rider.step(dt, { ask: stick ? hold.x : helm.head, lies: helm.bank, speed, fast: swim.fast, full, climb: angle, push: swim.push, rest: Math.max(rest, calm), still, look: to ? [Math.atan2(to[0] - body.C[0], -to[2]) - turned, -Math.atan2(to[1] - body.C[1] - .9, Math.hypot(to[0] - body.C[0], to[2]))] : null, turn: drive.rate });
    rider.wear.bow[1] += weather.leans(drive.way);
    pose(turned + rider.yaw, angle * .8 - .02 + rider.nod, base + rider.roll, sit.M);
    sit.bow = rider.wear.bow;

    // ---- the eye: behind you and a little above; it looks up when you rise and down when you dive
    // Lower the eye before the rider passes under the arch and keep it
    // down until the tail and camera have cleared the far edge.
    let shelter = 0;
    for (const q of ground.arches) {
      const dx = drive.x - q.x, dz = drive.z - q.z;
      const beside = Math.abs(Math.cos(q.a) * dx - Math.sin(q.a) * dz);
      if (beside < q.s * .4 && drive.y < q.y + q.s * .6)
        shelter = Math.max(shelter, ease(clamp((17 - Math.hypot(dx, dz)) / 9)));
    }
    const lofty = ease(clamp((drive.y - UP - 3) / 14)), near = Math.min(dist, PULLED), out = ease(clamp((near - 5) / 16)), from = mix(mix(23 - 16 * shelter, 27, lofty) * DEG - drive.climb * mix(.55, .06, lofty), 34 * DEG, out); if (!lift) lift = from;
    lift = toward(lift, from, dt * 2.4); roll = toward(roll, -helm.view * .075 * k * close, dt * 3);
    gaze.step(dt, ground, drive, drive.y, dist / gaze.tight, lift, far > .1 || drive.dry, slidX, Eye.least(small));
    const s = Math.sin(drive.way), c = Math.cos(drive.way), cz = body.C[2] * .4 + Math.cos(lift + gaze.rise) * near;
    // A breath lifts you in the picture; the eye comes along only half of the way.
    const lifted_ = bob * calm;
    let y = body.C[1] - lifted_ * .5 + .32 + Math.sin(lift + gaze.rise) * near;
    const ex = drive.x - s * cz, ez = drive.z + c * cz, /* over a stone, never up a whole wall */ under = Math.min(ground.land(ex, ez) + .7, y + 1.2 * close + 40 * (1 - close)); if (y < under) y = under;
    // It goes through the surface with you, quickly, and never stays in it.
    if (drive.jumping && above.ready && !drive.aloft) {
      // Let the lens meet the surface progressively. A hard constraint
      // on each side of the waterline would move the eye by 1.75 m.
      const through = ease(clamp((drive.y - UP + 1.9) / 3.8));
      const below = Math.min(y, UP - .73, Math.max(under, ground.roof(ex, ez) - .5));
      y = mix(below, Math.max(UP + .97, y), through);
    } else y = drive.dry && above.ready ? Math.max(y, UP + 1) : Math.min(y, UP - .75, Math.max(under, ground.roof(ex, ez) - .5));
    eyeY = eyeY === 2 && time < .1 ? y : toward(eyeY, y, dt * (far > .02 || Math.abs(farGo - far) > .02 ? 12 : 4));
    cam[0] = tilt[0]*1.6 - .25*helm.view*still*close; cam[1] = Math.max(under-.2,eyeY); cam[2] = cz;
    // Whatever moves here: the eye is never in the rock or the ice, and never behind it.
    if (close > .9 && !drive.dry) { const at = gaze.held(ground, drive, body.C[1] + .3, [cam[0], cam[1] - body.C[1] - .3, cz], slidX, Eye.least(small)); if (at[2] !== cz || at[1] !== cam[1] - body.C[1] - .3) { cam[0] = at[0]; cam[1] = body.C[1]+.3+at[1]; cam[2] = at[2]; eyeY = cam[1]; } }
    // Your animal keeps its place in the picture, wherever the eye has to go; so near the surface you look up into the light.
    const leap = drive.jumping ? ease(clamp((drive.y - UP + 4)/3)) : dive;
    const see = Math.atan2(cam[1] - body.C[1] + lifted_ * .7, cam[2]) - Math.atan(mix(.50 - .10 * leap + .18 * angle * (1 - .75 * lofty), .12, out) / F); down = toward(down, see, dt * (far > .02 ? 12 : 3.2 + leap*1.8));
    V = viewOf(down + .010 * Math.sin(time * .23) * still - tilt[1] * .3, clamp(roll + .005 * Math.sin(time * .37) * still, -MAX_ROLL, MAX_ROLL), tilt[0] * .25);
    above.step(dt, cam[1], drive.y, Math.sin(drive.climb) * speed);

    // ---- everything loose in the water stays where it is while you swim on and turn
    const mx = drive.x - x0, mz = drive.z - z0, s0 = Math.sin(way0), c0 = Math.cos(way0), rx = c0 * mx + s0 * mz, rz = c0 * mz - s0 * mx;
    if (Math.abs(turned_) < 1) { spray.shift(-rx, -rz, turned_); const q = Math.cos(turned_), w = Math.sin(turned_), a = ring[0] - rx, b = ring[1] - rz; ring[0] = q * a + w * b; ring[1] = q * b - w * a; }
    if (!drive.dry) {
      const cs = Math.cos(drive.way), sn = Math.sin(drive.way);
      spray.shift((cs*parcel[2] + sn*parcel[3])*dt*flows, (cs*parcel[3] - sn*parcel[2])*dt*flows, 0);
    }
    spray.step(dt, 0);
    bubbles(dt); traces(dt);
    // The finger holds an animal at the depth it swims at, or a little nearer.
    play.step(dt, (a, x, y) => { const p = seen(a.p, drive), t = clamp(Math.hypot(p[0] - cam[0], p[1] - cam[1], p[2] - cam[2]), 3.6, 8 + a.kind.size), r = ray(x * asp, y), h = a.hand ?? [0, 0, 0], q = [cam[0] + r[0] * t, cam[1] + r[1] * t - body.C[1], cam[2] + r[2] * t]; h[0] = q[0]; h[1] = q[1]; h[2] = q[2]; return h; });
    life.step(dt * flows, { parcel, eye: far < .02 ? cam : undefined, view: V, vertical: 1 / F, sky: drive.aloft, x: drive.x, y: body.C[1], z: drive.z, way: drive.way, climb: drive.climb, speed, turn: turned_ / dt, dense: kel, wide: asp / F, span: small * (me.kind.gait === 'wing' ? .55 : me.kind.gait === 'flight' ? .84 : 0), density: .55 + .90 * full, levels: ages.early ? UNBORN : levels, notes, full, rest: Math.max(rest, calm * .8), still, floor: ground, has: (id) => bodies.has(id) });
    for (const id of spent) if (id !== me.body && !life.all.some((a) => a.kind.body === id)) { spent.delete(id); if (!needed.has(id)) { shop.drop(id); forget(gl); } }
    for (const q of sheets) {
      const dx = q.p[0] - drive.x, dz = q.p[2] - drive.z, d = Math.hypot(dx, dz);
      q.way += dt * .22 * Math.sin(time * .13 + q.seed * 3); const v = (.5 + .9 * full + 2.4 * q.scare) * dt; q.p[0] += Math.sin(q.way) * v; q.p[2] -= Math.cos(q.way) * v;
      const lx = c * dx + s * dz, lz = c * dz - s * dx, room = Math.hypot(lx, lz, q.p[1] - drive.y); q.scare = toward(q.scare, room < 2.6 ? 1 : 0, dt * (room < 2.6 ? 4 : .7));
      if (d > 38 || lz > 9) { const a = drive.way + (Math.random() - .5) * .7, r = 24 + Math.random() * 10; q.p = [drive.x + Math.sin(a) * r, 0, drive.z - Math.cos(a) * r]; q.p[1] = mix(ground.land(q.p[0], q.p[2]) + 1.6, UP - 1.6, .15 + .6 * Math.random()); q.way = drive.way + (Math.random() - .5) * 2.4 + Math.PI * (Math.random() < .5 ? 1 : 0); q.scare = 0; }
    }
    if (skyWorld(at)) isles.survey(at, drive.x, drive.z, time, drive.passage);
    survey(kinds[turnOf], TIERS[pace.tier][1], dist); turnOf = (turnOf + 1) % kinds.length;
  }
  /** Another one takes you: this one dives away under you and swims off like everybody else, that one comes up from below. */
  function change(turned: number, nod: number, lie: number) {
    const at_ = [0, 1, 2].map((i) => body.C[i] + me.off[i]), s = Math.sin(drive.way), c = Math.cos(drive.way);
    life.release(me.kind, me.ride.size, [drive.x + c * at_[0] - s * at_[2], at_[1], drive.z + s * at_[0] + c * at_[2]], drive.way + turned, nod, lie, drive.speed, me.stroke, me.beat);
    seat0 = seatOn(me).map((v, i) => v - body.C[i]) as V3; spent.add(me.body); smallWas = small; me = new Steed(chosen, true); chosen = ''; rider.stroke(5);
  }
  /** Where a point of your animal's skin is now. */
  const skinAt = (p: readonly number[], fin = false) => apply(body.M, me.at(p, arc, fin).map((v) => v * me.ride.size)).map((v, i) => v + body.C[i] + me.off[i]);
  /** Where you sit. Between two of them you float. */
  const seatOn = (on: Steed): V3 => { const p = skinAt([on.ride.seat, backOf() - .006, 0]) as V3, k = on.seated; return k >= 1 || !seat0 ? p : p.map((v, i) => mix(body.C[i] + seat0![i], v, k) + (i === 1 ? on.float : 0)) as V3; };
  function bubbles(dt: number) {
    const skin = bodies.get(me.body), high = drive.y - CLOUDS, from = drive.dry ? SKY.trail! : realm[1] > .5 ? stirOf(realm)! : REEF.trail!;
    // In the air only a wing that brushes the clouds leaves something behind.
    if (!skin || far > .2 || drive.dry && (high < -4 || high > 2.5)) return;
    owed += dt * (3 + 26 * full * full + 10 * swim.fast + 14 * Math.max(0, drive.speed - 3)) * (.45 + 1.1 * Math.max(0, swim.push)) * (1 - .8 * Math.max(rest, calm)) * (best > 1 ? .5 : 1);
    while (owed > 1) { owed--; const p = skinAt(skin.tips[Math.random() < .42 ? 0 : Math.random() < .72 ? 1 : 2], true); spray.add(from, p.map((v) => v + (Math.random() - .5) * .10), [(Math.random() - .5) * .3, (Math.random() - .5) * .2, .2], 1, .55 + .45 * Math.random()); }
  }

  /** What an answer leaves in the water: a string of silver, a cloud of ink or, from those who glow, of light, and a white crown where somebody breaks through. */
  function traces(dt: number) {
    const air = realm[1] > .5 ? stirOf(realm)! : REEF.trail!;
    for (const a of life.all) {
      const { answer, size } = a.kind, was = a.over, up = a.over = a.p[1] > (drive.aloft ? CLOUDS : UP); if (a.hit < 0) continue;
      if (answer === 'ink') { if (a.hit < .7 && Math.random() < dt * (a.kind.lamps ? 14 : 40)) spray.add(a.kind.lamps ? GLINT : INK, seen(a.p, drive), [(Math.random() - .5) * .7, (Math.random() - .3) * .5, (Math.random() - .5) * .7], a.kind.lamps ? 1 : .5 + .5 * size, .8); }
      else if (answer === 'breach') {
        if (up !== was) if (drive.aloft) spray.burst(SKY.trail!, seen(a.p, drive), 14, .9 + .3 * size, .4, 1.2); else { above.hit(a.p[0], a.p[2], up ? 4.5 : -3.5, size, a.way, a.speed); if (!up) spray.burst(REEF.trail!, seen(a.p, drive), 16, .8 + .2 * size, .2, 1.2); }
      } else if (!drive.dry && a.hit < 2.4 && (answer === 'spin' || answer === 'chase' || answer === 'dart' && a.hit < .5) && Math.random() < dt * 26) spray.add(air, seen(a.p, drive), [0, 0, 0], .8, .8);
    }
  }

  /** Back in the water it takes a cloud of air down with it. */
  const plunge = () => { for (let i = 0; i < 36; i++) spray.add(REEF.trail!, [body.C[0] + (Math.random() - .5) * 1.6, UP - .3 - Math.random() * 1.6, (Math.random() - .5) * 3], [(Math.random() - .5) * 1.4, -1.6 * Math.random(), (Math.random() - .5) * 1.4], 1.3, .6 + .4 * Math.random()); };
  let shape = paint.body;
  const animal = (b: Body | undefined, u: Record<string, Value>, more?: Record<string, Value>, low = false) => {
    if (!b) return;
    const mesh = low && b.low ? b.low : b.mesh;
    gl.bindVertexArray(mesh.vao);
    if (more) use(gl, shape, com, b.wear, u, more);
    else use(gl, shape, com, b.wear, u);
    gl.drawElements(gl.TRIANGLES, mesh.count, mesh.indexType, 0);
  };
  // Draw tiny lanternfish in schools while retaining individual skin
  // seeds, gaze, articulation, response to touch and light. The visible
  // leader uses the regular uniforms. The others index eight vec4s each.
  const lanterns: Animal[][] = [[], []];
  const packed = new Float32Array(12 * 32);
  function packFish(u: Animal['u'], i: number) {
    for (let j = 0; j < 3; j++) {
      for (let k = 0; k < 3; k++) packed[i++] = u.M[3*j + k];
      packed[i++] = u.C[j];
    }
    packed.set(u.arc, i); packed[i+3] = u.S;
    packed.set(u.turnHead as number[], i+4); packed[i+7] = u.ph;
    packed.set(u.K as number[], i+8);
    packed.set(u.act as number[], i+12);
    packed.set(u.lift, i+16);
  }
  function shoal(list: Animal[], low: boolean) {
    if (!list.length) return;
    const b = bodies.get(list[0].kind.body);
    if (b) {
      const m = low && b.low ? b.low : b.mesh;
      gl.bindVertexArray(m.vao);
      for (let i = 0; i < list.length; i += 13) {
        const n = Math.min(13, list.length - i);
        use(gl, shape, com, b.wear, list[i].u);
        for (let j = 1; j < n; j++) packFish(list[i+j].u, (j-1)*32);
        if (n > 1) gl.uniform4fv(shape.u.school[0], packed, 0, (n-1)*32);
        gl.drawElementsInstanced(gl.TRIANGLES, m.count, m.indexType, 0, n);
      }
    }
    list.length = 0;
  }
  const com: Record<string, Value> = { F, dry: 0, fine: 1, arc: NONE3, bow: NONE2, N: noise, N3: units.uNoise, most: half ? 1e3 : 1, wind: NONE3, lamps: 0 };
  const draw = (q: Paint, ...vals: Record<string, Value>[]) => { use(gl, q, ...vals); gl.bindVertexArray(none); gl.drawArrays(gl.TRIANGLES, 0, 3); };
  const add = () => { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); }, cover = () => { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); };
  const shine = (x: number, y: number, r: number, c: number[]) => { if (c[0] <= 0) return; add(); use(gl, shared.glow, { box: [x, y, r, r], asp, roll: 0, c }); gl.bindVertexArray(none); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };
  // ---- where things stand is written anew for every picture: only what you see
  const MOST = 700, data = new Float32Array(MOST * 8), spots = gl.createBuffer()!, sized = new WeakSet<WebGLVertexArrayObject>(), plants = new Float32Array(PLANTS * 4);
  gl.bindBuffer(gl.ARRAY_BUFFER, spots); gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
  function plant(k: Kind, b: Body | undefined, { all: list, from }: { all: readonly Stand[]; from: number }, sight: number, dist: number, closest: number) {
    if (!b || !paint.prop) return;
    const deep = k.home === 'deep' && !VISTAS[at];
    const s = Math.sin(drive.way), c = Math.cos(drive.way), r = Math.min(reachOf(k,sight,dist),
      // Preserve the arch and the large horizon shapes. Small ground
      // cover dissolves into the haze before its fine branches alias.
      (deep ? Math.min(34, 5.6 + 1.2*k.size[1]) : k.size[1] > (VISTAS[at] ? 8 : 9) ? 60 : 9.6 + 1.94*k.size[1]) + Math.max(0,dist-6)), grown = ease((time - Math.max(b.born, from)) / 2.5), alive = ages.size(k.id); if (alive < .02) return; let near = 0, far_ = MOST;
    for (const q of list) {
      const dx = q.x - drive.x, dz = q.z - drive.z, z = c * dz - s * dx, x = k === PLANT ? part(q.id, c * dx + s * dz, z) : c * dx + s * dz, flat = Math.hypot(dx, dz); if (flat > r || near >= far_) continue;
      // Only what stands before the eye, with some room for what is large.
      const vx = x-cam[0], vy = q.y+q.s*.4-cam[1], vz = z-cam[2];
      if (!inView(V,vx,vy,vz,q.s*.9,asp,F)) continue;
      const size = q.s * grown * alive * ease((r-flat)/(r*.22));
      if (size < .006) continue;
      // In dark water, use the coarser stand at all but arm's length.
      // Large spires retain their outline against the distant light.
      const limit = deep ? Math.min(4, .7*q.s) : Math.max(VISTAS[at] ? q.s * 1.3 : 0, closest * (.43 + Math.min(.88,q.s*.165)));
      const i = (vx*vx+vy*vy+vz*vz < limit*limit ? near++ : --far_) * 8;
      data[i] = x; data[i + 1] = q.y; data[i + 2] = z; data[i + 3] = size; data[i + 4] = q.a + drive.way; data[i + 5] = q.t; data[i + 6] = q.id; data[i + 7] = 0;
    }
    for (const [m, first, n] of [[b.mesh, 0, near], [b.low ?? b.mesh, far_, MOST - far_]] as const) {
      if (n <= 0) continue;
      gl.bindVertexArray(m.vao); gl.bindBuffer(gl.ARRAY_BUFFER, spots); gl.bufferSubData(gl.ARRAY_BUFFER, first * 32, data, first * 8, n * 8);
      for (const l of [4, 5]) { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 4, gl.FLOAT, false, 32, first * 32 + (l - 4) * 16); gl.vertexAttribDivisor(l, 1); }
      sized.add(m.vao); use(gl, paint.prop, com, b.wear, { lift: NONE4, A: 1, sway: k.sway ?? 0, stain: k.stain ?? 1 }); gl.drawElementsInstanced(gl.TRIANGLES, m.count, m.indexType, 0, n);
      gl.disableVertexAttribArray(4); gl.disableVertexAttribArray(5);
    }
  }
  // The forest opens before you like a curtain, each plant to its own side, so that you see where you go and who is with you.
  const sides = new Map<number, number>();
  const part = (id: number, x: number, z: number) => {
    const w = ease((z + 17) / 8) * (1 - ease((z - 1) / 4)); if (w <= 0) { sides.delete(id); return x; }
    let d = sides.get(id); if (!d) sides.set(id, d = x < slidX ? -1 : 1);
    const e = d * (x - slidX), r = 1.75; return mix(x, slidX + d * (r + .45 * Math.log(1 + Math.exp((e - r) / .45))), w);
  };
  /** The great plants themselves, leaf by leaf: rich close by, a few strokes far off. */
  // Keep a sorted working set of the nearest visible holdfasts. Roots,
  // sort keys and upload storage live as long as the ocean does.
  const grove = new Float32Array(PLANTS*5);
  const leaves = { plants, sight: 60, salt: 5.3, rows: 0, per: 0, stems: 0, weed: 0 };
  function forest(list: readonly Stand[], tier: number, sight: number) {
    const s = Math.sin(drive.way), c = Math.cos(drive.way), r = Math.min(sight*.8, 34);
    let count = 0;
    for (const q of list) {
      const dx = q.x-drive.x, dz = q.z-drive.z, z = c*dz-s*dx;
      const x = part(q.id,c*dx+s*dz,z), X = x-cam[0], Z = z-cam[2], d = Math.hypot(X,Z);
      if (d > r || d < 1.1) continue;
      const depth = -(V[2]*X + V[5]*(1-cam[1]) + V[8]*Z);
      if (depth < -1 || Math.abs(V[0]*X + V[3]*(1-cam[1]) + V[6]*Z) > Math.max(0,depth)*asp/F+1.6) continue;
      let i = count;
      while (i > 0 && grove[i*5-1] > d) i--;
      if (i >= PLANTS) continue;
      if (i < count) grove.copyWithin((i+1)*5,i*5,Math.min(count,PLANTS-1)*5);
      grove[i*5] = x; grove[i*5+1] = q.y+.1; grove[i*5+2] = z; grove[i*5+3] = q.id; grove[i*5+4] = d;
      if (count < PLANTS) count++;
    }
    if (!count) return;
    gl.bindVertexArray(none);
    let close = 0, mid = 0;
    while (close < count && grove[close*5+4] <= 10) close++;
    mid = close;
    while (mid < count && grove[mid*5+4] <= 19) mid++;
    drawLeaves(0,close,tier > 1 ? 7 : 9,tier > 1 ? 40 : 56,false);
    drawLeaves(close,mid,4,tier > 1 ? 24 : 32,false);
    drawLeaves(mid,count,3,tier > 1 ? 12 : 16,false);
    drawLeaves(0,count,3,tier > 1 ? 8 : 10,true);
  }
  function drawLeaves(from: number, to: number, rows: number, per: number, weed: boolean) {
    if (to <= from) return;
    for (let j=0, i=from*5; i<to*5; i+=5) {
      plants[j++]=grove[i]; plants[j++]=grove[i+1]; plants[j++]=grove[i+2]; plants[j++]=grove[i+3];
    }
    leaves.weed = weed ? 2 : 0; leaves.stems = weed ? per : 4;
    leaves.rows = rows; leaves.per = per;
    use(gl,paint.blade,com,leaves);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4*rows+3,(to-from)*per);
    if (!weed) {
      leaves.rows = rows > 4 ? 14 : 8;
      use(gl,paint.stem,com,leaves);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,2*leaves.rows+2,(to-from)*4);
    }
  }

  /** The nearest lamps that burn in this world: they light what is round them (vista.ts). */
  const hearth = new Float32Array(12), lampFar = [0, 0, 0];
  function lampsNear() {
    hearth.fill(0); lampFar.fill(99); if (!VISTAS[at]) return;
    const s = Math.sin(drive.way), c = Math.cos(drive.way);
    for (const k of KINDS) if (k.lamp) for (const q of stands.get(k.id)?.all ?? []) {
      const dx = q.x - drive.x, dz = q.z - drive.z, d = Math.hypot(dx, dz); if (d > 44) continue;
      let i = 0; while (i < 3 && lampFar[i] <= d) i++; if (i > 2) continue;
      hearth.copyWithin(i * 4 + 4, i * 4, 8); lampFar.splice(i, 0, d); lampFar.length = 3;
      hearth[i * 4] = c * dx + s * dz; hearth[i * 4 + 1] = q.y + k.lamp[0] * q.s; hearth[i * 4 + 2] = c * dz - s * dx; hearth[i * 4 + 3] = k.lamp[1] * clamp((44 - d) / 14);
    }
  }
  const colours = (kel: number): Palette => {
    const a = palette(light, REEF.stops), t = ease(blend), k1 = palette(light, tint), k0 = blend < 1 ? palette(light, tintOld) : k1, deep = Math.max(0, -.4 - drive.y), sunk = [.090, .034, .018].map((v) => Math.exp(-deep * v * 1.4));
    const shelf = Object.fromEntries((Object.keys(a) as (keyof Palette)[]).map((n) => [n, a[n].map((v, i) => mix(v, mix(k0[n][i], k1[n][i], t), kel) * (n === 'lit' || n === 'sunc' ? 1 : sunk[i])) as V3])) as unknown as Palette;
    return tones(evening(shelf, light, kel), light, PLACES[at].x, PLACES[at].z, realm, at);
  };

  /** The light where your eye is: under the water, or in the sky. */
  const lightOf = (): Palette => VISTAS[at] ? airOrWater() : moonlit(airOrWater(), light, 1 - dark);
  const airOrWater = (): Palette => { const a = colours(kel), t = ease(above.airy); if (!t) return a; const b = above.colours(light); return Object.fromEntries((Object.keys(a) as (keyof Palette)[]).map((n) => [n, a[n].map((v, i) => mix(v, b[n][i], t)) as V3])) as unknown as Palette; };

  /** The whole ocean instead of the water about you (whole.ts), those who cross it, and you in it, small, with your light. */
  const cutThrough = (w: number) => {
    const moon = clamp((1 - ease(light / .34) - .15) / .5), Z = 12, I = viewOf(0, 0), born = ease((w - .6) / .4), sun_ = whole.sun(sunH), at_ = onGlass(sight_, [sun_[0], sun_[1]]);
    gl.disable(gl.DEPTH_TEST); cover(); whole.draw(com, sight_, light, 1 - dark, sunH, moon, w); sunAt = { x: mix(sunAt.x, at_[0], w), y: mix(sunAt.y, at_[1], w), r: mix(sunAt.r, .05, w) };
    if (born <= 0) return;
    gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); shape = paint.body;
    const put = (k: Species, m: readonly [number, number], long: number, way: number, ph: number, dry = m[1] < .262) => {
      const g = onGlass(sight_, m), eye: V3 = [0, dry ? UP + 6 : -9, 0];
      animal(bodies.get(k.body), { ...whole.lightAt(light, m), V: I, cam: eye, kel: clamp((.6 - m[0]) / .2), thin: .25, song: NONE4, lamp: [0, -99, 0], look: NONE4, gait: gaitOf(k.gait), wave: k.wave, act: NONE4, hub: k.hub ?? hubsOf(k.body, k.gait), K: [k.swim[0], k.swim[1] * .8, k.side, ph * k.swim[3] / (k.swim[2] || 1)], ph, turnHead: NONE3, M: pose(way, .05 * Math.sin(time * .3 + long * 90), .10 * Math.sin(time * .23 + long * 50)), C: [g[0] * asp * Z / F, eye[1] + g[1] * Z / F, -Z], S: long * 2 * Z / F / sight_.zoom, lift: [.1, .1, .1, .1], A: born, arc: NONE3, bow: NONE2, dry: 0 });
    };
    for (const c of CROSS) put(KIND[c.id], [crossing(c, time), c.y + .006 * Math.sin(time * .16 + c.from * 9)], c.long, (c.pace > 0 ? 78 : -78) * DEG, time * KIND[c.id].swim[2]);
    put(me.kind, sight_.c, .046, 62 * DEG, me.stroke);
    gl.disable(gl.DEPTH_TEST); cover();
  };

  function picture() {
    const [, sight, crowd] = TIERS[pace.tier], have = devicePixelRatio || 1, px = Math.min(pixels, have), glassPx = Math.min(TIERS[best][3], have), W = Math.max(2, Math.round(canvas.clientWidth * glassPx)), H = Math.max(2, Math.round(canvas.clientHeight * glassPx));
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
    asp = W / H;
    forget(gl);
    const soft_ = ease((menu - .25) / .65), room = menu >= .9 ? mist.room() : undefined, w = room?.w ?? Math.round(W * px / glassPx), h = room?.h ?? Math.round(H * px / glassPx), eyes = room ? little ??= new Lens(gl, shared, half, edged) : lens;
    // In the water, out of it, or for a moment both: then a line runs across the glass.
    realm = realmOf(PLACES[at].x, drive.y, PLACES[at].z, ground);
    const P = lightOf(), night = Math.max(1 - ease(light / .34), realm[1] * .85), dist = Math.min(distOf(), PULLED), high = cam[1] > UP, airy = above.ready && cam[1] > UP - .62, watery = !airy || cam[1] < UP + .62, through = high ? clamp(1 - (cam[1] - UP - 1) / 4.5) : 1, sunken = through > 0;
    Object.assign(P, weather.light(ages.light(P, light), above.airy));
    const habitat = habitats[at];
    tintWorld(P, habitat.dye, hour, day, settling);
    lampsNear();
    // The sun or the moon. It hangs in the water ahead of you, whichever way you look, and its height is the time.
    const own = VISTAS[at], el = own ? setting(sunH) : sunOver(skyWorld(at) ? at : '', sunH, here) * DEG - .28 * settling, az = Math.atan((own ? .46 * Math.min(asp, .9) : .30 * asp) / F) - drift + .11 * Math.sin((hour - 12) * Math.PI / 12), sun: V3 = [Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)], sv = apply(V, sun), sx = -sv[2] > .05 ? sv[0] / -sv[2] * F : Math.sign(sv[0]) * 9, sy = -sv[2] > .05 ? sv[1] / -sv[2] * F : .5;
    const R = .058; let ox = clamp(sx, -asp + R * 1.9, asp - R * 1.9), oy = clamp(sy, high ? -.95 : own ? -.6 : .10 - .34 * settling, .72);
    // In the sky too the clock is never out of sight: the sun itself comes in as far as it must.
    if (high || Math.abs(ox - sx) + Math.abs(oy - sy) > .0001) ray(ox, oy).forEach((v, i) => { sun[i] = v; });
    if (grip > 0) { const e = ease(grip), to = ray(hung.x * asp, hung.y); ox = mix(ox, hung.x * asp, e); oy = mix(oy, hung.y, e); sun.forEach((v, i) => { sun[i] = mix(v, to[i], e); }); }
    sunAt.x = ox/asp; sunAt.y = oy; sunAt.r = R;
    if (!openingShot && !stands.size) surveyAll(sight, dist);
    // Behind ice and rock there is only a soft light where the sun stands.
    iced = realm[2] < .01 && cam[1] > -5 ? 0 : toward(iced, under(ground, drive.x + Math.cos(drive.way) * cam[0] - Math.sin(drive.way) * cam[2], cam[1], drive.z + Math.sin(drive.way) * cam[0] + Math.cos(drive.way) * cam[2], [Math.cos(drive.way) * sun[0] - Math.sin(drive.way) * sun[2], sun[1], Math.sin(drive.way) * sun[0] + Math.cos(drive.way) * sun[2]]), .12);
    const thin = 1 / (1 + Math.max(0, dist - 6) * .20), seat = seatOn(me), of = (p: readonly number[], bow = NONE2 as readonly number[]) => apply(sit.M, curves(p, NONE3, bow).map((v) => v * YOU)).map((v, i) => v + seat[i]), flame = of(rider.flame()), lamp = glass(flame), head = glass(of([0, .55, 0], sit.bow));
    const wx = ((drive.x % 1000) + 1000) % 1000, wz = ((drive.z % 1000) + 1000) % 1000;
    // The finest of the floor lies between you and the eye.
    const midst = [wx - Math.sin(drive.way) * dist * .45, wz + Math.cos(drive.way) * dist * .45], brink = ground.rift(drive.x, drive.z), laid = ringsOf(dist, pace.tier, midst, brink > -.6 && brink < 1.3);
    // Let the mount rise first. The bottom clears gradually from the
    // same water colour used for open rays, starting at the near sand.
    const clearing = firstSky ? 1 : ease((time-.24)/1.2);
    Object.assign(com, P, vistaOf(at, night, 1 - dark), { shore: shoreOf(at), hearth, clearing, tideway: parcel, cloudShape: habitat.sky ?? 0,
      rise: drive.jumping ? clamp((drive.y - UP + 2.6)/2.6) * clamp((UP + 1.4 - drive.y)/1.4) * clamp(drive.climb * 1.7) : 0,
      basin: ground.basin, midst, asp, V, cam, T: time, go, night, sun, song: ring, lamp: flame, sat: seat, look, snd: music, fine: pace.tier < 2 && !room ? 1 : 0, at: [wx, wz], face: [Math.cos(drive.way), Math.sin(drive.way)], kel, thin, dusk: duskAt(light), spin: drive.way, flow: full, realm, lamps: realm[1] * .9 }, above.common(cam, slidX));
    const fog = Math.max(weather.real.fog * .9, ages.haze * ages.much); Object.assign(com, weather.told(ages.bare * ages.much), { T: tide, thin: thin * (1 + 1.7 * fog), flow: full + .45 * Math.min(1.5, weather.seen('wind')) * (.8 + .2 * Math.sin(time * .7)), cloud: weather.clouds(com.cloud as number[]) });
    for (let i=0; i<4; i++) lifted[i] = Math.min(1.5, glow[i] + .30*music[i]*(.4+.6*night));
    for (let i=0; i<3; i++) mounted[i] = body.C[i]+me.off[i];
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    // The studio uses the same meshes, surfaces and stroke as the swim, without
    // moving or changing a listener's own creature, camera or saved session.
    if (host.exhibit) {
      const view = host.exhibit;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, W, H);
      gl.clearColor(.031, .125, .18, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const a = life.all.find(q => !q.sound && !q.guest && !q.leaving && q.band === view.band);
      if (!a || !made(a.kind)) return;
      const u = dress(a, drive, .2);
      const d = 3;
      const direction = ray(0, a.kind.glass ? .12 : 0);
      for (let i = 0; i < 3; i++) u.C[i] = cam[i] + direction[i] * d;
      pose(view.angle, .03, 0, u.M);
      u.S = d * Math.min(asp, 1) * 1.22 * view.zoom / F;
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      if (a.kind.glass) {
        const heading = a.way;
        a.way = view.angle;
        glassy.draw([a], { com, tall: H, tier: pace.tier, cam });
        a.way = heading;
      } else animal(bodies.get(a.kind.body), u);
      view.ready();
      return;
    }
    const focus = Math.hypot(cam[0] - seat[0], cam[1] - seat[1], cam[2] - seat[2]);
    const brush = { gl, paint, use, none, com, cam, high, crowd, tall: h, focus, asp, y: drive.y, floor: ground.land(drive.x, drive.z), lamp: flame as V3, P, night, time: tide };
    // Nothing that has a name lies over you or over the sun.
    const w_ = whole.ready ? share(far) : 0; sight_ = sightOf(far, mapPosition(), [.5 + lamp[0] / asp / 2, .5 - lamp[1] / 2]);
    if (airy && w_ < 1) above.prepare(com, w, h, CLOUDY[pace.tier] * (room ? .5 : 1));
    eyes.begin(w, h, pace.tier);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
    if (w_ < 1) {
    for (const a of life.all) dress(a, drive, (a.id === highlighted ? 1.1 : .16) + .22 * kel + (a.guest || a.sound ? 0 : .9 * (notes[a.band] ?? 0) * life.close[a.band]));
    /** You and everybody else: first those in the water, and over the clouds, softly, those in the air. */
    const all = (dry: boolean) => {
    if (present() && dry === (airy && body.C[1] > UP)) {
      if (!me.kind.glass) animal(bodies.get(me.body), me.u, { M: body.M, C: mounted, lift: lifted, arc });
      const { wear } = rider; animal(bodies.get('rider'), { gait: gaitOf('you'), K: wear.K, act: wear.act, turnHead: wear.turnHead, wave: wear.wave, ph: wear.ph, M: sit.M, C: seat, S: YOU, lift: NONE4, A: 1, arc: NONE3, bow: wear.bow, dry: 1 });
    }
    if (sunken || dry) for (const a of life.all) {
      const { C } = a.u; if ((a.kind.gait === 'flight') !== (C[1] > UP) || a.kind.glass || C[2] > cam[2] + 1 || dry !== (airy && C[1] > UP)) continue;
      const x = C[0]-cam[0], y = C[1]-cam[1], z = C[2]-cam[2];
      if (!inView(V,x,y,z,a.u.S*1.3,asp,F)) continue;
      // The nearest animal keeps its full silhouette. The second mesh
      // shares the coat, pose and articulation at a distance.
      const low = a.id !== highlighted &&
        x*x+y*y+z*z > (a.kind.body === me.body ? 12 : Math.max(a.kind.id === 'lantern' ? 14 : 30, a.u.S*a.u.S*8));
      if (a.kind.id === 'lantern') lanterns[low ? 1 : 0].push(a);
      else animal(bodies.get(a.kind.body), a.u, undefined, low);
    }
    shoal(lanterns[0], false);
    shoal(lanterns[1], true);
    };
    gl.disable(gl.BLEND); all(false);
    const below = { com, x: drive.x, y: drive.y, z: drive.z, way: drive.way, time, tier: pace.tier, tall: h, realm, ground, music, stands: (id: string) => stands.get(id)?.all ?? [] };
    if (clearing > 0 && sunken && paint.floor) {
    // (what hangs from the ice, or holds it up, belongs under it: seen from over the water it would stand in the air)
    for (const k of kinds) { if (k.size[1] * F / dist < SPECK || (high && k.home === 'ice')) continue; const it = stands.get(k.id); if (it) plant(k, bodies.get(k.as ?? k.id), it, sight, dist, pace.tier > 1 ? 5 : 8); }
    if (paint.blade && paint.stem) forest(stands.get(PLANT.id)?.all ?? [], pace.tier, sight);
    // ---- the floor, ring by ring, each twice as coarse as the one inside it
    gl.bindVertexArray(none);
    use(gl, paint.floor, com, { baseCell: laid[0].cell, ends: laid[0].ends });
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, (RING * 2 + 1) * 2, RING * 2 * laid.length);
    depths.solid(below, laid);
    // ---- small fish
    {
      const orange: V3 = [.86, .50, .26], silver: V3 = [.72, .80, .82], blue: V3 = [.34, .56, .76];
      for (const q of sheets) {
        const mid = seen(q.p,drive);
        if (!inView(V,mid[0]-cam[0],mid[1]-cam[1],mid[2]-cam[2],3.25,asp,F)) continue;
        use(gl, paint.fry, com, { salt: q.seed, size: .19, scare: q.scare, mid, wide: [2.4, .6, 1.5], ahead: [Math.sin(q.way), 0, -Math.cos(q.way)], tone: silver }); gl.drawArraysInstanced(gl.TRIANGLES, 0, 9, Math.round((40 + 150 * full) * crowd * ages.fish)); }
      let left = 7;
      for (const key of nursery) {
        const patch = stands.get(key);
        if (!patch) continue;
        for (const q of patch.all) {
          if (!left) break;
          if (q.s <= 2.2 || Math.hypot(q.x-drive.x,q.z-drive.z)>=26) continue;
          const mid = seen([q.x,q.y+q.s*.72,q.z],drive);
          if (!inView(V,mid[0]-cam[0],mid[1]-cam[1],mid[2]-cam[2],q.s*.62,asp,F)) continue;
          left--;
          const n=Math.round((VISTAS[at]?.shore?.shoal?1.9:1)*(8+26*full)*crowd*(.6+q.id)*ages.fish);
          use(gl,paint.fry,com,{salt:q.id*40,size:.11+.05*q.id,scare:0,mid,wide:[q.s*.5,q.s*.22,q.s*.5],ahead:[Math.sin(time*.1+q.id*9),0,Math.cos(time*.1+q.id*9)],tone:VISTAS[at]?.shore?.shoal??(q.id<.4?orange:q.id<.7?blue:silver)});
          gl.drawArraysInstanced(gl.TRIANGLES,0,9,n);
        }
      }
    }
    }
    if (watery && paint.sky) { gl.depthMask(false); draw(paint.sky, com); }
    // ---- the sun or the moon: behind the leaves and the rocks, and its light over all of it
    if (!high && paint.orb) {
      cover(); const moon = clamp((night - .15) / .5), rim = own ? apply(V, [Math.sin(az), .025, -Math.cos(az)]) : V, level = own ? -rim[1] / rim[2] * F + oy - sy : -9, orb = (z: number, burn: number, tone = 1) => { if (own) { use(gl, paint.orb, com, { box: [ox, oy, R * 4.2 * own.disc, z], level, c: P.sunc.map((v, i) => mix(v, [.96, .95, 1][i], moon * (own.dim ? .12 : .75)) * tone), moon, burn: burn * (1 - dark) * (own.orb ?? 1) }); gl.bindVertexArray(none); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); return; } use(gl, paint.orb, com, { level, box: [ox, oy, R * 4.2, z], c: P.sunc.map((v, i) => mix(mix(v, [.80, .88, 1][i], moon * .8) * mix(1.1, 1, moon), P.lit[i] * (.62 - .42 * realm[3]), realm[1]) * tone * (i === 1 && tone < 1 ? .92 : 1)), moon, burn: burn * (1 - .88 * dark) * (1 - .45 * realm[1]) * (1 - realm[3]) * (1 - .95 * iced) }); gl.bindVertexArray(none); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };
      // What stands close passes before it; the haze far off never cuts it in half.
      orb(1 - .2 / 30, 1); if (clearing > 0) depths.clear(below);
      if (me.kind.glass || clearing > 0) glassy.draw(life.all, { com, tall: h, tier: pace.tier, cam }, me.kind.glass && present() ? { C: mounted, M: body.M, S: me.ride.size, lift: lifted } : undefined);
      gl.disable(gl.DEPTH_TEST); orb(0, mix(own ? .10 + .22 * realm[2] : .42, .86, ease(grip)), mix(1, mix(.72, 1.2, clamp((light - .42) / .3)), ease(grip)));
    }
    const sounds = () => paint.mote && paintWeather(weather, brush, ages.spring * ages.much, ages.fish > .3);
    if (!high) sounds();
    gl.depthMask(true);
    if (airy) {
      above.draw(com, through, [wx - drive.x, wz - drive.z], skyWorld(at) ? isles.stand(drive.x, drive.z, drive.way, [wx, wz]) : undefined, skyWorld(at) ? (p) => {
        cover(); isles.draw(p.thing, com, bodies, drive.x, drive.z, drive.way, cam, time);
        const whale = KIND.humpback, pod = isles.whales(time, drive.x, drive.z, drive.way, calmly.matches ? .35 : 1), b = bodies.get(whale.body); shape = paint.body;
        if (b) for (const q of pod) animal(b, { gait: gaitOf(whale.gait), K: [whale.swim[0], whale.swim[1], whale.side, 0], wave: whale.wave, act: NONE4, hub: whale.hub ?? hubsOf(whale.body, whale.gait), ph: q.ph, M: pose(q.way, q.nod, q.roll), C: q.C, S: q.S, lift: NONE4, A: 1, arc: NONE3, bow: NONE2, turnHead: NONE3, dry: 0 }, undefined, true);
        cover(); gl.depthMask(false); isles.breath(p.spume, com); gl.depthMask(true);
      } : undefined); cover();
      // Depth first, then light: their feet fade into the clouds, and no far fin shines through a near one.
      if (!skyWorld(at)) {
        gl.colorMask(false, false, false, false); shape = paint.hollow; all(true);
        gl.colorMask(true, true, true, true); shape = paint.body;
      }
      all(true);
      if (high) sounds();
    }
    }
    if (w_ > 0) cutThrough(w_);
    const rush = full * full * .8 * clamp(drive.speed / 5);
    eyes.end({ focus, sharp: (VISTAS[at] ? 5.5 : 1.5) + .28 * body.S + Math.max(0, dist - 7) * 4, near: 1 - w_, far: mix(VISTAS[at] ? .46 : .72, .24, above.airy) * (1 - w_), glow: mix(VISTAS[at] ? .42 : .3, .5, above.airy), shade: .2, dim: (1 - .15 * ease(menu / .9)) * above.dazzle, speed: rush * (calmly.matches ? 0 : 1), centre: [clamp(-drive.helm.view * -.25, -.4, .4), .12] }, room);
    gl.disable(gl.DEPTH_TEST);
    const shown = ease(arrive), burn = .8 + .12 * Math.sin(time * 5) * Math.sin(time * 3.1) + menu * .5 + .45 * weather.v.fire;
    if (!high && w_ < 1 && paint.stream) {
      const d = REEF.dust!, bright = d.c.map((v, i) => v * mix(1, P.lit[i], .6) * (1 - w_) * (1 + 1.3 * realm[1])); add();
      use(gl, paint.stream, com, { c: bright.map((v) => v * (1 + .7 * full)), size: d.size, run: Math.max(.002, drive.speed * (.012 + .085 * full * full)), focus, blur: .10, least: 1.6 / H }); gl.bindVertexArray(none); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, Math.round((120 + 240 * full) * (.4 + .6 * crowd)));
      const strong = ease((full - .30) / .7) * (1 - clamp(far * 4)); if (strong > .01 && paint.ribbon) { use(gl, paint.ribbon, com, { run, c: P.lit.map((v, i) => (v * .10 + P.sunc[i] * .05) * strong) }); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 42, 18); }
    }
    if (w_ < .5 && paint.fall) paintRain(weather, brush);
    if (w_ > 0) { lamp[0] = (2 * sight_.s[0] - 1) * asp; lamp[1] = 1 - 2 * sight_.s[1]; }
    const small = clamp(6 / dist, .12, 1);
    shine(lamp[0], lamp[1], (.10 + .10 * night + .08 * menu + .06 * weather.v.fire + .10 * weather.wider) * Math.max(.45, small), [burn * shown, .62 * burn * shown, .26 * burn * shown]);
    lantern.x = lamp[0]/asp; lantern.y = Math.max(-.9,lamp[1]); lantern.r = Math.max(.05,YOU*.5*head[2]);
    cover(); spray.draw(shared.spray, { asp, tint: P.lit.map((v, i) => .12 + .62 * v + .3 * P.hor[i]), F, V, cam, focus, blur: .05, least: 1.3 / H });
    for (const p of trail) { const a = 1 - (time - p.t) / .9; shine(p.x * asp, p.y, .02 + .035 * a, [a * a * .5, a * a * .38, a * a * .2]); }
    if (finger) shine(finger[0] * asp, finger[1], .11, [.9, .68, .36]);
    // Through the skin of the sea: white water, and drops that run down the glass.
    if (w_ < .5) { cover(); above.splash(com, P, 260 * crowd + 120, 1 / H, (p) => seen(p, drive), (d) => { const q = seen([drive.x + d[0], 0, drive.z + d[1]], drive); return [q[0], q[2]]; }); above.glass(asp, P); }
    if (words.any && !paint.wordInk && !pending.has('wordInk')) more(WORDS);
    if (words.any && paint.wordInk) words.draw(paint, com, none, room?.fb ?? null, room ? w : W, room ? h : H, canvas.clientHeight, half, time);
    if (soft_ > 0) mist.lay(soft_, !!room);
    page(W, H);
    gl.bindVertexArray(null);
  }

  // On a software renderer the first draw can still be in flight while
  // the compositor asks for another. Poll the fence without a blocking read.
  let firstDraw: WebGLSync | null = null;
  const audioStarting = () => {
    if (!openingShot) return false;
    const gesture = performance.getEntriesByName('ocean-touch')[0];
    return !!gesture && performance.now() - gesture.startTime < 310;
  };
  function frame(now: number) {
    if (!running) return;
    if (document.hidden) { world.stop?.(); return; }
    raf = requestAnimationFrame(frame);
    if (audioStarting()) return;
    if (firstDraw) {
      if (gl.clientWaitSync(firstDraw, 0, 0) === gl.TIMEOUT_EXPIRED) return;
      gl.deleteSync(firstDraw);
      firstDraw = null;
    }
    const busy = contact.active(now) || stick !== null;
    if (!pace.due(now, busy, Math.min(30,maxFps), openingShot)) return;
    const dt = last ? clamp((now-last)/1000,.001,.05) : .016;
    last = now;
    pixels = resolution.step(now, TIERS[pace.tier][0], 1000/pace.fps, host.level != null);
    meter?.begin(now,pace.fps,arrive>=1 && shop.done);
    if (shop.tick(arrive >= 1 ? 1 : 3)) forget(gl);
    move(dt * (host.exhibit?.speed ?? 1)); picture();
    for (const f of everyFrame) f(now);
    meter?.end(pace.fps, pace.tier, Math.min(devicePixelRatio || 1,pixels), shop.bytes);
  }

  const floorAt = (x: number, y: number): V3 | undefined => { const r = ray(x, y); if (r[1] > -.02) return undefined; const s = Math.sin(drive.way), c = Math.cos(drive.way); for (let t = 1; t < 40; t += .5) { const p = [cam[0] + r[0] * t, cam[1] + r[1] * t, cam[2] + r[2] * t] as V3; if (p[1] < ground.land(drive.x + c * p[0] - s * p[2], drive.z + s * p[0] + c * p[2])) return p; } return undefined; };
  // Labels and touch targets use the same projected positions as the bodies.
  function markers(onlyEffects: boolean) {
    const list: Thing[] = [];
    for (const a of life.all) {
      if (a.leaving || a.guest || onlyEffects && !a.sound || !a.kind.glass && !bodies.has(a.kind.body)) continue;
      const [sx, y, scale] = glass(seen(a.p, drive)), x = sx / asp;
      if ((a.kind.gait === 'flight') !== (cam[1] > UP) || scale <= 0 || Math.abs(x) > 1.04 || Math.abs(y) > 1.04) continue;
      const fx = a.sound, level = fx?.level ?? levels[a.band] ?? 1;
      if (level <= .01) continue;
      const name = fx?.name ?? holds[a.band];
      const id = fx?.id ?? 'player-' + PLAYERS[a.band];
      list.push({ name, id, x, y, level, r: clamp(scale * a.kind.size * .25, .035, .17), on: true, who: a.id });
    }
    return list;
  }

  const ocean: OceanView = {
    ocean: true, onPlace: undefined, onJoin: undefined, onTune: undefined,
    lead(to) { if (to || stick) wake(); stick = to && { x: clamp(to.x, -1, 1), y: clamp(to.y, -1, 1) }; if (!to) hold = { x: hold.x, y: hold.y }; },
    highlight(who) { highlighted = who; wake(); },
    get at() { return at; }, levels(now, names) { levels = now; if (names) holds = names; }, lure(b, by) { wake(); life.lure(b, by); },
    get heard() { return life.cast.map((c, b) => { const a = life.all.find((q) => q.band === b && !q.leaving && !q.guest && !q.sound), p = a && seen(a.p, drive); return { voice: c.voice, pan: p ? clamp(p[0] / 2.4, -1, 1) : 0, close: p ? life.close[b] * clamp(1.26 - .061 * Math.hypot(p[0], p[1] - drive.y, p[2])) : 0, name: KIND[c.kind].name }; }); },
    bandOf: (who) => { const a = life.of(who); return a && !a.guest ? a.band : -1; },
    get air() { return above.airy; }, get clock() { return sunGo; }, get away() { return distOf(); },
    get spots() { return Object.keys(SPOTS).map((id) => { const [x, y] = onGlass(sight_, SPOTS[id]); return { song: id, x, y, far: Math.hypot(...wayTo(id, drive.x, drive.z)) }; }); },
    pick(nx, ny) {
      const x = nx * asp, y = ny, slack = .05, reach = 88 / Math.max(300, canvas.clientHeight), wide = bodies.get(me.body)?.wide ?? [.2, .25, .2, .2], on = (q: number, up = 0) => glass(apply(body.M, curves([q, up, 0], arc).map((v) => v * body.S)).map((v, k) => v + body.C[k]));
      const mine = QUARTER.some((q, i) => { const p = on(q), r = wide[i] * body.S * p[2]; return Math.hypot((x - p[0]) / (r + slack), (y - p[1]) / (r * .62 + slack)) < 1; }); let best: Animal | undefined, least = 1;
      // From nose to tail, and for a small fish as far around it as a finger is wide. On your own animal only who is really there.
      for (const a of life.all) {
        if (a.sound || a.leaving || (a.kind.gait === 'flight') !== (cam[1] > UP)) continue; const C = seen(a.p, drive), z = glass(C)[2]; if (z < .06) continue;
        const { M } = a.u, l = a.kind.glass ? 0 : .40 * a.kind.size, p = glass([C[0] + M[0] * l, C[1] + M[1] * l, C[2] + M[2] * l]), q = glass([C[0] - M[0] * l, C[1] - M[1] * l, C[2] - M[2] * l]), dx = q[0] - p[0], dy = q[1] - p[1], k = clamp(((x - p[0]) * dx + (y - p[1]) * dy) / Math.max(1e-6, dx * dx + dy * dy));
        const r = (a.kind.glass ? .42 : .20) * a.kind.size * z, d = Math.hypot(x - p[0] - k * dx, y - p[1] - k * dy) / (mine ? r : Math.max(r + .02, reach)); if (d < least) { least = d; best = a; }
      }
      if (best) return { on: 'calf', band: best.band, who: best.id };
      if (mine) { const top = on(.3, backOf())[1], end = on(-.44)[1]; return { on: 'whale', band: clamp(Math.floor((top - y) / (top - end) * 4), 0, 3) }; }
      return floorAt(x, y) ? { on: 'cloud', band: 2 } : { on: 'sky', band: 3 };
    },
    touched(to, nx, ny, strength = 1) {
      wake();
      if (to.on === 'whale') { glow[to.band] = Math.max(glow[to.band], 1.15 * strength); const p = apply(body.M, curves([QUARTER[to.band], 0, 0], arc).map((v) => v * body.S)); spray.burst(JOY, p.map((v, i) => v + body.C[i] + (i === 1 ? .16 * body.S : 0)), Math.round(9 * strength), .55, .35, .8, .8); }
      else if (to.on === 'calf') { const a = life.of(to.who ?? -1); if (a) { life.notice(a); watched = a; watchedTo = time + 3.2; } }
      else { const p = floorAt(nx * asp, ny); if (p) { ring = [p[0], p[2], 0, .8 * strength]; if (strength > .5) spray.burst(stirOf(realm) ?? (kel > .5 ? KELP : REEF).stir!, [p[0], p[1] + .1, p[2]], Math.round(12 * strength), 1.1, .5, 1.3); } }
    },
    finger(nx, ny = 0) { wake(); finger = nx === null ? null : [nx, ny]; if (finger) {
      const tail = trail.at(-1);
      if (tail && time-tail.t < .078) { tail.x = nx!; tail.y = ny; }
      else {
        const point = trail.length < 5 ? { x: 0, y: 0, t: 0 } : trail.shift()!;
        point.x = nx!; point.y = ny; point.t = time; trail.push(point);
      }
    } },
    height(v) { v = clamp(v); if (Math.abs(v - fullGo) > .002) { wake(); fullGo = v; } if (time < .1) full = v; },
    bank(dir) { wake(); drive.helm.nudge(dir); }, steer(v) { ocean.lead(v === null ? null : { x: v, y: 0 }); },
    veil(v) { v = clamp(v); if (v === menuGo) return; wake(); menuFrom = menu; menuGo = v; menuT = 0; }, menu(open) { ocean.veil(open ? 1 : 0); },
    breach() { wake(); drive.leap(); },
    join(to) {
      if (to.on !== 'calf' || to.who === undefined) return undefined;
      wake(); const a = life.touch(to.who); if (!a) return undefined; watched = a; watchedTo = time + 4.5;
      const p = seen(a.p, drive); spray.burst(JOY, p, 14, .8, .25, .9); ocean.onJoin?.(a.band, (CAST[at] ?? CAST.focus)[a.band].voice, clamp(p[0] / 2.4, -1, 1));
      return true;
    },
    guests(list) { life.guests(list); want(); },
    tow(who, x, y) { wake(); play.tow(who, x, y); }, pair(a, b) { wake(); return play.pair(a, b); }, teach(who, taps) { wake(); play.teach(who, taps); }, free(who) { wake(); play.free(who); },
    where(who) { const a = life.of(who); if (!a) return undefined; const c = glass(seen(a.p, drive)); return [c[0] / asp, c[1]]; },
    get with() { return ocean.heard.flatMap((h, slot) => h.close > .05 ? [{ slot, voice: h.voice, pan: h.pan }] : []); },
    gather() { wake(); life.gather(); restGo = 0; }, scatter() { wake(); life.scatter(); for (const q of sheets) q.scare = 1; }, settle() { wake(); restGo = 1; },
    sun(h, now, dusk = false, timer = false) { timed = timer; if (Math.abs(h - sunGo) > .004) wake(); sunGo = clamp(h); if (now) sunH = sunGo; darkGo = dusk ? 1 : 0; if (now && dusk) dark = 1; },
    hold(at) { if (at && (!held || Math.hypot(at.x - hung.x, at.y - hung.y) > .002) || !at !== !held) wake(); held = at; if (at) hung = at; },
    parts(l, friends, now) { for (let i = 0; i < 4; i++) music[i] += ((l?.[i] ?? 0) - music[i]) * .22; for (let i = 0; i < 5; i++) notes[i] += ((friends?.[i] ?? 0) - notes[i]) * .4; beat = now; },
    get mounts() { return skyWorld(at) ? skyMounts : seaMounts; }, get mine() { return chosen || me.ride.id; },
    mount(id) {
      if (!RIDES.some(q => q.id === id) || id === 'albatross' || id === (chosen || me.ride.id)) return;
      waterRide = id;
      host.onMount?.(id);
      if (skyWorld(at)) return;
      wake(); chosen = id === me.ride.id ? '' : id; want();
    },
    get things() { return markers(true); },
    get labels() { return markers(false); },
    summon(id) {
      wake();
      for (const a of life.all) if (!a.leaving && !a.guest && (a.sound?.id ?? 'player-' + PLAYERS[a.band]) === id) {
        life.touch(a.id); break;
      }
    },
    pullThing(id, level) {
      const sound = life.sounds!.find(s => s.id === id);
      if (sound) { sound.level = level; wake(); }
      if (isSound(id)) { wake(); weather.pull(id, level); }
    }, get age() { return ages.name; },
    get near() { return [{ song: at, share: 1 }]; },
    put(to) {
      drive.x = to.x ?? drive.x; drive.z = to.z ?? drive.z; drive.way = to.way ?? drive.way; drive.y = to.y ?? drive.y; drive.rest(); wet = !drive.dry; hour = new Date().getHours(); day = dayGo = dayAt(hour); if (to.far !== undefined) far = farGo = to.far;
      at = voyage.at = ground.world = songAt(drive.x, drive.z, undefined, drive.y); drive.local(at); localCarrier(); life.play(at); assignSounds(); kel = ground.leaves(drive.x, drive.z); tint = tintOld = greens(); blend = 1; lift = 0; gaze.tight = 1; gaze.rise = 0; above.over(heavens(), true); want(); surveyAll(TIERS[pace.tier][1], distOf()); wake();
    },
    go(to) { voyage.song = to; },
    visit(to) {
      if (ages.on || voyage.destination) return;
      wake();
      voyage.choose(to);
      farGo = voyage.destination ? 1 : 0;
    },
    get place() { return { song: voyage.song, name: me.kind.name, ground: drive.dry ? 'the clouds' : kel > .5 ? 'the leaves' : 'the sand', friends: (CAST[at] ?? CAST.focus).map((c) => KIND[c.kind].name), night: light < .2, sky: drive.dry }; },
    get light() { return light; }, get sunAt() { return sunAt; }, get lantern() { return lantern; }, get there() { return present(); }, get settled() { return arrive >= 1 && shop.done; },
    later(seconds, unseen) { if (shop.tick(1)) forget(gl); for (let t = 0; t < seconds - 1e-6; t += .05) move(Math.min(.05, seconds - t)); if (!unseen) picture(); },
  };

  // Only sampled by the Vite audit. A projected centre cannot establish pixel visibility
  // through kelp or rock. Keep loading, muting and camera position separate.
  if (import.meta.env.DEV) Object.assign(ocean, {
    inspectStands: (ids: string[]) => ids.flatMap((id) => (stands.get(id)?.all ?? []).map((q) => ({ id, x: q.x, z: q.z, s: q.s }))),
    /** Where the eye is, how far it leans to the side, whether it stands in rock, and how fast you are. */
    inspectEye: () => {
      const x = drive.x + Math.cos(drive.way) * cam[0] - Math.sin(drive.way) * cam[2], z = drive.z + Math.sin(drive.way) * cam[0] + Math.cos(drive.way) * cam[2];
      return { x, y: cam[1], z, roll: Math.asin(clamp(V[3], -1, 1)), way: drive.way, buried: !drive.dry && (cam[1] < ground.land(x, z) || !ground.clear(x, cam[1], z)), speed: drive.speed, jumping: drive.jumping, place: drive.place, basin: ground.world, dry: drive.dry, you: [drive.x, drive.y, drive.z], bank: drive.helm.bank, turn: drive.rate };
    },
    inspectPlayers: () => life.cast.map((family, band) => {
      const ready = !!made(KIND[family.kind]);
      const members = life.all.filter(a => !a.sound && !a.guest && !a.leaving && a.band === band);
      const inside = members.filter(a => {
        const [x,y,scale] = glass(seen(a.p,drive));
        return scale > 0 && Math.abs(x) <= asp && Math.abs(y) <= 1 && (a.kind.gait === 'flight') === (cam[1] > UP);
      }).length;
      return { name: family.voice, ready, count: members.length, inside, muted: levels[band] <= .01 };
    }),
  });

  const world: World & { ride: OceanView } = {
    ride: ocean, lights, groups: [], animals: ['humpback', 'dolphin'], realm: 'ride',
    get stage() { return voyage.song; }, get level() { return pace.tier; }, zoomed: 0, veiled: 0,
    setScene(s) { scene_(s); }, setLevel() {}, stir() {}, touch: () => null, drag() {}, inspect() {}, focus() {}, zoom() {}, mapHit: () => '', mapHover() {}, diveInto() {},
    groupAt: () => -1, lead() {}, hold() {}, hover() {}, cues() {}, note() {}, groupScreen: () => null, groupFlash: () => 0, groupMood: () => 'roam', routePaths: () => [], lives: () => ({}), setMix() {}, hear(now) { weather.set(now); ensemble = now; assignSounds(); want(); },
    call() { ocean.gather(); return KIND[life.cast[0]?.kind]?.name ?? ''; },
    look(yaw, tip) { tiltGo = [clamp(yaw, -.6, .6), clamp(tip, -.4, .4)]; },
    reach(to, now) { if (to !== undefined && !voyage.destination) { farGo = clamp(to, -1, 1); if (now) far = farGo; want(); wake(); } return farGo; },
    setMaxFps(fps) { maxFps = clamp(Math.round(fps), 10, 60); },
    start() { if (running || lost || document.hidden) return; contact.listen(); meter?.resume(); running = true; last = 0; pace.restart(); raf = requestAnimationFrame(frame); },
    stop() { running = false; cancelAnimationFrame(raf); contact.reset(); contact.free(); meter?.pause(); },
    stats: () => ({ level: pace.tier, crisp: 0, frameMs: pace.frameMs, width: canvas.width, height: canvas.height, fps: pace.fps, animals: 1 + life.all.length, maxAnimals: 30, groups: 0, medianMs: pace.frameMs, medianCpuMs: 0 }),
    destroy() { contact.free(); meter?.free(); running = false; cancelAnimationFrame(raf); lost = true; shop.stop(); glassy.free(); lens.free(); little?.free(); mist.free(); spray.free(); above.free(); isles.free(); delete document.documentElement.dataset.veil; gl.deleteTexture(lattice); gl.getExtension('WEBGL_lose_context')?.loseContext(); },
  };
  if (lost) throw new Error('lost');
  if (host.scene) scene_(host.scene);
  // A frame of the full seabed before the two rough shapes are
  // ready can monopolise the GPU. The lit water stays visible until
  // both can enter the same frame. A failed worker never blocks play.
  const until = performance.now() + (soft ? 850 : 420);
  while (!portrait && !present() && !lost && performance.now() < until) await nextFrame();
  // Give a gesture that is already starting the worklet a brief head
  // start before submitting the first full-screen draw to the GPU.
  while (!lost && audioStarting()) await nextFrame();
  if (lost) throw new Error('lost');
  forget(gl);
  move(.016); picture();
  if (soft) { firstDraw = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); }
  performance.mark('sea-frame');
  host.onReefFrame?.();
  // No synchronous framebuffer checks, texture uploads or link status
  // queries behind the first draw. They stall the main thread on some GPUs.
  const continueOpening = () => {
    if (lost) return;
    if (audioStarting() || firstDraw && gl.clientWaitSync(firstDraw, 0, 0) === gl.TIMEOUT_EXPIRED) {
      requestAnimationFrame(continueOpening);
      return;
    }
    openingShot = false;
    if (mist.room()) document.documentElement.dataset.veil = '1';
    if (portrait && !portrait.glass) {
      shop.want([{ id: portrait.body, details: [.6, .16], fit: { most: 26000, along: .75, below: .5, slim: 2.2 }, wide: 900, rough: firstBody(portrait.body) }]);
    }
    want();
    quiet(background);
  };
  requestAnimationFrame(continueOpening);
  await nextFrame();
  say('Ready', 1);
  return world;
}
