import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { withReview, type Feedback } from '../../../core/auditions';
import { understand } from '../../../core/smartpick';
import { STAGE_IDS, STAGES } from '../../../core/stage';
import type { RideApi } from '../kit';

const ducks: boolean[] = [], sounds: { started: number; stopped: number }[] = [];
const param = () => ({ value: 0, setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(), cancelScheduledValues: vi.fn() });
const ctx = {
  currentTime: 0, destination: {},
  createBuffer: (channels: number, length: number) => ({ numberOfChannels: channels, length, copyToChannel: vi.fn() }),
  createBufferSource: () => { const s = { started: 0, stopped: 0, context: ctx, connect: vi.fn(), start: () => { s.started++; }, stop: () => { s.stopped++; }, buffer: null, onended: null }; sounds.push(s); return s; },
  createGain: () => ({ gain: param(), connect: vi.fn(), disconnect: vi.fn() }),
};
const player = { state: 'running', previewOutput: () => ({ ctx, ready: Promise.resolve() }), duck: (on: boolean) => { ducks.push(on); }, beds: { judge: vi.fn() } };
vi.mock('../../../audio/player', () => ({ player }));

const beds = JSON.parse(readFileSync('public/beds/beds.json', 'utf8'));
let online = true, asked: string[] = [];
beforeEach(() => {
  const store = new Map<string, string>();
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'performance'] });
  vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); }, removeItem: (k: string) => { store.delete(k); } });
  vi.stubGlobal('window', Object.assign(new EventTarget(), { innerWidth: 390, innerHeight: 844, setTimeout, clearTimeout, setInterval, clearInterval, matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }) }));
  for (const k of ['innerWidth', 'innerHeight'] as const) vi.stubGlobal(k, window[k]);
  vi.stubGlobal('Audio', class { volume = 1; loop = false; });
  vi.stubGlobal('fetch', vi.fn(async (url: string) => { asked.push(url); if (!online && !url.endsWith('.json')) throw new Error('No net'); return { ok: true, json: async () => beds, arrayBuffer: async () => new ArrayBuffer(8) }; }));
  vi.stubGlobal('OfflineAudioContext', class { async decodeAudioData() { return { numberOfChannels: 2, length: 24000 * 60, getChannelData: () => new Float32Array(24000 * 60) }; } });
  online = true; asked = []; ducks.length = 0; sounds.length = 0; player.state = 'running';
});
afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); vi.unstubAllGlobals(); });

/** A page as it first comes on the screen. */
async function shown(page: ReactElement, more: Partial<RideApi> = {}): Promise<string> {
  // Measuring waits for a real screen; React says so on every page.
  const loud = console.error;
  vi.spyOn(console, 'error').mockImplementation((...a) => { if (!String(a[0]).includes('useLayoutEffect does nothing on the server')) loud(...a); });
  const { RideCtx } = await import('../kit');
  const api = { kind: 'clouds', song: vi.fn(), go: vi.fn(), back: vi.fn(), close: vi.fn(), say: vi.fn(), sheet: vi.fn(), ...more } as unknown as RideApi;
  return renderToStaticMarkup(<RideCtx.Provider value={api}>{page}</RideCtx.Provider>);
}
const names = (html: string) => [...html.matchAll(/aria-label="([^"]*)"/g)].map((m) => m[1]);

