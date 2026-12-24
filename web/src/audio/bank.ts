// Loads the recorded instruments (VSCO-2 CE, CC0) and decodes them with the browser's own AAC decoder.
// Each instrument is handed to the engine as soon as it is ready; until then the engine plays its synth voices.
// They are kept at 24 kHz, half the memory: the sampler's tone filter never opens above 2.4 kHz.
import { INSTRUMENTS, type SampleBank, type Zone } from '../dsp/sampler';

interface BankFile {
  sampleRate: number;
  instruments: Record<string, { file: string; midi: number; tune: number; loop?: [number, number] }[]>;
}

const RATE = 24000;

export async function loadBank(
  onInstrument: (part: SampleBank, buffers: ArrayBuffer[]) => void,
  base = `${import.meta.env.BASE_URL}samples/`,
): Promise<void> {
  const spec = (await (await fetch(`${base}bank.json`)).json()) as BankFile;
  const ctx = new OfflineAudioContext(1, 1, RATE);
  const names = INSTRUMENTS.filter((n) => spec.instruments[n]);
  for (const name of names) {
    const zones = await Promise.all(
      spec.instruments[name].map(async (z): Promise<Zone> => {
        const res = await fetch(base + z.file);
        if (!res.ok) throw new Error(`sample ${z.file}: ${res.status}`);
        const audio = await ctx.decodeAudioData(await res.arrayBuffer());
        const data = audio.getChannelData(0).slice();
        const rate = audio.sampleRate;
        const zone: Zone = { midi: z.midi, tune: z.tune, data, rate };
        if (z.loop) {
          // Not rounded: a loop that is off by part of a sample would click.
          zone.loopStart = z.loop[0] * rate;
          zone.loopEnd = Math.min(data.length - 2, z.loop[1] * rate);
        }
        return zone;
      }),
    );
    onInstrument({ [name]: zones }, zones.map((z) => z.data.buffer as ArrayBuffer));
  }
}
