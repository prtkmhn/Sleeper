// A tiny synthetic sample bank built from formulas, so the web and iPhone engines can be
// checked against each other on the sampler path without shipping recordings in tests.
// Mirrored by TestBank in ios/LullCore/Sources/LullCore/Sampler.swift.
import { INSTRUMENTS, type SampleBank, type Zone } from './sampler';

export function testBank(): SampleBank {
  const rate = 44100;
  const bank: SampleBank = {};
  for (const inst of INSTRUMENTS) {
    const sustained = inst === 'strings' || inst === 'flute';
    const midis = inst === 'bells' ? [0] : [48, 60, 72];
    bank[inst] = midis.map((midi): Zone => {
      const hz = inst === 'bells' ? 660 : 440 * Math.pow(2, (midi - 69) / 12);
      const data = new Float32Array(rate);
      for (let i = 0; i < rate; i++) {
        const env = sustained ? Math.min(1, i / 441) : Math.exp((-3 * i) / rate);
        data[i] = Math.sin((2 * Math.PI * hz * i) / rate) * env * 0.5;
      }
      const z: Zone = { midi, tune: 0, data, rate };
      if (sustained) {
        z.loopStart = 11025;
        z.loopEnd = 33075;
      }
      return z;
    });
  }
  return bank;
}
