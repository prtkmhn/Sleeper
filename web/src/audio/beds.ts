// Plays the recorded music of a song without end. It fetches the chosen song's pieces one by one, holds at most two
// decoded, and joins each to the next with about ten seconds of both, in whole bars where both have a beat. The sound goes into the engine (dsp/bed.ts), which sets
// its level with everything else. There is always a next piece on the clock: until the real one is ready, that is the
// same piece again, so a slow or lost download is never heard as silence.
import { keys } from '../dsp/score';
import type { BedPlan } from '../dsp/bed';
import { bedId, readFeedback, type Vote } from '../core/auditions';

export interface BedPiece {
  file: string;
  start: number; end: number;
  gain?: number;
  rate?: number;
  beat?: { bpm: number; first: number } | null;
  notes: number[][];
  /** Files that rub against the end of this one, so they never come next. */
  avoid?: string[];
  /** How badly each piece of the song, in their order here, follows this one, 0..9: measured where both sound. */
  rub?: number[];
  /** Seconds at which the recording itself crackles. */
  mend?: number[];
  /** Where it falls into four parts, in Hz: a touch on the animal that carries the song lifts one of them. */
  cuts?: number[];
}
export interface BedSong { key: string; tempo: number; pieces: BedPiece[] }
export interface BedFile { version: number; songs: Record<string, BedSong> }

/** Seconds: two pieces overlap, the first one comes in, a song left behind goes out, a piece is decoded ahead of its start, the band waits for a first piece, half of a join that is left goes out. */
export const JOIN = 10, OPEN = 3, LEAVE = 3, AHEAD = 25, PATIENCE = 4, QUICK = 0.4;

/** Where pieces come from. Tests bring their own. */
export interface BedHost {
  list(): Promise<BedFile>;
  fetch(piece: BedPiece, signal: AbortSignal): Promise<ArrayBuffer>;
  decode(data: ArrayBuffer, rate: number): Promise<AudioBuffer>;
}

const said = (file: string) => readFeedback().get(bedId(file))?.vote;

const base = `${import.meta.env?.BASE_URL ?? '/'}beds/`;
/** Changes whenever the entry of a piece does, so an old recording is never played with new notes. */
function stamp(piece: BedPiece) {
  let h = 0;
  // Where its parts lie and what it goes with say nothing about the file.
  for (const c of JSON.stringify({ ...piece, cuts: undefined, rub: undefined, mend: undefined })) h = (Math.imul(h, 31) + c.charCodeAt(0)) | 0;
  return (h >>> 0).toString(36);
}
/** Where a piece lies. The list of what is kept without internet (night/offline.ts) uses the same address. */
export const bedUrl = (piece: BedPiece) => `${base}${piece.file}?v=${stamp(piece)}`;
const web: BedHost = {
  async list() { return (await fetch(`${base}beds.json`)).json(); },
  async fetch(piece, signal) {
    const res = await fetch(bedUrl(piece), { signal });
    if (!res.ok) throw new Error(`bed ${piece.file}: ${res.status}`);
    return res.arrayBuffer();
  },
  // Dark pieces have almost nothing above 10 kHz: at 24 kHz they take half the memory.
  decode: (data, rate) => new OfflineAudioContext(2, 1, rate).decodeAudioData(data),
};

/** Takes the crackle out of a recording: a millisecond and a half around the sharpest corner near each time becomes a smooth bridge.
 *  Browsers cut the first few hundredths of a file differently, so the corner is looked for. */
