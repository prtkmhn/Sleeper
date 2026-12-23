// Render the current arrangement without the optional recording or changes to the active session.
import { computeSoundParams } from '../core/context';
import { modeById } from '../core/modes';
import { LullEngine } from '../dsp/engine';
import type { SampleBank } from '../dsp/sampler';

self.onmessage = ({ data }: MessageEvent<{ id: string; bank: SampleBank; rate: number }>) => {
  const { id, bank, rate } = data;
  const mode = modeById(id);
  const engine = new LullEngine(rate, 7);
  engine.setBank(bank);
  engine.setMode(mode, computeSoundParams(mode, { hour: 14 }));
  engine.play();
  const left = new Float32Array(rate * 24), right = new Float32Array(left.length);
  for (let i = 0; i < left.length; i += 128) {
    const end = Math.min(i + 128, left.length);
    engine.process(left.subarray(i, end), right.subarray(i, end), end - i);
  }
  // Approximate listening level for comparison, with a -3 dBFS sample peak ceiling.
  let energy = 0, peak = 0;
  for (let i = 0; i < left.length; ++i) {
    energy += left[i] ** 2 + right[i] ** 2;
    peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
  }
  if (!(energy > 0) || !Number.isFinite(energy)) throw new Error('No engine signal');
  const gain = Math.min(.707 / peak, .063 / Math.sqrt(energy / (2 * left.length)));
  for (let i = 0; i < left.length; ++i) {
    left[i] *= gain;
    right[i] *= gain;
  }
  self.postMessage([left, right], { transfer: [left.buffer, right.buffer] });
};
