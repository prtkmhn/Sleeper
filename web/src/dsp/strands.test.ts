import { describe, expect, it } from 'vitest';
import { computeSoundParams } from '../core/context';
import { modeById } from '../core/modes';
import { LullEngine } from './engine';
import { StageNote } from './stage-note';
import { Strands } from './strands';

const SR = 16000, TONES = [120, 380, 760, 1900], CUTS = [240, 560, 1150];
const input = (t: number) => TONES.reduce((s, hz) => s + .06 * Math.sin(2 * Math.PI * hz * t), 0);
/** How loud one tone is in a stretch of sound. */
function tone(out: Float32Array, hz: number, from: number, to: number) {
  let a = 0, b = 0;
  for (let i = Math.floor(from * SR); i < to * SR; i++) { a += out[i] * Math.sin(2 * Math.PI * hz * i / SR); b += out[i] * Math.cos(2 * Math.PI * hz * i / SR); }
  return 2 * Math.hypot(a, b) / ((to - from) * SR);
}
function run(seconds: number, act: (s: Strands, t: number) => void, tide = .5, faders = [1, 1, 1, 1]) {
  const s = new Strands(SR), out = new Float32Array(seconds * SR), right = new Float32Array(seconds * SR);
  for (let i = 0; i < out.length; i++) {
    if (i % 32 === 0) { act(s, i / SR); s.ease(32 / SR, tide, CUTS, faders); }
    const x = input(i / SR); s.tick(x, x); out[i] = s.left; right[i] = s.right;
  }
  return { s, out, right };
}
const once = (at: number, f: (s: Strands) => void) => { let done = false; return (s: Strands, t: number) => { if (t === 0) s.carry(true); if (!done && t >= at) { done = true; f(s); } }; };

describe('the recording in four strands', () => {
  it('is exactly the recording while nothing carries it, and stays it while something does', () => {
    const off = run(1, () => {}), on = run(2, once(9, () => {}));
    let worst = 0, rest = 0;
    for (let i = 0; i < off.out.length; i++) worst = Math.max(worst, Math.abs(off.out[i] - Math.fround(input(i / SR))));
    for (let i = SR; i < on.out.length; i++) rest = Math.max(rest, Math.abs(on.out[i] - input(i / SR)));
    expect(worst).toBe(0);
    expect(rest).toBeLessThan(1e-4);
  });
  it('lifts the touched part at once, sinks the others a little, and comes back by itself', () => {
    for (let b = 0; b < 4; b++) {
      const { out } = run(6, once(1, (s) => s.ask({ kind: 'strand', band: b, amount: 1, for: 1.5 }))), hz = TONES[b];
      const before = tone(out, hz, .4, 1), soon = tone(out, hz, 1.15, 1.35), up = tone(out, hz, 1.6, 2.4), after = tone(out, hz, 5.4, 6);
      expect(20 * Math.log10(soon / before), `part ${b} at once`).toBeGreaterThan(2.5);
      expect(20 * Math.log10(up / before), `part ${b}`).toBeGreaterThan(3.5);
      expect(20 * Math.log10(up / before)).toBeLessThan(9.5);
      expect(Math.abs(20 * Math.log10(after / before))).toBeLessThan(.4);
      const other = TONES[(b + 2) % 4];
      expect(tone(out, other, 1.6, 2.4)).toBeLessThan(tone(out, other, .4, 1));
    }
  });
  it('lifts more, less or nothing at all, as the Animals fader says', () => {
    const lift = (touch: number) => { const { out } = run(2, once(1, (s) => { s.touch = touch; s.ask({ kind: 'strand', band: 1, amount: 1, for: 5 }); })); return 20 * Math.log10(tone(out, TONES[1], 1.5, 2) / tone(out, TONES[1], .4, .9)); };
    expect(Math.abs(lift(0))).toBeLessThan(.1);
    expect(lift(.5)).toBeGreaterThan(1);
    expect(lift(1)).toBeGreaterThan(lift(.5) + 1);
  });
  it('plays a held part alone until it is let go', () => {
    const { out } = run(9, (s, t) => { if (t === 0) s.carry(true); if (t === 1) s.ask({ kind: 'strand', band: 2, amount: .6, hold: true, alone: true }); if (t === 4) s.ask({ kind: 'strand', band: 2, amount: 0, hold: true }); });
    expect(20 * Math.log10(tone(out, 120, 2.5, 3.8) / tone(out, 120, .4, 1))).toBeLessThan(-9);
    expect(20 * Math.log10(tone(out, 760, 2.5, 3.8) / tone(out, 760, .4, 1))).toBeGreaterThan(0);
    expect(Math.abs(20 * Math.log10(tone(out, 120, 8.4, 9) / tone(out, 120, .4, 1)))).toBeLessThan(.5);
  });
  it('leans to the side of the finger, follows the faders, and is brighter when full', () => {
    const { out, right } = run(3, once(.5, (s) => s.ask({ kind: 'strand', band: 2, amount: 1, for: 2, x: 1 })));
    expect(tone(right, 760, 1.2, 2.2)).toBeGreaterThan(1.2 * tone(out, 760, 1.2, 2.2));
    const mute = run(3, once(9, () => {}), .5, [1, 0, 1, 1]).out;
    expect(20 * Math.log10(tone(mute, 380, 2, 3) / tone(mute, 120, 2, 3))).toBeLessThan(-4);
    const calm = run(3, once(9, () => {}), 0).out, full = run(3, once(9, () => {}), 1).out;
    expect(tone(full, 1900, 2, 3)).toBeGreaterThan(2 * tone(calm, 1900, 2, 3));
  });
});

