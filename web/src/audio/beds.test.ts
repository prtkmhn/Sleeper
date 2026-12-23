import { describe, expect, it } from 'vitest';
import type { BedPlan } from '../dsp/bed';
import { Beds, JOIN, meet, Shuffle, type BedHost, type BedPiece } from './beds';

const piece = (file: string, more: Partial<BedPiece> = {}): BedPiece => ({ file, start: 1, end: 61, notes: Array.from({ length: 31 }, () => [0, 4, 7]), ...more });
const list = (pieces: BedPiece[]) => ({ version: 1, songs: { focus: { key: 'G', tempo: 80, pieces } } });

/** The browser's audio clock, with only what the player touches: when each file starts and stops, and its gain. */
class Clock {
  currentTime = 0;
  played: { file: string; at: number; offset: number; until: number; gain: Param }[] = [];
  createGain() {
    const node = { gain: new Param(), context: this, connect() {}, disconnect() {} };
    return node;
  }
  createBufferSource() {
    let gain: Param, mine: Clock['played'][number] | undefined;
    const source = {
      buffer: undefined as { file: string } | undefined | null,
      connect: (to: { gain: Param }) => { gain = to.gain; }, disconnect() {},
      start: (at: number, offset: number) => { this.played.push(mine = { file: source.buffer!.file, at, offset, until: Infinity, gain }); },
      stop: (at = this.currentTime) => { if (mine) mine.until = Math.min(mine.until, Math.max(at, this.currentTime)); },
    };
    return source;
  }
}
class Param {
  value = 1;
  curves: { c: Float32Array; t: number; d: number }[] = [];
  setValueAtTime() {}
  linearRampToValueAtTime() {}
  cancelScheduledValues(t: number) { this.curves = this.curves.filter(e => e.t < t); }
  setValueCurveAtTime(c: Float32Array, t: number, d: number) {
    for (const e of this.curves) if (e.t < t + d && t < e.t + e.d) throw new Error('curves overlap');
    this.curves.push({ c, t, d });
  }
  at(t: number) {
    let v = this.value;
    for (const e of [...this.curves].sort((a, b) => a.t - b.t)) if (t >= e.t) v = e.c[Math.round(Math.min(1, (t - e.t) / e.d) * (e.c.length - 1))];
    return v;
  }
}
const settle = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };

function setup(pieces: BedPiece[], change: Partial<BedHost> = {}) {
  const clock = new Clock(), plans: BedPlan[] = [];
  const host: BedHost = {
    list: async () => list(pieces),
    fetch: async (p) => p.file as unknown as ArrayBuffer,
    decode: async (file, rate) => ({ file, length: 60 * rate, numberOfChannels: 2 }) as unknown as AudioBuffer,
    ...change,
  };
  const beds = new Beds((p) => plans.push(p), host);
  let most = 0;
  return {
    clock, plans, beds, most: () => most,
    async start() { await beds.load(); beds.attach(clock as unknown as BaseAudioContext, {} as AudioNode); beds.choose('focus'); beds.play(); },
    async run(seconds: number) {
      const end = clock.currentTime + seconds;
      for (; clock.currentTime < end; clock.currentTime += 0.25) { beds.tick(); await settle(); most = Math.max(most, beds.status.decoded); }
    },
    /** How loud the recordings are together, as power. */
    power: (t: number) => clock.played.filter(p => t >= p.at && t < p.until).reduce((sum, p) => sum + p.gain.at(t) ** 2, 0),
  };
}

