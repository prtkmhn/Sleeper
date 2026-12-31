// Plays the recorded music of a song without end. It fetches the chosen song's pieces one by one, holds at most two
// decoded, and joins each to the next with about ten seconds of both, in whole bars where both have a beat. The sound goes into the engine (dsp/bed.ts), which sets
// its level with everything else. There is always a next piece on the clock: until the real one is ready, that is the
// same piece again, so a slow or lost download is never heard as silence.
import { OCEAN_SONGS } from '../core/stage';
import { keys } from '../dsp/score';
import type { BedPlan } from '../dsp/bed';
import { bedId, readFeedback, type Vote } from '../core/auditions';
import { GUEST_SONGS } from '../core/guests';
import { PARTED_SONGS } from '../core/parted';
import { withReal } from '../core/real';
import { isOwn, ownBytes, ownSong } from './own-files';
import { CHOSEN, clashOf, CROSS, crossing, makeup } from './cross';
import { joins, Round, SEAM, TURN, type Reel } from './reel';
import { CHANNELS, lay, PARTS, Weave, type Chapter } from './weave';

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
  /** dB it loses without what lies above 320, 640, 1280 and 2560 Hz (audio/cross.ts). */
  dark?: number[];
  /** Four real parts, deep to bright, that sound together as this piece; null where one rests (audio/weave.ts). */
  parts?: (BedPiece | null)[];
  /** A file of a whole song: which song, and the file that goes on where this one ends (audio/reel.ts). */
  track?: string; goes?: string;
}
export interface BedSong { key: string; tempo: number; pieces: BedPiece[]; /** Recorded part by part: its pieces are single parts, laid together anew each round. */ chapters?: Chapter[]; /** Whole songs, one after the other. */ reel?: Reel }
export interface BedFile { version: number; songs: Record<string, BedSong> }

/** Seconds: two pieces overlap, the first one comes in, a song left behind goes out, a piece is decoded ahead of its start, the band waits for a first piece, half of a join that is left goes out. */
export const JOIN = 10, OPEN = 3, LEAVE = 3, AHEAD = 25, PATIENCE = 4, QUICK = 0.4;
/** Seconds: nothing plays in the place of a real song, so it is waited for much longer. */
const REAL_PATIENCE = 40;
/** Seconds: a song you swam out of stays ready for so long, and so long it is remembered where it was. */
const READY = 10, REMEMBERED = 300;

/** Where pieces come from. Tests bring their own. */
export interface BedHost {
  list(): Promise<BedFile>;
  fetch(piece: BedPiece, signal: AbortSignal): Promise<ArrayBuffer>;
  decode(data: ArrayBuffer, rate: number): Promise<AudioBuffer>;
}

type Bytes = ArrayBuffer | (ArrayBuffer | null)[];
/** One recording, or the four parts of a round together. */
const pull = (host: BedHost, piece: BedPiece, signal: AbortSignal): Promise<Bytes> => piece.parts ? Promise.all(piece.parts.map((p) => p && host.fetch(p, signal))) : host.fetch(piece, signal);
async function open(host: BedHost, piece: BedPiece, bytes: Bytes): Promise<AudioBuffer> {
  if (!Array.isArray(bytes)) { const sound = await host.decode(bytes, piece.rate ?? 48000); if (piece.mend) mend(sound, piece.mend); return sound; }
  // One after the other: a phone never holds more than it needs.
  const sounds: (AudioBuffer | null)[] = [];
  for (const [k, b] of bytes.entries()) sounds.push(b && await host.decode(b, piece.parts![k]!.rate ?? 24000));
  return lay(sounds, piece.parts!);
}
/** A laid piece is made for one song only. */
const has = (spec: BedSong | undefined, piece: BedPiece) => !!piece.parts || !!spec?.pieces.includes(piece);

const said = (file: string) => readFeedback().get(bedId(file))?.vote;

