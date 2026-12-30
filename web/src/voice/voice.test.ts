import { afterEach, beforeEach, expect, it, vi } from 'vitest';

// The music and its clock are played by the test. The page's clock is a false one too.
const h = vi.hoisted(() => ({ s: { playing: false, starting: false, endingAt: 0, timerEndsAt: 0, timerMinutes: 30, timerKind: 'none', audioError: false }, toggles: 0, ctx: null as unknown as { currentTime: number }, music: [] as number[], started: 0 }));
vi.mock('../state/session', () => ({ ENDING_MS: 60000, getSession: () => h.s, toggle: () => { h.toggles++; h.s.playing = !h.s.playing; } }));
vi.mock('../audio/player', () => ({ player: { state: 'running', loudness: .8, onTelemetry: () => () => {}, voiceRoom: () => ({ ctx: h.ctx, out: {}, yield: (v: number) => { h.music.push(v); } }) } }));
vi.mock('./lines', async (real) => ({ ...await real<typeof import('./lines')>(), fetchLines: async (id: string) => { if (!files) throw new Error('offline'); return (await real<typeof import('./lines')>()).readingById(id)!.lines.map(() => new ArrayBuffer(8)); } }));
let files = true, air: { from: number; to: number }[] = [], v: typeof import('./voice');

beforeEach(async () => {
  vi.useFakeTimers(); vi.resetModules(); files = true; air = []; h.music.length = 0; h.toggles = 0; Object.assign(h.s, { playing: false, starting: false, endingAt: 0, timerEndsAt: 0, timerKind: 'none', audioError: false });
  const keep = new Map<string, string>(); vi.stubGlobal('localStorage', { getItem: (k: string) => keep.get(k) ?? null, setItem: (k: string, x: string) => { keep.set(k, x); } });
  vi.stubGlobal('window', globalThis);
  const param = () => ({ value: 1, setTargetAtTime() {}, cancelScheduledValues() {} }), node = () => ({ gain: param(), connect() {}, disconnect() {} });
  h.ctx = { currentTime: 0, sampleRate: 8000, createGain: node, decodeAudioData: async () => ({ duration: 4 }), createBufferSource: () => { const l = { from: 0, to: 0 }; return { connect() {}, disconnect() {}, start: (t: number) => { l.from = t; l.to = t + 4; air.push(l); }, stop: (t: number) => { l.to = Math.max(l.from, Math.min(l.to, t)); } }; } } as unknown as { currentTime: number };
  v = await import('./voice');
});
afterEach(() => { v.stopVoice(); vi.useRealTimers(); vi.unstubAllGlobals(); });
const pass = async (seconds: number) => { for (let t = 0; t < seconds; t += .5) { h.ctx.currentTime += .5; await vi.advanceTimersByTimeAsync(500); } };
/** What really sounded: a line that was only written ahead and then taken back has no length. */
const sounded = () => air.filter((l) => l.to > l.from);
const together = () => sounded().some((a, i, all) => all.some((b, j) => i < j && a.from < b.to && b.from < a.to));

it('says nothing by itself, also when it spoke last time', async () => { v.speak('calm'); v.stopVoice(); expect(v.voice()).toMatchObject({ on: null, last: 'calm' }); air = []; vi.resetModules(); v = await import('./voice'); expect(v.voice()).toMatchObject({ on: null, last: 'calm' }); await pass(60); expect(air).toHaveLength(0); });
it('starts the music when it was silent, and leaves it alone when it plays', () => { v.speak('calm'); expect(h.toggles).toBe(1); v.speak('sleep'); expect(h.toggles).toBe(1); });
it('is never two voices, however often you choose', async () => { v.speak('calm'); await pass(4); v.speak('sleep'); await pass(3.5); v.speak('water'); v.speak('kind'); v.setWho('theo'); await pass(90); expect(air.length).toBeGreaterThan(4); expect(together()).toBe(false); });
it('waits while the music is paused and goes on with it', async () => {
  v.speak('calm'); await pass(30); h.s.playing = false; await pass(1); const n = air.length, t = h.ctx.currentTime; expect(air.every((l) => l.to <= t + 1 || l.from === l.to)).toBe(true);
  await pass(60); expect(air).toHaveLength(n); expect(v.voice().on).toBe('calm'); h.s.playing = true; await pass(30); expect(air.length).toBeGreaterThan(n);
});
it('says good night with the timer: no new line late in the fade, and it does not come back in the morning', async () => {
  v.speak('sleep'); await pass(40); h.s.endingAt = Date.now(); await pass(20); const late = h.ctx.currentTime + 24; await pass(38); expect(air.every((l) => l.from <= late)).toBe(true);
  h.s.playing = false; h.s.endingAt = 0; await pass(1); expect(v.voice().on).toBeNull(); const n = air.length; h.s.playing = true; await pass(60); expect(air).toHaveLength(n);
});
it('ends a guide by itself and leaves the music playing', async () => { v.speak('water'); await pass(15 * 60); expect(air).toHaveLength(32); expect(v.voice().on).toBeNull(); expect(h.s.playing).toBe(true); expect(h.music.at(-1)).toBe(1); });
it('says in plain words when its files are missing, and the music goes on', async () => { files = false; v.speak('calm'); await pass(10); expect(v.voice()).toMatchObject({ on: null, trouble: v.NOT_HERE }); expect(h.s.playing).toBe(true); expect(air).toHaveLength(0); });
it('keeps the place in a guide when somebody else goes on reading', async () => { v.speak('water'); await pass(60); const n = air.length; v.setWho('theo'); expect(v.voice()).toMatchObject({ on: 'water', who: 'theo' }); await pass(15 * 60); expect(air.length).toBeGreaterThan(n); expect(sounded().length).toBeLessThanOrEqual(32 + 2); expect(sounded().length).toBeGreaterThanOrEqual(32); expect(together()).toBe(false); });
