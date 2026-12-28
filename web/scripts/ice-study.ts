// node --import tsx scripts/ice-study.ts
// An original Ice Cave study. No catalogue registration, recorded beds or companion overdubs.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { computeSoundParams } from '../src/core/context';
import { DEFAULT_MIX } from '../src/core/mix';
import { recipeToMode } from '../src/core/recipe';
import { LullEngine } from '../src/dsp/engine';
import { SamplerVoice } from '../src/dsp/sampler';
import { loadNodeBank } from './node-bank';

const sr = 24000, block = 240, seconds = 32, frames = sr * seconds;
const bank = loadNodeBank('public/samples');
const { mode } = recipeToMode({
  name: 'Clear beneath the ice', realm: 'drift', base: 'relax',
  tempo: 54, chordSeconds: 7.1, key: 'D', scale: 'major pentatonic',
  brightness: .28, density: .56, melody: 'piano', pad: 'strings',
});
mode.home = 'ice';
mode.orchestra = { ...mode.orchestra, padBlend: 0, arp: 'clarinet', sparkle: 'flute', loops: 3, loopSeconds: 6.4 };
for (const k of Object.keys(mode.layers) as (keyof typeof mode.layers)[]) mode.layers[k] = 0;
Object.assign(mode.layers, { bells: .44, pad: .42, bass: .12, arp: .055 });
const params = computeSoundParams(mode, { hour: 14 });
const mix = { ...DEFAULT_MIX, ambience: 0 };
function render(focus: boolean) {
  const e = new LullEngine(sr, 9);
  e.setBank(bank);
  e.conduct({ kind: 'carry', on: true });
  e.setBends(true);
  e.setMode(mode, params);
  e.setTrims({ sea: 0 }, mix);
  e.play();
  const pcm = new Float32Array(frames * 2);
  const left = new Float32Array(block), right = new Float32Array(block);
  let at = 0;
  const starts = { strings: 0, piano: 0, flute: 0, clarinet: 0 }, piano: number[] = [];
  const original = SamplerVoice.prototype.start;
  SamplerVoice.prototype.start = function (...args) {
    starts[args[0]]++;
    if (args[0] === 'piano') piano.push(at);
    original.apply(this, args);
  };
  try {
    for (let i = 0; i < frames; i += block) {
      at = e.bed.time = i / sr;
      // The flute answers the piano in the closing phrase. Already ringing
      // piano notes finish on their original samples.
      if (at === 24 || at === 29) mode.orchestra.melody = at === 24 ? 'flute' : 'piano';
      if (focus && (at === 8 || at === 24)) e.setTrims({ sea: 0, bells: at === 8 ? 2 : 1 }, mix);
      e.process(left, right, block);
      for (let j = 0; j < block; j++) {
        const fade = Math.sin(Math.PI / 2 * Math.min(1, (frames - i - j) / (sr * 3))) ** 2;
        pcm[(i+j)*2] = left[j] * fade;
        pcm[(i+j)*2+1] = right[j] * fade;
      }
    }
  } finally { SamplerVoice.prototype.start = original; }
  console.log({ focus, starts, piano });
  if (Object.values(starts).includes(0)) throw Error('Incomplete quartet');
  return Buffer.from(pcm.buffer);
}

const raw = ['-f','f32le','-ar',String(sr),'-ac','2','-i','pipe:0'];
function meter(args: string[], input?: Buffer) {
  const result = spawnSync('ffmpeg', ['-hide_banner','-nostats',...args,'-af','ebur128=peak=true','-f','null','-'], { input });
  const summary = result.stderr.toString().split('Summary:').pop()!;
  const loudness = Number(/I:\s+([-\d.]+) LUFS/.exec(summary)?.[1]);
  const peak = Number(/Peak:\s+([-\d.]+) dBFS/.exec(summary)?.[1]);
  if (!Number.isFinite(loudness + peak)) throw Error(summary);
  return { loudness, peak };
}
mkdirSync('public/field', { recursive: true });
for (const focus of [false,true]) {
  const input = render(focus);
  const path = 'public/field/ice-' + (focus ? 'focus' : 'original') + '.m4a';
  const { loudness, peak } = meter(raw, input);
  const gain = Math.min(-20 - loudness, -2 - peak);
  execFileSync('ffmpeg', ['-loglevel','error','-y',...raw,'-af','volume='+gain+'dB','-c:a','aac','-b:a','128k','-movflags','+faststart',path], { input });
  console.log(path, { gain, ...meter(['-i',path]) });
}
