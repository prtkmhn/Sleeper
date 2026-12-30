// Speaks your own words, off the page's thread. The model lives only as long as this worker: when the words are made, all of its memory is free again.
import init, { Model } from 'phonon-tts/raw';
import { finish, wav } from './level';

export type Ask = { files: { model: ArrayBuffer; tokenizer: ArrayBuffer; config: ArrayBuffer; voice: ArrayBuffer; wasm: ArrayBuffer }; lines: string[] };
export type Told = { ready: true } | { i: number; sound: ArrayBuffer } | { done: true } | { failed: string };
const tell = (m: Told, give: Transferable[] = []) => (self as unknown as Worker).postMessage(m, give);

/** So long a line of so many letters takes, and what is no longer believable. */
export const odd = (seconds: number, text: string): boolean => { const n = text.length / 14 + .3; return seconds < n * .4 || seconds > n * 2.6 + 1; };

async function one(model: Model, voice: number, text: string, seed: number): Promise<Float32Array> {
  const parts: Float32Array[] = []; model.start_generation(voice, text, .3, BigInt(seed));
  while (model.next_chunk() !== undefined) for (;;) { const pcm = await model.generation_step() as Float32Array | undefined; if (!pcm) break; parts.push(pcm); }
  const all = new Float32Array(parts.reduce((a, p) => a + p.length, 0)); let at = 0; for (const p of parts) { all.set(p, at); at += p.length; }
  return all;
}
self.onmessage = async ({ data }: MessageEvent<Ask>) => {
  try {
    const { files, lines } = data, bytes = (b: ArrayBuffer) => new Uint8Array(b);
    await init({ module_or_path: files.wasm });
    const model = await Model.load(bytes(files.model), bytes(files.tokenizer), bytes(files.config), 'q8', 'en', undefined, undefined, 'cpu'), voice = model.add_voice(bytes(files.voice)), rate = model.sample_rate();
    tell({ ready: true });
    for (let i = 0; i < lines.length; i++) {
      let sound = finish(await one(model, voice, lines[i], 7919), rate);
      // Now and then a line gets stuck or breaks off. Another try with other dice.
      for (let n = 2; n < 5 && odd(sound.length / rate, lines[i]); n++) sound = finish(await one(model, voice, lines[i], 7919 * n), rate);
      const file = wav(sound, rate); tell({ i, sound: file }, [file]);
    }
    tell({ done: true });
  } catch (e) { tell({ failed: String((e as Error)?.message ?? e) }); }
};
