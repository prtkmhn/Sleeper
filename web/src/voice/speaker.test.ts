import { expect, it, vi } from 'vitest';
import { wayThrough } from './plan';
import { GIVE, Speaker, type Room, type Talk } from './speaker';
import { mulberry } from './test-rand';

// A sound context whose clock the test turns, and which writes down who sounds when.
class Param { value = 1; cancelScheduledValues() {} setTargetAtTime(v: number) { this.value = v; } }
interface Said { from: number; to: number; gain: number }
function phone(long = 4) {
  const said: Said[] = [], music: { share: number; at: number }[] = [];
  const node = () => ({ gain: new Param(), connect: () => {}, disconnect: () => {} });
  const ctx = {
    currentTime: 0, sampleRate: 8000, createGain: node, createConvolver: undefined, decodeAudioData: async (b: ArrayBuffer) => { if (!b.byteLength) throw new Error('broken'); return { duration: long }; },
    createBufferSource: () => { const s: Said = { from: 0, to: 0, gain: 1 }; return { buffer: null, onended: null, disconnect: () => {}, connect: (g: { gain: Param }) => { s.gain = g.gain.value; }, start: (t: number) => { s.from = t; s.to = t + long; said.push(s); }, stop: (t: number) => { s.to = Math.min(s.to, Math.max(s.from, t)); } }; },
  };
  const room = { ctx, out: node(), yield: (share: number, at: number) => { if (at <= ctx.currentTime) music.length = 0; music.push({ share, at }); } } as unknown as Room;
  return { ctx, room, said, music, async run(s: Speaker, seconds: number) { for (let t = 0; t < seconds; t += .5) { ctx.currentTime += .5; s.tick(); await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); } } };
}
const whole = new ArrayBuffer(8), calls = () => ({ end: vi.fn(), trouble: vi.fn() });
const set = (near = () => 0, sound: Talk['sound'] = async () => whole): Talk => { const next = wayThrough(Array.from({ length: 14 }, () => undefined), false, 0, mulberry(3)); return { next, near, sound }; };

it('goes on for hours, one line at a time, with quiet between them', async () => {
  const p = phone(), on = calls(), s = new Speaker(set(), on); s.begin(p.room, 1); await p.run(s, 3 * 3600);
  expect(p.said.length).toBeGreaterThan(3 * 3600 / 24); expect(on.end).not.toHaveBeenCalled();
  p.said.slice(1).forEach((l, i) => { const gap = l.from - p.said[i].to; expect(gap).toBeGreaterThanOrEqual(7.99); expect(gap).toBeLessThanOrEqual(20.01); });
});
it('gets slower and quieter towards the end of the timer', async () => {
  const p = phone(), s = new Speaker(set(() => Math.min(1, p.ctx.currentTime / 1200)), calls()); s.begin(p.room, 1); await p.run(s, 1300);
  const gaps = p.said.slice(1).map((l, i) => l.from - p.said[i].to), mean = (l: number[]) => l.reduce((a, b) => a + b) / l.length;
  expect(mean(gaps.slice(-10))).toBeGreaterThan(mean(gaps.slice(0, 10)) + 3); expect(p.said.at(-1)!.gain).toBeLessThan(.5); expect(p.said[0].gain).toBeGreaterThan(.95);
});
it('lets the music step back before each word, by 3 to 4 dB, and come back after it', async () => {
  const p = phone(), s = new Speaker(set(), calls()); s.begin(p.room, 1); await p.run(s, 60);
  const db = 20 * Math.log10(GIVE); expect(db).toBeLessThan(-3); expect(db).toBeGreaterThan(-4);
  for (const l of p.said.slice(1, 3)) { expect(p.music.some((m) => m.share === GIVE && m.at < l.from && m.at > l.from - 2)).toBe(true); expect(p.music.some((m) => m.share === 1 && m.at > l.to && m.at < l.to + 2)).toBe(true); }
  for (let i = 1; i < p.music.length; i++) expect(p.music[i].at).toBeGreaterThanOrEqual(p.music[i - 1].at);
});
it('is quiet at once when it is stopped, and gives the music back', async () => {
  const p = phone(), s = new Speaker(set(), calls()); s.begin(p.room, 1); await p.run(s, 4); expect(s.speaking).toBe(true);
  s.halt(); // One that was only written ahead never begins.
  expect(p.said.every((l) => l.to <= p.ctx.currentTime + .5 || l.to === l.from)).toBe(true); expect(p.music).toEqual([{ share: 1, at: p.ctx.currentTime }]);
  const n = p.said.length; await p.run(s, 120); expect(p.said.length).toBe(n);
});
it('says a line again from its start after a pause, and goes on from there', async () => {
  const asked: number[] = [], p = phone(), next = wayThrough([6, 6, 6, 6], true), s = new Speaker({ next, near: () => 0, sound: async (i) => { asked.push(i); return whole; } }, calls());
  s.begin(p.room, 1); await p.run(s, 13.5); expect(s.line).toBe(1); s.halt(); asked.length = 0; s.begin(p.room, 1); await p.run(s, 2); expect(asked[0]).toBe(1); await p.run(s, 60); expect(asked).toEqual([1, 2, 3]);
});
it('never has two lines in the air when it is stopped while one is on its way', async () => {
  let give = (_: ArrayBuffer) => {}; const p = phone(), s = new Speaker(set(undefined, () => new Promise((f) => { give = f; })), calls());
  s.begin(p.room, 1); s.halt(); give(whole); await p.run(s, 5); expect(p.said).toHaveLength(0);
});
it('ends a guide once, after its last quiet, and leaves the music alone', async () => {
  const p = phone(), on = calls(), s = new Speaker({ next: wayThrough([3, 3], true), near: () => 0, sound: async () => whole }, on); s.begin(p.room, 1); await p.run(s, 60);
  expect(p.said).toHaveLength(2); expect(on.end).toHaveBeenCalledTimes(1); expect(p.music.at(-1)!.share).toBe(1);
});
it('leaves out one broken line, and says so when none comes at all', async () => {
  const p = phone(), on = calls(); let n = 0; const s = new Speaker(set(undefined, async () => n++ === 1 ? new ArrayBuffer(0) : whole), on); s.begin(p.room, 1); await p.run(s, 90); expect(p.said.length).toBeGreaterThan(3); expect(on.trouble).not.toHaveBeenCalled();
  const q = phone(), t = new Speaker(set(undefined, () => Promise.reject(new Error('offline'))), on); t.begin(q.room, 1); await q.run(t, 10); expect(q.said).toHaveLength(0); expect(on.trouble).toHaveBeenCalledTimes(1); expect(q.music.at(-1)!.share).toBe(1);
});
