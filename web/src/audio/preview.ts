import type { Track } from '../core/auditions';
import type { SampleBank } from '../dsp/sampler';
import { loadBank } from './bank';
import { player } from './player';

const RATE = 24000;

// Browser decoders can't abort mid-clip. Serialize only that step across taps and sheet visits.
let decoding = Promise.resolve();
function decode(ctx: AudioContext, data: ArrayBuffer, signal: AbortSignal) {
  const next = decoding.then(() => {
    signal.throwIfAborted();
    return ctx.decodeAudioData(data);
  });
  decoding = next.then(() => {}, () => {});
  return next;
}

async function samples(): Promise<SampleBank> {
  const bank: SampleBank = {};
  try {
    await loadBank(new OfflineAudioContext(1, 1, RATE), part => Object.assign(bank, part));
  } catch { /* The engine has the same synth fallback as the live player. */ }
  return bank;
}

async function render(ctx: AudioContext, id: string, bank: SampleBank, signal: AbortSignal) {
  signal.throwIfAborted();
  const worker = new Worker(new URL('./preview-worker.ts', import.meta.url), { type: 'module' });
  try {
    const [left, right] = await new Promise<Float32Array[]>((resolve, reject) => {
      worker.onmessage = event => resolve(event.data);
      worker.onerror = reject;
      signal.addEventListener('abort', () => reject(signal.reason), { once: true });
      worker.postMessage({ id, bank, rate: RATE });
    });
    const audio = ctx.createBuffer(2, left.length, RATE);
    audio.getChannelData(0).set(left);
    audio.getChannelData(1).set(right);
    return audio;
  } finally { worker.terminate(); }
}

export type Status = 'loading' | 'playing' | 'paused' | 'error';

/** One excerpt at a time. Only the chosen public clip or engine render is decoded.
 * Private recordings can be hours long, so they stream from a local object URL. */
export class Preview {
  private bank?: Promise<SampleBank>;
  private buffer?: AudioBuffer;
  private pending?: AbortController;
  private voice?: AudioBufferSourceNode;
  private media?: MediaElementAudioSourceNode;
  private gain?: GainNode;
  private offset = 0;
  private start = 0;
  track?: Track;
  status: Status = 'paused';

  constructor(private notify: (status: Status, track: Track) => void) {}

  get duration() { return this.buffer?.duration || this.media?.mediaElement.duration || 0; }
  get time() {
    if (this.media) return this.media.mediaElement.currentTime;
    return this.voice ? Math.min(this.duration, this.offset + this.voice.context.currentTime - this.start) : this.offset;
  }

  private update(status: Status) {
    const wasPlaying = this.status === 'playing';
    this.status = status;
    if (wasPlaying !== (status === 'playing')) player.duck(!wasPlaying);
    if (this.track) this.notify(status, this.track);
  }

  async toggle(track: Track, volume: number) {
    if (this.track === track && (this.status === 'playing' || this.status === 'loading')) return this.pause();
    if (this.track !== track || this.status === 'error') this.clear();
    this.track = track;
    const request = this.pending = new AbortController();
    const { signal } = request;
    this.update('loading');
    try {
      const { ctx, ready } = player.previewOutput();
      if (!ctx) { await ready; throw new Error('Missing audio output'); }
      if (track.file) {
        // On phones play() must run in the tap, before awaiting the context.
        if (!this.media) {
          this.gain = ctx.createGain();
          this.gain.gain.value = 0;
          this.gain.connect(ctx.destination);
          const audio = new Audio();
          this.media = ctx.createMediaElementSource(audio);
          this.media.connect(this.gain);
          audio.src = URL.createObjectURL(track.file);
          audio.onended = () => this.ended();
          audio.onerror = () => this.fail();
          audio.onpause = () => { if (this.status === 'playing' && audio.paused && !audio.ended) this.pause(); };
        }
        await Promise.all([ready, this.media.mediaElement.play()]);
        if (signal.aborted) return;
        this.gain!.gain.setTargetAtTime(volume * .35, ctx.currentTime, .04);
      } else {
        await ready;
        if (signal.aborted) return;
        if (!this.buffer) {
          let buffer: AudioBuffer;
          if (track.engine) {
            buffer = await render(ctx, track.engine, await (this.bank ??= samples()), signal);
          } else {
            const res = await fetch(track.url!, { signal });
            if (!res.ok) throw new Error('Preview unavailable');
            buffer = await decode(ctx, await res.arrayBuffer(), signal);
          }
          if (signal.aborted) return;
          this.buffer = buffer;
        }
        if (ctx.state !== 'running') await ctx.resume();
        if (signal.aborted) return;
        this.playFrom(ctx, volume);
      }
      this.update('playing');
    } catch { if (!signal.aborted) this.fail(); }
  }

  private playFrom(ctx: BaseAudioContext, volume: number) {
    const voice = this.voice = ctx.createBufferSource(), output = this.gain = ctx.createGain();
    const gain = output.gain;
    voice.buffer = this.buffer!;
    voice.connect(output);
    output.connect(ctx.destination);
    voice.onended = () => {
      voice.disconnect();
      output.disconnect();
      if (this.voice !== voice) return;
      this.voice = this.gain = undefined;
      this.ended();
    };
    this.start = ctx.currentTime;
    gain.setValueAtTime(0, this.start);
    gain.linearRampToValueAtTime(volume, this.start + .08);
    gain.setTargetAtTime(0, this.start + Math.max(.08, this.duration - this.offset - .25), .045);
    voice.start(this.start, this.offset);
  }

  private stopVoice() {
    const voice = this.voice;
    if (!voice) return;
    const now = voice.context.currentTime, gain = this.gain!.gain;
    const current = gain.value;
    gain.cancelScheduledValues(now);
    gain.setValueAtTime(current, now);
    gain.linearRampToValueAtTime(0, now + .04);
    voice.stop(now + .045);
    this.voice = this.gain = undefined;
  }

  seek(seconds: number, volume: number) {
    this.offset = Math.max(0, Math.min(this.duration - .01, seconds));
    if (this.media) this.media.mediaElement.currentTime = this.offset;
    if (this.voice) {
      const ctx = this.voice.context;
      this.stopVoice();
      this.playFrom(ctx, volume);
    }
  }

  pause() {
    this.pending?.abort();
    this.offset = this.time;
    this.stopVoice();
    if (this.media) {
      this.media.mediaElement.pause();
      this.gain!.gain.cancelScheduledValues(0);
      this.gain!.gain.value = 0;
    }
    this.update('paused');
  }

  private ended() {
    this.pause();
    this.seek(0, 0);
  }

  private fail() {
    this.pause();
    this.update('error');
  }

  clear() {
    this.track = undefined;
    this.pause();
    if (this.media) {
      const audio = this.media.mediaElement;
      audio.onended = audio.onpause = audio.onerror = null;
      URL.revokeObjectURL(audio.src);
      audio.removeAttribute('src');
      audio.load();
      this.media.disconnect();
    }
    this.gain?.disconnect();
    this.gain = this.media = this.buffer = undefined;
    this.offset = 0;
  }
}
