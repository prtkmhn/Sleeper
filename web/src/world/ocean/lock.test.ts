import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { World } from '../index';
import { createOcean } from './index';
import { layerOf, PLACES, UP } from './layers';
import type { OceanView } from './view';

/** A painter that nods at everything: the ocean itself is the real one, with all of its rules, only nobody looks at the picture. */
function nobody(): WebGL2RenderingContext {
  let n = 0;
  const known: Record<string, unknown> = {
    getExtension: () => null, getError: () => 0, isContextLost: () => false, checkFramebufferStatus: () => 1, FRAMEBUFFER_COMPLETE: 1,
    getParameter: (k: unknown) => k === 'size' ? 4096 : 16, getShaderParameter: () => true, getProgramParameter: (_: unknown, k: unknown) => k === 'ACTIVE_UNIFORMS' ? 0 : true,
    getShaderInfoLog: () => '', getProgramInfoLog: () => '', getUniformLocation: () => null, getAttribLocation: () => 0, clientWaitSync: () => 1,
  };
  return new Proxy(known, { get: (o, k: string) => k in o ? o[k] : k === k.toUpperCase() ? k : k.startsWith('create') || k === 'fenceSync' ? () => ({ id: ++n }) : () => undefined }) as unknown as WebGL2RenderingContext;
}
beforeAll(() => {
  const nothing = () => undefined, listens = { addEventListener: nothing, removeEventListener: nothing };
  vi.stubGlobal('document', { ...listens, hidden: false, documentElement: { dataset: {}, hasAttribute: () => false, style: {} }, createElement: () => ({ getContext: () => null, style: {} }) });
  vi.stubGlobal('window', { ...listens }); vi.stubGlobal('screen', { width: 393, height: 760 }); vi.stubGlobal('location', { search: '' }); vi.stubGlobal('devicePixelRatio', 1);
  vi.stubGlobal('matchMedia', () => ({ matches: false, ...listens }));
  vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => setTimeout(() => f(performance.now()), 0)); vi.stubGlobal('cancelAnimationFrame', (i: number) => clearTimeout(i));
});
afterAll(async () => { await new Promise((done) => setTimeout(done, 30)); vi.unstubAllGlobals(); });

const enter = async (id: string) => {
  const canvas = { getContext: nobody, addEventListener: () => undefined, removeEventListener: () => undefined, clientWidth: 393, clientHeight: 760, width: 393, height: 760, style: {} } as unknown as HTMLCanvasElement;
  return createOcean(canvas, { oceanWorld: id, scene: { song: id, mode: id } } as never) as Promise<World & { ride: OceanView }>;
};
type Eye = { x: number; y: number; z: number; roll: number; way: number; buried: boolean; speed: number; jumping: boolean; place: string; basin: string; dry: boolean; you: [number, number, number]; bank: number; turn: number };
const eyeOf = (w: { ride: OceanView }) => (w.ride as unknown as { inspectEye(): Eye }).inspectEye();
const WORLDS = Object.keys(PLACES), STEP = .25;

describe('the world you chose stays the world you chose', () => {
  // Ten minutes in each of them, in the real ocean: left alone, steered at random, up and down with leaps, and with a new song every few seconds.
  it.each(WORLDS)('%s, whatever you do', async (id) => {
    const w = await enter(id), { ride } = w, moved: string[] = []; ride.onPlace = (to: string) => { moved.push(to); };
    let seed = 91 + WORLDS.indexOf(id), last = eyeOf(w), swum = 0, songs = 0, leaps = 0, tilt = 0, buried = 0; const dice = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296;
    const swim = (seconds: number, each: (i: number) => void) => {
      for (let i = 0; i < seconds / STEP; i++) {
        each(i); ride.later!(STEP, true); const e = eyeOf(w);
        if (ride.at !== id || e.place !== id || e.basin !== id || moved.length) throw new Error(`${id} became ${ride.at} / ${e.place} / ${e.basin} ${moved}`);
        swum += Math.hypot(e.you[0] - last.you[0], e.you[2] - last.you[2]); tilt = Math.max(tilt, Math.abs(e.roll)); if (e.jumping && !last.jumping) leaps++; if (e.buried) buried++;
        if (!e.jumping && !last.jumping) expect(e.speed, id).toBeLessThanOrEqual(4.000001);
        if (layerOf(id) !== 'sky' && !e.jumping) expect(e.you[1], id).toBeLessThan(UP); last = e;
      }
    };
    swim(150, () => undefined);
    expect(leaps, 'nobody leaps alone').toBe(0);
    swim(150, (i) => { if (i % 8 === 0) ride.lead(dice() < .2 ? null : { x: dice() * 2 - 1, y: dice() * 2 - 1 }); });
    expect(leaps, 'steering is never a leap').toBe(0);
    swim(150, (i) => { if (i % 60 === 59) { ride.lead(null); ride.breach!(); } else if (i % 20 === 0) ride.lead({ x: 0, y: i % 40 ? -1 : 1 }); });
    ride.lead(null);
    // Songs, their scenes, their turns, the time of day, and a timer that runs out and is begun again.
    swim(150, (i) => {
      if (i % 24 === 0) { const song = WORLDS[songs++ % WORLDS.length]; ride.go(song); w.setScene({ song, mode: song, night: dice() } as never); ride.bank(songs % 2 ? 1 : -1); }
      if (i % 120 === 60) ride.sun(0, false, true, true); if (i % 120 === 100) ride.sun(1, true, false, false);
    });
    expect(buried, 'the eye is never in rock').toBe(0); expect(swum).toBeGreaterThan(300); expect(songs).toBeGreaterThan(18); expect(tilt, 'the picture never tips over').toBeLessThan(4.01 * Math.PI / 180);
    w.destroy();
  });
  it('after the Journey of Life you are at home again', async () => {
    const w = await enter('lullaby'); w.ride.later!(5, true);
    w.setScene({ song: 'lullaby', mode: 'journey-dawn', realm: 'dawn' } as never); w.ride.later!(25, true);
    w.setScene({ song: 'lullaby', mode: 'lullaby', realm: 'lullaby' } as never); w.ride.later!(30, true);
    expect(w.ride.at).toBe('lullaby'); expect(eyeOf(w).place).toBe('lullaby'); w.destroy();
  });
  it('only the map leads to another world', async () => {
    const w = await enter('lullaby'); w.ride.later!(2, true); w.ride.go('fire'); w.ride.later!(3, true); expect(w.ride.at).toBe('lullaby');
    w.ride.visit('fire'); for (let i = 0; i < 40 && w.ride.at !== 'fire'; i++) { w.ride.later!(.5, true); await new Promise((done) => setTimeout(done, 5)); }
    expect(w.ride.at).toBe('fire'); w.destroy();
  });
});

