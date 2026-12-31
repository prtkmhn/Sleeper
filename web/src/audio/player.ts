// Main-thread player: owns the AudioContext and talks to the engine.
import { LullEngine, type EngineTelemetry } from '../dsp/engine';
import type { LayerTrims, ModeSpec, NoiseColor, SoundParams } from '../core/types';
import { applyMessage, type FromEngine, type ToEngine } from './messages';
import workletUrl from './lull-worklet.ts?worker&url';
import { loadBank } from './bank';
import { Fields } from './fields';
import { Beds } from './beds';
import { CHANNELS } from './weave';
import type { OceanParams } from '../dsp/ocean';
import type { WorldMusic } from '../dsp/composer';
import type { FriendVoice } from '../dsp/friends';

type Listener = (t: EngineTelemetry, silent: boolean) => void;

type OutputContext = AudioContext & { setSinkId?: (id: string) => Promise<void>; sinkId?: string };
interface AudioSessionLike { type: string }
/** iOS Safari 17+: this is music. It plays with the ring switch off too. Said before a context exists, or that one may stay mute. */
function claimMusic(): void {
  const { audioSession } = navigator as Navigator & { audioSession?: AudioSessionLike };
  if (audioSession) try { audioSession.type = 'playback'; } catch { /* ignore */ }
}
/** An iPhone or iPad. A context made before the first touch, or one that was interrupted, may stay silent there while it says it runs. */
const onApple = () => /iP(hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

export class LullPlayer {
  /** The listener's own seed for the engine; set before the first start. */
  seed = 0;
  private ctx?: AudioContext;
  private main?: GainNode;
  /** The music steps back here for the voice, which goes past it (voice/speaker.ts). */
  private back?: GainNode;
  private speech?: GainNode;
  private water?: BiquadFilterNode;
  private air = 1;

  /** A broad shelf with unity gain in air. Opening it can never lift
   * the high end above the original recording or interrupt a fade. */
  surface(air: number) {
    if (air === this.air || (air > 0 && air < 1 && Math.abs(air - this.air) < .005)) return;
    this.air = Math.max(0, Math.min(1, air));
    if (this.water && this.ctx) this.water.gain.setTargetAtTime(2.8*(this.air-1), this.ctx.currentTime, .082);
  }

  private previewing = false;
  private primed = false;
  private warm?: { ctx: AudioContext; installed: Promise<boolean> };
  /** Prepare the module on a suspended context. No graph or audio session
   * is connected until start() resumes inside the listener's gesture. */
  primeOcean() {
    if (this.primed) return;
    this.primed = true;
    void this.beds.load();
    if (this.ctx || typeof window.AudioContext !== 'function' || typeof AudioWorkletNode === 'undefined') return;
    // There only the engine's code comes early. The context itself is made inside the touch.
    if (onApple()) { void fetch(workletUrl).catch(() => {}); return; }
    try {
      const ctx = new AudioContext({ latencyHint: 'interactive' });
      // Autoplay policies usually leave it suspended already. In installed
      // apps which start running, put the output to sleep straight away.
      void ctx.suspend().catch(() => {});
      if (!ctx.audioWorklet) { void ctx.close().catch(() => {}); return; }
      const installed = ctx.audioWorklet.addModule(workletUrl).then(() => true, () => false);
      this.warm = { ctx, installed };
    } catch { /* Older browsers can create the context only at a gesture. */ }
  }

  /** Keep the engine, timer fades and selected output intact while a preview plays. */
  previewOutput() {
    const ready = this.start();
    return { ctx: this.ctx, ready };
  }

  duck(active: boolean): void {
    this.previewing = active;
    if (!this.main || !this.ctx) return;
    this.speech?.gain.setTargetAtTime(active ? 0 : 1, this.ctx.currentTime, active ? .025 : .12);
    this.main.gain.setTargetAtTime(active ? 0 : 1, this.ctx.currentTime, active ? .025 : .12);
  }
  /** Where a voice can sound beside the music, and how it asks the music to step back. None before the music runs. */
  voiceRoom(): import('../voice/speaker').Room | null {
    const { ctx, back, speech } = this; if (!ctx || !back || !speech || !this.node || ctx.state === 'closed') return null;
    return { ctx, out: speech, yield: (share, at, over) => { if (at <= ctx.currentTime) back.gain.cancelScheduledValues(ctx.currentTime); back.gain.setTargetAtTime(share, Math.max(at, ctx.currentTime), over); } };
  }
  /** The volume as it is now, with the fade of the timer in it. */
  loudness = .8;
  /** The iPhone shell implements vibrate with its soft impact generator.
   * On Safari a low, filtered breath of noise bypasses the music fade. */
  tickChoice(): void {
    if (navigator.vibrate?.(6)) return;
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const sample = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * .045), ctx.sampleRate);
    const data = sample.getChannelData(0);
    let low = 0;
    for (let i = 0; i < data.length; i++) {
      low += (Math.random() * 2 - 1 - low) * (1450 / ctx.sampleRate);
      data[i] = low * .07 * Math.sin(Math.PI * i / data.length) ** 2;
    }
    const source = ctx.createBufferSource();
    source.buffer = sample; source.connect(ctx.destination);
    source.onended = () => source.disconnect();
    source.start();
  }
  private node?: AudioWorkletNode | ScriptProcessorNode;
  private fallback?: LullEngine;
  private listeners = new Set<Listener>();
  private starting?: Promise<void>;
  telemetry: EngineTelemetry = { level: 0, breath: 0, chord: 0, notes: 0, beats: 0, wave: 0, key: 0, echoes: 0, echoAt: 0, hits: [0, 0, 0, 0, 0] };
  usingWorklet = false;
  /** Number of recorded instruments loaded so far (the engine uses synth voices for the rest). */
  instrumentsLoaded = 0;
  private bankListeners = new Set<(n: number) => void>();
  /** Recorded music, for the songs that have it. */
  readonly beds = new Beds((plan) => this.send({ type: 'bed', plan }));

  /** How the listener has set another song than the one that plays, for the way between two places (state/session.ts). */
  mixOf?: (id: string) => { mix: import('../core/mix').SongMix; trims: LayerTrims };
  /** Another whole song has begun, and which ones you never want to hear again (state/session.ts). */
  onTrack?: (track: string | null) => void;
  refused?: (track: string) => boolean;
  constructor() { this.beds.onTrack = (t) => this.onTrack?.(t); this.beds.refused = (t) => !!this.refused?.(t); this.beds.onLean = (id, share) => this.send({ type: 'beside', id, share, ...(id && this.mixOf?.(id)) }); }
  /** The one ocean: songs blend as you cross from place to place. Off, they change over as in the Sea and on the ride. */
  setBlend(on: boolean): void { this.lastBlend = on; this.beds.blend(on); this.send({ type: 'bends', on }); }
  private lastBlend = false;
  /** So much of what you hear here belongs to the song of the place beside. */
  near(id: string, share: number): void { this.beds.near(id, share); }

  private lastFrame = 0;
  private forceFallback = false;
  private failed = false;
  private configuredMode?: string;

  get modeId(): string | undefined { return this.configuredMode; }

  /** Called synchronously by Play, including retries after OS interruptions. */
  start(): Promise<void> {
    if (this.starting) {
      if (this.ctx?.state === 'suspended') void this.ctx.resume().catch(() => {});
      return this.starting;
    }
    if (this.ctx && (this.ctx.state === 'closed' || this.stalled)) this.dispose();
    if (this.ctx?.state === 'running' && this.node) return Promise.resolve();
    this.failed = false;
    this.lastFrame = this.quietSince = performance.now();
    let timer = 0;
    const within = (ready: Promise<void>, ms: number) => Promise.race([ready, new Promise<never>((_, reject) => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => reject(new Error('Audio did not start')), ms);
    })]).then(() => {
      if (this.ctx?.state !== 'running' || !this.node || this.failed) throw new Error('Audio unavailable');
    });
    // One that sleeps wakes in a moment. If it does not, it never will: make another.
    this.starting = (this.ctx ? within(this.ctx.resume(), 1500).catch(() => { this.dispose(); return within(this.init(), 6000); }) : within(this.init(), 6000)).catch((error) => {
      this.dispose();
      throw error;
    }).finally(() => {
      window.clearTimeout(timer);
      this.starting = undefined;
    });
    return this.starting;
  }

  private dispose(): void {
    this.beds.detach();
    this.node?.disconnect();
    this.main?.disconnect();
    this.back?.disconnect(); this.speech?.disconnect(); this.back = this.speech = undefined;
    this.water?.disconnect();
    this.water = undefined;
    this.main = undefined;
    this.previewing = false;
    if (this.ctx && this.ctx.state !== 'closed') void this.ctx.close().catch(() => {});
    this.node = this.ctx = this.fallback = undefined;
    this.configuredMode = undefined;
    this.instrumentsLoaded = 0;
    this.usingWorklet = false;
    this.telemetry.level = 0;
    this.telemetry.joining = undefined;
  }

  get stalled(): boolean {
    return this.failed || (!!this.node && this.state === 'running' && performance.now() - this.lastFrame > 4000);
  }

  /** Music should sound and does not: a call, another app or the phone itself took the sound away. */
  get lost(): boolean {
    return this.wanted && !this.starting && !!this.ctx && (this.ctx.state !== 'running' || this.stalled);
  }

  get output(): string { return (this.ctx as OutputContext | undefined)?.sinkId || ''; }
  get canRoute(): boolean { return !!(this.ctx as OutputContext | undefined)?.setSinkId; }
  async route(id: string): Promise<void> {
    const ctx = this.ctx as OutputContext | undefined;
    if (!ctx?.setSinkId) throw new Error('Use system sound settings');
    await ctx.setSinkId(id);
  }

  private async init(): Promise<void> {
    claimMusic();
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    // The animals are an instrument. Keep touch latency low while the audio
    // session above still permits music to continue behind a locked screen.
    if (this.primed && !performance.getEntriesByName('ocean-touch').length) performance.mark('ocean-touch');
    const warm = this.warm;
    this.warm = undefined;
    const ctx = warm && warm.ctx.state !== 'closed' ? warm.ctx : new Ctx({ latencyHint: 'interactive' });
    this.ctx = ctx;
    const main = this.main = ctx.createGain(), back = this.back = ctx.createGain();
    main.connect(back);
    (this.speech = ctx.createGain()).connect(ctx.destination);
    if (ctx.createBiquadFilter) {
      const water = this.water = ctx.createBiquadFilter();
      water.type = 'highshelf';
      water.frequency.value = 2300;
      water.gain.value = 2.8*(this.air-1);
      back.connect(water);
      water.connect(ctx.destination);
    } else back.connect(ctx.destination);
    // Start resuming inside the gesture, before any await.
    const resumed = ctx.resume();
    // A call or an alarm stops the sound on a phone. Once it lets go, the music comes back by itself.
    ctx.addEventListener('statechange', () => { if (ctx === this.ctx) this.carryOn(); });
    // Observe rejection even while the worklet module is in flight.
    void resumed.catch(() => {});
    void this.beds.load();
    try {
      if (this.forceFallback || !ctx.audioWorklet) throw new Error('no worklet');
      if (!warm || warm.ctx !== ctx || !(await warm.installed)) await ctx.audioWorklet.addModule(workletUrl);
      if (ctx !== this.ctx) return;
      const node = new AudioWorkletNode(ctx, 'lull-processor', { numberOfInputs: 1, channelCount: CHANNELS, channelCountMode: 'explicit', channelInterpretation: 'discrete', outputChannelCount: [2], processorOptions: { seed: this.seed } });
      node.port.onmessage = (ev: MessageEvent<FromEngine>) => { if (this.ctx === ctx) this.emit(ev.data.t, ev.data.silent); };
      node.onprocessorerror = () => {
        if (this.ctx === ctx) { this.failed = true; this.forceFallback = true; }
      };
      node.connect(main);
      this.node = node;
      this.usingWorklet = true;
    } catch {
      if (ctx !== this.ctx) return;
      // Fallback for old browsers: run the engine on the main thread.
      const engine = new LullEngine(ctx.sampleRate, this.seed || ((Math.random() * 1e9) >>> 0));
      const sp = ctx.createScriptProcessor(2048, CHANNELS, 2);
      sp.channelInterpretation = 'discrete';
      let frames = 0;
      sp.onaudioprocess = (ev) => {
        if (this.ctx !== ctx) return;
        const L = ev.outputBuffer.getChannelData(0);
        const R = ev.outputBuffer.getChannelData(1);
        engine.bed.time = ctx.currentTime;
        engine.process(L, R, L.length, ev.inputBuffer.getChannelData(0), ev.inputBuffer.getChannelData(1), Array.from({ length: CHANNELS - 2 }, (_, c) => ev.inputBuffer.getChannelData(c + 2)));
        frames += L.length;
        if (frames > ctx.sampleRate / 30) { frames = 0; this.emit({ ...engine.telemetry, hits: [...engine.telemetry.hits] }, engine.isSilent); }
      };
      sp.connect(main);
      this.node = sp;
      this.fallback = engine;
    }
    await resumed;
    if (ctx !== this.ctx) return;
    this.beds.attach(ctx, this.node);
    this.fields.fresh();
    if (this.lastOcean) this.setOcean(this.lastOcean);
    if (this.lastWorld) this.send({ type: 'world', world: this.lastWorld });
    this.send({ type: 'texture', t: this.lastTexture });
    this.send({ type: 'ambience', a: this.lastAmbience });
    this.setTide(this.lastTide);
    if (this.lastCarry) this.setCarry(true);
    if (this.lastBlend) this.send({ type: 'bends', on: true });
    for (const [slot, { voice, pan, level }] of this.friends) this.conduct({ kind: 'friend', slot, voice, pan, level });
    loadBank((bank, buffers) => {
      if (ctx !== this.ctx) return;
      if (this.fallback) applyMessage(this.fallback, { type: 'bank', bank });
      else if (this.node instanceof AudioWorkletNode) this.node.port.postMessage({ type: 'bank', bank } satisfies ToEngine, buffers);
      this.instrumentsLoaded++;
      for (const l of this.bankListeners) l(this.instrumentsLoaded);
    }).catch(() => {
      // Offline with nothing cached: the synth voices carry the music.
    });
  }

  onInstruments(l: (n: number) => void): () => void {
    this.bankListeners.add(l);
    return () => this.bankListeners.delete(l);
  }

  private emit(t: EngineTelemetry, silent: boolean): void {
    this.lastFrame = performance.now();
    this.telemetry = t;
    for (const l of this.listeners) l(t, silent);
    if (!silent && t.nature) this.fields.want(t.nature);
    if (silent && !this.wanted) this.beds.hold();
    else this.beds.tick();
    // Paused and silent for a while: let the sound hardware sleep and save the battery. Play wakes it.
    if (!silent || this.wanted || this.onWatch || this.previewing) this.quietSince = this.lastFrame;
    else if (this.lastFrame - this.quietSince > 20000 && this.ctx?.state === 'running') void this.ctx.suspend().catch(() => {});
  }
  private quietSince = 0;
  /** Real recordings for the sounds of nature that are heard. */
  private readonly fields = new Fields((name, sound) => {
    const m = { type: 'field', name, sound } satisfies ToEngine;
    if (sound && this.node instanceof AudioWorkletNode) this.node.port.postMessage(m, [sound.left.buffer, sound.right.buffer]); else this.send(m);
  });
  /** A wake-up alarm is set, so the page has to stay ready to sound. */
  onWatch = false;

  onTelemetry(l: Listener): () => void {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  }

  private send(m: ToEngine): void {
    if (this.fallback) applyMessage(this.fallback, m);
    else if (this.node && 'port' in this.node) this.node.port.postMessage(m);
  }

  setMode(mode: ModeSpec, params: SoundParams): void {
    if (!this.ready) return;
    this.send({ type: 'mode', mode, params });
    this.configuredMode = mode.id;
    // The Journey is told which recordings to use as it goes (setBed).
    if (mode.id !== 'journey') this.beds.choose(mode.id);
    this.steps(params);
  }
  /** One whole song has ended and the next goes on by itself: nothing starts anew. */
  goesOn(id: string): void { this.configuredMode = id; this.beds.rename(id); }
  /** The recordings of another song under this one. */
  setBed(id: string): void { if (this.ready) this.beds.choose(id); }
  setParams(params: SoundParams): void { this.send({ type: 'params', params }); this.steps(params); }
  /** Move is the only song that walks with you. */
  private steps(params: SoundParams): void { if (params.leading === 'steps' && this.configuredMode === 'move') this.beds.step(); }
  setTrims(trims: LayerTrims, mix?: import('../core/mix').SongMix): void { this.send({ type: 'trims', trims, mix }); }
  setParts(parts: import('../core/voices').Parts): void { this.send({ type: 'parts', parts }); }
  setLives(lives: import('../core/voices').Lives): void { this.send({ type: 'lives', lives }); }
  setVolume(volume: number): void { this.loudness = volume; this.send({ type: 'volume', volume }); }
  setNoiseColor(color: NoiseColor): void { this.send({ type: 'noise', color }); }
  private hushed: { level: number; color: NoiseColor } = { level: 0, color: 'pink' };
  private cover = 0;
  setHush(level: number, color: NoiseColor): void { this.hushed = { level, color }; this.sendHush(); }
  /** Soft noise over snoring (night/snore.ts), on top of what you set yourself and without changing it: 0 none, 1 all of it. */
  setCover(k: number): void { if (k !== this.cover) { this.cover = k; this.sendHush(); } }
  private sendHush(): void {
    const { level, color } = this.hushed, k = this.cover;
    this.send({ type: 'hush', level: level + (Math.max(.5, Math.min(1, level + .15)) - level) * k, color: k && !level ? 'brown' : color });
  }
  /** How far the head is turned, in radians (night/head.ts). */
  setTurn(angle: number): void { this.send({ type: 'turn', angle }); }
  // On cold launch, shader compilation can outlast the entire solo. Open
  // the audio context in the gesture but hold its first downbeat for the reef.
  private waitingForWater = 0;
  private pendingPlay = false;
  prepareWater(): void {
    window.clearTimeout(this.waitingForWater);
    this.waitingForWater = window.setTimeout(() => this.waterReady(), 6000);
  }
  waterReady(): void {
    window.clearTimeout(this.waitingForWater);
    this.waitingForWater = 0;
    if (this.pendingPlay) this.play();
  }
  private wanted = false;
  carryOn(): void {
    if (this.wanted && this.ctx && this.ctx.state !== 'running' && this.ctx.state !== 'closed') void this.ctx.resume().catch(() => {});
  }
  play(): void {
    this.wanted = true;
    this.pendingPlay = !!this.waitingForWater;
    if (this.pendingPlay) return;
    this.beds.play();
    this.send({ type: 'play' });
  }
  pause(): void { this.wanted = this.pendingPlay = false; this.send({ type: 'pause' }); }
  chime(): void { this.send({ type: 'chime' }); }
  private lastOcean?: OceanParams;
  setOcean(ocean: OceanParams): void { this.lastOcean = ocean; this.send({ type: 'ocean', ocean }); }
  phrase(part: import('../core/types').Part, tap = true): void { this.send({ type: 'phrase', part, tap }); }
  pluck(x: number, y: number): void { this.send({ type: 'pluck', x, y }); }
  /** The world of the sea gives the music its own voice. */
  setWorld(world: WorldMusic | null): void { this.lastWorld = world; this.send({ type: 'world', world }); }
  setTexture(t: number): void { this.lastTexture = t; this.send({ type: 'texture', t }); }
  private lastTexture = 0.5;
  /** Background level 0..1; 0.5 plays the layers as composed. */
  setAmbience(a: number): void { this.lastAmbience = a * 2; this.send({ type: 'ambience', a: a * 2 }); }
  private lastAmbience = 1;
  callAnimal(): void { this.send({ type: 'call' }); }
  /** How full the song may grow, 0 calm .. 1 everyone. */
  setTide(amount: number): void { this.lastTide = amount; this.conduct({ kind: 'tide', amount }); }
  private lastTide = 0.5;
  /** One animal carries the whole song: only the recording plays, and a touch lifts a part of it. */
  setCarry(on: boolean): void { this.lastCarry = on; this.conduct({ kind: 'carry', on }); }
  private lastCarry = false;
  /** An animal comes along on the ride and plays one note of the chord, or swims off (null). Slot 0 deep .. 4 high, pan -1..1. */
  friend(slot: number, voice: FriendVoice | null, pan = 0, level = 1, now = false): void {
    if (voice) this.friends.set(slot, { voice, pan, level }); else this.friends.delete(slot);
    this.conduct({ kind: 'friend', slot, voice, pan, level, ...(now && { now }) });
  }
  /** What an animal beside you plays because you asked it: a rhythm it learned, turns with another one, or up and down after your finger. */
  figure(f: import('../dsp/friends').Figure): void { this.conduct({ kind: 'figure', ...f }); }
  private friends = new Map<number, { voice: FriendVoice; pan: number; level: number }>();

  /** Round 5: a conductor's gesture to the band (core/stage.ts ConductCmd). */
  conduct(cmd: import('../core/stage').ConductCmd): void { this.send({ type: 'conduct', cmd }); }
  private lastWorld: WorldMusic | null = null;

  get ready(): boolean { return !!this.node; }
  get state(): AudioContextState | 'idle' { return this.ctx?.state ?? 'idle'; }
}

export const player = new LullPlayer();