describe('recorded music without end', () => {
  it('plays every piece once a round and never the same one twice in a row', () => {
    const order = new Shuffle(4), seen = Array.from({ length: 400 }, () => order.next());
    for (let i = 1; i < seen.length; i++) expect(seen[i]).not.toBe(seen[i - 1]);
    for (let i = 0; i < seen.length; i += 4) expect(new Set(seen.slice(i, i + 4)).size).toBe(4);
  });

  it('joins pieces over ten seconds at the same loudness, with at most two decoded', async () => {
    const s = setup([piece('a'), piece('b'), piece('c')]);
    await s.start();
    await s.run(400);
    const played = s.clock.played.filter(p => p.until > p.at && p.at < 390);
    expect(played.length).toBeGreaterThan(6);
    for (let i = 1; i < played.length; i++) {
      expect(played[i].file).not.toBe(played[i - 1].file);
      expect(played[i].offset).toBeCloseTo(1, 5);
      expect(played[i - 1].at + 60 - played[i].at).toBeCloseTo(JOIN, 5);
    }
    for (let t = 6; t < 390; t += 0.37) expect(Math.abs(10 * Math.log10(s.power(t)))).toBeLessThan(0.3);
    expect(s.most()).toBe(2);
  });

  it('asks for every piece soon after the start, once, so the song is there without a net', async () => {
    const asked: string[] = [];
    const s = setup([piece('a'), piece('b'), piece('c')], { fetch: async (p) => { asked.push(p.file); if (asked.length === 3) throw new Error('lost'); return p.file as unknown as ArrayBuffer; } });
    await s.start();
    await s.run(5);
    expect([...asked].sort()).toEqual(['a', 'b', 'c']);
    expect(s.beds.status.decoded).toBe(1);
    await s.run(170); // The lost one is asked for again in its turn, and no turn is missed.
    expect(new Set(s.clock.played.filter(p => p.until > p.at + 1).slice(0, 3).map(p => p.file)).size).toBe(3);
    expect(s.most()).toBeLessThanOrEqual(2);
  });

  it('starts a piece where its bar lines meet those of the piece before', () => {
    const now = piece('a', { beat: { bpm: 80, first: 0.7 } }), next = piece('b', { beat: { bpm: 80, first: 2.1 } }), at = meet(now, 100, next);
    const bars = (at - next.start + 2.1 - (100 + 0.7)) / 3;
    expect(bars).toBeCloseTo(Math.round(bars), 6);
    expect(at).toBeLessThanOrEqual(100 + 61 - JOIN + 1e-6);
    expect(at).toBeGreaterThan(100 + 61 - JOIN - 3);
    expect(meet(now, 100, piece('c'))).toBe(151);
  });

  it('keeps the current piece going while the next one is slow, and tries again when it is lost', async () => {
    let lost = 0;
    const s = setup([piece('a'), piece('b')], { fetch: async (p) => { if (s.clock.currentTime > 1 && s.clock.currentTime < 200) { lost++; throw new Error('offline'); } return p.file as unknown as ArrayBuffer; } });
    await s.start();
    await s.run(400);
    for (let t = 6; t < 390; t += 0.37) expect(s.power(t)).toBeGreaterThan(0.9);
    expect(lost).toBeGreaterThan(3);
    expect(lost).toBeLessThan(40);
    expect(new Set(s.clock.played.map(p => p.file)).size).toBe(2);
  });

  it('goes on after a pause where it stopped', async () => {
    const s = setup([piece('a'), piece('b')]);
    await s.start();
    await s.run(55);
    const { piece: file, second } = s.beds.status;
    s.beds.hold();
    s.clock.currentTime += 1000;
    s.beds.play();
    expect(s.beds.status.piece).toBe(file);
    expect(s.beds.status.second).toBeCloseTo(second, 5);
    const from = s.clock.currentTime;
    await s.run(100);
    for (let t = from + 0.1; t < from + 90; t += 0.37) expect(Math.abs(10 * Math.log10(s.power(t)))).toBeLessThan(0.3);
  });

  it('drops a song that is left, and stays out of songs that have no recording', async () => {
    const s = setup([piece('a'), piece('b')]);
    await s.start();
    await s.run(20);
    s.beds.choose('sleep');
    expect(s.plans.at(-1)).toEqual({ tempo: 0, wait: 0, cues: [] });
    await s.run(4);
    expect(s.beds.status.decoded).toBe(0);
    for (const p of s.clock.played) expect(p.until).toBeLessThanOrEqual(s.clock.currentTime);
    const none = setup([], { list: async () => { throw new Error('404'); } });
    await none.start();
    await none.run(10);
    expect(none.clock.played).toEqual([]);
    expect(none.plans.every(p => !p.cues.length && !p.wait)).toBe(true);
  });
});