describe('the songs of the four places', () => {
  it('has every song of the app in exactly one place, four in each', async () => {
    const { PLACES, songsOf } = await import('./music');
    expect(PLACES.map((p) => songsOf(p.id).length)).toEqual([4, 4, 4, 4]);
    expect(PLACES.flatMap((p) => songsOf(p.id)).sort()).toEqual([...STAGE_IDS].sort());
  });
  it('shows all sixteen on the Songs page, going from place to place in either direction', async () => {
    const { ask, placeBeside } = await import('./music'), { Songs } = await import('./Songs');
    for (const dir of [1, -1]) {
      const seen = new Set<string>();
      let place = 'reef' as Parameters<typeof placeBeside>[0];
      for (let i = 0; i < 4; i++) {
        ask({ place });
        const found = names(await shown(<Songs />)).filter((n) => STAGE_IDS.some((id) => STAGES[id].name === n));
        expect(found).toHaveLength(4);
        found.forEach((n) => seen.add(n));
        place = placeBeside(place, dir);
      }
      expect(place).toBe('reef');
      expect(seen.size).toBe(16);
    }
  });
  it('draws a line of its own for every song, never far from its row', async () => {
    const { SHAPE } = await import('./music'), drawn = new Set<string>();
    expect(Object.keys(SHAPE).sort()).toEqual([...STAGE_IDS].sort());
    for (const id of STAGE_IDS) {
      const line = Array.from({ length: 81 }, (_, i) => SHAPE[id](i / 80, 3));
      for (let t = 0; t < 20; t += .37) for (let i = 0; i <= 80; i++) expect(Math.abs(SHAPE[id](i / 80, t)), id).toBeLessThan(24);
      drawn.add(line.map((v) => v.toFixed(1)).join());
    }
    expect(drawn.size).toBe(16);
  });
  it('fits four rows with their rings on every screen', async () => {
    const { lay } = await import('./Songs');
    for (const [w, h, u] of [[320, 568, .72], [390, 844, 1], [844, 390, .8], [820, 1180, 1.2], [1440, 900, 1.1]]) {
      const box = { w, h, x0: 0, x1: w, y0: h * .15, y1: h * .8, u } as Parameters<typeof lay>[0], { ys, r, step, x, end } = lay(box);
      expect(step).toBeGreaterThanOrEqual(2 * r);
      expect(ys[0] - r).toBeGreaterThanOrEqual(box.y0);
      expect(ys[3] + r).toBeLessThanOrEqual(box.y1);
      expect(x - r).toBeGreaterThanOrEqual(0); expect(end).toBeLessThanOrEqual(w);
    }
  });
});

describe('the places', () => {
  it('shows all four and says where you are', async () => {
    const { Places } = await import('./Places');
    const found = names(await shown(<Places />, { kind: 'kelp' }));
    for (const n of ['Sky', 'Reef', 'Kelp, you are here', 'Deep']) expect(found).toContain(n);
  });
  it('opens on the song you heard there last, or on its first', async () => {
    const { lastIn, PLACES } = await import('./music'), { HOME } = await import('../../../world/ride/realms');
    expect(lastIn('deep', 'ocean', { recents: ['m:focus', 'm:lullaby', 'm:sleep'] })).toBe('lullaby');
    expect(lastIn('deep', 'sleep', { recents: ['m:lullaby'] })).toBe('sleep');
    for (const { id } of PLACES) expect(HOME[lastIn(id, '', { recents: [] })]).toBe(id);
  });
});

describe('all music', () => {
  it('keeps every recording and every animal, whatever the filter', async () => {
    const { songs, pick } = await import('../../music/pieces'), { itemsOf, linesOf } = await import('./music');
    const all = songs(beds), none: Feedback = new Map(), show = (f: object, votes = none) => linesOf(pick(all, { song: '', maker: '', loved: false, ...f }, votes)).flatMap(itemsOf).map((i) => i.id);
    const every = all.flatMap((s) => [...s.pieces, ...s.animals.flatMap((a) => a.items)]).map((i) => i.id);
    expect(show({}).sort()).toEqual([...every].sort());
    expect([...show({ maker: 'person' }), ...show({ maker: 'chatgpt' }), ...show({ maker: 'animal' })].sort()).toEqual([...every].sort());
    expect(STAGE_IDS.flatMap((song) => show({ song })).sort()).toEqual([...every].sort());
    const loved = [every[2], every[40], every[every.length - 1]];
    expect(show({ loved: true }, loved.reduce((v, id) => withReview(v, id, 'Love'), none)).sort()).toEqual([...loved].sort());
  });
  it('offers the five filters', async () => {
    const { All } = await import('./All'), html = await shown(<All />);
    for (const w of ['All', 'People', 'ChatGPT', 'Loved', 'Animals']) expect(html).toContain(`>${w}</button>`);
  });
});