export function mend(sound: { sampleRate: number; numberOfChannels: number; getChannelData(c: number): Float32Array }, times: readonly number[]): void {
  const sr = sound.sampleRate, half = Math.max(4, Math.round(sr * .0007)), step = Math.max(2, half >> 2);
  for (let c = 0; c < sound.numberOfChannels; c++) {
    const y = sound.getChannelData(c);
    for (const t of times) for (let round = 0; round < 3; round++) {
      const from = Math.max(half + 2 * step, Math.round((t - .05) * sr)), to = Math.min(y.length - half - 2 * step - 1, Math.round((t + .05) * sr));
      let most = 0, sum = 0, at = 0;
      for (let i = from; i < to; i++) { const d = Math.abs(y[i + 1] - 3 * y[i] + 3 * y[i - 1] - y[i - 2]); sum += d; if (d > most) { most = d; at = i; } }
      // Nothing stands out: this side of the recording is fine, or is fine by now.
      if (most < .004 || most * (to - from) < sum * 18) break;
      const a = at - half, b = at + half, n = b - a, p = y[a], q = y[b], u = (3 * y[a] - 4 * y[a - step] + y[a - 2 * step]) / 2 / step * n, v = (4 * y[b + step] - 3 * y[b] - y[b + 2 * step]) / 2 / step * n;
      for (let i = a + 1; i < b; i++) { const x = (i - a) / n, xx = x * x, xxx = xx * x; y[i] = (2 * xxx - 3 * xx + 1) * p + (xxx - 2 * xx + x) * u + (3 * xx - 2 * xxx) * q + (xxx - xx) * v; }
    }
  }
}

/** How badly `next` follows `now`, 0 to 1, and far above that when the list says never. `at`: its place in the song. */
export function rub(now: BedPiece, next: BedPiece, at = -1): number {
  const never = now.avoid?.includes(next.file) ? 10 : 0;
  if (now.rub?.[at] !== undefined) return never + now.rub[at] / 10;
  // Nobody has measured these two: count the notes they share while both sound.
  const n = Math.round(JOIN / 2), notes = (p: BedPiece, second: number) => p.notes[Math.max(0, Math.min(p.notes.length - 1, Math.floor(second / 2)))] ?? [];
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const a = notes(now, now.end - JOIN + i * 2 + 1), b = notes(next, next.start + i * 2 + 1);
    sum += a.length && b.length ? 1 - a.filter(x => b.includes(x)).length / Math.min(a.length, b.length) : 0;
  }
  return never + sum / n * .9;
}

/**
 * Every piece once, in a new order each round. A piece comes back as late as the round allows: all but two or three others
 * lie between. Two pieces that rub where they join are kept apart as long as any order allows it, and those that go well
 * together follow each other more often.
 */
export class Shuffle {
  private bag: number[] = [];
  private late: number[] = [];
  /** `rubs`: how badly b follows a, 1 and more only when nothing else is left. `same`: one piece may lie in a round twice. */
  constructor(private count: number, private random: () => number = Math.random, private rubs: (a: number, b: number) => number = () => 0, private same: (a: number, b: number) => boolean = () => false) {}
  next(): number {
    if (!this.bag.length) {
      let best = Infinity;
      const least = Math.min(this.count - 1, Math.ceil(this.count / 3));
      for (let apart = Math.max(least, this.count - 3); apart >= least && best >= 1; apart--) for (let i = 0; i < (apart > least ? 150 : 300) && (i < 40 || best >= 1); i++) {
        const { order, worst, sum } = this.deal(apart), cost = worst >= 1 ? worst * 100 : sum / this.count / 2;
        if (cost < best) { best = cost; this.bag = order; }
      }
      this.bag.reverse();
    }
    const now = this.bag.pop()!;
    this.late = [...this.late, now].slice(-this.count);
    return now;
  }
  private deal(apart: number) {
    const all = Array.from({ length: this.count }, (_, i) => i), order: number[] = [];
    let before = this.late.at(-1), worst = 0, sum = 0;
    while (all.length) {
      const late = this.late.slice(this.late.length - Math.max(0, apart - order.length)), fresh = all.filter(i => !late.includes(i)), from = fresh.length ? fresh : all;
      const near = [...this.late, ...order].slice(-Math.ceil(this.count / 3));
      const cost = from.map(i => (before === undefined ? 0 : this.rubs(before, i)) + (near.some(k => k !== i && this.same(k, i)) ? near.at(-1)! !== i && this.same(near.at(-1)!, i) ? 5 : .5 : 0));
      const low = Math.min(...cost), weight = cost.map(c => Math.exp((low - c) * 5)), all_ = weight.reduce((a, b) => a + b, 0);
      let pick = this.random() * all_, k = 0;
      while (k < from.length - 1 && (pick -= weight[k]) > 0) k++;
      worst = Math.max(worst, cost[k]); sum += cost[k];
      order.push(before = from[k]);
      all.splice(all.indexOf(before), 1);
    }
    return { order, worst, sum };
  }
}

