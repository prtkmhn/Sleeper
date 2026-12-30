// AudioWorklet processor: runs LullEngine on the audio thread.
import { LullEngine } from '../dsp/engine';
import { applyMessage, type FromEngine, type ToEngine } from './messages';

declare const sampleRate: number;
declare const currentTime: number;
declare function registerProcessor(name: string, ctor: unknown): void;
declare class AudioWorkletProcessor {
  readonly port: MessagePort;
}

class LullProcessor extends AudioWorkletProcessor {
  private engine: LullEngine;
  private sinceTelemetry = 0;

  constructor(options?: { processorOptions?: { seed?: number } }) {
    super();
    this.engine = new LullEngine(sampleRate, options?.processorOptions?.seed || ((Math.random() * 1e9) >>> 0));
    this.port.onmessage = (ev: MessageEvent<ToEngine>) => applyMessage(this.engine, ev.data);
  }

  process(inputs: Float32Array[][], outputs: Float32Array[][]): boolean {
    const out = outputs[0];
    const L = out[0];
    const R = out[1] ?? out[0];
    // The recorded music of the song, when one plays (audio/beds.ts).
    const [bedL, bedR, ...parts] = inputs[0] ?? [];
    this.engine.bed.time = currentTime;
    this.engine.process(L, R, L.length, bedL, bedR, parts.length === 8 ? parts : undefined);
    this.sinceTelemetry += L.length;
    if (this.sinceTelemetry >= sampleRate / 30) {
      this.sinceTelemetry = 0;
      const msg: FromEngine = { type: 'telemetry', t: { ...this.engine.telemetry, hits: [...this.engine.telemetry.hits] }, silent: this.engine.isSilent };
      this.port.postMessage(msg);
    }
    return true;
  }
}

registerProcessor('lull-processor', LullProcessor);