describe('listening first', () => {
  const first = async () => {
    const { First } = await import('../../music/first'), { catalogue } = await import('../../music/listen');
    await catalogue();
    // The page has been open for a while.
    await vi.advanceTimersByTimeAsync(1000);
    const host = { choose: vi.fn(), fill: vi.fn(), fail: vi.fn() };
    return { host, first: new First(host) };
  };
  const most = (fill: ReturnType<typeof vi.fn>) => Math.max(...fill.mock.calls.map(([k]) => k as number));
  it('gives your own song back when you let go early', async () => {
    const { host, first: f } = await first();
    f.start('sleep');
    await vi.advanceTimersByTimeAsync(5000);
    expect(ducks).toEqual([true]);
    expect(sounds.map((s) => s.started)).toEqual([1]);
    expect(asked.at(-1)).toContain('beds/sleep');
    expect(most(host.fill)).toBeGreaterThan(.5);
    f.lift();
    await vi.advanceTimersByTimeAsync(20000);
    expect(host.choose).not.toHaveBeenCalled();
    expect(ducks).toEqual([true, false]);
    expect(sounds[0].stopped).toBe(1);
    expect(host.fill).toHaveBeenLastCalledWith(0);
  });
  it('makes it yours when the ring is full, once', async () => {
    const { host, first: f } = await first();
    f.start('sleep');
    await vi.advanceTimersByTimeAsync(8200);
    expect(host.choose.mock.calls).toEqual([['sleep']]);
    f.lift();
    expect(ducks).toEqual([true]);
    await vi.advanceTimersByTimeAsync(20000);
    expect(host.choose).toHaveBeenCalledTimes(1);
    expect(ducks).toEqual([true, false]);
  });
  it('is silent and leaves everything as it was when the finger was gone before the sound came', async () => {
    const { host, first: f } = await first();
    f.start('sleep'); f.lift();
    await vi.advanceTimersByTimeAsync(20000);
    expect(sounds).toHaveLength(0); expect(ducks).toEqual([]);
    expect(host.choose).not.toHaveBeenCalled(); expect(host.fail).not.toHaveBeenCalled();
  });
  it('says so when there is no net, and chooses nothing', async () => {
    const { host, first: f } = await first();
    online = false;
    f.start('sleep');
    await vi.advanceTimersByTimeAsync(20000);
    expect(host.fail).toHaveBeenCalledTimes(1); expect(host.choose).not.toHaveBeenCalled(); expect(ducks).toEqual([]);
  });
  it('waits for the finger to lift on a phone that plays nothing before', async () => {
    const { host, first: f } = await first();
    player.state = 'idle';
    f.start('sleep');
    await vi.advanceTimersByTimeAsync(12000);
    expect(host.choose).not.toHaveBeenCalled();
    f.lift();
    expect(host.choose.mock.calls).toEqual([['sleep']]);
  });
});

describe('how you feel', () => {
  it('names the song that the words really bring', async () => {
    const { MOODS, heard } = await import('./music'), { Mood } = await import('./Mood');
    for (const m of MOODS) {
      const { mode } = understand(m.ask);
      expect(m.said.startsWith(STAGES[mode!].name + ','), `${m.ask}: ${mode}`).toBe(true);
    }
    expect(understand(MOODS[0].ask).minutes).toBe(90);
    expect(heard('rainy evening, 30 min')).toBe('Rainy Outside, 30 minutes.');
    const html = await shown(<Mood />);
    for (const w of [...MOODS.map((m) => m.name), 'Say it in words']) expect(html).toContain(w);
  });
});