/** How long two pieces sound together: ten seconds, or where both have a beat the even number of bars that is nearest to it. */
export const overlap = (now: BedPiece, next: BedPiece): number => now.beat && next.beat ? Math.max(1, Math.round(JOIN * now.beat.bpm / 480)) * 480 / now.beat.bpm : JOIN;

/** When the next piece starts: so long before the end, or up to a bar earlier so that both bar lines fall together. */
export function meet(now: BedPiece, zero: number, next: BedPiece): number {
  const at = zero + now.end - overlap(now, next);
  if (!now.beat || !next.beat) return at;
  const bar = 240 / now.beat.bpm, first = zero + now.beat.first, its = 240 / next.beat.bpm;
  const lead = next.beat.first + Math.max(0, Math.ceil((next.start - next.beat.first) / its - 1e-6)) * its - next.start;
  return first + Math.floor((at + lead - first) / bar + 1e-6) * bar - lead;
}

interface Voice {
  piece: BedPiece; buffer: AudioBuffer;
  /** On the audio clock: second 0 of the file, coming in, going out. */
  zero: number; in: [number, number]; out: [number, number];
  again: boolean;
  src?: AudioBufferSourceNode; gain?: GainNode; cut?: GainNode;
}
interface Playing {
  spec: BedSong; order: Shuffle; stop: AbortController;
  bus?: GainNode;
  voices: Voice[];
  data?: { piece: BedPiece; bytes: ArrayBuffer };
  ready?: { piece: BedPiece; buffer: AudioBuffer };
  failed: number; retryAt: number;
  /** Pieces already asked for. */
  asked: Set<BedPiece>;
}

export class Beds {
  private songs?: Record<string, BedSong>;
  private listing?: Promise<void>;
  private ctx?: BaseAudioContext;
  private out?: AudioNode;
  private id = '';
  private stepped = false;
  private song?: Playing;
  private leaving: { song: Playing; until: number; /** Half of a join that was left: gone sooner, so its memory is free for the new song. */ early?: Voice }[] = [];
  private playing = false;
  private heldAt = -1;
  /** Fetching or decoding: one thing at a time, also across songs, so a quick swipe never piles up decoded music. */
  private busy = false;

  constructor(private tell: (plan: BedPlan) => void, private host: BedHost = web, private random: () => number = Math.random, private vote: (file: string) => Vote | undefined = said) {}

  /** Read the list of songs that have recorded music. Without it every song plays as it is written. */
  load(): Promise<void> {
    return this.listing ??= this.host.list().then((file) => {
      this.songs = file.songs ?? {};
      const id = this.id;
      this.id = '';
      if (id) this.choose(id);
    }).catch(() => { this.listing = undefined; });
  }

  attach(ctx: BaseAudioContext, out: AudioNode): void { this.ctx = ctx; this.out = out; }
  /** The audio graph is gone. The place in the music is kept for the next one. */
  detach(): void {
    this.hold();
    this.ctx = this.out = undefined;
  }

  choose(id: string): void {
    if (id === this.id) return;
    this.id = id;
    const old = this.song, now = this.ctx?.currentTime ?? 0;
    if (old) {
      old.stop.abort();
      old.ready = old.data = undefined;
      if (this.playing && old.voices.length && old.bus) {
        // Out over three seconds, on its own gain, so it never touches a fade that is running.
        const upcoming = old.voices.filter(v => v.in[0] > now);
        for (const v of upcoming) this.end(v);
        old.voices = old.voices.filter(v => !upcoming.includes(v));
        old.bus.gain.setValueAtTime(1, now);
        old.bus.gain.linearRampToValueAtTime(0, now + LEAVE);
        const [a, b] = old.voices, early = b && (now > (b.in[0] + b.in[1]) / 2 ? a : b);
        if (early?.cut) { early.cut.gain.setValueAtTime(1, now); early.cut.gain.linearRampToValueAtTime(0, now + QUICK); }
        this.leaving.push({ song: old, until: now + LEAVE + 0.1, early });
      } else this.silence(old);
    }
    const spec = this.wanted(id);
    this.song = spec?.pieces.length && keys[spec.key] !== undefined
      ? { spec, order: this.deal(spec), stop: new AbortController(), voices: [], failed: 0, retryAt: 0, asked: new Set() } : undefined;
    this.report(PATIENCE);
  }

