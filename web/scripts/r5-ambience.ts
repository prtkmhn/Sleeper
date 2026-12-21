import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { bandOf, BANDS } from '../src/core/garden';
import { STAGE_IDS, STAGES, type StageWorld } from '../src/core/stage';
import { BED_NAMES, type BedName } from '../src/dsp/amb-mix';
import { Ocean } from '../src/dsp/ocean';

const output = process.argv[2] ?? '.build/r5-ambience/renders';
const mode = process.argv[3] ?? 'all';
const sr = 48000;
const seed = 11;
const sample = new Float64Array(2);
const bandEdges = [0, 125, 500, 2000, 6000, 12000, sr / 2];
const fftSize = 8192;
const window = Float64Array.from({ length: fftSize }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / fftSize));
const db = (amplitude: number) => Number((20 * Math.log10(Math.max(amplitude, 1e-12))).toFixed(2));
const round = (value: number) => Number(value.toFixed(4));

function render(ocean: Ocean, seconds: number): [Float32Array, Float32Array] {
  const left = new Float32Array(seconds * sr);
  const right = new Float32Array(seconds * sr);
  for (let i = 0; i < left.length; i++) {
    sample.fill(0);
    ocean.tick(sample);
    left[i] = sample[0];
    right[i] = sample[1];
  }
  return [left, right];
}

function wav([left, right]: [Float32Array, Float32Array]): Buffer {
  const frames = left.length;
  const buffer = Buffer.alloc(44 + frames * 4);
  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(buffer.length - 8, 4);
  buffer.write('WAVEfmt ', 8);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(2, 22);
  buffer.writeUInt32LE(sr, 24);
  buffer.writeUInt32LE(sr * 4, 28);
  buffer.writeUInt16LE(4, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(frames * 4, 40);
  for (let i = 0; i < frames; i++) {
    buffer.writeInt16LE(Math.round(Math.max(-1, Math.min(1, left[i])) * 32767), 44 + i * 4);
    buffer.writeInt16LE(Math.round(Math.max(-1, Math.min(1, right[i])) * 32767), 46 + i * 4);
  }
  return buffer;
}

function fft(real: Float64Array, imag: Float64Array): void {
  for (let i = 1, j = 0; i < fftSize; i++) {
    let bit = fftSize >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      const value = real[i];
      real[i] = real[j];
      real[j] = value;
    }
  }
  for (let size = 2; size <= fftSize; size *= 2) {
    const cosine = Math.cos(-2 * Math.PI / size);
    const sine = Math.sin(-2 * Math.PI / size);
    for (let i = 0; i < fftSize; i += size) {
      let re = 1;
      let im = 0;
      for (let j = i; j < i + size / 2; j++) {
        const k = j + size / 2;
        const r = real[k] * re - imag[k] * im;
        const y = real[k] * im + imag[k] * re;
        real[k] = real[j] - r;
        imag[k] = imag[j] - y;
        real[j] += r;
        imag[j] += y;
        const prior = re;
        re = re * cosine - im * sine;
        im = prior * sine + im * cosine;
      }
    }
  }
}

function spectrum(left: Float32Array, right: Float32Array) {
  const real = new Float64Array(fftSize);
  const imag = new Float64Array(fftSize);
  const bins = new Float64Array(fftSize / 2 + 1);
  for (let offset = 0; offset + fftSize <= left.length; offset += fftSize / 2) {
    for (let i = 0; i < fftSize; i++) real[i] = (left[offset + i] + right[offset + i]) * 0.5 * window[i];
    imag.fill(0);
    fft(real, imag);
    for (let i = 1; i < bins.length; i++) bins[i] += real[i] ** 2 + imag[i] ** 2;
  }
  const bands = new Float64Array(bandEdges.length - 1);
  let total = 0;
  let weightedHz = 0;
  for (let i = 1, band = 0; i < bins.length; i++) {
    const hz = i * sr / fftSize;
    if (band + 1 < bands.length && hz >= bandEdges[band + 1]) band++;
    bands[band] += bins[i];
    total += bins[i];
    weightedHz += bins[i] * hz;
  }
  return {
    centroidHz: Math.round(weightedHz / total),
    bandEnergyPct: Array.from(bands, (energy) => Number((100 * energy / total).toFixed(2))),
  };
}

