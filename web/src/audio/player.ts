// Main-thread player: owns the AudioContext and talks to the engine.
import { LullEngine, type EngineTelemetry } from '../dsp/engine';
import type { LayerTrims, ModeSpec, NoiseColor, SoundParams } from '../core/types';
import { applyMessage, type FromEngine, type ToEngine } from './messages';
import workletUrl from './lull-worklet.ts?worker&url';
import { loadBank } from './bank';
import type { OceanParams } from '../dsp/ocean';
import type { WorldMusic } from '../dsp/composer';

type Listener = (t: EngineTelemetry, silent: boolean) => void;

interface AudioSessionLike { type: string }

export class LullPlayer {
  /** The listener's own seed for the engine; set before the first start. */
  seed = 0;
  private ctx?: AudioContext;
  private node?: AudioWorkletNode | ScriptProcessorNode;
  private fallback?: LullEngine;
  private listeners = new Set<Listener>();
  private starting?: Promise<void>;
  telemetry: EngineTelemetry = { level: 0, breath: 0, chord: 0, notes: 0, beats: 0, wave: 0, key: 0, echoes: 0, echoAt: 0, hits: [0, 0, 0, 0, 0] };
  usingWorklet = false;
  /** Number of recorded instruments loaded so far (the engine uses synth voices for the rest). */
  instrumentsLoaded = 0;
  private bankListeners = new Set<(n: number) => void>();

  /** Must be called from a user gesture the first time (browsers block audio otherwise). */
  async start(): Promise<void> {
    if (this.ctx) {
      if (this.ctx.state !== 'running') await this.ctx.resume();
      return;
    }
    if (this.starting) return this.starting;
    this.starting = this.init();
    return this.starting;
  }

  private async init(): Promise<void> {
    // iOS Safari 17+: play even when the ring/silent switch is on.
    const nav = navigator as Navigator & { audioSession?: AudioSessionLike };
    if (nav.audioSession) {
      try { nav.audioSession.type = 'playback'; } catch { /* ignore */ }
    }
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx({ latencyHint: 'playback' });
    this.ctx = ctx;
    // Start resuming inside the gesture, before any await.
    const resumed = ctx.resume();
    try {
      if (!ctx.audioWorklet) throw new Error('no worklet');
      await ctx.audioWorklet.addModule(workletUrl);
      const node = new AudioWorkletNode(ctx, 'lull-processor', { numberOfInputs: 0, outputChannelCount: [2], processorOptions: { seed: this.seed } });
      node.port.onmessage = (ev: MessageEvent<FromEngine>) => this.emit(ev.data.t, ev.data.silent);
      node.connect(ctx.destination);
      this.node = node;
      this.usingWorklet = true;
    } catch {
      // Fallback for old browsers: run the engine on the main thread.
      const engine = new LullEngine(ctx.sampleRate, this.seed || ((Math.random() * 1e9) >>> 0));
      const sp = ctx.createScriptProcessor(2048, 0, 2);
      let frames = 0;
      sp.onaudioprocess = (ev) => {
        const L = ev.outputBuffer.getChannelData(0);
        const R = ev.outputBuffer.getChannelData(1);
        engine.process(L, R, L.length);
        frames += L.length;
        if (frames > ctx.sampleRate / 30) { frames = 0; this.emit({ ...engine.telemetry, hits: [...engine.telemetry.hits] }, engine.isSilent); }
      };
      sp.connect(ctx.destination);
      this.node = sp;
      this.fallback = engine;
    }
    await resumed;
    if (this.lastWorld) this.send({ type: 'world', world: this.lastWorld });
    this.send({ type: 'texture', t: this.lastTexture });
    this.send({ type: 'ambience', a: this.lastAmbience });
    loadBank(ctx, (bank, buffers) => {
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
    this.telemetry = t;
    for (const l of this.listeners) l(t, silent);
  }

  onTelemetry(l: Listener): () => void {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  }

  private send(m: ToEngine): void {
    if (this.fallback) applyMessage(this.fallback, m);
    else if (this.node instanceof AudioWorkletNode) this.node.port.postMessage(m);
  }

  setMode(mode: ModeSpec, params: SoundParams): void { this.send({ type: 'mode', mode, params }); }
  setParams(params: SoundParams): void { this.send({ type: 'params', params }); }
  setTrims(trims: LayerTrims): void { this.send({ type: 'trims', trims }); }
  setParts(parts: import('../core/voices').Parts): void { this.send({ type: 'parts', parts }); }
  setLives(lives: import('../core/voices').Lives): void { this.send({ type: 'lives', lives }); }
  setVolume(volume: number): void { this.send({ type: 'volume', volume }); }
  setNoiseColor(color: NoiseColor): void { this.send({ type: 'noise', color }); }
  play(): void { this.send({ type: 'play' }); }
  pause(): void { this.send({ type: 'pause' }); }
  chime(): void { this.send({ type: 'chime' }); }
  setOcean(ocean: OceanParams): void { this.send({ type: 'ocean', ocean }); }
  pluck(x: number, y: number): void { this.send({ type: 'pluck', x, y }); }
  /** The world of the sea gives the music its own voice. */
  setWorld(world: WorldMusic | null): void { this.lastWorld = world; this.send({ type: 'world', world }); }
  setTexture(t: number): void { this.lastTexture = t; this.send({ type: 'texture', t }); }
  private lastTexture = 0.5;
  /** Background level 0..1; 0.5 plays the layers as composed. */
  setAmbience(a: number): void { this.lastAmbience = a * 2; this.send({ type: 'ambience', a: a * 2 }); }
  private lastAmbience = 1;
  callAnimal(): void { this.send({ type: 'call' }); }
  private lastWorld: WorldMusic | null = null;

  get ready(): boolean { return !!this.node; }
  get state(): AudioContextState | 'idle' { return this.ctx?.state ?? 'idle'; }
}

export const player = new LullPlayer();
