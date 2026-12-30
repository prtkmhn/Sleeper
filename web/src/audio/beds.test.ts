import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import type { Vote } from '../core/auditions';
import type { BedPlan } from '../dsp/bed';
import { GUESTS } from '../core/guests';
import { Beds, JOIN, meet, mend, overlap, rub, Shuffle, type BedHost, type BedPiece } from './beds';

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
  createChannelSplitter() { return { connect() {}, disconnect() {} }; }
  /** Passes on what goes in, as the other nodes here do. */
  createChannelMerger() { return { connect(to: { gain: Param }) { this.gain = to.gain; }, disconnect() {}, gain: new Param() }; }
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

function setup(pieces: BedPiece[], change: Partial<BedHost> = {}, votes: Record<string, Vote | undefined> = {}) {
  const clock = new Clock(), plans: BedPlan[] = [];
  const host: BedHost = {
    list: async () => list(pieces),
    fetch: async (p) => p.file as unknown as ArrayBuffer,
    decode: async (file, rate) => ({ file, length: 60 * rate, numberOfChannels: 2, sampleRate: rate, getChannelData: () => new Float32Array(0) }) as unknown as AudioBuffer,
    ...change,
  };
  const beds = new Beds((p) => plans.push(p), host, Math.random, (file) => votes[file]);
  let most = 0;
  return {
    clock, plans, beds, most: () => most,
    async start(id = 'focus') { await beds.load(); beds.attach(clock as unknown as BaseAudioContext, {} as AudioNode); beds.choose(id); beds.play(); },
    async run(seconds: number, step = 0.25) {
      const end = clock.currentTime + seconds;
      for (; clock.currentTime < end; clock.currentTime += step) { beds.tick(); await settle(); most = Math.max(most, beds.status.decoded); }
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

  it('keeps what closed a round out of the opening of the next one', () => {
    for (const count of [2, 3, 7, 12]) {
      const order = new Shuffle(count), seen = Array.from({ length: count * 60 }, () => order.next()), apart = Math.min(count - 1, Math.ceil(count / 3));
      for (let i = 0; i < seen.length; i++) expect(seen.slice(Math.max(0, i - apart), i)).not.toContain(seen[i]);
      for (let i = 0; i < seen.length; i += count) expect(new Set(seen.slice(i, i + count)).size).toBe(count);
    }
  });

  it('leaves recordings with their own beat as soon as your steps set the pace', async () => {
    const beat = { bpm: 120, first: 1 }, s = setup([piece('a', { beat }), piece('b', { beat }), piece('c'), piece('d')]);
    await s.start();
    await s.run(200);
    const from = s.clock.currentTime;
    s.beds.step();
    await s.run(400);
    const late = s.clock.played.filter(p => p.until > p.at && p.until > from + 4);
    expect(new Set(late.map(p => p.file))).toEqual(new Set(['c', 'd']));
    for (let t = from + 5; t < from + 390; t += 0.37) expect(Math.abs(10 * Math.log10(s.power(t)))).toBeLessThan(0.3);
  });

  it('plays the real list of every song for ten hours without a hole and without a near repeat', async () => {
    const file = JSON.parse(readFileSync('public/beds/beds.json', 'utf8')) as ReturnType<typeof list>;
    for (const [id, song] of Object.entries(file.songs)) {
      const s = setup([], { list: async () => file as never, decode: async (f, rate) => ({ file: f, length: 60 * rate, numberOfChannels: 2, sampleRate: rate, getChannelData: () => new Float32Array(0) }) as unknown as AudioBuffer });
      await s.start(id);
      await s.run(36000, 1);
      const played = s.clock.played.filter(p => p.until > p.at + 1 && p.at < 36000).sort((a, b) => a.at - b.at), apart = Math.ceil(song.pieces.length / 2);
      let end = played[0].until, i = 0;
      expect(played.at(-1)!.until).toBeGreaterThan(35990);
      for (const p of played.slice(1)) {
        i++;
        const [was, now] = [played[i - 1], p].map(v => song.pieces.find(q => q.file === v.file)!), both = overlap(was, now);
        expect(p.at, `${id} hole`).toBeLessThanOrEqual(end - both + 0.2);
        expect(p.at, `${id} three at once`).toBeGreaterThan(played[i - 1].at + 15);
        end = p.until;
        expect(song.pieces.find(q => q.file === played[i - 1].file)!.avoid ?? [], `${id} rubs`).not.toContain(p.file);
        expect(played.slice(Math.max(0, i - apart), i).map(q => q.file), `${id} near repeat`).not.toContain(p.file);
      }
      expect(s.most()).toBeLessThanOrEqual(2);
      expect(new Set(played.map(p => p.file)).size).toBe(song.pieces.length);
    }
  }, 60_000);

  it('plays each of the extra songs for ten hours without a hole, though it is a single recording', async () => {
    for (const { id } of GUESTS) {
      const s = setup([]); await s.start(id); await s.run(36000, 1);
      const played = s.clock.played.filter(p => p.until > p.at + 1 && p.at < 36000).sort((a, b) => a.at - b.at);
      expect(played.at(-1)!.until).toBeGreaterThan(35990); expect(s.most()).toBe(1);
      for (let i = 1; i < played.length; i++) expect(Math.abs(played[i].at - (played[i - 1].until - .05 - JOIN)), id).toBeLessThan(.1);
    }
  }, 60_000);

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

  it('takes the crackle out of a recording and leaves the rest of it alone', () => {
    const sr = 24000, y = Float32Array.from({ length: sr * 2 }, (_, i) => .2 * Math.sin(i / sr * 2 * Math.PI * 330) + .1 * Math.sin(i / sr * 2 * Math.PI * 92)), clean = y.slice(), at = 24500;
    [.3, -.25, .12].forEach((v, k) => { y[at + k] += v; });
    mend({ sampleRate: sr, numberOfChannels: 1, getChannelData: () => y }, [1.04, .5]);
    let off = 0; for (let i = 0; i < y.length; i++) { if (Math.abs(i - at) > 60) expect(y[i]).toBe(clean[i]); off = Math.max(off, Math.abs(y[i] - clean[i])); }
    expect(off).toBeLessThan(.02); // Of a crackle of .3.
  });

  it('lets pieces follow each other that go well together, and never those a list forbids', () => {
    const a = piece('a', { rub: [9, 1, 8], avoid: ['c'] });
    expect(rub(a, piece('b'), 1)).toBeCloseTo(.1); expect(rub(a, piece('c'), 2)).toBeGreaterThan(9);
    expect(rub(piece('x'), piece('y'))).toBe(0); expect(rub(piece('x'), piece('y', { notes: Array.from({ length: 31 }, () => [1, 6]) }))).toBeCloseTo(.9);
    // In a circle of eight every piece goes well with the next one only.
    const order = new Shuffle(8, Math.random, (x, y) => (y === (x + 1) % 8 ? 0 : .9)), seen = Array.from({ length: 400 }, () => order.next());
    expect(seen.filter((x, i) => i && x === (seen[i - 1] + 1) % 8).length).toBeGreaterThan(200);
  });

  it('starts a piece where its bar lines meet those of the piece before', () => {
    const now = piece('a', { beat: { bpm: 80, first: 0.7 } }), next = piece('b', { beat: { bpm: 80, first: 2.1 } }), at = meet(now, 100, next);
    const bars = (at - next.start + 2.1 - (100 + 0.7)) / 3;
    expect(bars).toBeCloseTo(Math.round(bars), 6);
    expect(overlap(now, next)).toBeCloseTo(12, 6); // Four bars.
    expect(at).toBeLessThanOrEqual(100 + 61 - 12 + 1e-6);
    expect(at).toBeGreaterThan(100 + 61 - 12 - 3);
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

describe('your votes steer the music', () => {
  const five = ['a', 'b', 'c', 'd', 'e'].map(f => piece(f));
  // What is only planned at the end of a run may be a stand-in that is still replaced.
  const heard = (s: ReturnType<typeof setup>) => s.clock.played.filter(p => p.until > p.at + 1 && p.at < s.clock.currentTime).sort((a, b) => a.at - b.at).map(p => p.file);

  it('never plays what you hate, and plays what you love twice a round but never twice in a row', async () => {
    const s = setup(five, {}, { a: 'Pass', b: 'Love', c: 'Like' });
    await s.start();
    await s.run(10000, 1);
    const all = heard(s), count = (f: string) => all.filter(x => x === f).length;
    expect(count('a')).toBe(0);
    for (const f of ['c', 'd', 'e']) expect(count('b') / count(f), f).toBeCloseTo(2, 0);
    for (let i = 1; i < all.length; i++) expect(all[i]).not.toBe(all[i - 1]);
    expect(s.most()).toBeLessThanOrEqual(2);
  });

  it('takes the piece you hate away at once, over three seconds, and brings another', async () => {
    const votes: Record<string, Vote> = {}, s = setup(five, {}, votes);
    await s.start();
    await s.run(20);
    const file = s.beds.current!.slice('bed:'.length), at = s.clock.currentTime;
    votes[file] = 'Pass';
    s.beds.judge();
    await s.run(300);
    expect(s.clock.played.filter(p => p.file === file && p.until > at + 3.5)).toEqual([]);
    expect(s.beds.current).not.toBe('bed:' + file);
    for (let t = at + 5; t < at + 290; t += 0.37) expect(Math.abs(10 * Math.log10(s.power(t)))).toBeLessThan(0.3);
  });

  it('lets what you hear play on when you love it or hate another, also the one that comes next', async () => {
    for (let round = 0; round < 12; round++) for (const at of [20, 40]) {
      const votes: Record<string, Vote> = {}, s = setup(five, {}, votes);
      await s.start();
      await s.run(at);
      const now = s.beds.status.piece!, next = s.beds.status.next;
      const hate = next && next !== now ? next : 'abcde'.split('').filter(f => f !== now)[round % 4];
      votes[now] = 'Love';
      votes[hate] = 'Pass';
      s.beds.judge();
      await s.run(1);
      expect(s.beds.status.piece).toBe(now);
      await s.run(300);
      expect(heard(s)).not.toContain(hate);
      for (let t = 6; t < at + 290; t += 0.37) expect(Math.abs(10 * Math.log10(s.power(t)))).toBeLessThan(0.3);
    }
  });

  it('is never silent, also when you hate all of it', async () => {
    const s = setup([piece('a'), piece('b')], {}, { a: 'Pass', b: 'Pass' });
    await s.start();
    await s.run(300);
    expect(s.beds.allHated).toBe(true);
    expect(new Set(heard(s))).toEqual(new Set(['a', 'b']));
    expect(setup(five, {}, { a: 'Pass' }).beds.allHated).toBe(false);
  });

  it('plays the real songs for hours with votes, without a hole', async () => {
    const file = JSON.parse(readFileSync('public/beds/beds.json', 'utf8')) as ReturnType<typeof list>;
    for (const [id, song] of Object.entries(file.songs)) {
      const [hate, love] = song.pieces, s = setup([], { list: async () => file as never }, { [hate.file]: 'Pass', [love.file]: 'Love' });
      await s.start(id);
      await s.run(9000, 1);
      const all = heard(s);
      expect(all, id).not.toContain(hate.file);
      for (let t = 6; t < 8900; t += 5) expect(s.power(t), `${id} at ${t}`).toBeGreaterThan(0.3);
      for (let i = 1; i < all.length; i++) expect(all[i], id).not.toBe(all[i - 1]);
    }
  }, 60_000);
});

it('uses the prefetched recording and retires the previous voices before starting it', async () => {
  const requests: string[] = [];
  const old = piece('old'), next = piece('new');
  const s = setup([old], {
    list: async () => ({ version: 1, songs: { ...list([old]).songs, study: list([next]).songs.focus } }),
    fetch: async p => { requests.push(p.file); return p.file as unknown as ArrayBuffer; },
  });
  await s.start();
  await s.run(3);
  await s.beds.neighbours(['study']);
  expect(await s.beds.prepare('study', () => true)).toBe(true);
  expect(s.clock.played.some(v => v.file === 'new')).toBe(false);
  s.beds.choose('study');
  expect(requests.filter(id => id === 'new')).toHaveLength(1);
  const start = s.clock.played.find(v => v.file === 'new')!.at;
  const prior = s.clock.played.filter(v => v.file === 'old');
  expect(prior.length).toBeGreaterThan(0);
  expect(prior.every(v => v.until <= start)).toBe(true);
});

describe('a song woven from four real parts, in the player', () => {
  const part = (file: string): BedPiece => ({ file, start: 0, end: 40, rate: 24000, beat: { bpm: 60, first: 4 }, notes: Array.from({ length: 20 }, () => [0, 4, 7]) });
  const chapters = ['a', 'b'].map((id) => ({ id, takes: ['bass', 'strings', 'piano', 'guitar'].map((p) => [1, 2, 3].map((n) => part(`${id}-${p}-${n}`))) }));
  const woven = { version: 1, songs: { focus: { key: 'D', tempo: 60, pieces: chapters.flatMap((c) => c.takes.flat()), chapters } } };
  it('goes on for three hours without a hole, one round every 32 seconds, and tells the engine which parts sound', async () => {
    vi.stubGlobal('AudioBuffer', class { length: number; sampleRate: number; numberOfChannels: number; constructor(o: { length: number; sampleRate: number; numberOfChannels: number }) { this.length = o.length; this.sampleRate = o.sampleRate; this.numberOfChannels = o.numberOfChannels; } getChannelData() { return new Float32Array(this.length); } });
    try {
      const asked: string[] = [], s = setup([], { list: async () => woven as never, fetch: async (p) => { asked.push(p.file); return p.file as unknown as ArrayBuffer; }, decode: async (_, rate) => ({ length: 8, numberOfChannels: 2, sampleRate: rate, getChannelData: () => new Float32Array(8) }) as unknown as AudioBuffer });
      await s.start(); await s.run(10800, 1);
      const played = s.clock.played.filter((p) => p.until > p.at + 1 && p.at < 10700).sort((a, b) => a.at - b.at);
      expect(played.length).toBeGreaterThan(330);
      for (let i = 1; i < played.length; i++) { expect(played[i].at - played[i - 1].at).toBeCloseTo(32, 3); expect(played[i - 1].until - played[i].at).toBeGreaterThan(7.9); }
      const cues = s.plans.flatMap((p) => p.cues); expect(cues.length).toBeGreaterThan(0); expect(cues.every((c) => c.real?.length === 4)).toBe(true);
      expect(s.most()).toBeLessThanOrEqual(2); expect(new Set(asked).size).toBe(24);
    } finally { vi.unstubAllGlobals(); }
  });
});
