import { describe, expect, it } from 'vitest';
import { Fields } from '../audio/fields';
import { computeSoundParams } from '../core/context';
import { mixFor, type NatureName } from '../core/mix';
import { modeById } from '../core/modes';
import { Rng } from '../core/rng';
import { LullEngine } from './engine';
import { Field, type FieldSound } from './field';

const SR = 8000;
/** Forty seconds of a steady tone, so any hole or bump in how it is joined shows. */
const tone = (rate = SR, seconds = 40, hz = 440): FieldSound => { const x = Int16Array.from({ length: rate * seconds }, (_, i) => 12000 * Math.sin(2 * Math.PI * hz * i / rate)); return { rate, gain: 1, left: x, right: x.slice() }; };
const hiss = (rate = SR, seconds = 40): FieldSound => { const n = new Rng(7), x = () => Int16Array.from({ length: rate * seconds }, () => (n.next() * 2 - 1) * 9000); return { rate, gain: 1, left: x(), right: x() }; };

describe('a real recording of nature', () => {
  it('goes on for an hour without a hole, as loud as ever, and never the same way twice', () => {
    const f = new Field(SR, 3), sound = hiss(), loud: number[] = [], heads = new Set<string>(); f.load(sound);
    for (let i = 0, s = 0, n = 0; i < 3600 * SR; i++) { f.tick(1); s += f.left ** 2; if (++n === SR) { loud.push(Math.sqrt(s / n)); s = n = 0; } if (i % (30 * SR) === 0) heads.add(f.left.toFixed(6)); }
    const steady = loud.slice(6), usual = steady.reduce((a, b) => a + b) / steady.length;
    expect(Math.min(...steady) / usual).toBeGreaterThan(.85); expect(Math.max(...steady) / usual).toBeLessThan(1.15); expect(heads.size).toBeGreaterThan(100);
  }, 30_000);
  it('comes in slowly while the generated sound goes, and plays at its own height whatever the phone runs at', () => {
    const f = new Field(16000, 3); f.load(tone(8000)); expect(f.rest).toBe(1); f.tick(1); expect(Math.abs(f.left)).toBeLessThan(.001);
    for (let i = 0; i < 2 * 16000; i++) f.tick(1); expect(f.share).toBeCloseTo(.5, 2); expect(f.rest ** 2 + Math.sin(f.share * Math.PI / 2) ** 2).toBeCloseTo(1, 5);
    for (let i = 0; i < 2.5 * 16000; i++) f.tick(1); expect(f.rest).toBe(0);
    let turns = 0, was = 0; for (let i = 0; i < 16000; i++) { f.tick(1); if (was < 0 && f.left >= 0) turns++; was = f.left; } expect(Math.abs(turns - 440)).toBeLessThan(3);
  });
  it('is heard in place of every sound of nature, and only at the height of its slider', () => {
    const play = (name: NatureName, real: boolean, on = 1) => {
      const e = new LullEngine(SR * 2, 9), mode = modeById('focus'), l = new Float32Array(128), r = new Float32Array(128); let hum = 0, a = 0, b = 0;
      e.setBends(true); e.setMode(mode, computeSoundParams(mode, { hour: 13 })); e.setAmbience(.25); e.setOcean({ amount: .5, depth: .5, animals: [], stage: 'focus' }); e.setTrims({ [name]: on }, { ...mixFor('focus', { ocean: .5, ambience: .25, mixes: {} } as never), sea: on, weather: on });
      if (real) e.setField(name, tone(SR, 40, 500)); e.play(); e.stems = Array.from({ length: 8 }, () => new Float32Array(128));
      for (let i = 0; i < 9 * SR * 2 / 128; i++) { e.process(l, r, 128); if (i > 7 * SR * 2 / 128) for (let k = 0; k < 128; k++) { const w = 2 * Math.PI * 500 * (i * 128 + k) / SR / 2; a += e.stems[4][k] * Math.cos(w); b += e.stems[4][k] * Math.sin(w); } }
      hum = Math.hypot(a, b); return { hum, nature: e.telemetry.nature };
    };
    for (const name of ['rain', 'waves', 'wind', 'fire', 'crickets', 'birds'] as const) {
      const real = play(name, true); expect(real.nature, name).toContain(name); expect(real.hum, name).toBeGreaterThan(play(name, false).hum * 8);
      expect(play(name, true, 0).nature, name).not.toContain(name);
    }
  }, 60_000);
});

describe('fetching them', () => {
  const all = Object.fromEntries(['rain', 'waves', 'wind', 'fire', 'birds'].map((n) => [n, { file: n + '.m4a', gain: 2 }]));
  const settle = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };
  it('only what is heard, once, one after the other, and gives back what has been quiet', async () => {
    const asked: string[] = [], given: string[] = [];
    const f = new Fields((n, s) => given.push(n + (s ? '+' : '-')), { load: async (file) => { asked.push(file); return { rate: 32000, sides: [new Float32Array(9), new Float32Array(9)] }; }, now: () => 0 }, all);
    f.want([]); expect(asked).toEqual([]);
    for (const names of [['rain', 'waves'], ['rain', 'waves'], ['rain', 'waves', 'thunder'], ['wind'], ['fire'], ['fire', 'birds'], ['fire']] as NatureName[][]) { f.want(names); await settle(); }
    expect(asked).toEqual(['rain.m4a', 'waves.m4a', 'wind.m4a', 'fire.m4a', 'birds.m4a']); expect(given).toEqual(['rain+', 'waves+', 'wind+', 'rain-', 'fire+', 'birds+', 'waves-']);
    f.fresh(); f.want(['fire']); await settle(); expect(given.at(-1)).toBe('fire+');
  });
  it('goes on with the generated sound when there is no net, and asks again later', async () => {
    let now = 0, tries = 0, there = false; const given: string[] = [];
    const f = new Fields((n) => given.push(n), { load: async () => { tries++; if (!there) throw Error('offline'); return { rate: 32000, sides: [new Float32Array(9), new Float32Array(9)] }; }, now: () => now }, all);
    for (let i = 0; i < 9; i++) { f.want(['rain']); await settle(); } expect(tries).toBe(1); expect(given).toEqual([]);
    now = 31_000; there = true; f.want(['rain']); await settle(); expect(given).toEqual(['rain']);
  });
});
