// Loads the recorded instruments (VSCO-2 CE, CC0) and decodes them with the browser's own AAC decoder.
// Each instrument is handed to the engine as soon as it is ready; until then the engine plays its synth voices.
import type { InstrumentName, SampleBank, Zone } from '../dsp/sampler';

interface BankFile {
  sampleRate: number;
  instruments: Record<string, { file: string; midi: number; tune: number; loop?: [number, number] }[]>;
}

/** Instruments in the order they are fetched: the pad and melody voices first. */
const ORDER: InstrumentName[] = ['strings', 'piano', 'harp', 'glock', 'bells', 'marimba', 'flute', 'pizz'];

export async function loadBank(
  ctx: BaseAudioContext,
  onInstrument: (part: SampleBank, buffers: ArrayBuffer[]) => void,
  base = `${import.meta.env.BASE_URL}samples/`,
): Promise<void> {
  const spec = (await (await fetch(`${base}bank.json`)).json()) as BankFile;
  const names = ORDER.filter((n) => spec.instruments[n]);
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
          zone.loopStart = Math.round(z.loop[0] * rate);
          zone.loopEnd = Math.min(data.length - 2, Math.round(z.loop[1] * rate));
        }
        return zone;
      }),
    );
    onInstrument({ [name]: zones }, zones.map((z) => z.data.buffer as ArrayBuffer));
  }
}