const base = `${import.meta.env?.BASE_URL ?? '/'}beds/`;
/** Changes whenever the entry of a piece does, so an old recording is never played with new notes. */
function stamp(piece: BedPiece) {
  let h = 0;
  // Where its parts lie and what it goes with say nothing about the file.
  for (const c of JSON.stringify({ ...piece, track: undefined, goes: undefined, cuts: undefined, rub: undefined, mend: undefined, dark: undefined })) h = (Math.imul(h, 31) + c.charCodeAt(0)) | 0;
  return (h >>> 0).toString(36);
}
/** Where a piece lies. The list of what is kept without internet (night/offline.ts) uses the same address. */
export const bedUrl = (piece: BedPiece) => `${base}${piece.file}?v=${stamp(piece)}`;
const web: BedHost = {
  async list() { const file: BedFile = await (await fetch(`${base}beds.json`)).json(); return { ...file, songs: withReal(file.songs) }; },
  async fetch(piece, signal) {
    if (isOwn(piece.file)) return ownBytes(piece.file);
    const res = await fetch(bedUrl(piece), { signal });
    if (!res.ok) throw new Error(`bed ${piece.file}: ${res.status}`);
    // A first gesture can precede service worker activation.
    if (import.meta.env.PROD && 'serviceWorker' in navigator && !navigator.serviceWorker.controller && 'caches' in window) {
      const copy = res.clone();
      void caches.open('lull-songs').then(c => c.put(bedUrl(piece), copy)).catch(() => {});
    }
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
export const overlap = (now: BedPiece, next: BedPiece): number => now.track ? joins(now, next) ? SEAM : TURN : now.beat && next.beat ? Math.max(1, Math.round(JOIN * now.beat.bpm / 480)) * 480 / now.beat.bpm : JOIN;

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
  /** The same song goes on here from the file before, and into the next one: both hold the same sound, so they are added up plainly. */
  joined?: boolean; joining?: boolean;
  /** When this song began, for everybody who listens for a new one. */
  since?: number;
  src?: AudioBufferSourceNode; gain?: GainNode; cut?: GainNode; lanes?: AudioNode[];
}
interface Playing {
  id: string;
  spec: BedSong; order: Shuffle; weave?: Weave; round?: Round; stop: AbortController;
  bus?: GainNode;
  voices: Voice[];
  data?: { piece: BedPiece; bytes: Bytes };
  ready?: { piece: BedPiece; buffer: AudioBuffer };
  failed: number; retryAt: number;
  /** Pieces already asked for. */
  asked: Set<BedPiece>;
  /** Only where songs blend: how bright and how loud it is in the crossing. */
  side?: { tone: BiquadFilterNode; level: GainNode };
  /** What it begins with, and from which second. */
  first?: { piece: BedPiece; second: number };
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
  // ---- two places at once (near)
  /** The song of the place beside this one, while you are near it or it is still going. */
  private guest?: Playing;
  /** How much of what is heard is the guest, 0..1, and where that is going. */
  private lean = 0;
  private want = 0;
  private pace = CROSS;
  private clash = 0;
  private crossed = 0;
  private alone = 0;
  private said = -1;
  private places = new Map<string, { file: string; second: number; at: number }>();
  /** Songs blend into each other here: the one ocean. The Sea and the ride change over as they always did. */
  blends = false;
  /** Told while you cross, about ten times a second: which other song is heard, and how much of it. */
  onLean?: (song: string, share: number) => void;
  /** Told when another whole song begins, or null when none is playing. */
  onTrack?: (track: string | null) => void;
  /** A whole song you never want to hear again. */
  refused: (track: string) => boolean = () => false;
  private track: string | null = null;

  constructor(private tell: (plan: BedPlan) => void, private host: BedHost = web, private random: () => number = Math.random, private vote: (file: string) => Vote | undefined = said) {}

  /** Read the list of songs that have recorded music. Without it every song plays as it is written. */
  load(): Promise<void> {
    return this.listing ??= this.host.list().then((file) => {
      this.songs = { ...GUEST_SONGS, ...PARTED_SONGS, ...file.songs };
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

  // Keep compressed neighbours only. Decode one selection, never four whole
  // recordings, and hand its buffer directly to the normal scheduling path.
  private nearby = new Map<string, { stop: AbortController; piece: BedPiece; bytes: Promise<Bytes>; weave?: Weave; round?: Round }>();
  private selected?: { id: string; current: () => boolean; ready?: Playing['ready']; weave?: Weave; round?: Round };
  private opening(id: string) {
    const spec = this.wanted(id);
    const saved = this.nearby.get(id);
    if (saved && has(spec, saved.piece)) return saved;
    const weave = spec?.chapters && new Weave(spec.chapters, this.random), round = this.rounds(spec), piece = weave ? weave.next() : round ? round.next() : spec?.pieces[Math.floor(this.random() * spec.pieces.length)];
    if (!piece) return;
    const stop = new AbortController();
    const item = { stop, piece, weave, round, bytes: pull(this.host, piece, stop.signal) };
    this.nearby.set(id, item);
    void item.bytes.catch(() => { if (this.nearby.get(id) === item) this.nearby.delete(id); });
    return item;
  }
  private window = 0;
  async neighbours(ids: string[]) {
    const version = ++this.window;
    for (const [id, item] of this.nearby) if (!ids.includes(id)) {
      item.stop.abort();
      this.nearby.delete(id);
    }
    if (!ids.length) { this.selected = undefined; return; }
    await this.load();
    if (version === this.window) for (const id of ids) if (id !== this.id) this.opening(id);
  }
  /** Called only after settling. The new recording has no connection to the
   * output until choose consumes it. A superseded decode is discarded. */
  async prepare(id: string, current: () => boolean): Promise<boolean> {
    await this.load();
    if (!current()) return false;
    if (!this.songs && OCEAN_SONGS.includes(id)) throw Error('Music list unavailable');
    const spec = this.wanted(id), kept = spec?.chapters ? undefined : await this.kept(spec?.pieces);
    if (!current()) return false;
    const round = kept && this.rounds(spec); round?.stand(kept!);
    const item = kept ? { piece: kept, weave: undefined, round, bytes: this.host.fetch(kept, new AbortController().signal) } : this.opening(id);
    if (!item) {
      this.selected = { id, current };
      return true;
    }
    const bytes = await item.bytes;
    if (!current()) return false;
    const { piece } = item;
    const buffer = await open(this.host, piece, Array.isArray(bytes) ? bytes.map((b) => b && b.slice(0)) : bytes.slice(0));
    if (!current()) return false;
    this.selected = { id, current, ready: { piece, buffer }, weave: item.weave, round: item.round };
    return true;
  }

  choose(id: string): void {
    const pending = this.selected;
    this.selected = undefined;
    if (pending?.id === id && pending.current() && this.id !== id) {
      // The wheel has faded the output down already. Retire both sides of
      // any previous blend before connecting the chosen recording.
      for (const old of this.both) { old.stop.abort(); this.silence(old); }
      for (const old of this.leaving) this.silence(old.song);
      this.leaving = [];
      this.guest = undefined;
      this.lean = this.want = this.clash = 0;
      this.id = id;
      this.song = this.make(id);
      if (this.song && pending.ready && has(this.song.spec, pending.ready.piece)) {
        if (pending.weave) this.song.weave = pending.weave;
        if (pending.round) this.song.round = pending.round;
        this.song.ready = pending.ready;
        this.song.asked.add(pending.ready.piece);
      }
      this.report(PATIENCE);
      this.tick();
      return;
    }
    if (id === this.id) return;
    if (this.blends && this.playing && this.id) return this.trade(id);
    this.id = id;
    if (this.guest) this.dismiss();
    if (this.song) this.leave(this.song);
    this.song = this.make(id);
    this.report(PATIENCE);
  }
  /** A song begins, not yet heard. */
  private make(id: string): Playing | undefined {
    const spec = this.wanted(id);
    return spec?.pieces.length && keys[spec.key] !== undefined
      ? { id, spec, order: this.deal(id, spec), weave: spec.chapters && new Weave(spec.chapters, this.random), round: this.rounds(spec), stop: new AbortController(), voices: [], failed: 0, retryAt: 0, asked: new Set() } : undefined;
  }
  /** The song you chose has ended and the next one of its place goes on: from here on that is the one you hear. */
  rename(id: string): void { this.id = id; if (this.song) this.song.id = id; }
  private rounds(spec?: BedSong): Round | undefined { return spec?.reel && new Round(spec.reel, this.random, (t) => this.refused(t)); }
  /** Out over three seconds, wherever it is. */
  private leave(old: Playing): void {
    const now = this.ctx?.currentTime ?? 0;
    old.stop.abort();
    old.ready = old.data = undefined;
    if (this.playing && old.voices.length && old.bus) {
      // On its own gain, so it never touches a fade that is running.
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
  // ---- two places at once
  /** You are near the place of another song, or not any more (0). Asked several times a second. `share`: how much of what you hear is that song. */
  near(id: string, share: number): void {
    if (!this.blends || !this.playing) return;
    if (!share || id === this.id) { this.want = 0; return; }
    if (this.guest?.id !== id) {
      // A third place: first the second one goes.
      if (this.guest && this.lean > .02) { this.want = 0; return; }
      const next = this.make(id);
      if (!next) { this.want = 0; return; }
      if (this.guest) this.dismiss();
      this.invite(next);
      this.lean = 0;
      this.guest = next;
    }
    this.pace = CROSS;
    this.want = Math.min(1, share);
  }
  /** Another song is the one that plays now. The one before goes on until the new one is heard, and then goes under it. */
  private trade(id: string): void {
    const beside = this.guest?.id === id;
    if (beside) { [this.song, this.guest] = [this.guest, this.song]; this.lean = 1 - this.lean; this.want = 1 - this.want; }
    else {
      const next = this.make(id), old = this.song;
      // One that nobody has heard yet is forgotten; the one before it is still there.
      if (old?.voices.length && this.now >= old.voices[0].in[0]) { if (this.guest) this.dismiss(); this.guest = old; this.lean = 1; }
      else { if (old) this.silence(old); old?.stop.abort(); if (!this.guest) this.lean = 0; }
      if (next) this.invite(next);
      this.song = next;
      this.want = 0;
      this.pace = CHOSEN;
    }
    this.id = id;
    this.alone = 0;
    this.report(PATIENCE);
    this.mixes(true);
  }
  private get now() { return this.ctx?.currentTime ?? 0; }
  /** What it begins with: where you left it a moment ago, or the piece that goes best with what is heard. */
  private invite(s: Playing): void {
    const kept = this.places.get(s.id), again = !s.weave && kept && this.now - kept.at < REMEMBERED ? s.spec.pieces.find(p => p.file === kept.file) : undefined;
    if (again && kept!.second < again.end - JOIN * 2) { s.first = { piece: again, second: kept!.second }; s.round?.back(again); return; }
    const voice = this.song?.voices[0] ?? this.guest?.voices[0], mine = this.song?.voices[0] ? this.song : this.guest;
    if (!voice || !mine) return;
    // Laid anew each time, it begins with its first round.
    if (s.weave || s.round) return;
    const cost = s.spec.pieces.map(p => this.clashOf(mine, voice, s, p, p.start) + (p.beat ? .12 : 0) + this.random() * .15);
    const piece = s.spec.pieces[cost.indexOf(Math.min(...cost))];
    s.first = { piece, second: piece.start };
  }
  private clashOf(a: Playing, v: Voice, b: Playing, p: BedPiece, second: number) { return clashOf(v.piece, keys[a.spec.key], this.now - v.zero, p, keys[b.spec.key], second); }
  /** The guest goes now. It is remembered where it was. */
  private dismiss(): void {
    const g = this.guest!, v = g.voices[0];
    if (v && this.lean < .5) this.places.set(g.id, { file: v.piece.file, second: this.now - v.zero, at: this.now });
    this.leave(g);
    this.guest = undefined;
    this.lean = this.want = 0;
  }
  /** Moves from one to the other, never faster than its pace, and only towards a song that sounds. */
  private cross(): void {
    const now = this.now, dt = Math.min(.5, now - this.crossed);
    this.crossed = now;
    if (!this.guest) { if (this.lean) { this.lean = this.want = 0; this.mixes(true); } return; }
    const to = this.want > this.lean ? this.guest : this.song, first = to?.voices[0];
    if (this.want !== this.lean && (!to || first && now >= first.in[0])) {
      if (!this.lean || this.lean === 1) this.meets();
      this.lean += Math.max(-dt / this.pace, Math.min(dt / this.pace, this.want - this.lean));
      if (Math.abs(this.lean - this.want) < 1e-4) this.lean = this.want;
      this.mixes();
    }
    if (this.lean || this.want) this.alone = now; else if (now - this.alone > READY) { this.dismiss(); this.report(); }
  }
  /** Measured once as they begin to sound together, so nothing changes its mind on the way. */
  private meets(): void {
    const a = this.song?.voices[0], b = this.guest?.voices[0];
    this.clash = a && b ? this.clashOf(this.song!, a, this.guest!, b.piece, this.now - b.zero) : 0;
  }
  private mixes(all = false): void {
    const now = this.now, [a, b] = crossing(this.lean, this.clash);
    for (const [s, h] of [[this.song, a], [this.guest, b]] as const) if (s?.side) {
      s.side.level.gain.setTargetAtTime(h.level * makeup(s.voices[0]?.piece.dark, h.cut), now, .12);
      s.side.tone.frequency.setTargetAtTime(Math.min(h.cut, this.ctx!.sampleRate / 2), now, .12);
    }
    const share = Math.round(this.lean * 25) / 25;
    if (all || share !== this.said) { this.said = share; this.onLean?.(this.guest?.id ?? '', this.guest ? this.lean : 0); }
  }
  /** Songs blend from here on: what plays now gets the two knobs a crossing turns, and nothing about it changes. */
  blend(on: boolean): void {
    if (on === this.blends) return;
    this.blends = on;
    if (!on) { if (this.guest) { if (this.lean > .5) { this.lean = 0; } this.dismiss(); this.mixes(true); this.report(); } return; }
    if (this.song?.bus && this.song.bus.context === this.ctx) { this.song.bus.disconnect(); this.knobs(this.song); }
  }
  private knobs(s: Playing): void {
    const ctx = this.ctx!, tone = ctx.createBiquadFilter(), level = ctx.createGain(), [a, b] = crossing(this.lean, this.clash), h = s === this.guest ? b : a;
    tone.type = 'lowpass';
    // Two gentle slopes and no bump: open, it lets everything through as it is.
    tone.Q.value = -6.02;
    tone.frequency.value = Math.min(h.cut, ctx.sampleRate / 2);
    level.gain.value = h.level * makeup(s.voices[0]?.piece.dark, h.cut);
    s.bus!.connect(tone); tone.connect(level); level.connect(this.out!);
    s.side = { tone, level };
  }

  private known(id: string): BedSong | undefined { return this.songs?.[id] ?? ownSong(id); }
  /** The pieces of a song as you want them: what you hate is out, what you love comes twice a round. */
  private wanted(id: string): BedSong | undefined {
    const all = this.known(id);
    if (!all?.pieces) return undefined;
    if (all.chapters || all.reel) return all;
    const votes = new Map(all.pieces.map(p => [p, this.vote(p.file)])), kept = all.pieces.filter(p => votes.get(p) !== 'Pass');
    const some = kept.length ? kept : all.pieces, loose = this.stepped ? some.filter(p => !p.beat) : [];
    const pieces = loose.length ? loose : some;
    return { ...all, pieces: pieces.length > 2 ? [...pieces, ...pieces.filter(p => votes.get(p) === 'Love')] : pieces };
  }
  private deal(id: string, { pieces }: BedSong): Shuffle {
    const all = this.known(id)?.pieces ?? pieces, how = pieces.map(a => pieces.map(b => rub(a, b, all.indexOf(b))));
    return new Shuffle(pieces.length, this.random, (a, b) => how[a][b], (a, b) => pieces[a] === pieces[b]);
  }
  /** Nothing is left that you do not hate. A song never goes silent, so then all of it plays. */
  get allHated(): boolean { return !!this.known(this.id)?.pieces.every(p => this.vote(p.file) === 'Pass'); }
  /** What is playing now, as the id you vote on. */
  get current(): string | undefined { return this.song?.voices.length ? bedId(this.song.voices[0].piece.file) : undefined; }
  /** You voted. A piece you hate goes out over three seconds and another comes in. One that only waits its turn is dropped unheard. */
  judge(): void {
    const s = this.song, id = this.id, spec = this.wanted(id);
    if (!s || !spec) return;
    const fine = (v?: { piece: BedPiece }) => !v || has(spec, v.piece), [head, heir] = s.voices;
    // The one after this can still be changed while it is a while away.
    const swap = !fine(heir) && this.playing && heir.in[0] > this.ctx!.currentTime + 4;
    if (fine(head) && (fine(heir) || swap)) {
      s.spec = spec;
      s.order = this.deal(id, spec);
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
    const shift = this.ctx.currentTime - this.heldAt;
    this.crossed = this.ctx.currentTime;
    for (const s of this.both) {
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
    for (const s of this.both) for (const v of s.voices) this.end(v);
  }
  /** The song, and the one beside it. */
  private get both(): Playing[] { return [this.song, this.guest].filter((s): s is Playing => !!s); }

  /** Called with every message from the engine, thirty times a second: unlike a timer, that is not slowed down in a pocket. */
  tick(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.leaving.length && now >= this.leaving[0].until) this.silence(this.leaving.shift()!.song);
    for (const l of this.leaving) if (l.early && now >= l.until - LEAVE - 0.1 + QUICK) { this.end(l.early); l.song.voices = l.song.voices.filter(v => v !== l.early); l.early = undefined; }
    if (!this.playing) return;
    if (this.blends) this.cross();
    for (const s of this.both) this.tend(s, now);
    this.heard(now);
  }
  /** Which whole song it is now. While the first one is on its way, nothing is said. */
  private heard(now: number): void {
    const v = this.song?.voices.filter(a => now >= a.in[0]).pop();
    if (!v) return;
    const track = v.piece.track ?? null;
    if (track !== this.track) { this.track = track; this.onTrack?.(track); }
  }
  private tend(s: Playing, now: number): void {
    while (s.voices.length && now >= s.voices[0].out[1]) this.end(s.voices.shift()!);
    if (!s.voices.length && s.ready) {
      const { piece, buffer } = s.ready, at = now + 0.05, zero = at - (s.first?.piece === piece ? s.first.second : piece.start);
      s.ready = s.first = undefined;
      s.voices = [{ piece, buffer, zero, in: [at, at + (piece.track && !piece.start && at === zero ? .2 : OPEN)], out: [zero + piece.end - JOIN, zero + piece.end], again: false, since: at }];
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
    head.joining = joins(head.piece, piece);
    this.fade(head, head.out, false);
    const next: Voice = { piece, buffer, zero, in: [at, at + both], out: [zero + piece.end - JOIN, zero + piece.end], again, joined: head.joining, since: head.joining ? head.since : at };
    s.voices[1] = next;
    this.sound(s, next);
    if (!again) s.ready = undefined;
    this.report();
  }

  /** Fetch the next piece early, decode it late, one thing at a time. */
  private fill(s: Playing, now: number): void {
    const head = s.voices[0];
    if (this.busy || s.ready || now < s.retryAt || (head && !s.weave && s.spec.pieces.length === 1)) return;
    const work = !s.data ? this.fetch(s)
      : (!head || now > head.out[0] - AHEAD) && this.buffers().size < (this.guest ? 3 : 2) ? this.decode(s) : undefined;
    if (!work) { if (head && s === this.song) this.keep(s); return; }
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
  // A visit may have ended after only one piece was kept. Prefer that
  // recording immediately when offline, independent of the shuffle.
  private async kept(pieces?: BedPiece[], avoid?: BedPiece) {
    if (this.host !== web || !pieces?.length || navigator.onLine !== false || !('caches' in window)) return;
    try {
      const cache = await caches.open('lull-songs');
      const here = new Set((await cache.keys()).map(r => r.url));
      const has = (p: BedPiece) => here.has(new URL(bedUrl(p), location.href).href);
      return pieces.find(p => p !== avoid && has(p)) ?? pieces.find(has);
    } catch { return; }
  }
  get missingOffline() {
    return !!this.song?.failed && !this.song.voices.length && typeof navigator !== 'undefined' && navigator.onLine === false;
  }
  private async fetch(s: Playing): Promise<void> {
    if (s.weave) {
      const piece = s.weave.next();
      for (const p of piece.parts!) if (p) s.asked.add(p);
      const bytes = await pull(this.host, piece, s.stop.signal);
      if (this.both.includes(s)) s.data = { piece, bytes };
      return;
    }
    if (s.round) {
      let piece = s.round.next();
      // Without internet the song goes on with the next file that is here.
      if (this.host === web && navigator.onLine === false) { const here = await this.kept([piece, ...s.round.coming]); if (here) s.round.stand(piece = here); }
      s.asked.add(piece);
      try { const bytes = await this.host.fetch(piece, s.stop.signal); if (this.both.includes(s)) s.data = { piece, bytes }; }
      catch (e) { s.round.back(piece); throw e; }
      return;
    }
    let piece = s.first && s.spec.pieces.includes(s.first.piece) ? s.first.piece : s.spec.pieces[s.order.next()];
    // A piece you love lies in the round twice: never right after itself.
    if (piece === s.voices.at(-1)?.piece) piece = s.spec.pieces[s.order.next()];
    if (this.host === web && navigator.onLine === false) piece = await this.kept(s.spec.pieces, s.voices.at(-1)?.piece) ?? piece;
    s.asked.add(piece);
    const bytes = await this.host.fetch(piece, s.stop.signal);
    if (this.both.includes(s) && s.spec.pieces.includes(piece)) s.data = { piece, bytes };
  }
  private async decode(s: Playing): Promise<void> {
    const { piece, bytes } = s.data!, buffer = await open(this.host, piece, bytes);
    if (!this.both.includes(s) || !has(s.spec, piece)) return;
    s.ready = { piece, buffer };
    s.data = undefined;
  }

  private sound(s: Playing, v: Voice): void {
    const ctx = this.ctx!, now = ctx.currentTime;
    if (now >= v.out[1]) return;
    if (!s.bus || s.bus.context !== ctx) { s.bus = ctx.createGain(); if (this.blends) this.knobs(s); else s.bus.connect(this.out!); }
    v.gain = ctx.createGain();
    v.gain.gain.value = 0;
    v.cut = ctx.createGain();
    v.gain.connect(v.cut);
    v.cut.connect(s.bus);
    v.src = ctx.createBufferSource();
    v.src.buffer = v.buffer;
    if (v.piece.parts) {
      // The parts keep apart: two channels each, behind the two of a finished recording.
      const split = ctx.createChannelSplitter(PARTS * 2), merge = ctx.createChannelMerger(CHANNELS);
      for (let c = 0; c < PARTS * 2; c++) split.connect(merge, c, 2 + c);
      v.src.connect(split); merge.connect(v.gain); v.lanes = [split, merge];
    } else {
      // One microphone is heard on both sides.
      v.gain.channelCount = 2; v.gain.channelCountMode = 'explicit';
      v.src.connect(v.gain);
    }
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
    const at = Math.max(now, from), curve = new Float32Array(129), plain = up ? v.joined : v.joining;
    for (let i = 0; i < curve.length; i++) {
      const by = (at + (to - at) * i / 128 - from) / (to - from), x = by * Math.PI / 2;
      curve[i] = level * (plain ? up ? by : 1 - by : up ? Math.sin(x) : Math.cos(x));
    }
    param.setValueCurveAtTime(curve, at, to - at);
  }
  private end(v: Voice): void {
    try { v.src?.stop(); } catch { /* it had not started */ }
    v.src?.disconnect();
    v.gain?.disconnect();
    v.cut?.disconnect();
    for (const n of v.lanes ?? []) n.disconnect();
    if (v.src) v.src.buffer = null;
    v.src = v.gain = v.cut = v.lanes = undefined;
  }
  private silence(s: Playing): void {
    for (const v of s.voices) this.end(v);
    s.bus?.disconnect();
    s.side?.tone.disconnect(); s.side?.level.disconnect();
    s.voices = [];
  }

  /** Tell the engine what sounds when, and what fits it. */
  private report(wait = 0): void {
    const s = this.song, now = this.ctx?.currentTime ?? 0;
    this.tell({
      tempo: s?.spec.tempo ?? 0,
      wait: s && !s.voices.length ? now + (wait && s.round ? REAL_PATIENCE : wait) : 0,
      cues: this.both.flatMap(p => { const key = keys[p.spec.key], guest = p === this.guest; return p.voices.map(v => ({ ...(guest && { guest }),
        zero: v.zero, from: v.in[0], to: v.out[1], beat: v.piece.beat ?? null, cuts: v.piece.cuts, ...(v.piece.parts && { real: v.piece.parts.map(Boolean) }), ...(v.piece.track && { whole: true, since: v.since }),
        notes: v.piece.notes.map(list => list.map(n => (key + n) % 12)),
      })); }),
    });
  }

  private buffers(): Set<AudioBuffer> {
    const all = [...this.both, ...this.leaving.map(l => l.song)];
    return new Set(all.flatMap(s => s ? [...s.voices.map(v => v.buffer), ...(s.ready ? [s.ready.buffer] : [])] : []));
  }
  /** For the lead's checks: what plays, where in the file, and how much decoded sound is held. */
  get status() {
    const v = this.song?.voices.filter(a => (this.ctx?.currentTime ?? 0) >= a.in[0]).pop(), held = [...this.buffers()];
    return {
      song: this.id, bed: !!this.song, piece: v?.piece.file, second: v && this.ctx ? this.ctx.currentTime - v.zero : 0,
      next: this.song?.voices[1]?.piece.file, decoded: held.length,
      beside: this.guest?.id, lean: this.lean, clash: this.clash,
      megabytes: held.reduce((sum, b) => sum + b.length * b.numberOfChannels * 4, 0) / 1e6,
    };
  }
}
