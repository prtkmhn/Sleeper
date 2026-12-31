import { describe, expect, it } from 'vitest';
import { computeSoundParams } from '../core/context';
import { modeById } from '../core/modes';
import { LullEngine } from './engine';

const SR = 24000, N = 256, LONG = 8 * SR;
/** A wide chord with the overtones that every instrument has. */
const NOTES = [98, 147, 247, 392, 587];
/** Rain with a finished song in it, and a friend beside every animal who would like to play along. */
function play(whole: boolean, faders = [1, 1, 1, 1]) {
  const e = new LullEngine(SR, 3), mode = modeById('rain'); e.conduct({ kind: 'carry', on: true }); e.setBends(true); e.setMode(mode, computeSoundParams(mode, { hour: 13 })); e.setTrims({ bass: faders[0], pad: faders[1], bells: faders[2], arp: faders[3] });
  e.setBed({ tempo: 60, wait: 0, cues: [{ zero: 0, from: 0, to: 99, beat: null, notes: [[0, 4, 7]], ...(whole && { whole, since: 0 }) }] }); e.play();
  const l = new Float32Array(N), r = new Float32Array(N), song = new Float32Array(LONG), out = new Float32Array(LONG); e.stems = Array.from({ length: 8 }, () => new Float32Array(N)); let added = 0;
  for (let i = 0; i < LONG; i++) song[i] = NOTES.reduce((s, hz) => s + [1, 2, 3, 4, 5, 6].reduce((t, k) => t + .03 / k * Math.sin(2 * Math.PI * hz * k * i / SR), 0), 0);
  for (let i = 0; i + N <= LONG; i += N) { e.bed.time = i / SR; const x = song.subarray(i, i + N); e.process(l, r, N, x, x); out.set(e.stems[0], i); for (const v of e.stems[2]) added = Math.max(added, Math.abs(v)); }
  return { song, out, added, level: [...e.bed.pieces.level], delay: e.bed.pieces.delay };
}
describe('a whole song by a real artist', () => {
  it('comes out as it went in, and nobody plays along', () => {
    const { song, out, added, delay } = play(true); expect(added).toBe(0);
    let xy = 0, xx = 0, yy = 0; for (let i = 5 * SR; i < LONG - N; i++) { const x = song[i - delay], y = out[i]; xy += x * y; xx += x * x; yy += y * y; }
    expect(yy).toBeGreaterThan(0); expect(xy * xy / (xx * yy)).toBeGreaterThan(.99);
  });
  it('lets every animal move with its own part', () => { for (const v of play(true).level) { expect(v).toBeGreaterThan(.05); expect(v).toBeLessThan(1); } });
  it('an animal turned down takes its part away, and its part alone', () => { const { level } = play(true, [1, 1, 0, 1]); expect(level[2]).toBeLessThan(.01); for (const k of [0, 1, 3]) expect(level[k]).toBeGreaterThan(.05); });
});
