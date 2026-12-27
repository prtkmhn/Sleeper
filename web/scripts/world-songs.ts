// Plays the 85 songs of the worlds for 40 seconds each, the way the ocean plays them, and measures them:  npx tsx scripts/world-songs.ts [from] [to] [out.json]
// Without the water, so the numbers are those of the music.  npx tsx scripts/world-songs.ts sum a.json b.json …  compares every song with every other one.
import { readFileSync, writeFileSync } from 'node:fs';
import { computeSoundParams } from '../src/core/context';
import { modeById } from '../src/core/modes';
import { DEFAULT_MIX } from '../src/core/mix';
import { oceanMode, worldSongs } from '../src/core/worlds';
import { LullEngine } from '../src/dsp/engine';
import { loadNodeBank } from './node-bank';
import { alike, measure, type Measured } from './measure';

type Line = Measured & { id: string; name: string; world: string };
const SR = 24000, [, , a = '0', b = '85', out, ...more] = process.argv;
if (a === 'sum') {
  const all = [b, out, ...more].filter(Boolean).flatMap((f) => JSON.parse(readFileSync(f, 'utf8')) as Line[]), pairs = all.flatMap((x, i) => all.slice(i + 1).map((y) => ({ x: x.name, y: y.name, same: alike(x.print, y.print) }))).sort((p, q) => q.same - p.same);
  const row = (k: 'lufs' | 'peak' | 'high' | 'rise' | 'hole' | 'click') => { const s = [...all].sort((p, q) => p[k] - q[k]); console.log(k.padEnd(6), s[0][k].toFixed(2), s[0].name, '|', s[s.length >> 1][k].toFixed(2), '|', s.at(-1)![k].toFixed(2), s.at(-1)!.name); };
  console.log(all.length, 'songs, usually alike', pairs[pairs.length >> 1].same.toFixed(3)); (['lufs', 'peak', 'high', 'rise', 'hole', 'click'] as const).forEach(row); console.log(pairs.slice(0, 5).map((p) => `${p.same.toFixed(3)} ${p.x} / ${p.y}`).join('\n'));
} else {
  const bank = await loadNodeBank(new URL('../public/samples', import.meta.url).pathname), songs = worldSongs().flatMap((w) => w.songs.map((s) => ({ ...s, world: w.name }))).slice(+a, +b);
  const lines = songs.map((s): Line => {
    const e = new LullEngine(SR, 7), mode = oceanMode(modeById(s.id)), L = new Float32Array(40 * SR), R = new Float32Array(40 * SR); e.setBank(bank);
    e.conduct({ kind: 'carry', on: true }); e.setMode(mode, computeSoundParams(mode, { hour: 14 })); e.setTrims({ sea: 0 }, DEFAULT_MIX); e.play();
    for (let i = 0; i < L.length; i += 240) { e.bed.time = i / SR; e.process(L.subarray(i, i + 240), R.subarray(i, i + 240), 240); }
    const m = { id: s.id, name: s.name, world: s.world, ...measure(L, R, SR) };
    console.log(s.name.padEnd(20), (['lufs', 'peak', 'high', 'rise', 'hole', 'click'] as const).map((k) => `${k} ${m[k].toFixed(2)}`).join('  '));
    return m;
  });
  if (out) writeFileSync(out, JSON.stringify(lines));
}