function statistics([left, right]: [Float32Array, Float32Array]) {
  const frames = left.length;
  const frameSize = sr / 200;
  let sumL = 0;
  let sumR = 0;
  let sumSquare = 0;
  let windowSquare = 0;
  let strongestWindow = 0;
  let peak = 0;
  let maxStep = 0;
  const envelope: number[] = [];
  for (let i = 0; i < frames; i++) {
    const l = left[i];
    const r = right[i];
    const energy = 0.5 * (l * l + r * r);
    sumL += l;
    sumR += r;
    sumSquare += energy;
    windowSquare += energy;
    peak = Math.max(peak, Math.abs(l), Math.abs(r));
    if (i > 0) maxStep = Math.max(maxStep, Math.abs(l - left[i - 1]), Math.abs(r - right[i - 1]));
    if ((i + 1) % frameSize === 0) {
      envelope.push(Math.sqrt(windowSquare / frameSize));
      windowSquare = 0;
    }
  }
  // Differentiate the waveform for the onset gate so sub-bass cycles do not count as attacks.
  const attacks: number[] = [];
  let attackSquare = 0;
  for (let i = 0; i < frames; i++) {
    const step = i === 0 ? 0 : (left[i] + right[i] - left[i - 1] - right[i - 1]) * 0.5;
    attackSquare += step * step;
    if ((i + 1) % frameSize === 0) {
      attacks.push(Math.sqrt(attackSquare / frameSize));
      attackSquare = 0;
    }
  }
  // Mark rapid attacks over the local floor, with a 70 ms refractory interval.
  let floor = 0;
  let onsets = 0;
  let last = -14;
  const rms = Math.sqrt(sumSquare / frames);
  for (let i = 0, oneSecondSum = 0; i < envelope.length; i++) {
    const value = envelope[i];
    oneSecondSum += value ** 2;
    if (i >= 200) oneSecondSum -= envelope[i - 200] ** 2;
    if (i >= 199) strongestWindow = Math.max(strongestWindow, Math.sqrt(Math.max(0, oneSecondSum) / 200));
    const attack = attacks[i];
    const earlierPeak = i > 3 ? Math.max(attacks[i - 1], attacks[i - 2], attacks[i - 3]) : 0;
    if (i > 20 && i - last >= 14 && attack > Math.max(floor * 1.85, rms * 0.07, 0.0004) && attack > earlierPeak * 1.42) {
      onsets++;
      last = i;
    }
    floor += (attack - floor) * 0.02;
  }
  return {
    rmsDbfs: db(rms),
    loudest1sDbfs: db(strongestWindow),
    peakDbfs: db(peak),
    dcDbfs: db(Math.max(Math.abs(sumL), Math.abs(sumR)) / frames),
    maxSampleStepDbfs: db(maxStep),
    onsetsPerMin: round(onsets * 60 * sr / frames),
    ...spectrum(left, right),
  };
}

function makeBeds(levels: Record<string, number>, world: StageWorld = 'coral', depth = 0): Ocean {
  const ocean = new Ocean(sr, seed);
  ocean.set({ amount: 1, depth, animals: [] });
  ocean.setBedMix(levels, world);
  return ocean;
}

const results: Record<string, ReturnType<typeof statistics>> = {};
function measure(name: string, ocean: Ocean, seconds = 30): void {
  const audio = render(ocean, seconds);
  writeFileSync(join(output, name + '.wav'), wav(audio));
  results[name] = statistics(audio);
  console.log(name, JSON.stringify(results[name]));
}

function benchmark(): number[] {
  const all = Object.fromEntries(BED_NAMES.map((name) => [name, 1]));
  const ocean = makeBeds(all);
  const run = (seconds: number) => {
    const start = performance.now();
    for (let i = 0; i < seconds * sr; i++) {
      sample[0] = sample[1] = 0;
      ocean.tick(sample);
    }
    return round(seconds * 1000 / (performance.now() - start));
  };
  run(5);
  return Array.from({ length: 5 }, () => run(30));
}