  /** The pieces of a song as you want them: what you hate is out, what you love comes twice a round. */
  private wanted(id: string): BedSong | undefined {
    const all = this.songs?.[id];
    if (!all?.pieces) return undefined;
    const votes = new Map(all.pieces.map(p => [p, this.vote(p.file)])), kept = all.pieces.filter(p => votes.get(p) !== 'Pass');
    const some = kept.length ? kept : all.pieces, loose = this.stepped ? some.filter(p => !p.beat) : [];
    const pieces = loose.length ? loose : some;
    return { ...all, pieces: pieces.length > 2 ? [...pieces, ...pieces.filter(p => votes.get(p) === 'Love')] : pieces };
  }
  private deal({ pieces }: BedSong): Shuffle {
    const all = this.songs?.[this.id]?.pieces ?? pieces, how = pieces.map(a => pieces.map(b => rub(a, b, all.indexOf(b))));
    return new Shuffle(pieces.length, this.random, (a, b) => how[a][b], (a, b) => pieces[a] === pieces[b]);
  }
  /** Nothing is left that you do not hate. A song never goes silent, so then all of it plays. */
  get allHated(): boolean { return !!this.songs?.[this.id]?.pieces.every(p => this.vote(p.file) === 'Pass'); }
  /** What is playing now, as the id you vote on. */
  get current(): string | undefined { return this.song?.voices.length ? bedId(this.song.voices[0].piece.file) : undefined; }
  /** You voted. A piece you hate goes out over three seconds and another comes in. One that only waits its turn is dropped unheard. */
  judge(): void {
    const s = this.song, id = this.id, spec = this.wanted(id);
    if (!s || !spec) return;
    const fine = (v?: { piece: BedPiece }) => !v || spec.pieces.includes(v.piece), [head, heir] = s.voices;
    // The one after this can still be changed while it is a while away.
    const swap = !fine(heir) && this.playing && heir.in[0] > this.ctx!.currentTime + 4;
    if (fine(head) && (fine(heir) || swap)) {
      s.spec = spec;
      s.order = this.deal(spec);
      if (!fine(s.data)) s.data = undefined;
      if (!fine(s.ready)) s.ready = undefined;
      if (swap) {
        this.end(s.voices.pop()!);
        this.follow(s, s.ready?.piece ?? head.piece, s.ready?.buffer ?? head.buffer, !s.ready);
      }
      return;
    }
    this.id = '';
    this.choose(id);
  }

  /** Your steps set the pace of the band: from here on only recordings without a beat of their own. */
  step(): void {
    if (this.stepped) return;
    this.stepped = true;
    const id = this.id;
    if (!this.song?.spec.pieces.some(p => p.beat)) return;
    this.id = '';
    this.choose(id);
  }

  /** The music starts, or goes on where it was held. */
  play(): void {
    if (!this.ctx || this.playing) return;
    this.playing = true;
    const s = this.song, shift = this.ctx.currentTime - this.heldAt;
    if (s) {
      s.retryAt = 0;
      if (this.heldAt >= 0) for (const v of s.voices) {
        v.zero += shift;
        v.in = [v.in[0] + shift, v.in[1] + shift];
        v.out = [v.out[0] + shift, v.out[1] + shift];
        this.sound(s, v);
      }
    }
    this.heldAt = -1;
    this.report(PATIENCE);
    this.tick();
  }

  /** Silent now: stop the sound and remember the place. */
  hold(): void {
    if (!this.playing || !this.ctx) return;
    this.playing = false;
    for (const l of this.leaving) this.silence(l.song);
    this.leaving = [];
    this.heldAt = this.ctx.currentTime;
    for (const v of this.song?.voices ?? []) this.end(v);
  }

