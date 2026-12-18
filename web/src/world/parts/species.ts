// The animals of Lull's sea, each described as a body shape, fins, a way of swimming and a skin pattern.
// Every body is lofted from these numbers in creatures.ts; nothing is loaded from a model file.
// Body coordinates: x runs from head (+L/2) to tail (-L/2), y is up, z is the animal's right side.
// `body` lists stations along the body: [u (0 head .. 1 tail), half width, half height, centre lift], in body lengths.

export type SwimStyle = 'vertical' | 'lateral' | 'wing' | 'paddle' | 'drift';
export type FinKind = 'dorsal' | 'anal' | 'caudal' | 'fluke' | 'pectoral' | 'flipper' | 'foil' | 'tusk' | 'horns';

export interface FinSpec {
  kind: FinKind;
  at: number;                 // u where the fin's leading edge joins the body
  shape: [number, number][];  // outline: [back along the body, out from the body], in body lengths
  droop?: number;             // pectorals: angle below horizontal, radians
  sweep?: number;             // pectorals: angle swept back, radians
}

export interface Species {
  id: string;
  length: number;             // metres
  body: [number, number, number, number][];
  flat?: number;              // flattening of the belly 0..1
  fins: FinSpec[];
  swim: SwimStyle;
  freq: number;               // tail beats per second at cruising speed
  amp: number;                // tail swing as a fraction of length
  wave: number;               // body wave number (radians along the body)
  speed: number;              // cruising speed, metres per second
  pattern: number;            // skin pattern id in the creature shader
  top: string; belly: string; accent: string;
  group: [number, number];    // how many swim together: min, max
  glow?: number;              // bioluminescent accents
}

// Fin outlines reused by several animals
const DOLPHIN_DORSAL: [number, number][] = [[0, 0], [0.06, 0.08], [0.1, 0.13], [0.15, 0.135], [0.13, 0.11], [0.17, 0.02], [0.2, 0]];
const SHARK_DORSAL: [number, number][] = [[0, 0], [0.04, 0.07], [0.08, 0.13], [0.12, 0.14], [0.11, 0.1], [0.13, 0.02], [0.15, 0]];
const PADDLE: [number, number][] = [[0, 0], [0.02, 0.05], [0.06, 0.11], [0.1, 0.14], [0.11, 0.12], [0.08, 0.04], [0.06, 0]];
const FLUKE: [number, number][] = [[0, 0], [0.05, 0.08], [0.11, 0.2], [0.13, 0.24], [0.12, 0.17], [0.1, 0.06], [0.12, 0]];
const SHARK_TAIL: [number, number][] = [[0, 0.02], [0.1, 0.12], [0.2, 0.26], [0.23, 0.27], [0.18, 0.13], [0.1, 0.02], [0.15, -0.1], [0.17, -0.14], [0.1, -0.07], [0, -0.02]];
const FISH_TAIL: [number, number][] = [[0, 0.03], [0.1, 0.12], [0.18, 0.2], [0.15, 0.08], [0.12, 0], [0.15, -0.08], [0.18, -0.2], [0.1, -0.12], [0, -0.03]];

const mirror = (s: [number, number][]): [number, number][] => [...s, ...s.slice(1, -1).reverse().map(([a, b]) => [a, -b] as [number, number])];

