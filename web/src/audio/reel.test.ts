import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { HOMES, LICENSES, REAL, realOf, withReal } from '../core/real';
import { Bed, type BedPlan } from '../dsp/bed';
import { Beds, meet, overlap, type BedHost, type BedPiece, type BedSong } from './beds';
import { joins, Round, SEAM, track, TURN } from './reel';

const file = (name: string, i: number): BedPiece => ({ file: `${name}${i}`, start: i ? .3 : 0, end: i ? 40.3 : 40, notes: [[0, 4, 7]] });
const song = (name: string, files: number) => track(name, Array.from({ length: files }, (_, i) => file(name, i)));
const tracks = [song('a', 3), song('b', 1), song('c', 2)], names = (list: BedPiece[]) => list.map((p) => p.file).join(' ');

describe('whole songs, one after the other', () => {
  it('plays every file of a song in order, then the next song, and round again', () => {
    const r = new Round({ tracks });
    expect(names(Array.from({ length: 8 }, () => r.next()))).toBe('a0 a1 a2 b0 c0 c1 a0 a1');
  });
  it('a place begins with another song from time to time, and always with its beginning', () => {
    const firsts = new Set([0, .4, .9].map((x) => new Round({ tracks, any: true }, () => x).next().file)); expect([...firsts]).toEqual(['a0', 'b0', 'c0']);
  });
  it('leaves out a song nobody wants, but never everything', () => {
    const r = new Round({ tracks }, Math.random, (t) => t === 'b'); expect(names(Array.from({ length: 6 }, () => r.next()))).toBe('a0 a1 a2 c0 c1 a0');
    const none = new Round({ tracks }, Math.random, () => true); expect(names(Array.from({ length: 4 }, () => none.next()))).toBe('a0 a1 a2 b0');
  });
  it('a file that could not be had is next again', () => { const r = new Round({ tracks }); r.next(); const p = r.next(); r.back(p); expect(r.next()).toBe(p); });
  it('the same moment of the song lies under itself where two files meet', () => {
    const [a, b] = tracks[0].pieces, at = meet(a, 100, b); expect(joins(a, b)).toBe(true); expect(joins(b, a)).toBe(false); expect(overlap(a, b)).toBe(SEAM);
    // Second 39.5 of the song: the last half second of the first file, and the beginning of the next.
    expect(at).toBeCloseTo(100 + 40 - SEAM, 9); expect(overlap(tracks[0].pieces[2], tracks[1].pieces[0])).toBe(TURN);
  });
});

class Param {
  value = 0; curves: { c: Float32Array; t: number; d: number }[] = [];
  setValueAtTime() {} linearRampToValueAtTime() {}
  cancelScheduledValues(t: number) { this.curves = this.curves.filter((e) => e.t < t); }
  setValueCurveAtTime(c: Float32Array, t: number, d: number) { for (const e of this.curves) if (e.t < t + d - 1e-9 && t < e.t + e.d - 1e-9) throw new Error('curves overlap'); this.curves.push({ c, t, d }); }
  at(t: number) { let v = 0; for (const e of [...this.curves].sort((a, b) => a.t - b.t)) if (t >= e.t) { const x = Math.min(1, (t - e.t) / e.d) * (e.c.length - 1), i = Math.floor(x); v = e.c[i] + ((e.c[i + 1] ?? e.c[i]) - e.c[i]) * (x - i); } return v; }
}
function player(songs: Record<string, BedSong>, broken: (file: string) => boolean = () => false) {
  const played: { file: string; at: number; offset: number; until: number; gain: Param }[] = [], plans: { plan: BedPlan; at: number }[] = [], told: (string | null)[] = [];
  const clock = { currentTime: 0, createGain() { return { gain: new Param(), context: clock, connect() {}, disconnect() {} }; }, createBufferSource() {
    let gain: Param, mine: typeof played[number] | undefined; const s = { buffer: null as null | { file: string }, connect: (to: { gain: Param }) => { gain = to.gain; }, disconnect() {},
      start: (at: number, offset: number) => { played.push(mine = { file: s.buffer!.file, at, offset, until: Infinity, gain }); }, stop: (at = clock.currentTime) => { if (mine) mine.until = Math.min(mine.until, Math.max(at, clock.currentTime)); } }; return s;
  } };
  const host: BedHost = { list: async () => ({ version: 1, songs }), fetch: async (p) => { if (broken(p.file)) throw new Error('no net'); return p.file as unknown as ArrayBuffer; }, decode: async (f, rate) => ({ file: f, length: 41 * rate, numberOfChannels: 2, sampleRate: rate }) as unknown as AudioBuffer };
  const beds = new Beds((plan) => plans.push({ plan, at: clock.currentTime }), host, () => 0); beds.onTrack = (t) => told.push(t);
  return { beds, played, plans, told, clock,
    async start(id: string) { await beds.load(); beds.attach(clock as unknown as BaseAudioContext, {} as AudioNode); beds.choose(id); beds.play(); },
    async run(seconds: number, step = .1) { for (const end = clock.currentTime + seconds; clock.currentTime < end; clock.currentTime += step) { beds.tick(); for (let i = 0; i < 20; i++) await Promise.resolve(); } },
    /** What of the song is heard now: each file's place in it, and how loud. */
    now: (t: number) => played.filter((p) => t >= p.at && t < p.until).map((p) => ({ file: p.file, second: p.offset + t - p.at, gain: p.gain.at(t) })) };
}
const place: Record<string, BedSong> = { here: { key: 'C', tempo: 60, reel: { tracks }, pieces: tracks.flatMap((t) => t.pieces) } };

