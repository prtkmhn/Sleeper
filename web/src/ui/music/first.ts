// Listen first: while a finger stays on a song that song plays, and your own waits in silence. Let go and yours is back.
// Stay until the ring is full and the other one is yours. The recording goes through the sound that is already running,
// because a phone gives no new sound to a finger that has not been lifted yet.
import { player } from '../../audio/player';
import { readFeedback } from '../../core/auditions';
import { settings } from '../../state/store';
import { catalogue } from './listen';
import type { Item } from './pieces';

/** Seconds: so long you listen until the song is yours, so long the ring waits for a slow net, so long the recording goes on until the song itself has come in. */
export const FULL = 8, PATIENCE = 2, HAND_OVER = 2.4;
const RATE = 24000;

/** What you hear of a song before you choose it: a recording you love, else the first one you do not hate. */
export async function taste(song: string): Promise<Item | undefined> {
  const { songs } = await catalogue(), votes = readFeedback(), pieces = songs.find(s => s.id === song)?.pieces ?? [];
  return pieces.find(p => votes.get(p.id)?.vote === 'Love') ?? pieces.find(p => votes.get(p.id)?.vote !== 'Pass') ?? pieces[0];
}
/** Only what is needed, at half the rate: a whole recording would fill a phone. */
async function open(ctx: BaseAudioContext, url: string, signal: AbortSignal): Promise<AudioBuffer> {
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error('No recording');
  const all = await new OfflineAudioContext(2, 1, RATE).decodeAudioData(await res.arrayBuffer());
  const some = ctx.createBuffer(all.numberOfChannels, Math.min(all.length, RATE * (FULL + HAND_OVER + 2)), RATE);
  for (let c = 0; c < all.numberOfChannels; c++) some.copyToChannel(all.getChannelData(c).subarray(0, some.length), c);
  return some;
}

export interface FirstHost { /** It is yours now. */ choose(song: string): void; /** How full the ring is, 0..1. */ fill(k: number): void; /** It cannot be heard. */ fail(): void }
export class First {
  private stop_?: AbortController;
  private voice?: { src: AudioBufferSourceNode; gain: GainNode };
  private clock = 0;
  private later = 0;
  /** The ring is full, but this phone wants the finger lifted before it plays anything. */
  private owed = '';
  constructor(private host: FirstHost) {}

  start(song: string): void {
    this.end();
    const stop = this.stop_ = new AbortController(), { signal } = stop, begun = performance.now(), { ctx, ready } = player.previewOutput();
    let from = 0;
    this.clock = window.setInterval(() => {
      const now = performance.now();
      if (!from && now - begun > PATIENCE * 1000) from = now;
      const k = from ? Math.min(1, (now - from) / FULL / 1000) : 0;
      this.host.fill(k);
      if (k < 1) return;
      clearInterval(this.clock);
      if (player.state === 'running') this.take(song); else this.owed = song;
    }, 40);
    ready.then(async () => {
      const url = (await taste(song))?.url;
      if (!ctx || !url) throw new Error('No recording');
      const sound = await open(ctx, url, signal);
      if (signal.aborted) return;
      const src = ctx.createBufferSource(), gain = ctx.createGain(), at = ctx.currentTime;
      src.buffer = sound; src.connect(gain); gain.connect(ctx.destination);
      gain.gain.setValueAtTime(0, at); gain.gain.linearRampToValueAtTime(settings.get().volume, at + .3);
      src.onended = () => gain.disconnect();
      src.start(at);
      this.voice = { src, gain };
      player.duck(true);
      from ||= performance.now();
    }).catch(() => { if (!signal.aborted) { this.end(); this.host.fail(); } });
  }

  /** The finger is up. */
  lift(): void {
    const song = this.owed;
    this.owed = '';
    if (song) return this.take(song);
    if (this.later) return;
    this.end();
    // A first touch may not have been allowed to make a sound. Lifting it is, so the next one will.
    if (player.state !== 'running') void player.previewOutput().ready.catch(() => {});
  }

  private take(song: string): void {
    this.host.choose(song);
    this.later = window.setTimeout(() => this.end(1.2), HAND_OVER * 1000);
  }

  /** Silence here, and your own song again. */
  end(fade = .25): void {
    this.stop_?.abort();
    clearInterval(this.clock); clearTimeout(this.later);
    this.later = 0; this.owed = '';
    this.host.fill(0);
    if (!this.voice) return;
    const { src, gain } = this.voice, now = src.context.currentTime, level = gain.gain.value;
    this.voice = undefined;
    gain.gain.cancelScheduledValues(now); gain.gain.setValueAtTime(level, now); gain.gain.linearRampToValueAtTime(0, now + fade);
    src.stop(now + fade + .05);
    player.duck(false);
  }
}
