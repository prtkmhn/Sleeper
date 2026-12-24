import { expect, it } from 'vitest';
import { STAGES } from '../../core/stage';
import { CELL, toCell, type Parts } from '../../core/voices';
import { lookAt, mul, perspective } from '../math';
import type { Frame } from '../frame';
import { stock } from '../stage/cast';
import { Creatures } from './creatures';
import { aim, rowsUnder, spotOf } from './places';

const SONGS = Object.keys(STAGES);
const CELLS = [-CELL, 0, CELL].flatMap(pitch => [-CELL, 0, CELL].map(pan => ({ pan, pitch })));

function sea(id: string, parts: Parts, aspect = .46) {
  const gl = new Proxy({}, { get: (_, k) => k === 'getProgramParameter' ? () => true : k === 'getActiveUniform' ? () => ({ name: 'test' }) : () => ({}) });
  const c = new Creatures(gl as WebGL2RenderingContext), mix = { layers: {}, trims: {}, parts };
  stock(c, STAGES[id], [0, -8, 0], 5, .35, mix)(mix);
  const fov = 1.3, lens = Math.tan(fov / 2), R = Math.max(36, 17.7 / (lens * aspect));
  const view = lookAt([0, -8, R], [0, -8, 0], [0, 1, 0]), proj = perspective(fov, aspect, .1, 200), vp = mul(proj, view);
  const line = STAGES[id].world === 'coral' ? .612 : id === 'nature' ? .668 : 0;
  const frame = { time: 0, cam: [0, -8, R], fwd: [0, 0, -1], beat: 0, view, proj, shore: line ? { eye: [0, -8, R], ahead: [0, 0, -1], slope: (2 * line - 1) * lens } : undefined } as unknown as Frame;
  const tick = (seconds: number, each?: () => void) => { for (let n = Math.round(seconds * 30); n--;) { frame.time += 1 / 30; c.update(1 / 30, frame, []); each?.(); } };
  return { c, vp, tick, at: (i: number) => c.screenOf(vp, i)! };
}
/** Every animal you can lead, each at another place. */
const spread = (id: string, k: number): Parts => Object.fromEntries(STAGES[id].cast.map((m, i) => [m.part, CELLS[(k + i * 4) % 9]]));

it('the lights and the finger agree on all nine places', () => {
  for (const top of [.12, .44]) for (const { pan, pitch } of CELLS) {
    const rows = rowsUnder(top), p = spotOf(pan, pitch, rows), a = aim(p.x, p.y, rows);
    expect(toCell(a.x, a.y)).toEqual({ pan, pitch });
  }
});

it.each(SONGS)('%s: every placed animal stays in its place for a minute, whatever the music does', id => {
  const seen: string[] = [];
  for (const aspect of [.46, 1.6]) for (const k of [0, 3, 7]) {
    const parts = spread(id, k), { c, tick, vp } = sea(id, parts, aspect);
    let out = 0, n = 0, worst = 0, t = 0;
    tick(60, () => {
      t += 1 / 30;
      c.song(t % 40 / 40, (['start', 'grow', 'big', 'settle'] as const)[Math.floor(t / 15)], Math.sin(t / 5), 0);
      c.groups.forEach((g, i) => {
        if (!c.placed(i) || t < 4) return;
        const all = c['formations'][i].positions.slice(0, g.school ? Math.max(1, c['formations'][i].visible) : 1), mid = all.reduce((m, q) => [m[0] + q[0] / all.length, m[1] + q[1] / all.length, m[2] + q[2] / all.length], [0, 0, 0]);
        const w = vp[3] * mid[0] + vp[7] * mid[1] + vp[11] * mid[2] + vp[15];
        const p = { x: (vp[0] * mid[0] + vp[4] * mid[1] + vp[8] * mid[2] + vp[12]) / w, y: (vp[1] * mid[0] + vp[5] * mid[1] + vp[9] * mid[2] + vp[13]) / w }, a = aim(p.x, p.y, c.rows), cell = toCell(a.x, a.y), want = parts[g.voice]!;
        n++; if (cell.pan !== want.pan || cell.pitch !== want.pitch) out++;
        worst = Math.max(worst, Math.abs(a.x - want.pan!), Math.abs(a.y - want.pitch!));
        if (out === 1 && seen.length < 9) seen.push(`${id} ${g.species ?? g.voice} aspect ${aspect} t ${t.toFixed(1)} wanted ${want.pan},${want.pitch} at ${a.x.toFixed(2)},${a.y.toFixed(2)}`);
      });
    });
    c.clear();
    if (100 * out > 2 * n) seen.push(`aspect ${aspect} k ${k}: out ${(100 * out / n).toFixed(1)}% worst ${worst.toFixed(2)}`);
  }
  expect(seen.filter(s => s.includes("% worst"))).toEqual([]);
});

it.each(SONGS)('%s: nobody leaps for three minutes of ordinary notes, a big moment is answered', id => {
  const { c, tick } = sea(id, {}), forms = c['formations'].slice(0, c['controlCount']), leaping = () => forms.filter(f => f.intent && f.intent.leap >= 0).length;
  let t = 0, leaps = 0, up = 0;
  c.song(.7, 'grow', 0, 0);
  tick(180, () => {
    t += 1 / 30;
    c.song(.7, (['start', 'grow', 'big', 'settle'] as const)[Math.floor(t / 45)], Math.sin(t / 7), 0);
    if (Math.round(t * 30) % 12 === 0) c.note(STAGES[id].cast[Math.round(t * 2.5) % STAGES[id].cast.length].part);
    leaps += leaping();
  });
  expect(leaps).toBe(0);
  const answered = new Set<number>();
  const could = forms.filter(f => f.intent?.style.leap).length;
  c.song(.7, 'big', 1, 1);
  tick(8, () => { c.song(.7, 'big', 1, 1); if (leaping()) up++; forms.forEach((f, i) => { if (f.intent && f.intent.energy > .3) answered.add(i); }); });
  expect(answered.size).toBeGreaterThan(0);
  if (could) expect(up).toBeGreaterThan(0);
  c.clear();
});

it.each(SONGS)('%s: two animals left at one place swim beside each other', id => {
  const first = sea(id, spread(id, 0)), voices = first.c.groups.filter((_, i) => first.c.placed(i)).slice(0, 2).map(g => g.voice);
  first.c.clear();
  if (voices.length < 2) return;
  const { c, tick } = sea(id, Object.fromEntries(voices.map(v => [v, { pan: 0, pitch: 0 }])));
  const two = voices.map(v => c.groups.findIndex(g => g.voice === v));
  tick(12);
  let touching = 0, n = 0;
  tick(40, () => {
    const [p, q] = two.map(i => c['formations'][i].positions[0]);
    n++; if (Math.hypot(p[0] - q[0], p[1] - q[1]) < .8) touching++;
  });
  c.clear();
  expect(touching / n).toBeLessThan(.02);
});
