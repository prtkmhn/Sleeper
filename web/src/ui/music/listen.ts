// Hearing one recording, or one animal alone, while the song of the app waits in silence. Two pages use it: ui/music/MusicPage.tsx and the ride's All music.
import { loadBank } from '../../audio/bank';
import { player } from '../../audio/player';
import { bedId, feedbackJson, type Feedback } from '../../core/auditions';
import { stageFor } from '../../core/stage';
import type { SampleBank } from '../../dsp/sampler';
import { SOLO_SECONDS, songs, type Item, type Song } from './pieces';
import { wav } from './solo';

const RATE = 24000;
let bank: Promise<SampleBank> | undefined;
/** The app's own instruments; without them the engine plays its built-in ones. */
const samples = () => bank ??= (async () => {
  const all: SampleBank = {};
  try { await loadBank(part => Object.assign(all, part)); } catch { bank = undefined; }
  return all;
})();

async function render({ song, solo }: Item): Promise<string> {
  const instruments = await samples();
  const worker = new Worker(new URL('./solo-worker.ts', import.meta.url), { type: 'module' });
  try {
    return URL.createObjectURL(new Blob([await new Promise<ArrayBuffer>((done, fail) => {
      worker.onmessage = e => done(e.data);
      worker.onerror = fail;
      worker.postMessage({ song, ...solo, seconds: SOLO_SECONDS, rate: RATE, bank: instruments });
    })], { type: 'audio/wav' }));
  } finally { worker.terminate(); }
}

export type Status = 'loading' | 'playing' | 'paused' | 'error';

/** One <audio> element plays everything, so only one piece is ever open and seeking is instant. */
export class Listen {
  readonly audio = new Audio();
  item?: Item;
  status: Status = 'paused';
  private queue: Item[] = [];
  private made?: string;
  private turn = 0;
  /** Silence is playing while an animal is being made. */
  private waiting = false;
  constructor(private changed: () => void) {
    this.audio.onended = () => { if (!this.waiting && !this.step(1)) this.say('paused'); };
    this.audio.onpause = () => { if (this.status === 'playing' && !this.audio.ended) this.say('paused'); };
    this.audio.onplaying = () => { if (!this.waiting) this.say('playing'); };
    this.audio.onerror = () => { if (this.item && !this.waiting) this.say('error'); };
  }
  private say(status: Status) {
    this.status = status;
    // The song of the app is silent while a piece plays, and comes back after it.
    player.duck(status === 'playing' || status === 'loading');
    this.changed();
  }
  play(item: Item, queue: Item[]) { this.queue = queue; void this.open(item); }
  private async open(item: Item) {
    const turn = ++this.turn, { audio } = this;
    this.item = item;
    this.waiting = !!item.solo;
    this.say('loading');
    this.forget();
    if (item.solo) {
      // A phone lets sound start only inside the tap: hold the element open with silence while the animal is made.
      this.made = URL.createObjectURL(new Blob([wav(new Float32Array(RATE), new Float32Array(RATE), RATE)], { type: 'audio/wav' }));
      audio.src = this.made;
      void audio.play().catch(() => {});
      let url: string;
      try { url = await render(item); } catch { if (turn === this.turn) { this.waiting = false; audio.pause(); this.say('error'); } return; }
      if (turn !== this.turn) { URL.revokeObjectURL(url); return; }
      this.forget();
      this.waiting = false;
      audio.src = this.made = url;
    } else audio.src = item.url!;
    audio.play().catch((e: Error) => { if (turn === this.turn && e.name !== 'AbortError') this.say('error'); });
  }
  private forget() { if (this.made) URL.revokeObjectURL(this.made); this.made = undefined; }
  toggle() {
    if (!this.item) return;
    if (this.status === 'playing') this.audio.pause();
    else if (this.status === 'loading') this.stop();
    else if (this.status === 'error' || !this.audio.src) void this.open(this.item);
    else void this.audio.play().catch(() => this.say('error'));
  }
  /** Quiet now; a piece still being made is dropped. */
  stop() {
    this.turn++;
    const dropped = this.waiting;
    this.waiting = false;
    this.audio.pause();
    if (dropped) this.audio.removeAttribute('src');
    if (this.item) this.say('paused');
  }
  step(by: number): boolean {
    const next = this.queue[this.queue.findIndex(i => i.id === this.item?.id) + by];
    if (next) void this.open(next);
    return !!next;
  }
  seek(s: number) { if (!this.waiting && this.audio.duration) this.audio.currentTime = Math.max(0, Math.min(this.audio.duration - .05, s)); }
  close() { this.stop(); this.item = undefined; this.audio.removeAttribute('src'); this.audio.load(); this.forget(); }
}

/** Your votes as a file. */
export function saveVotes(votes: Feedback, every: Item[]): void {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([feedbackJson(votes, every.map(i => ({ id: i.id, title: i.title, source: i.by, category: stageFor(i.song)!.name })))], { type: 'application/json' }));
  link.download = 'lull-music-votes.json';
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}

type Beds = Parameters<typeof songs>[0];
/** How a recording goes, as so many small heights: where more notes sound it is fuller. */
export const shapeOf = (notes: number[][] = [], n = 14): number[] => {
  const all = Array.from({ length: n }, (_, i) => { const part = notes.slice(Math.floor(i * notes.length / n), Math.max(1, Math.ceil((i + 1) * notes.length / n))); return part.reduce((s, x) => s + x.length, 0) / (part.length || 1); });
  const low = Math.min(...all), high = Math.max(...all);
  return all.map(v => high > low ? .25 + .75 * (v - low) / (high - low) : .6);
};
export interface Catalogue { songs: Song[]; /** By the id of the recording. */ shapes: Map<string, number[]> }
const known = new Map<readonly string[] | undefined, Promise<Catalogue>>();
/** Every recording there is, of the sixteen songs or of `ids`. Read once; asked again after it failed. */
export function catalogue(ids?: readonly string[]): Promise<Catalogue> {
  let all = known.get(ids);
  if (!all) known.set(ids, all = fetch(import.meta.env.BASE_URL + 'beds/beds.json').then(r => r.json()).then((beds: Beds): Catalogue => ({
    songs: songs(beds, ids),
    shapes: new Map(Object.values(beds.songs).flatMap(s => s.pieces.map(p => [bedId(p.file), shapeOf((p as { notes?: number[][] }).notes)] as const))),
  })).catch(e => { known.delete(ids); throw e; }));
  return all;
}
