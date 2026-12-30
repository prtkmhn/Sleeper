// Does a song ever stop, fade away or get stuck when nobody touches anything? Renders hours of it with no timer and reports the
// quietest ten seconds of every part of the way: node --import tsx scripts/endless.ts 60 lullaby ai-1mebrp6 g-stillwater-1
import { computeSoundParams } from '../src/core/context';
import { carryMix, mixFor } from '../src/core/mix';
import { modeById } from '../src/core/modes';
import '../src/core/guests';
import { oceanMode } from '../src/core/worlds';
import { LullEngine } from '../src/dsp/engine';
import { loadNodeBank } from './node-bank';

const [minutes, ...ids] = process.argv.slice(2), sr = 12000, block = 128, bank = loadNodeBank('public/samples'), saved = { ocean: .5, ambience: .25, mixes: {} };
for (const id of ids) {
  const e = new LullEngine(sr, 5), mode = oceanMode(modeById(id)), { trims } = carryMix(id, saved); let t = 0;
  e.setBank(bank); e.conduct({ kind: 'carry', on: true }); e.setBends(true); e.setMode(mode, computeSoundParams(mode, { hour: 23, sessionMinutes: 0 })); e.setTrims(trims, { ...mixFor(id, saved), ambience: 0 }); e.setVolume(.8); e.play();
  const l = new Float32Array(block), r = new Float32Array(block), tens: number[] = []; let s = 0, n = 0, next = 60;
  while (t < +minutes * 60) {
    e.bed.time = t; e.process(l, r, block); t += block / sr;
    for (let i = 0; i < block; i++) s += l[i] ** 2 + r[i] ** 2; n += block;
    if (n >= sr * 10) { tens.push(10 * Math.log10(s / n + 1e-12)); s = n = 0; }
    if (t > next) { next += 60; e.setParams(computeSoundParams(mode, { hour: (23 + t / 3600) % 24, sessionMinutes: t / 60 })); }
  }
  const part = Math.ceil(tens.length / 6); console.log(id.padEnd(16), Array.from({ length: 6 }, (_, k) => { const v = tens.slice(k * part, (k + 1) * part).filter((_, i) => k || i > 1); return `${Math.min(...v).toFixed(0)}/${(v.reduce((a, b) => a + b, 0) / v.length).toFixed(0)}`; }).join('  '));
}
