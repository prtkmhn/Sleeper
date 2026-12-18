// The Deep Garden on its own, for the iPhone app: the native app plays the music and handles touch, and drives
// this page through window.lullGarden. Built as one plain script by vite.garden.config.ts.
import createGarden, { type Garden, type GardenSceneInput } from 'virtual:garden-engine';

type Msg = { type: 'progress'; text: string; f: number } | { type: 'ready'; level: number } | { type: 'flat'; reason: string } | { type: 'lost'; reason: string };
interface Bridge { messageHandlers?: { garden?: { postMessage(m: Msg): void } } }
const post = (m: Msg) => { (window as unknown as { webkit?: Bridge }).webkit?.messageHandlers?.garden?.postMessage(m); };

let garden: Garden | null = null;
let pending: GardenSceneInput = {};
const api = {
  setScene(s: GardenSceneInput) { pending = { ...pending, ...s }; garden?.setScene(s); },
  setLevel(breath: number, beat: number) { garden?.setLevel(breath, beat); },
  stir(nx: number, ny: number, s: number) { garden?.stir(nx, ny, s); },
  start() { garden?.start(); },
  stop() { garden?.stop(); },
};
(window as unknown as { lullGarden: typeof api }).lullGarden = api;

const canvas = document.getElementById('garden') as HTMLCanvasElement;
if (!('gpu' in navigator)) post({ type: 'flat', reason: 'no-webgpu' });
else {
  // the app sends the first scene before it asks for the page, as window.lullScene
  const first = (window as unknown as { lullScene?: GardenSceneInput }).lullScene ?? {};
  createGarden(canvas, {
    scene: { ...first, ...pending },
    progress: (text, f) => post({ type: 'progress', text, f }),
    onLost: (reason) => post({ type: 'lost', reason }),
  }).then((g) => { garden = g; g.start(); post({ type: 'ready', level: g.level }); })
    .catch((e: Error) => post({ type: 'flat', reason: e.message }));
}
document.addEventListener('visibilitychange', () => { if (document.hidden) garden?.stop(); else garden?.start(); });