export const SPECIES: Record<string, Species> = {
  dolphin: {
    id: 'dolphin', length: 2.6, flat: 0.2,
    body: [[0, 0.004, 0.004, -0.01], [0.04, 0.017, 0.017, -0.012], [0.07, 0.03, 0.035, -0.006], [0.11, 0.06, 0.07, 0.006], [0.25, 0.095, 0.105, 0.008], [0.42, 0.1, 0.11, 0.004],
      [0.6, 0.08, 0.09, 0], [0.76, 0.045, 0.06, 0], [0.88, 0.022, 0.035, 0], [0.97, 0.012, 0.018, 0], [1, 0.006, 0.008, 0]],
    fins: [
      { kind: 'dorsal', at: 0.38, shape: DOLPHIN_DORSAL },
      { kind: 'pectoral', at: 0.23, shape: PADDLE, droop: 0.6, sweep: 0.6 },
      { kind: 'fluke', at: 0.95, shape: mirror(FLUKE) },
    ],
    swim: 'vertical', freq: 1.5, amp: 0.05, wave: 3.4, speed: 3.2, pattern: 3,
    top: '#5f6e7c', belly: '#e9edf0', accent: '#9aa8b4', group: [3, 6],
  },
  orca: {
    id: 'orca', length: 6.8, flat: 0.25,
    body: [[0, 0.006, 0.006, -0.01], [0.03, 0.04, 0.04, -0.01], [0.09, 0.09, 0.095, 0], [0.25, 0.125, 0.135, 0.005], [0.45, 0.125, 0.135, 0.002],
      [0.65, 0.09, 0.1, 0], [0.8, 0.05, 0.065, 0], [0.92, 0.024, 0.035, 0], [1, 0.008, 0.01, 0]],
    fins: [
      { kind: 'dorsal', at: 0.4, shape: [[0, 0], [0.02, 0.09], [0.04, 0.19], [0.06, 0.24], [0.07, 0.2], [0.08, 0.08], [0.12, 0]] },
      { kind: 'pectoral', at: 0.22, shape: [[0, 0], [0.02, 0.06], [0.06, 0.13], [0.11, 0.15], [0.12, 0.11], [0.09, 0.03], [0.07, 0]], droop: 0.7, sweep: 0.45 },
      { kind: 'fluke', at: 0.95, shape: mirror(FLUKE) },
    ],
    swim: 'vertical', freq: 0.9, amp: 0.045, wave: 3.0, speed: 3.6, pattern: 1,
    top: '#0b0d10', belly: '#f2f3ef', accent: '#8a9097', group: [2, 4],
  },
  blueWhale: {
    id: 'blueWhale', length: 24, flat: 0.15,
    body: [[0, 0.01, 0.006, -0.004], [0.02, 0.045, 0.028, -0.004], [0.08, 0.075, 0.055, 0], [0.22, 0.085, 0.075, 0.003], [0.42, 0.08, 0.075, 0.002],
      [0.62, 0.062, 0.062, 0], [0.8, 0.036, 0.042, 0], [0.92, 0.018, 0.024, 0], [1, 0.006, 0.008, 0]],
    fins: [
      { kind: 'dorsal', at: 0.76, shape: [[0, 0], [0.01, 0.012], [0.025, 0.022], [0.03, 0.018], [0.04, 0]] },
      { kind: 'pectoral', at: 0.26, shape: [[0, 0], [0.02, 0.04], [0.05, 0.09], [0.07, 0.1], [0.06, 0.06], [0.03, 0]], droop: 0.65, sweep: 0.6 },
      { kind: 'fluke', at: 0.96, shape: mirror([[0, 0], [0.03, 0.05], [0.07, 0.12], [0.09, 0.15], [0.08, 0.1], [0.06, 0.03], [0.07, 0]]) },
    ],
    swim: 'vertical', freq: 0.22, amp: 0.035, wave: 2.6, speed: 2.6, pattern: 6,
    top: '#56708c', belly: '#8aa2b6', accent: '#b9cad6', group: [1, 1],
  },
  humpback: {
    id: 'humpback', length: 14, flat: 0.2,
    body: [[0, 0.01, 0.007, -0.006], [0.03, 0.05, 0.035, -0.006], [0.1, 0.09, 0.075, 0], [0.28, 0.12, 0.11, 0.004], [0.48, 0.11, 0.105, 0.003],
      [0.68, 0.075, 0.08, 0], [0.84, 0.04, 0.05, 0], [0.94, 0.018, 0.024, 0], [1, 0.007, 0.009, 0]],
    fins: [
      { kind: 'dorsal', at: 0.66, shape: [[0, 0], [0.02, 0.025], [0.04, 0.035], [0.05, 0.02], [0.07, 0]] },
      { kind: 'pectoral', at: 0.22, shape: [[0, 0], [0.04, 0.08], [0.09, 0.18], [0.13, 0.3], [0.14, 0.31], [0.12, 0.22], [0.07, 0.08], [0.05, 0]], droop: 0.55, sweep: 0.75 },
      { kind: 'fluke', at: 0.95, shape: mirror([[0, 0], [0.04, 0.07], [0.09, 0.16], [0.11, 0.2], [0.1, 0.14], [0.08, 0.05], [0.1, 0]]) },
    ],
    swim: 'vertical', freq: 0.35, amp: 0.04, wave: 2.8, speed: 2.2, pattern: 12,
    top: '#22272d', belly: '#d8dcdf', accent: '#f0f2f2', group: [1, 2],
  },
  spermWhale: {
    id: 'spermWhale', length: 15, flat: 0.1,
    body: [[0, 0.06, 0.07, 0.01], [0.01, 0.085, 0.1, 0.005], [0.08, 0.1, 0.115, 0.004], [0.3, 0.11, 0.115, 0], [0.45, 0.1, 0.1, 0],
      [0.62, 0.075, 0.08, 0], [0.8, 0.04, 0.05, 0], [0.93, 0.018, 0.025, 0], [1, 0.007, 0.009, 0]],
    fins: [
      { kind: 'dorsal', at: 0.62, shape: [[0, 0], [0.03, 0.02], [0.06, 0.028], [0.09, 0.012], [0.11, 0]] },
      { kind: 'pectoral', at: 0.3, shape: PADDLE.map(([a, b]) => [a * 0.6, b * 0.6] as [number, number]), droop: 0.7, sweep: 0.5 },
      { kind: 'fluke', at: 0.95, shape: mirror(FLUKE.map(([a, b]) => [a, b * 0.8] as [number, number])) },
    ],
    swim: 'vertical', freq: 0.3, amp: 0.04, wave: 2.8, speed: 2.0, pattern: 13,
    top: '#3a3c41', belly: '#55585e', accent: '#8b8e93', group: [1, 2],
  },
  beluga: {
    id: 'beluga', length: 4.4, flat: 0.15,
    body: [[0, 0.01, 0.01, -0.012], [0.03, 0.05, 0.05, -0.01], [0.09, 0.1, 0.11, 0.004], [0.14, 0.095, 0.1, 0.004], [0.3, 0.125, 0.13, 0.004],
      [0.5, 0.12, 0.125, 0.002], [0.7, 0.08, 0.09, 0], [0.86, 0.04, 0.05, 0], [0.96, 0.016, 0.02, 0], [1, 0.007, 0.008, 0]],
    fins: [
      { kind: 'pectoral', at: 0.2, shape: [[0, 0], [0.03, 0.05], [0.07, 0.1], [0.1, 0.11], [0.1, 0.07], [0.07, 0]], droop: 0.7, sweep: 0.4 },
      { kind: 'fluke', at: 0.95, shape: mirror(FLUKE) },
    ],
    swim: 'vertical', freq: 0.8, amp: 0.045, wave: 3.0, speed: 1.8, pattern: 4,
    top: '#e8eef0', belly: '#dfe7ea', accent: '#c9d6dc', group: [2, 4],
  },
  narwhal: {
    id: 'narwhal', length: 4.6, flat: 0.15,
    body: [[0, 0.012, 0.012, -0.006], [0.03, 0.05, 0.05, -0.006], [0.1, 0.095, 0.1, 0.002], [0.3, 0.115, 0.12, 0.003], [0.5, 0.11, 0.115, 0],
      [0.7, 0.075, 0.085, 0], [0.86, 0.035, 0.045, 0], [0.96, 0.015, 0.019, 0], [1, 0.007, 0.008, 0]],
    fins: [
      { kind: 'tusk', at: 0, shape: [[0, 0], [0.55, 0.012]] },
      { kind: 'pectoral', at: 0.2, shape: PADDLE.map(([a, b]) => [a * 0.7, b * 0.7] as [number, number]), droop: 0.6, sweep: 0.5 },
      { kind: 'fluke', at: 0.95, shape: mirror(FLUKE) },
    ],
    swim: 'vertical', freq: 0.8, amp: 0.045, wave: 3.0, speed: 1.9, pattern: 5,
    top: '#4a5258', belly: '#d9dee0', accent: '#2a3036', group: [2, 4],
  },
  whaleShark: {
    id: 'whaleShark', length: 11,
    body: [[0, 0.06, 0.02, 0], [0.01, 0.09, 0.04, 0], [0.07, 0.11, 0.065, 0.004], [0.25, 0.11, 0.085, 0.012], [0.45, 0.1, 0.085, 0.01],
      [0.65, 0.065, 0.06, 0.004], [0.8, 0.032, 0.035, 0], [0.92, 0.018, 0.02, 0], [1, 0.008, 0.01, 0]],
    fins: [
      { kind: 'dorsal', at: 0.45, shape: [[0, 0], [0.04, 0.05], [0.08, 0.1], [0.1, 0.1], [0.11, 0.06], [0.13, 0]] },
      { kind: 'dorsal', at: 0.74, shape: [[0, 0], [0.02, 0.03], [0.04, 0.04], [0.05, 0.02], [0.06, 0]] },
      { kind: 'pectoral', at: 0.22, shape: [[0, 0], [0.04, 0.08], [0.1, 0.16], [0.13, 0.17], [0.11, 0.1], [0.08, 0]], droop: 0.45, sweep: 0.5 },
      { kind: 'caudal', at: 0.96, shape: SHARK_TAIL },
    ],
    swim: 'lateral', freq: 0.3, amp: 0.05, wave: 3.2, speed: 1.4, pattern: 2,
    top: '#2f4152', belly: '#d7dee2', accent: '#e8eef2', group: [1, 1],
  },
  hammerhead: {
    id: 'hammerhead', length: 3.4,
    body: [[0, 0.03, 0.012, 0], [0.04, 0.04, 0.03, 0], [0.1, 0.05, 0.05, 0.004], [0.3, 0.07, 0.075, 0.008], [0.5, 0.06, 0.065, 0.004],
      [0.7, 0.038, 0.04, 0], [0.85, 0.02, 0.024, 0], [1, 0.006, 0.008, 0]],
    fins: [
      { kind: 'foil', at: 0.02, shape: mirror([[0, 0.02], [0.02, 0.1], [0.05, 0.14], [0.07, 0.13], [0.06, 0.05], [0.07, 0]]) },
      { kind: 'dorsal', at: 0.3, shape: SHARK_DORSAL },
      { kind: 'pectoral', at: 0.27, shape: [[0, 0], [0.04, 0.06], [0.09, 0.13], [0.1, 0.13], [0.08, 0.05], [0.07, 0]], droop: 0.35, sweep: 0.7 },
      { kind: 'caudal', at: 0.95, shape: SHARK_TAIL },
    ],
    swim: 'lateral', freq: 0.9, amp: 0.06, wave: 3.4, speed: 1.6, pattern: 9,
    top: '#6b675e', belly: '#e0ddd5', accent: '#8e897e', group: [3, 7],
  },
  manta: {
    id: 'manta', length: 2.6,
    body: [[0, 0.16, 0.02, 0], [0.05, 0.3, 0.04, 0], [0.18, 0.95, 0.055, 0.004], [0.32, 1.0, 0.07, 0.006], [0.48, 0.75, 0.06, 0.004],
      [0.62, 0.35, 0.04, 0], [0.72, 0.08, 0.03, 0], [0.8, 0.03, 0.02, 0], [1, 0.006, 0.006, 0]],
    fins: [
      { kind: 'horns', at: 0, shape: [[0, 0], [-0.1, 0.03], [-0.13, 0.06], [-0.08, 0.08], [0.02, 0.07]] },
    ],
    swim: 'wing', freq: 0.24, amp: 0.26, wave: 1.5, speed: 1.3, pattern: 7,
    top: '#111316', belly: '#efefe8', accent: '#5b6066', group: [1, 2],
  },
  eagleRay: {
    id: 'eagleRay', length: 1.7,
    body: [[0, 0.03, 0.03, 0], [0.05, 0.1, 0.05, 0], [0.12, 0.7, 0.05, 0.004], [0.24, 0.8, 0.055, 0.006], [0.36, 0.45, 0.05, 0.004],
      [0.45, 0.1, 0.035, 0], [0.55, 0.02, 0.015, 0], [1, 0.004, 0.004, 0]],
    fins: [],
    swim: 'wing', freq: 0.35, amp: 0.3, wave: 1.6, speed: 1.4, pattern: 14,
    top: '#2a2f38', belly: '#f2f2ec', accent: '#f4f6f4', group: [2, 6],
  },
  turtle: {
    id: 'turtle', length: 1.4,
    body: [[0, 0.02, 0.025, 0], [0.05, 0.055, 0.05, 0.004], [0.12, 0.055, 0.045, 0.006], [0.18, 0.15, 0.08, 0.02], [0.35, 0.27, 0.15, 0.03],
      [0.55, 0.28, 0.15, 0.03], [0.72, 0.21, 0.11, 0.02], [0.86, 0.1, 0.06, 0.01], [0.95, 0.03, 0.03, 0], [1, 0.008, 0.008, 0]],
    flat: 0.6,
    fins: [
      { kind: 'flipper', at: 0.22, shape: [[0, 0], [0.04, 0.12], [0.1, 0.32], [0.15, 0.48], [0.16, 0.46], [0.12, 0.25], [0.1, 0.06], [0.08, 0]], droop: 0.2, sweep: 0.9 },
      { kind: 'flipper', at: 0.8, shape: [[0, 0], [0.04, 0.06], [0.09, 0.12], [0.1, 0.1], [0.07, 0]], droop: 0.1, sweep: 1.2 },
    ],
    swim: 'paddle', freq: 0.3, amp: 0.4, wave: 0.5, speed: 0.9, pattern: 8,
    top: '#5d6a3c', belly: '#d8c88f', accent: '#2f2a1d', group: [1, 2],
  },
  mola: {
    id: 'mola', length: 2.2,
    body: [[0, 0.02, 0.05, 0], [0.05, 0.08, 0.2, 0], [0.2, 0.11, 0.33, 0], [0.45, 0.12, 0.36, 0], [0.7, 0.1, 0.33, 0], [0.88, 0.07, 0.25, 0], [0.97, 0.04, 0.18, 0], [1, 0.02, 0.08, 0]],
    fins: [
      { kind: 'dorsal', at: 0.68, shape: [[0, 0], [0.04, 0.2], [0.1, 0.42], [0.16, 0.44], [0.2, 0.3], [0.24, 0]] },
      { kind: 'anal', at: 0.68, shape: [[0, 0], [0.04, 0.2], [0.1, 0.42], [0.16, 0.44], [0.2, 0.3], [0.24, 0]] },
      { kind: 'caudal', at: 0.98, shape: [[0, 0.17], [0.05, 0.12], [0.07, 0], [0.05, -0.12], [0, -0.17]] },
      { kind: 'pectoral', at: 0.32, shape: [[0, 0], [0.03, 0.04], [0.06, 0.05], [0.05, 0]], droop: 0.2, sweep: 0.2 },
    ],
    swim: 'drift', freq: 0.5, amp: 0.02, wave: 1.0, speed: 0.6, pattern: 10,
    top: '#7e8a92', belly: '#c9d0d3', accent: '#a7b2b8', group: [1, 1],
  },
  sailfish: {
    id: 'sailfish', length: 2.9,
    body: [[0, 0.003, 0.003, 0], [0.16, 0.008, 0.008, 0], [0.2, 0.03, 0.035, 0], [0.3, 0.05, 0.065, 0.004], [0.5, 0.05, 0.065, 0.004],
      [0.7, 0.035, 0.045, 0], [0.86, 0.015, 0.02, 0], [1, 0.005, 0.006, 0]],
    fins: [
      { kind: 'dorsal', at: 0.26, shape: [[0, 0], [0.02, 0.18], [0.08, 0.28], [0.18, 0.3], [0.3, 0.22], [0.36, 0.08], [0.4, 0]] },
      { kind: 'pectoral', at: 0.3, shape: [[0, 0], [0.04, 0.05], [0.1, 0.09], [0.09, 0.05], [0.05, 0]], droop: 0.6, sweep: 0.9 },
      { kind: 'caudal', at: 0.96, shape: FISH_TAIL.map(([a, b]) => [a * 0.8, b * 1.4] as [number, number]) },
    ],
    swim: 'lateral', freq: 1.4, amp: 0.05, wave: 3.6, speed: 3.5, pattern: 11,
    top: '#0d2a5a', belly: '#c9d6e0', accent: '#5fb4ff', group: [1, 3],
  },
};

