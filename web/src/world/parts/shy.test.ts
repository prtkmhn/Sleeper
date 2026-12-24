import { expect, it } from 'vitest';
import { STAGES } from '../../core/stage';
import { lookAt, mul, perspective } from '../math';
import type { Frame } from '../frame';
import { stock } from '../stage/cast';
import { Creatures } from './creatures';
import { between, buildOf } from './shy';

const SECONDS = Number(process.env.SHY_SECONDS ?? 40);
/** Bodies inside each other, the most anyone moves and turns in one frame, and how far off the glass a player gets. */
function watch(id: string, aspect: number) {
  const gl = new Proxy({}, { get: (_, k) => k === 'getProgramParameter' ? () => true : k === 'getActiveUniform' ? () => ({ name: 'test' }) : () => ({}) });
  const c = new Creatures(gl as WebGL2RenderingContext), mix = { layers: {}, trims: {}, parts: {} };
  stock(c, STAGES[id], [0, -8, 0], 5, .35, mix)(mix);
  const lens = Math.tan(.65), R = Math.max(36, 17.7 / (lens * aspect)) * 1.2;
  const view = lookAt([0, -8, R], [0, -8, 0], [0, 1, 0]), proj = perspective(1.3, aspect, .1, 420), vp = mul(proj, view);
  const line = STAGES[id].world === 'coral' ? .612 : id === 'nature' ? .668 : 0;
  const frame = { time: 0, cam: [0, -8, R], fwd: [0, 0, -1], beat: 0, view, proj, shore: line ? { eye: [0, -8, R], ahead: [0, 0, -1], slope: (2 * line - 1) * lens } : undefined } as unknown as Frame;
  const pods = c['pods'], forms = c['formations'], cast = c['cast'], gap = [0, 0, 0], was = new Map<string, number[]>();
  const seen = { deep: 0, fish: 0, step: 0, turn: 0, off: 0, frames: 0 };
  for (let n = 0; n < SECONDS * 30; n++) {
    frame.time += 1 / 30;
    c.song((n / 30) % 40 / 40, (['start', 'grow', 'big', 'settle'] as const)[Math.floor(n / 300) % 4], 0, 0);
    c.update(1 / 30, frame, []);
    if (n < 150) continue;
    seen.frames++;
    const all = pods.flatMap((pod, i) => cast[i].role === 'garden' ? [] : [pod.leader, ...pod.members.map(m => m.sw)].slice(0, forms[i].visible).map((sw, j) => ({ i, j, p: forms[i].positions[j], d: sw.dir, own: sw.size * pod.sp.length, b: buildOf(pod.sp.swim) })));
    all.forEach((a, x) => {
      for (const b of all.slice(x + 1)) {
        const pair = [cast[a.i].id, cast[b.i].id].sort().join();
        if (pair === 'turtle,wrasse') continue;
        if (between(a.p, a.d, a.b.half * a.own, b.p, b.d, b.b.half * b.own, 0, 0, gap) < .8 * (a.b.girth * a.own + b.b.girth * b.own)) seen.deep++;
      }
      const key = `${a.i}.${a.j}`, last = was.get(key), leap = forms[a.i].intent && forms[a.i].intent!.leap >= 0;
      if (last && !leap) {
        seen.step = Math.max(seen.step, Math.hypot(a.p[0] - last[0], a.p[1] - last[1], a.p[2] - last[2]));
        seen.turn = Math.max(seen.turn, Math.acos(Math.min(1, a.d[0] * last[3] + a.d[1] * last[4] + a.d[2] * last[5])));
      }
      was.set(key, [...a.p, ...a.d]);
    });
    c['schools'].forEach((s, k) => {
      if (s.hidden) return;
      for (let q = 0; q < forms[pods.length + k].visible; q++) for (const a of all)
        if (between(a.p, a.d, a.b.half * a.own, s.pos, [1, 0, 0], 0, 0, q * 3, gap) < a.b.girth * a.own * .9) seen.fish++;
    });
    for (let i = 0; i < c['controlCount']; i++) { const p = c.screenOf(vp, i); if (p && Math.max(Math.abs(p.x), Math.abs(p.y)) > 1) seen.off++; }
  }
  c.clear();
  return seen;
}

it.each(Object.keys(STAGES))('%s: nobody swims through anybody, and nobody jumps out of the way', id => {
  const [a, b] = [watch(id, .46), watch(id, 1.6)];
  if (process.env.SHY_LOG) console.log('SHY', id, JSON.stringify([a, b]));
  for (const s of [a, b]) {
    expect(s.deep / s.frames).toBeLessThan(.02);
    expect(s.step).toBeLessThan(1.2);
  }
}, 60000);
