import { describe, expect, it } from 'vitest';
import { Bands, Cover, Ear, FALL, RISE, STAY } from './snore';

const SR = 8000;
/** The same luck every time. */
function dice(seed: number) { let a = seed; return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }; }
type Make = (t: number) => number;
/** Lets the ear listen to `seconds` of a sound over a quiet room. How often it said "snoring". */
function hears(seconds: number, make: Make, own: Make = () => 0, seed = 7): number {
  const r = dice(seed), ear = new Ear(); let said = 0, t = 0;
  const bands = new Bands(SR, (l, h) => { if (ear.push(l, h, own(t))) said++; }), block = new Float32Array(128);
  for (let n = 0; n < seconds * SR; n += 128) { for (let i = 0; i < 128; i++) { t = (n + i) / SR; block[i] = make(t) + (r() - .5) * .0016; } bands.push(block); }
  return said;
}
/** Up, there, and down again. */
const swell = (t: number, up: number, long: number, down: number) => t < 0 ? 0 : t < up ? t / up : t < long ? 1 : Math.max(0, 1 - (t - long) / down);
/** Breaths that rattle: forty to seventy small blows a second in a low throat, one breath every `every` seconds. */
function snoring(every = 4.2, loud = .05, seed = 3): Make {
  const r = dice(seed), at: { t: number; long: number; hz: number; loud: number }[] = [];
  for (let t = 2; t < 400; t += every * (.92 + .16 * r())) at.push({ t, long: .8 + .5 * r(), hz: 45 + 20 * r(), loud: loud * (.75 + .5 * r()) });
  const hiss = dice(9); let i = 0;
  return (t) => {
    while (i < at.length - 1 && t > at[i + 1].t) i++;
    const b = at[i], u = t - b.t, e = swell(u, .15, b.long, .3); if (!e) return 0;
    const blow = (u * b.hz) % 1 / b.hz;
    return b.loud * e * Math.exp(-blow * 70) * (Math.sin(6.283 * 190 * blow) + .6 * Math.sin(6.283 * 420 * blow) + .5 * (hiss() - .5));
  };
}
/** Words: syllables of all lengths, in phrases of all lengths. */
function talking(loud = .05, seed = 5): Make {
  const r = dice(seed), at: { t: number; long: number; hz: number; s: boolean }[] = [];
  for (let t = 1; t < 400;) { const many = 2 + Math.floor(r() * 9); for (let k = 0; k < many; k++) { const long = .1 + .16 * r(); at.push({ t, long, hz: 110 + 70 * r(), s: r() < .3 }); t += long + .05 + .07 * r(); } t += .4 + 2.4 * r(); }
  const hiss = dice(11); let i = 0;
  return (t) => {
    while (i < at.length - 1 && t > at[i + 1].t) i++;
    const b = at[i], e = swell(t - b.t, .03, b.long, .05); if (!e) return 0;
    let v = 0; for (let k = 1; k < 16; k++) v += Math.sin(6.283 * b.hz * k * t) / k * (k * b.hz > 1200 && k * b.hz < 2600 ? 2.5 : 1);
    return loud * e * (b.s ? (hiss() - .5) * 2 : v * .5);
  };
}
const chord = (t: number, hz: number[]) => hz.reduce((a, f, i) => a + Math.sin(6.283 * f * t + i), 0) / hz.length;

describe('the ear', () => {
  it('hears snoring, slow or quick, near or far', () => {
    expect(hears(60, snoring())).toBeGreaterThan(0);
    expect(hears(90, snoring(6.5, .03, 4))).toBeGreaterThan(0);
    expect(hears(60, snoring(3.1, .012, 6))).toBeGreaterThan(0);
  });
  it('needs a few breaths first, and then says it at most twice a minute', () => {
    expect(hears(9, snoring())).toBe(0);
    const said = hears(180, snoring()); expect(said).toBeGreaterThan(2); expect(said).toBeLessThanOrEqual(6);
  });
  it('hears it through soft music from our own speaker', () => {
    const pad: Make = (t) => .006 * chord(t, [196, 247, 294]) * (.8 + .2 * Math.sin(t * .4)), s = snoring();
    expect(hears(90, (t) => s(t) + pad(t), (t) => .8 + .2 * Math.sin(t * .4))).toBeGreaterThan(0);
  });
  it('leaves words, silence and single coughs alone', () => {
    for (const seed of [1, 2, 3, 4, 5]) expect(hears(180, talking(.05, seed)), `voice ${seed}`).toBe(0);
    expect(hears(120, () => 0)).toBe(0);
    expect(hears(120, (t) => t % 31 < .3 ? .2 * (dice(Math.floor(t * 8000))() - .5) : 0)).toBe(0);
  });
  it('leaves our own music alone: chords that swell, a slow beat, waves', () => {
    const wave = (t: number) => swell(t % 4, 1.2, 1.6, 1.8), beat = (t: number) => Math.exp(-(t % (60 / 72)) * 9);
    expect(hears(120, (t) => .06 * wave(t) * chord(t, [131, 165, 196, 262]), wave), 'chords').toBe(0);
    // Chords that come as quickly as a breath does: only our own level gives them away.
    const quick = (t: number) => swell(t % 4, .1, .9, .5);
    expect(hears(120, (t) => .06 * quick(t) * chord(t, [131, 165, 196]), quick), 'quick chords').toBe(0);
    expect(hears(120, (t) => .08 * beat(t) * Math.sin(6.283 * 80 * t), beat), 'beat').toBe(0);
    const r = dice(8); let brown = 0;
    expect(hears(150, (t) => { brown += (r() - .5 - brown) * .06; return .5 * brown * Math.max(0, Math.sin(6.283 * t / 7)) ** 1.5; }), 'waves').toBe(0);
  });
});

describe('the cover', () => {
  const run = (c: Cover, from: number, to: number) => { const all: number[] = []; for (let t = from; t < to; t++) all.push(c.at(t)); return all; };
  it('comes up slowly, stays ten minutes and lets go, without a jump', () => {
    const c = new Cover(); expect(run(c, 0, 20).every((v) => v === 0)).toBe(true);
    c.heard(20); const all = run(c, 20, 20 + STAY + FALL + 10);
    expect(all[10]).toBeLessThan(.25); expect(all[RISE + 2]).toBe(1); expect(all[STAY - 2]).toBe(1); expect(all.at(-1)).toBe(0);
    expect(Math.max(...all.slice(1).map((v, i) => Math.abs(v - all[i])))).toBeLessThan(.04);
    expect(c.times).toBe(1); expect(c.active).toBe(false);
  });
  it('stays up while it goes on snoring, and counts that once', () => {
    const c = new Cover(); c.at(0); c.heard(0); for (let t = 0; t < 1500; t++) { if (t % 100 === 0) c.heard(t); c.at(t); }
    expect(c.at(1500)).toBe(1); expect(c.times).toBe(1);
    run(c, 1501, 2600); c.heard(2600); expect(c.times).toBe(2);
  });
  it('does not jump after the page was asleep, and is gone when the music stops', () => {
    const c = new Cover(); c.at(0); c.heard(0); expect(c.at(300)).toBeLessThan(.02);
    run(c, 301, 400); c.drop(); expect(c.at(401)).toBe(0); expect(c.active).toBe(false);
  });
});
