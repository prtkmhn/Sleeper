// Walk the real sample clock through the ends of the tempo ramps. Keep only
// summaries of each 15 s window, not gigabytes of redundant stereo files.
import { writeFileSync } from 'node:fs';
import { modeById } from '../src/core/modes';
import { computeSoundParams } from '../src/core/context';
import { LullEngine } from '../src/dsp/engine';
import { STAGE_IDS, STAGES } from '../src/core/stage';
import { tempoAt } from '../src/dsp/score';
import { loadNodeBank } from './node-bank';

const sr = 48000, bank = loadNodeBank('public/samples');
const dir = process.argv[2] ?? '.build/r5-sound';
const l = new Float32Array(128), r = new Float32Array(128);
const fmt = (v: number) => +v.toFixed(3);
for (const id of STAGE_IDS) {
  const m = modeById(id), e = new LullEngine(sr);
  e.setMode(m, computeSoundParams(m, { hour: 11 }));
  e.setBank(bank);
  e.play();
  const stage = STAGES[id], seconds = Math.max(120, (stage.tempo.overMinutes ?? 0) * 60 + 30);
  const windows = [];
  let onset = 0, last = 0, beats = 0, maxError = 0;
  const start = performance.now();
  for (let t = 0; t < seconds; t += 15) {
    let sum = 0, peak = 0, delta = 0, previous = 0;
    for (let j = 0; j < 15 * sr; j += 128) {
      e.process(l, r, 128);
      if (e.telemetry.beats !== beats) {
        beats = e.telemetry.beats;
        onset = t + j / sr;
        if (beats > 1) {
          const err = Math.abs(onset - last - 60 / tempoAt(stage, (last + onset) / 2));
          maxError = Math.max(maxError, err);
        }
        last = onset;
      }
      for (let i = 0; i < 128; i++) {
        sum += l[i] * l[i] + r[i] * r[i];
        peak = Math.max(peak, Math.abs(l[i]), Math.abs(r[i]));
        if (i || j) delta = Math.max(delta, Math.abs(l[i] - previous));
        previous = l[i];
      }
    }
    if (!Number.isFinite(sum) || !sum) throw new Error(id + ' invalid audio at ' + t);
    windows.push({
      end: t + 15, bpm: fmt(e.band!.bpm), beats, rms: fmt(10 * Math.log10(sum / (30 * sr))),
      peak: fmt(20 * Math.log10(peak)), delta: fmt(delta)
    });
  }
  const speed = fmt(1000 * seconds / (performance.now() - start));
  const summary = {
    id, seconds, beats, speed, maxBeatErrorMs: fmt(maxError * 1000),
    endBpm: windows.at(-1)!.bpm, peak: Math.max(...windows.map(w => w.peak)),
    maxStep: Math.max(...windows.map(w => w.delta)), range: [Math.min(...windows.map(w => w.rms)), Math.max(...windows.map(w => w.rms))]
  };
  console.log(JSON.stringify(summary));
  writeFileSync(dir + '/' + id + '-endurance.json', JSON.stringify({ summary, windows }, null, 2));
}
