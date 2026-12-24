import { computeSoundParams } from '../../core/context';
import { modeById } from '../../core/modes';
import { PARTS } from '../../core/voices';
import type { Part } from '../../core/types';
import { LullEngine } from '../../dsp/engine';
import type { SampleBank } from '../../dsp/sampler';

/** One animal of a song, alone, at one of the three heights: every other part is turned down to nothing. */
export function solo(song: string, part: Part, pitch: number, seconds: number, rate: number, bank: SampleBank = {}): [Float32Array, Float32Array] {
  const mode = modeById(song), engine = new LullEngine(rate, 7);
  engine.setBank(bank);
  engine.setMode(mode, computeSoundParams(mode, { hour: 14 }));
  engine.setAmbience(0);
  engine.setParts({ [part]: { pan: 0, pitch } });
  engine.setTrims(Object.fromEntries(PARTS.map(p => [p, p === part ? 1 : 0])));
  engine.play();
  engine.conduct({ kind: 'solo', part });
  const left = new Float32Array(rate * seconds), right = new Float32Array(left.length);
  for (let i = 0; i < left.length; i += 128) {
    const end = Math.min(i + 128, left.length);
    engine.process(left.subarray(i, end), right.subarray(i, end), end - i);
  }
  return [left, right];
}

/** A plain 16-bit sound file, brought up to an even listening level, so one <audio> element plays everything. */
export function wav(left: Float32Array, right: Float32Array, rate: number): ArrayBuffer {
  let peak = 0, energy = 0;
  for (let i = 0; i < left.length; i++) {
    peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
    energy += left[i] ** 2 + right[i] ** 2;
  }
  const gain = energy > 0 ? Math.min(.8 / peak, .1 / Math.sqrt(energy / (2 * left.length))) : 0;
  const out = new DataView(new ArrayBuffer(44 + left.length * 4));
  const text = (at: number, s: string) => [...s].forEach((c, i) => out.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF'); out.setUint32(4, 36 + left.length * 4, true); text(8, 'WAVEfmt ');
  out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, 2, true);
  out.setUint32(24, rate, true); out.setUint32(28, rate * 4, true); out.setUint16(32, 4, true); out.setUint16(34, 16, true);
  text(36, 'data'); out.setUint32(40, left.length * 4, true);
  for (let i = 0; i < left.length; i++) {
    out.setInt16(44 + i * 4, left[i] * gain * 32767, true);
    out.setInt16(46 + i * 4, right[i] * gain * 32767, true);
  }
  return out.buffer as ArrayBuffer;
}
