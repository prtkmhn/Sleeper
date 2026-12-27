import { afterEach, describe, expect, it, vi } from 'vitest';
import { alike, measure } from '../../scripts/measure';

/** A browser without a language model and without a network. */
async function open(values = new Map<string, string>()) {
  vi.resetModules();
  vi.stubGlobal('localStorage', { getItem: (k: string) => values.get(k) ?? null, setItem: (k: string, v: string) => values.set(k, v), removeItem: (k: string) => values.delete(k) });
  vi.stubGlobal('window', globalThis); vi.stubGlobal('fetch', () => { throw new Error('offline'); });
  return { values, ...await import('./compose'), ...await import('./store'), ...await import('../core/modes'), ...await import('../core/worlds') };
}
afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });
const WISHES = ['Rain on a wooden boat', 'Slow piano for a tired evening', 'Bright, for a morning run', 'A lullaby under the ice', 'rain on a tin roof in kyoto', 'rain on a tin roof in paris', 'my grandmother’s garden', 'сон на берегу моря', '雨の夜', 'coffee and an old book', 'nothing at all', 'nothing at all today'];

describe('a new song from your words', () => {
  it('works offline, plays by its id, and is there again tomorrow', async () => {
    const a = await open(), s = await a.songFromWords('Rain on a wooden boat');
    expect(s).toEqual({ id: expect.stringMatching(/^ai-/), name: 'Rain on a Wooden Boat' }); expect(a.modeById(s.id).name).toBe(s.name);
    const b = await open(a.values); expect(b.modeById(s.id).id).toBe(s.id); expect(b.composedRecipes()[0].name).toBe(s.name);
  });
  it('is the same for the same words, and another one for others', async () => {
    const a = await open(), made = []; for (const w of WISHES) made.push(await a.songFromWords(w));
    expect(new Set(made.map((s) => s.id)).size).toBe(WISHES.length); expect(new Set(made.map((s) => s.name)).size).toBe(WISHES.length);
    expect(await a.songFromWords('  rain on a WOODEN boat ')).toEqual(made[0]); expect(a.composedRecipes()).toHaveLength(WISHES.length);
    const kind = made.map(({ id }) => { const m = a.oceanMode(a.modeById(id)); return [m.rootMidi % 12, m.scale.join(), Math.round(m.tempo.base), m.orchestra.melody].join('|'); });
    expect(new Set(kind).size).toBe(WISHES.length);
    expect(made[6].name).toBe("My Grandmother's Garden");
    await expect(a.songFromWords('  … ')).rejects.toThrow();
  });
  it('can be thrown away, with its heart', async () => {
    const a = await open(), s = await a.songFromWords('my old dog'), t = await a.songFromWords('my young cat'); a.toggleFavorite('m:' + s.id); a.toggleFavorite('m:' + t.id);
    a.forgetSong(s.id); expect(a.composedRecipes().map((r) => r.name)).toEqual([t.name]); expect(a.settings.get().favorites).toEqual(['m:' + t.id]);
    a.forgetSong('focus'); expect(a.composedRecipes()).toHaveLength(1); expect((await open(a.values)).modeById(s.id).id).toBe('focus');
  });
  it('keeps to the limits of every other song', async () => {
    const a = await open(), { LullEngine } = await import('../dsp/engine'), { testBank } = await import('../dsp/testbank'), { computeSoundParams } = await import('../core/context'), { DEFAULT_MIX } = await import('../core/mix'), SR = 16000, bank = testBank(), prints: number[][] = [];
    for (const w of WISHES.slice(0, 8)) {
      const mode = a.oceanMode(a.modeById((await a.songFromWords(w)).id)), e = new LullEngine(SR, 3), L = new Float32Array(12 * SR), R = new Float32Array(12 * SR);
      expect(['piano', 'strings', 'flute', 'clarinet']).toContain(mode.orchestra.melody); expect(mode.home).toBeTruthy();
      e.setBank(bank); e.conduct({ kind: 'carry', on: true }); e.setTrims({ sea: 0 }, DEFAULT_MIX); e.setMode(mode, computeSoundParams(mode, { hour: 14 })); e.play();
      for (let i = 0; i < L.length; i += 160) { e.bed.time = i / SR; e.process(L.subarray(i, i + 160), R.subarray(i, i + 160), 160); }
      const m = measure(L, R, SR); prints.push(m.print);
      expect(m.lufs, w).toBeGreaterThan(-26); expect(m.lufs, w).toBeLessThan(-12); expect(m.peak, w).toBeLessThan(.85); expect(m.high, w).toBeLessThan(-22); expect(m.hole, w).toBeLessThan(.6);
    }
    prints.forEach((p, i) => prints.slice(i + 1).forEach((q, k) => expect(alike(p, q), `${WISHES[i]} / ${WISHES[i + 1 + k]}`).toBeLessThan(.98)));
  }, 60_000);
});