/** Little fish that fill the water in schools. */
export const SCHOOLS: Record<string, Species> = {
  silverside: {
    id: 'silverside', length: 0.24,
    body: [[0, 0.01, 0.012, 0], [0.1, 0.035, 0.06, 0], [0.35, 0.045, 0.085, 0], [0.65, 0.03, 0.055, 0], [0.86, 0.012, 0.02, 0], [1, 0.004, 0.006, 0]],
    fins: [{ kind: 'caudal', at: 0.86, shape: FISH_TAIL.map(([a, b]) => [a * 0.9, b * 0.9] as [number, number]) }],
    swim: 'lateral', freq: 3.5, amp: 0.08, wave: 4, speed: 1.6, pattern: 20, top: '#3d6e8c', belly: '#e9f3f7', accent: '#ffffff', group: [0, 0],
  },
  tang: {
    id: 'tang', length: 0.26,
    body: [[0, 0.01, 0.02, 0], [0.08, 0.025, 0.1, 0], [0.3, 0.035, 0.17, 0], [0.6, 0.03, 0.15, 0], [0.82, 0.015, 0.06, 0], [1, 0.005, 0.01, 0]],
    fins: [{ kind: 'caudal', at: 0.84, shape: FISH_TAIL }],
    swim: 'lateral', freq: 3, amp: 0.07, wave: 3.4, speed: 1.0, pattern: 21, top: '#ffd23e', belly: '#2a6dff', accent: '#ff7a3d', group: [0, 0],
  },
  sardine: {
    id: 'sardine', length: 0.22,
    body: [[0, 0.008, 0.01, 0], [0.1, 0.03, 0.05, 0], [0.4, 0.04, 0.07, 0], [0.7, 0.025, 0.045, 0], [0.88, 0.01, 0.016, 0], [1, 0.004, 0.005, 0]],
    fins: [{ kind: 'caudal', at: 0.87, shape: FISH_TAIL }],
    swim: 'lateral', freq: 4, amp: 0.08, wave: 4, speed: 1.8, pattern: 22, top: '#2f5a6e', belly: '#dfeaf0', accent: '#ffffff', group: [0, 0],
  },
  lantern: {
    id: 'lantern', length: 0.16,
    body: [[0, 0.015, 0.02, 0], [0.1, 0.04, 0.06, 0], [0.4, 0.045, 0.07, 0], [0.7, 0.03, 0.045, 0], [0.88, 0.012, 0.016, 0], [1, 0.004, 0.005, 0]],
    fins: [{ kind: 'caudal', at: 0.87, shape: FISH_TAIL }],
    swim: 'lateral', freq: 2.5, amp: 0.07, wave: 3.5, speed: 0.8, pattern: 23, top: '#0c1016', belly: '#1d2630', accent: '#7fe8ff', group: [0, 0], glow: 1,
  },
};

export const SPECIES_IDS = Object.keys(SPECIES);