describe('whole songs on the clock', () => {
  it('go on without a hole, at one loudness all through a song, for hours', async () => {
    const p = player(place); await p.start('here'); await p.run(1000);
    for (let t = 5; t < 990; t += .21) {
      const on = p.now(t); expect(on.length, `${t}`).toBeGreaterThan(0); expect(on.length).toBeLessThan(3);
      const [x, y] = on, same = !y || x.file[0] === y.file[0];
      // Both files hold the same second of the song, and together they are exactly as loud as one.
      if (same) expect(on.reduce((s, v) => s + v.gain, 0), `${t}`).toBeCloseTo(1, 2);
      if (y && same) { const of = (v: { file: string; second: number }) => Number(v.file[1]) * (40 - SEAM) + v.second - (Number(v.file[1]) ? .3 : 0); expect(of(x)).toBeCloseTo(of(y), 6); }
    }
    const heard = p.played.filter((x) => x.until > x.at + 1).map((x) => x.file); expect(heard.slice(0, 9).join(' ')).toBe('a0 a1 a2 b0 c0 c1 a0 a1 a2');
  });
  it('tell which song it is, once for each', async () => { const p = player(place); await p.start('here'); await p.run(300); expect(p.told).toEqual(['a', 'b', 'c', 'a']); });
  it('are one piece of music for the engine from the first file to the last, and nobody adds to them', async () => {
    const p = player(place); await p.start('here'); await p.run(200); const bed = new Bed(24000), pieces: number[] = [];
    for (let t = 1; t < 195; t += .5) { bed.plan(p.plans.filter((x) => x.at <= t).at(-1)!.plan); bed.time = t; expect(bed.complete, `${t}`).toBe(true); if (bed.piece !== pieces.at(-1)) pieces.push(bed.piece); }
    // The songs a, b and c.
    expect(pieces.length).toBe(3);
  });
  it('without internet for a while, repeat what is here and go on in order when it is back', async () => {
    let off = false; const p = player(place, (f) => off && f !== 'a0'); await p.start('here'); await p.run(1); off = true; p.beds.tick(); await p.run(100); off = false; await p.run(160);
    for (let t = 1; t < 255; t += .5) expect(p.now(t).length, `${t}`).toBeGreaterThan(0);
    const heard = p.played.filter((x) => x.until > x.at + 1 && x.at < 260).map((x) => x.file).filter((f, i, all) => f !== all[i - 1]); expect(heard.join(' ')).toMatch(/^a0 a1 a2/);
  });
});

describe('the real songs in the app', () => {
  it('has every file it names, in order, sharing half a second, and names its artist and a free licence', () => {
    for (const r of REAL) {
      expect(r.by.length).toBeGreaterThan(1); expect(LICENSES[r.license], r.license).toBeTruthy(); expect(r.url).toMatch(/^https?:\/\//);
      const long = r.pieces.reduce((s, p) => s + p.end - p.start, 0) - SEAM * (r.pieces.length - 1); expect(long).toBeCloseTo(r.seconds, 0);
      for (const p of r.pieces) { expect(existsSync('public/beds/' + p.file), p.file).toBe(true); expect(p.notes.length).toBe(Math.ceil((p.end + (p === r.pieces.at(-1) ? 0 : .3)) / 2 - 1e-6)); }
    }
  });
  it('Rain plays six of them, about twenty minutes, and what it played before is still there', () => {
    expect(HOMES).toContain('rain'); expect(realOf('rain').length).toBe(6); expect(realOf('rain').reduce((s, r) => s + r.seconds, 0)).toBeGreaterThan(19 * 60);
    const was = { key: 'G', tempo: 60, pieces: [file('x', 0)] }, now = withReal({ rain: was, sleep: was });
    expect(now['old-rain']).toBe(was); expect(now.sleep).toBe(was); expect(now.rain.reel!.tracks.map((t) => t.id)).toEqual(realOf('rain').map((r) => r.id));
    const second = realOf('rain')[1].id; expect(now[second].pieces[0].track).toBe(second); expect(now[second].reel!.tracks.length).toBe(6);
  });
});