describe('your hand', () => {
  /** Holds the finger there for so long, and says what you feel every sixtieth of a second. */
  const pull = (w: { ride: OceanView }, to: { x: number; y: number } | null, seconds: number) => { w.ride.lead(to); return Array.from({ length: Math.round(seconds * 60) }, () => { w.ride.later!(1 / 60, true); return eyeOf(w); }); };
  it('is answered at once: the body leans, then it turns, then the eye comes after', async () => {
    const w = await enter('lullaby'); w.ride.later!(6, true); const e = pull(w, { x: .8, y: 0 }, 2);
    const half = (of: (x: Eye) => number) => { const most = Math.abs(of(e[e.length - 1])); return e.findIndex((x) => Math.abs(of(x)) > most / 2); };
    const lean = half((x) => x.bank), turn = half((x) => x.turn), eye = half((x) => x.roll);
    expect(lean).toBeLessThan(turn); expect(turn).toBeLessThan(eye); expect(lean / 60).toBeLessThan(.45); expect(Math.sign(e[60].bank)).toBe(1);
    w.destroy();
  });
  it('a tiny pull is felt and never a leap, and letting go glides on', async () => {
    const calm = await enter('lullaby'), w = await enter('lullaby'); for (const q of [calm, w]) q.ride.later!(6, true);
    const still = pull(calm, { x: 0, y: 0 }, .5), tiny = pull(w, { x: .06, y: -.02 }, .5); let felt = 0;
    tiny.forEach((e, i) => { felt = Math.max(felt, Math.abs(e.bank - still[i].bank)); expect(e.speed).toBeLessThanOrEqual(4); expect(Math.hypot(e.you[0] - still[i].you[0], e.you[1] - still[i].you[1], e.you[2] - still[i].you[2])).toBeLessThan(.25); });
    expect(felt).toBeGreaterThan(.03);
    const led = pull(w, { x: .9, y: 0 }, 1.5), after = pull(w, null, 2.5), end = led[led.length - 1];
    expect(after[18].turn / end.turn, 'three tenths later it still turns').toBeGreaterThan(.45); expect(Math.abs(after[149].turn / end.turn)).toBeLessThan(.45);
    for (let i = 1; i < after.length; i++) { expect(Math.abs(after[i].turn - after[i - 1].turn)).toBeLessThan(.05); expect(after[i].speed).toBeGreaterThan(end.speed * .7); }
    calm.destroy(); w.destroy();
  });
});
describe('left alone in the moon garden', () => {
  it('something worth seeing comes every half minute, and ten minutes are never the same picture', async () => {
    const w = await enter('lullaby'), kinds = ['moon-gate', 'great-shell', 'lantern-tree'], met: { t: number; id: string; at: string; side: number; size: number }[] = [];
    for (let t = 0; t < 600; t += .5) {
      w.ride.later!(.5, true); const e = eyeOf(w), s = Math.sin(e.way), c = Math.cos(e.way);
      for (const q of (w.ride as unknown as { inspectStands(ids: string[]): { id: string; x: number; z: number; s: number }[] }).inspectStands(kinds)) {
        const dx = q.x - e.x, dz = q.z - e.z, ahead = dx * s - dz * c, beside = dx * c + dz * s, at = `${q.id} ${q.x.toFixed(0)} ${q.z.toFixed(0)}`;
        if (ahead > 3 && ahead < 34 && Math.abs(beside) < ahead * .5 && !met.some((m) => m.at === at)) met.push({ t, id: q.id, at, side: Math.sign(beside), size: Math.round(q.s) });
      }
    }
    const when = [0, ...met.map((m) => m.t), 600], waits = when.slice(1).map((t, i) => t - when[i]);
    expect(Math.max(...waits)).toBeLessThan(32); expect(600 / met.length).toBeLessThan(25); for (const id of kinds) expect(met.filter((m) => m.id === id).length, id).toBeGreaterThan(2);
    // The same few things in the same order, on the same side and of the same size: that would be a picture you know already.
    const say = met.map((m) => `${m.id}${m.side}${m.size}`), five = say.slice(4).map((_, i) => say.slice(i, i + 5).join()); expect(new Set(five).size).toBe(five.length);
    w.destroy();
  });
});