function inspectLongBed(name: BedName) {
  const [left] = render(makeBeds({ [name]: 1 }), 132);
  const secondRms = Array.from({ length: 132 }, (_, second) => {
    let energy = 0;
    for (let i = second * sr; i < (second + 1) * sr; i++) energy += left[i] * left[i];
    return Math.sqrt(energy / sr);
  });
  // A fixed loop would repeat the exact waveform and produce a strong envelope correlation.
  const signatures = new Set<number>();
  let audibleSeconds = 0;
  for (let second = 0; second < secondRms.length; second++) {
    if (secondRms[second] < 0.0001) continue;
    audibleSeconds++;
    let hash = 0;
    for (let i = second * sr; i < (second + 1) * sr; i += 43) {
      hash = (Math.imul(hash, 31) + Math.round(left[i] * 32767)) | 0;
    }
    signatures.add(hash);
  }
  const events = secondRms.flatMap((rms, i) => rms > 0.001 && (i === 0 || secondRms[i - 1] <= 0.001) ? [i] : []);
  let best = { lag: 0, correlation: -1 };
  for (let lag = 12; lag <= 75; lag++) {
    let x = 0, y = 0, xx = 0, yy = 0, xy = 0;
    const n = secondRms.length - lag;
    for (let i = 0; i < n; i++) {
      const a = secondRms[i], b = secondRms[i + lag];
      x += a; y += b; xx += a * a; yy += b * b; xy += a * b;
    }
    const correlation = (xy - x * y / n) / Math.sqrt((xx - x * x / n) * (yy - y * y / n));
    if (correlation > best.correlation) best = { lag, correlation: round(correlation) };
  }
  return { audibleSeconds, uniqueWaveformSignatures: signatures.size, envelopePeak: best, events };
}

mkdirSync(output, { recursive: true });
if (mode === 'all' || mode === 'renders') {
  for (const name of BED_NAMES) measure('bed-' + name, makeBeds({ [name]: 1 }));
  for (const id of STAGE_IDS) {
    const ocean = new Ocean(sr, seed);
    ocean.set({ amount: 1, animals: [], depth: BANDS.indexOf(bandOf(id)) / (BANDS.length - 1), stage: id });
    measure('stage-' + id, ocean);
  }
  for (const name of ['waves', 'rain', 'birds', 'gulls'] as const) {
    for (const [world, depth] of [['lagoon', 0.25], ['kelp', 0.5], ['abyss', 1]] as const) {
      measure('depth-' + world + '-' + name, makeBeds({ [name]: 1 }, world, depth));
    }
  }
  measure('depth-kelp-shallow-waves', makeBeds({ waves: 1 }, 'kelp', 0));
  measure('depth-kelp-deep-waves', makeBeds({ waves: 1 }, 'kelp', 1));
  const transition = makeBeds({ waves: 0.9, whaleSong: 0.6 });
  const before = render(transition, 12);
  transition.set({ amount: 1, animals: [], depth: 1, stage: 'rain' });
  const initialLevels = transition.bedLevels;
  const firstHalf = render(transition, 1.5);
  const midpointLevels = transition.bedLevels;
  const secondHalf = render(transition, 1.5);
  const finalLevels = transition.bedLevels;
  const after = render(transition, 15);
  before.forEach((channel, i) => {
    const full = new Float32Array(30 * sr);
    full.set(channel);
    full.set(firstHalf[i], 12 * sr);
    full.set(secondHalf[i], 13.5 * sr);
    full.set(after[i], 15 * sr);
    before[i] = full;
  });
  writeFileSync(join(output, 'transition-ocean-rain.wav'), wav(before));
  results['transition-ocean-rain'] = statistics(before);
  const transitionLevels = { 12: initialLevels, 13.5: midpointLevels, 15: finalLevels };
  writeFileSync(join(output, 'metrics.json'), JSON.stringify({ sampleRate: sr, seed, bandEdgesHz: bandEdges, transitionLevels, results }, null, 2));
}
if (mode === 'all' || mode === 'long') {
  const long = Object.fromEntries(BED_NAMES.map((bed) => [bed, inspectLongBed(bed)]));
  const timings = benchmark().sort((a, b) => a - b);
  const report = { secondsPerBed: 132, long, benchmark: { timingsRealtimeMultiple: timings, median: timings[2], stageCount: Object.keys(STAGES).length } };
  writeFileSync(join(output, 'long-and-cpu.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report));
}
