// Loads the sample bank in Node by decoding each m4a with ffmpeg (for offline renders only).
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { InstrumentName, SampleBank, Zone } from '../src/dsp/sampler';

interface BankFile {
  sampleRate: number;
  instruments: Record<string, { file: string; midi: number; tune: number; loop?: [number, number] }[]>;
}

export function loadNodeBank(dir: string): SampleBank {
  const spec = JSON.parse(readFileSync(join(dir, 'bank.json'), 'utf8')) as BankFile;
  const bank: SampleBank = {};
  for (const [inst, zones] of Object.entries(spec.instruments)) {
    bank[inst as InstrumentName] = zones.map((z): Zone => {
      const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', join(dir, z.file), '-f', 'f32le', '-ac', '1', '-ar', String(spec.sampleRate), '-'], { maxBuffer: 1 << 28 });
      const data = new Float32Array(raw.buffer, raw.byteOffset, raw.byteLength / 4).slice();
      const zone: Zone = { midi: z.midi, tune: z.tune, data, rate: spec.sampleRate };
      if (z.loop) {
        zone.loopStart = Math.round(z.loop[0] * spec.sampleRate);
        zone.loopEnd = Math.min(data.length - 2, Math.round(z.loop[1] * spec.sampleRate));
      }
      return zone;
    });
  }
  return bank;
}