  /** Called with every message from the engine, thirty times a second: unlike a timer, that is not slowed down in a pocket. */
  tick(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.leaving.length && now >= this.leaving[0].until) this.silence(this.leaving.shift()!.song);
    for (const l of this.leaving) if (l.early && now >= l.until - LEAVE - 0.1 + QUICK) { this.end(l.early); l.song.voices = l.song.voices.filter(v => v !== l.early); l.early = undefined; }
    const s = this.song;
    if (!s || !this.playing) return;
    while (s.voices.length && now >= s.voices[0].out[1]) this.end(s.voices.shift()!);
    if (!s.voices.length && s.ready) {
      const { piece, buffer } = s.ready, at = now + 0.05, zero = at - piece.start;
      s.ready = undefined;
      s.voices = [{ piece, buffer, zero, in: [at, at + OPEN], out: [zero + piece.end - JOIN, zero + piece.end], again: false }];
      this.sound(s, s.voices[0]);
      this.follow(s, piece, buffer, true);
    }
    const [head, heir] = s.voices;
    if (head && !heir) this.follow(s, s.ready?.piece ?? head.piece, s.ready?.buffer ?? head.buffer, !s.ready);
    else if (heir?.again && s.ready && meet(head.piece, head.zero, s.ready.piece) > now + 0.3 && heir.in[0] > now + 0.3) {
      this.end(s.voices.pop()!);
      this.follow(s, s.ready.piece, s.ready.buffer, false);
    }
    this.fill(s, now);
  }

  /** Put the piece after the current one on the clock. */
  private follow(s: Playing, piece: BedPiece, buffer: AudioBuffer, again: boolean): void {
    const head = s.voices[0], at = meet(head.piece, head.zero, piece), zero = at - piece.start, both = overlap(head.piece, piece);
    head.gain?.gain.cancelScheduledValues(Math.min(at, head.out[0]) - 0.01);
    head.out = [at, at + both];
    this.fade(head, head.out, false);
    const next: Voice = { piece, buffer, zero, in: [at, at + both], out: [zero + piece.end - JOIN, zero + piece.end], again };
    s.voices[1] = next;
    this.sound(s, next);
    if (!again) s.ready = undefined;
    this.report();
  }

  /** Fetch the next piece early, decode it late, one thing at a time. */
  private fill(s: Playing, now: number): void {
    const head = s.voices[0];
    if (this.busy || s.ready || now < s.retryAt || (head && s.spec.pieces.length === 1)) return;
    const work = !s.data ? this.fetch(s)
      : (!head || now > head.out[0] - AHEAD) && this.buffers().size < 2 ? this.decode(s) : undefined;
    if (!work) { if (head) this.keep(s); return; }
    this.busy = true;
    void work.then(() => { s.failed = 0; }, () => {
      s.data = undefined;
      // Try each of the others soon, then all of them again now and then.
      s.failed++;
      s.retryAt = (this.ctx?.currentTime ?? 0) + (s.failed < s.spec.pieces.length ? 0.5 : 15);
    }).finally(() => { this.busy = false; });
  }
  /** With nothing else to do, ask once for the pieces that come later, so the browser has the whole song when the net is gone. */
  private keep(s: Playing): void {
    const piece = s.spec.pieces.find(p => !s.asked.has(p));
    if (!piece) return;
    s.asked.add(piece);
    this.busy = true;
    void this.host.fetch(piece, s.stop.signal).catch(() => { /* asked again when its turn comes */ }).finally(() => { this.busy = false; });
  }
  private async fetch(s: Playing): Promise<void> {
    let piece = s.spec.pieces[s.order.next()];
    // A piece you love lies in the round twice: never right after itself.
    if (piece === s.voices.at(-1)?.piece) piece = s.spec.pieces[s.order.next()];
    s.asked.add(piece);
    const bytes = await this.host.fetch(piece, s.stop.signal);
    if (s === this.song && s.spec.pieces.includes(piece)) s.data = { piece, bytes };
  }
  private async decode(s: Playing): Promise<void> {
    const { piece, bytes } = s.data!, buffer = await this.host.decode(bytes, piece.rate ?? 48000);
    if (s !== this.song || !s.spec.pieces.includes(piece)) return;
    if (piece.mend) mend(buffer, piece.mend);
    s.ready = { piece, buffer };
    s.data = undefined;
  }

  private sound(s: Playing, v: Voice): void {
    const ctx = this.ctx!, now = ctx.currentTime;
    if (now >= v.out[1]) return;
    if (!s.bus || s.bus.context !== ctx) { s.bus = ctx.createGain(); s.bus.connect(this.out!); }
    v.gain = ctx.createGain();
    v.gain.gain.value = 0;
    v.cut = ctx.createGain();
    v.gain.connect(v.cut);
    v.cut.connect(s.bus);
    v.src = ctx.createBufferSource();
    v.src.buffer = v.buffer;
    v.src.connect(v.gain);
    const at = Math.max(now, v.in[0]);
    v.src.start(at, at - v.zero);
    v.src.stop(v.out[1] + 0.05);
    if (now < v.out[0]) this.fade(v, v.in, true);
    // Picked up again after a pause, the way out may already be on the clock.
    if (s.voices[1] && v === s.voices[0]) this.fade(v, v.out, false);
  }
  /** Equal power: the two together stay as loud as one. */
  private fade(v: Voice, [from, to]: [number, number], up: boolean): void {
    const param = v.gain?.gain, now = this.ctx?.currentTime ?? 0, level = v.piece.gain ?? 1;
    if (!param) return;
    if (now >= to) { if (up) param.setValueAtTime(level, now); return; }
    const at = Math.max(now, from), curve = new Float32Array(129);
    for (let i = 0; i < curve.length; i++) {
      const x = (at + (to - at) * i / 128 - from) / (to - from) * Math.PI / 2;
      curve[i] = level * (up ? Math.sin(x) : Math.cos(x));
    }
    param.setValueCurveAtTime(curve, at, to - at);
  }
  private end(v: Voice): void {
    try { v.src?.stop(); } catch { /* it had not started */ }
    v.src?.disconnect();
    v.gain?.disconnect();
    v.cut?.disconnect();
    if (v.src) v.src.buffer = null;
    v.src = v.gain = v.cut = undefined;
  }
  private silence(s: Playing): void {
    for (const v of s.voices) this.end(v);
    s.bus?.disconnect();
    s.voices = [];
  }

  /** Tell the engine what sounds when, and what fits it. */
  private report(wait = 0): void {
    const s = this.song, now = this.ctx?.currentTime ?? 0;
    const key = s ? keys[s.spec.key] : 0;
    this.tell({
      tempo: s?.spec.tempo ?? 0,
      wait: s && !s.voices.length ? now + wait : 0,
      cues: (s?.voices ?? []).map(v => ({
        zero: v.zero, from: v.in[0], to: v.out[1], beat: v.piece.beat ?? null, cuts: v.piece.cuts,
        notes: v.piece.notes.map(list => list.map(n => (key + n) % 12)),
      })),
    });
  }

  private buffers(): Set<AudioBuffer> {
    const all = [this.song, ...this.leaving.map(l => l.song)];
    return new Set(all.flatMap(s => s ? [...s.voices.map(v => v.buffer), ...(s.ready ? [s.ready.buffer] : [])] : []));
  }
  /** For the lead's checks: what plays, where in the file, and how much decoded sound is held. */
  get status() {
    const v = this.song?.voices.filter(a => (this.ctx?.currentTime ?? 0) >= a.in[0]).pop(), held = [...this.buffers()];
    return {
      song: this.id, bed: !!this.song, piece: v?.piece.file, second: v && this.ctx ? this.ctx.currentTime - v.zero : 0,
      next: this.song?.voices[1]?.piece.file, decoded: held.length,
      megabytes: held.reduce((sum, b) => sum + b.length * b.numberOfChannels * 4, 0) / 1e6,
    };
  }
}