describe('an animal that carries the song', () => {
  const play = (carry: boolean, act: (e: LullEngine, t: number) => void = () => {}) => {
    const e = new LullEngine(SR, 5), mode = modeById('focus'), N = 128, l = new Float32Array(N), r = new Float32Array(N), bed = new Float32Array(N);
    let notes = 0; const start = StageNote.prototype.start;
    StageNote.prototype.start = function (this: StageNote, ...a: Parameters<typeof start>) { notes++; return start.apply(this, a); };
    try {
      e.setMode(mode, computeSoundParams(mode, { hour: 14 }));
      e.setBed({ tempo: 80, wait: 0, cues: [{ zero: 0, from: 0, to: 60, beat: null, notes: Array.from({ length: 30 }, () => [7, 11, 2]), cuts: CUTS }] });
      e.conduct({ kind: 'tide', amount: 1 }); e.conduct({ kind: 'carry', on: carry }); e.play();
      let peak = 0;
      for (let i = 0; i < 40 * SR / N; i++) {
        const t = i * N / SR;
        for (let k = 0; k < N; k++) bed[k] = input(t + k / SR);
        e.bed.time = t; act(e, t); e.process(l, r, N, bed, bed);
        for (const v of l) peak = Math.max(peak, Math.abs(v));
      }
      return { notes, peak, e };
    } finally { StageNote.prototype.start = start; }
  };
  it('rests every player, also when a page asks for one, and tells how strong each part is', () => {
    expect(play(false).notes).toBeGreaterThan(5);
    const { notes, e } = play(true, (g, t) => { if (t === 8) { g.conduct({ kind: 'feature', part: 'bells' }); g.conduct({ kind: 'gather' }); g.phrase('pad'); } });
    expect(notes).toBe(0);
    expect(e.telemetry.strands).toHaveLength(4);
    for (const v of e.telemetry.strands!) expect(v).toBeGreaterThan(.1);
  });
  it('never clips, however much is touched', () => {
    const { peak } = play(true, (g, t) => { if (t % 1 === 0) for (let band = 0; band < 4; band++) g.conduct({ kind: 'strand', band, amount: 1.4, for: 2 }); });
    expect(peak).toBeLessThan(.9);
  });
});
