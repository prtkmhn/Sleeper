// Listens to the room beside the music, on the audio thread. What leaves here is two numbers for every twentieth of a second, never sound.
import { Bands } from './snore';

declare const sampleRate: number;
declare function registerProcessor(name: string, ctor: unknown): void;
declare class AudioWorkletProcessor { readonly port: MessagePort }

registerProcessor('lull-ear', class extends AudioWorkletProcessor {
  private bands = new Bands(sampleRate, (low, high) => this.port.postMessage([low, high]));
  process(inputs: Float32Array[][]): boolean { const sound = inputs[0]?.[0]; if (sound) this.bands.push(sound); return true; }
});
