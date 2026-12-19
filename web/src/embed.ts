// The Deep Garden on its own, for the iPhone app: the native app plays the music and handles touch and tilt, and
// drives this page through window.lullGarden. Built as one plain script by vite.garden.config.ts.
import { type TouchPhase, type World, type WorldSceneInput, canRunWorld, createWorld } from './world';

type Msg = { type: 'progress'; text: string; f: number } | { type: 'ready'; level: number } | { type: 'flat'; reason: string }
  | { type: 'lost'; reason: string } | { type: 'arrive'; realm: string; name: string } | { type: 'pick'; realm: string } | { type: 'peek'; realm: string };
interface Bridge { messageHandlers?: { garden?: { postMessage(m: Msg): void } } }
const post = (m: Msg) => { (window as unknown as { webkit?: Bridge }).webkit?.messageHandlers?.garden?.postMessage(m); };

let world: World | null = null;
let pending: WorldSceneInput = {};
let look: [number, number] = [0, 0];
let maxFps = 60;
const api = {
  setScene(s: WorldSceneInput) { pending = { ...pending, ...s }; world?.setScene(s); },
  setLevel(breath: number, beat: number) { world?.setLevel(breath, beat); },
  stir(nx: number, ny: number, s: number) { world?.stir(nx, ny, s); },
  touch(nx: number, ny: number, phase: TouchPhase) { world?.touch(nx, ny, phase); },
  look(yaw: number, pitch: number) { look = [yaw, pitch]; world?.look(yaw, pitch); },
  inspect(kind: string) { world?.inspect(kind); },
  /** The ocean map: 0 in the water .. 1 the whole ocean. */
  zoom(z: number, now = false) { world?.zoom(z, now); },
  mapHover(nx: number, ny: number) { world?.mapHover(world.mapHit(nx, ny)); },
  /** A tap on the map: light up the world under it ('' over open water); the app shows its songs or closes the map. */
  mapTap(nx: number, ny: number) {
    if (!world) return;
    const hit = world.mapHit(nx, ny);
    world.mapHover(hit);
    post({ type: 'peek', realm: hit });
  },
  /** Dive into a world picked from its songs. */
  mapGo(id: string) { world?.diveInto(id); },
  /** Pinching back in: dive into the world under the fingers, or the one you came from. */
  mapDive(nx: number, ny: number, fallback: string) {
    if (!world) return;
    const id = world.mapHit(nx, ny) || fallback;
    world.diveInto(id);
    post({ type: 'pick', realm: id });
  },
  /** The frame cap while the water is still (see World.setMaxFps). */
  fps(n: number) { maxFps = n; world?.setMaxFps(n); },
  start() { world?.start(); },
  stop() { world?.stop(); },
};
(window as unknown as { lullGarden: typeof api }).lullGarden = api;

const canvas = document.getElementById('garden') as HTMLCanvasElement;
if (!canRunWorld()) post({ type: 'flat', reason: 'no-webgl2' });
else {
  // the app sends the first scene before it asks for the page, as window.lullScene
  const first = (window as unknown as { lullScene?: WorldSceneInput }).lullScene ?? {};
  createWorld(canvas, {
    scene: { ...first, ...pending },
    progress: (text, f) => post({ type: 'progress', text, f }),
    onLost: (reason) => post({ type: 'lost', reason }),
    onArrive: (realm, name) => post({ type: 'arrive', realm, name }),
  }).then((w) => { world = w; w.look(look[0], look[1]); w.setMaxFps(maxFps); w.start(); post({ type: 'ready', level: w.level }); })
    .catch((e: Error) => post({ type: 'flat', reason: e.message }));
}
document.addEventListener('visibilitychange', () => { if (document.hidden) world?.stop(); else world?.start(); });
