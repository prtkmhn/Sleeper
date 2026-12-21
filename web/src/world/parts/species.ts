// The animals of Lull's sea, each described as a body shape, fins, a way of swimming and a skin pattern.
// Every body is lofted from these numbers in creatures.ts; nothing is loaded from a model file.
// Body coordinates: x runs from head (+L/2) to tail (-L/2), y is up, z is the animal's right side.
// `body` lists stations along the body: [u (0 head .. 1 tail), half width, half height, centre lift], in body lengths.

export type SwimStyle = 'vertical' | 'lateral' | 'wing' | 'paddle' | 'drift';
export type FinKind = 'dorsal' | 'anal' | 'caudal' | 'fluke' | 'pectoral' | 'flipper' | 'foil' | 'tusk' | 'horns' | 'claw' | 'tentacles' | 'lure' | 'cephalic' | 'swimmerets';

export interface FinSpec {
  kind: FinKind;
  at: number;                 // u where the fin's leading edge joins the body
  shape: [number, number][];  // outline: [back along the body, out from the body], in body lengths
  droop?: number;             // pectorals: angle below horizontal, radians
  sweep?: number;             // pectorals: angle swept back, radians
  count?: number;             // tentacles: how many
}

/** A coiled shell (ammonites), in body lengths: the coil's centre, its outer radius, turns and thickness. */
export interface ShellSpec { cx: number; cy: number; r: number; turns: number; width: number }

export interface Species {
  id: string;
  length: number;             // metres
  body: [number, number, number, number][];
  section?: number;           // cross-section exponent, 1 for an oval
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
  shell?: ShellSpec;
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
    body: [[0,.006,.005,-.033],[.04,.018,.012,-.035],[.105,.033,.018,-.033],[.126,.041,.028,-.022],[.151,.062,.066,.009],[.207,.08,.091,.01],[.365,.102,.116,.003],[.55,.085,.09,0],[.72,.051,.06,0],[.88,.021,.024,-.002],[1,.012,.009,-.002]],
    fins: [
      { kind: 'dorsal', at: 0.38, shape: DOLPHIN_DORSAL },
      { kind: 'pectoral', at: 0.23, shape: PADDLE, droop: 0.43, sweep: 0.72 },
      { kind: 'fluke', at: 0.95, shape: mirror(FLUKE) },
    ],
    swim: 'vertical', freq: 1.5, amp: 0.063, wave: 3.4, speed: 3.2, pattern: 3,
    top: '#42515a', belly: '#c2c7c7', accent: '#717f83', group: [3, 6],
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
    body: [[0,.024,.018,-.016],[.025,.069,.038,-.01],[.11,.107,.065,-.007],[.24,.132,.11,-.013],[.4,.129,.125,-.01],[.59,.088,.091,0],[.76,.051,.049,.004],[.91,.024,.027,.003],[1,.013,.012,0]],
    fins: [
      { kind: 'dorsal', at: 0.66, shape: [[0, 0], [0.02, 0.025], [0.04, 0.035], [0.05, 0.02], [0.07, 0]] },
      { kind: 'pectoral', at: 0.22, shape: [[0, 0], [0.04, 0.08], [0.09, 0.18], [0.125, 0.33], [0.15, 0.36], [0.12, 0.22], [0.07, 0.08], [0.05, 0]], droop: 0.83, sweep: 0.35 },
      { kind: 'fluke', at: 0.95, shape: mirror([[0, 0], [0.04, 0.07], [0.09, 0.16], [0.12, 0.26], [0.1, 0.19], [0.08, 0.05], [0.1, 0]]) },
    ],
    swim: 'vertical', freq: 0.35, amp: 0.04, wave: 2.8, speed: 2.2, pattern: 12,
    top: '#1d252c', belly: '#697981', accent: '#e1e7e5', group: [1, 2],
  },
  spermWhale: {
    id: 'spermWhale', length: 15, flat: 0.1, section: .64,
    body: [[0,.067,.102,.019],[.019,.121,.15,.028],[.09,.126,.158,.031],[.22,.118,.149,.025],[.34,.099,.115,.012],[.48,.093,.099,.006],[.63,.073,.072,0],[.81,.035,.042,-.002],[.93,.018,.023,0],[1,.011,.01,0]],
    fins: [
      { kind: 'dorsal', at: 0.62, shape: [[0, 0], [0.03, 0.02], [0.06, 0.028], [0.09, 0.012], [0.11, 0]] },
      { kind: 'pectoral', at: 0.3, shape: PADDLE.map(([a, b]) => [a * 0.6, b * 0.6] as [number, number]), droop: 0.7, sweep: 0.5 },
      { kind: 'fluke', at: 0.95, shape: mirror(FLUKE.map(([a, b]) => [a, b * 0.68] as [number, number])) },
    ],
    swim: 'vertical', freq: 0.3, amp: 0.04, wave: 2.8, speed: 2.0, pattern: 13,
    top: '#3a3c41', belly: '#55585e', accent: '#8b8e93', group: [1, 2],
  },
  beluga: {
    id: 'beluga', length: 4.4, flat: 0.15,
    body: [[0,.011,.012,-.041],[.035,.051,.036,-.031],[.07,.084,.08,.005],[.117,.091,.102,.024],[.19,.091,.084,.009],[.35,.121,.12,-.009],[.52,.11,.108,-.013],[.72,.071,.077,-.005],[.86,.036,.042,0],[1,.012,.01,0]],
    fins: [
      { kind: 'pectoral', at: 0.2, shape: [[0, 0], [0.03, 0.05], [0.07, 0.1], [0.1, 0.11], [0.1, 0.07], [0.07, 0]], droop: 0.7, sweep: 0.4 },
      { kind: 'fluke', at: 0.95, shape: mirror(FLUKE) },
    ],
    swim: 'vertical', freq: 0.8, amp: 0.045, wave: 3.0, speed: 1.8, pattern: 4,
    top: '#dce4df', belly: '#a4b5b4', accent: '#e6e7dc', group: [2, 4],
  },
  narwhal: {
    id: 'narwhal', length: 4.6, flat: 0.15,
    body: [[0, 0.012, 0.012, -0.006], [0.03, 0.05, 0.05, -0.006], [0.1, 0.095, 0.1, 0.002], [0.3, 0.115, 0.12, 0.003], [0.5, 0.11, 0.115, 0],
      [0.7, 0.075, 0.085, 0], [0.86, 0.035, 0.045, 0], [0.96, 0.015, 0.019, 0], [1, 0.007, 0.008, 0]],
    fins: [
      { kind: 'tusk', at: 0, shape: [[0, 0], [0.36, 0.012]] },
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
      { kind: 'cephalic', at: .025, shape: [] },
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
    top: '#354f29', belly: '#b1ad61', accent: '#172c23', group: [1, 2],
  },
  mola: {
    id: 'mola', length: 2.2,
    body: [[0,.009,.017,-.058],[.033,.055,.082,-.036],[.12,.105,.246,-.009],[.29,.109,.325,-.003],[.52,.089,.337,.002],[.73,.057,.268,.01],[.89,.032,.183,.008],[1,.021,.125,.005]],
    fins: [
      { kind: 'dorsal', at: 0.64, shape: [[0, 0], [0.04, 0.2], [0.132, 0.39], [0.19, 0.485], [0.21, 0.5], [0.22, 0.43], [0.23, 0.34], [0.24, 0]] },
      { kind: 'anal', at: 0.64, shape: [[0, 0], [0.04, 0.2], [0.132, 0.39], [0.19, 0.485], [0.21, 0.5], [0.22, 0.43], [0.23, 0.34], [0.24, 0]] },
      { kind: 'caudal', at: 0.98, shape: [[0,.145],[.039,.128],[.051,.092],[.042,.061],[.061,.028],[.053,0],[.06,-.03],[.04,-.066],[.047,-.093],[.025,-.124],[0,-.133]] },
      { kind: 'pectoral', at: 0.32, shape: [[0, 0], [0.03, 0.04], [0.06, 0.05], [0.05, 0]], droop: 0.2, sweep: 0.2 },
    ],
    swim: 'drift', freq: 0.5, amp: 0.02, wave: 1.0, speed: 0.6, pattern: 10,
    top: '#515b64', belly: '#a1a9a5', accent: '#899998', group: [1, 1],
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

  // ---------------------------------------------------------------- the journey of life: animals from deep time

  freediver: {
    // a person swimming head first: head, broad shoulders, arms along the sides, legs together, a monofin
    id: 'freediver', length: 2.1, flat: 0.1,
    body: [[0, 0.022, 0.024, 0.006], [0.025, 0.052, 0.058, 0.006], [0.065, 0.06, 0.066, 0.006], [0.1, 0.046, 0.05, 0.002], [0.12, 0.034, 0.036, 0],
      [0.15, 0.11, 0.07, 0], [0.25, 0.104, 0.078, 0], [0.35, 0.08, 0.062, -0.004], [0.43, 0.09, 0.07, -0.004], [0.55, 0.068, 0.058, 0],
      [0.66, 0.05, 0.044, 0], [0.76, 0.04, 0.034, 0], [0.8, 0.03, 0.024, 0], [0.84, 0.02, 0.012, 0]],
    fins: [
      { kind: 'pectoral', at: 0.16, shape: [[0, 0], [0.02, 0.032], [0.27, 0.036], [0.3, 0.022], [0.29, 0], [0.05, -0.006]], droop: 0.3, sweep: 1.3 },
      { kind: 'fluke', at: 0.82, shape: [[0, 0], [0.05, 0.1], [0.13, 0.22], [0.17, 0.25], [0.16, 0.17], [0.13, 0.06], [0.15, 0], [0.13, -0.06], [0.16, -0.17], [0.17, -0.25], [0.13, -0.22], [0.05, -0.1]] },
    ],
    swim: 'vertical', freq: 0.55, amp: 0.05, wave: 2.2, speed: 1.4, pattern: 38,
    top: '#1c2a3c', belly: '#2c3e57', accent: '#e3ab84', group: [1, 1],
  },
  cell: {
    // a protocell, drawn the size of a hand so you can see it: a glowing membrane around a bright nucleus
    id: 'cell', length: 1.3,
    body: [[0, 0.04, 0.04, 0], [0.06, 0.2, 0.19, 0], [0.22, 0.34, 0.32, 0], [0.5, 0.37, 0.35, 0], [0.78, 0.33, 0.32, 0], [0.94, 0.19, 0.18, 0], [1, 0.04, 0.04, 0]],
    fins: [],
    swim: 'drift', freq: 0.5, amp: 0.03, wave: 1, speed: 0.22, pattern: 31,
    top: '#7fffd4', belly: '#1f6e66', accent: '#d8fff4', group: [12, 20], glow: 1,
  },
  anomalocaris: {
    // the first great hunter: a flat body rowed by a wave of side flaps, two spiny grasping arms, stalked eyes
    id: 'anomalocaris', length: 1.0, flat: 0.55,
    body: [[0, 0.035, 0.025, 0], [0.04, 0.08, 0.045, 0], [0.12, 0.1, 0.055, 0], [0.3, 0.11, 0.06, 0], [0.5, 0.1, 0.055, 0], [0.7, 0.075, 0.045, 0], [0.86, 0.045, 0.03, 0], [1, 0.02, 0.014, 0]],
    fins: [
      ...[0.15, 0.22, 0.29, 0.36, 0.43, 0.5, 0.57, 0.64, 0.71, 0.78].map((at, i): FinSpec => {
        const k = 1 - i * 0.06;
        return { kind: 'pectoral', at, shape: [[0, 0], [0.012 * k, 0.07 * k], [0.04 * k, 0.12 * k], [0.075 * k, 0.12 * k], [0.08 * k, 0.06 * k], [0.065, 0]], droop: 0.08, sweep: 0.35 };
      }),
      { kind: 'claw', at: 0.02, shape: [[0, 0], [0.26, 0.018]], count: 13 },
      { kind: 'fluke', at: 0.9, shape: mirror([[0, 0], [0.04, 0.05], [0.09, 0.11], [0.07, 0.05], [0.12, 0.09], [0.1, 0.03], [0.14, 0.05], [0.12, 0]]) },
    ],
    swim: 'wing', freq: 0.9, amp: 0.55, wave: 10, speed: 0.9, pattern: 32,
    top: '#a5442f', belly: '#e9b08c', accent: '#ffcf9e', group: [1, 2],
  },
  dunkleosteus: {
    // an armoured fish the size of a van, its head and jaws made of bony plates that slice like shears
    id: 'dunkleosteus', length: 6, flat: 0.2,
    body: [[0, 0.05, 0.06, -0.01], [0.03, 0.09, 0.1, -0.006], [0.1, 0.115, 0.13, 0], [0.22, 0.125, 0.14, 0.005], [0.4, 0.1, 0.11, 0.005],
      [0.6, 0.07, 0.08, 0], [0.8, 0.038, 0.045, 0], [0.93, 0.016, 0.02, 0], [1, 0.006, 0.008, 0]],
    fins: [
      { kind: 'dorsal', at: 0.42, shape: SHARK_DORSAL.map(([a, b]) => [a * 0.9, b * 0.8] as [number, number]) },
      { kind: 'anal', at: 0.68, shape: [[0, 0], [0.03, 0.04], [0.06, 0.05], [0.06, 0.02], [0.08, 0]] },
      { kind: 'pectoral', at: 0.3, shape: [[0, 0], [0.04, 0.06], [0.09, 0.12], [0.1, 0.12], [0.08, 0.05], [0.07, 0]], droop: 0.4, sweep: 0.7 },
      { kind: 'caudal', at: 0.94, shape: SHARK_TAIL },
    ],
    swim: 'lateral', freq: 0.6, amp: 0.05, wave: 3, speed: 1.3, pattern: 33,
    top: '#4d4636', belly: '#bdb294', accent: '#1f1b14', group: [1, 1],
  },
  coelacanth: {
    // a lobe-finned fish, cousin of the fish that walked: fleshy fins that move like legs, white blotches on blue
    id: 'coelacanth', length: 1.9, flat: 0.1,
    body: [[0, 0.03, 0.05, 0], [0.05, 0.07, 0.1, 0], [0.15, 0.1, 0.15, 0.005], [0.35, 0.11, 0.16, 0.005], [0.6, 0.08, 0.12, 0], [0.8, 0.05, 0.08, 0], [0.9, 0.035, 0.055, 0], [1, 0.03, 0.06, 0]],
    fins: [
      { kind: 'dorsal', at: 0.3, shape: [[0, 0], [0.01, 0.1], [0.04, 0.13], [0.08, 0.1], [0.1, 0]] },
      { kind: 'dorsal', at: 0.6, shape: [[0, 0], [0.02, 0.06], [0.06, 0.1], [0.1, 0.07], [0.11, 0]] },
      { kind: 'anal', at: 0.62, shape: [[0, 0], [0.02, 0.06], [0.06, 0.1], [0.1, 0.07], [0.11, 0]] },
      { kind: 'flipper', at: 0.2, shape: [[0, 0], [0.03, 0.06], [0.07, 0.12], [0.11, 0.15], [0.12, 0.12], [0.09, 0.04], [0.07, 0]], droop: 0.85, sweep: 0.6 },
      { kind: 'flipper', at: 0.5, shape: [[0, 0], [0.03, 0.05], [0.06, 0.1], [0.09, 0.11], [0.09, 0.07], [0.06, 0]], droop: 1.05, sweep: 0.6 },
      { kind: 'caudal', at: 0.88, shape: [[0, 0.07], [0.06, 0.13], [0.12, 0.12], [0.12, 0.03], [0.17, 0.02], [0.17, -0.02], [0.12, -0.03], [0.12, -0.12], [0.06, -0.13], [0, -0.07]] },
    ],
    swim: 'lateral', freq: 0.5, amp: 0.03, wave: 2.5, speed: 0.6, pattern: 34,
    top: '#22375a', belly: '#3b5378', accent: '#e8f0f8', group: [1, 2],
  },
  tiktaalik: {
    // the fish with wrists: a flat head with eyes on top, and front fins that could prop it up in the shallows
    id: 'tiktaalik', length: 2.7, flat: 0.55,
    body: [[0, 0.03, 0.012, 0], [0.05, 0.075, 0.025, 0], [0.12, 0.095, 0.04, 0.004], [0.2, 0.095, 0.055, 0.006], [0.4, 0.08, 0.06, 0.006],
      [0.6, 0.06, 0.05, 0], [0.8, 0.035, 0.035, 0], [1, 0.008, 0.01, 0]],
    fins: [
      { kind: 'flipper', at: 0.22, shape: [[0, 0], [0.03, 0.06], [0.06, 0.13], [0.08, 0.18], [0.11, 0.19], [0.1, 0.14], [0.07, 0.05], [0.05, 0]], droop: 0.95, sweep: 0.35 },
      { kind: 'flipper', at: 0.58, shape: [[0, 0], [0.03, 0.05], [0.06, 0.09], [0.08, 0.08], [0.06, 0]], droop: 0.9, sweep: 0.6 },
      { kind: 'dorsal', at: 0.62, shape: [[0, 0], [0.05, 0.02], [0.15, 0.03], [0.3, 0.025], [0.38, 0]] },
      { kind: 'caudal', at: 0.85, shape: [[0, 0.03], [0.08, 0.06], [0.16, 0.04], [0.18, 0], [0.16, -0.04], [0.08, -0.05], [0, -0.03]] },
    ],
    swim: 'lateral', freq: 0.7, amp: 0.06, wave: 3.5, speed: 0.8, pattern: 37,
    top: '#5c5a38', belly: '#cbbf98', accent: '#2b2a1a', group: [1, 1],
  },
  ammonite: {
    // a squid in a coiled, ribbed shell, jetting slowly with its arms trailing in front
    id: 'ammonite', length: 0.9,
    body: [[0, 0.02, 0.02, -0.02], [0.08, 0.07, 0.07, -0.03], [0.18, 0.1, 0.1, -0.04], [0.3, 0.11, 0.11, -0.04], [0.42, 0.06, 0.06, -0.02], [1, 0.02, 0.02, 0]],
    fins: [{ kind: 'tentacles', at: 0.02, shape: [[0, 0], [0.32, 0.012]], count: 10 }],
    shell: { cx: -0.16, cy: 0.04, r: 0.36, turns: 3, width: 0.16 },
    swim: 'drift', freq: 0.8, amp: 0.02, wave: 1, speed: 0.5, pattern: 30,
    top: '#e9d8b4', belly: '#9c6a42', accent: '#5b3a22', group: [3, 6],
  },
  ichthyosaur: {
    // a reptile shaped like a dolphin long before dolphins: a long beak, the largest eyes of any animal, a crescent tail
    id: 'ichthyosaur', length: 4, flat: 0.15,
    body: [[0, 0.004, 0.004, -0.004], [0.12, 0.013, 0.013, -0.004], [0.18, 0.042, 0.048, 0.002], [0.25, 0.085, 0.095, 0.006], [0.42, 0.1, 0.11, 0.006],
      [0.6, 0.075, 0.085, 0], [0.78, 0.035, 0.045, 0], [0.9, 0.018, 0.022, 0], [1, 0.008, 0.01, 0]],
    fins: [
      { kind: 'dorsal', at: 0.4, shape: DOLPHIN_DORSAL },
      { kind: 'flipper', at: 0.27, shape: PADDLE.map(([a, b]) => [a * 1.1, b * 1.15] as [number, number]), droop: 0.55, sweep: 0.6 },
      { kind: 'flipper', at: 0.56, shape: PADDLE.map(([a, b]) => [a * 0.7, b * 0.7] as [number, number]), droop: 0.7, sweep: 0.6 },
      { kind: 'caudal', at: 0.94, shape: [[0, 0.02], [0.08, 0.14], [0.14, 0.24], [0.15, 0.2], [0.1, 0.05], [0.12, 0], [0.1, -0.05], [0.15, -0.2], [0.14, -0.24], [0.08, -0.14], [0, -0.02]] },
    ],
    swim: 'lateral', freq: 1.2, amp: 0.05, wave: 3.4, speed: 3.0, pattern: 35,
    top: '#47525e', belly: '#d8d3c3', accent: '#e9c46a', group: [2, 4],
  },
  plesiosaur: {
    // a long neck, a small head, and four great flippers that row it through the water like wings
    id: 'plesiosaur', length: 5.2, flat: 0.4,
    body: [[0, 0.02, 0.018, 0], [0.035, 0.032, 0.026, 0], [0.07, 0.022, 0.022, 0], [0.2, 0.027, 0.027, 0], [0.33, 0.045, 0.042, 0], [0.42, 0.1, 0.075, 0],
      [0.55, 0.13, 0.09, 0], [0.68, 0.11, 0.08, 0], [0.8, 0.05, 0.045, 0], [0.92, 0.02, 0.02, 0], [1, 0.006, 0.006, 0]],
    fins: [
      { kind: 'flipper', at: 0.46, shape: [[0, 0], [0.04, 0.1], [0.08, 0.24], [0.1, 0.34], [0.11, 0.33], [0.09, 0.2], [0.07, 0.06], [0.06, 0]], droop: 0.12, sweep: 0.8 },
      { kind: 'flipper', at: 0.7, shape: [[0, 0], [0.04, 0.09], [0.07, 0.21], [0.09, 0.3], [0.1, 0.29], [0.08, 0.17], [0.06, 0.05], [0.05, 0]], droop: 0.1, sweep: 0.9 },
    ],
    swim: 'paddle', freq: 0.35, amp: 0.3, wave: 0.5, speed: 1.3, pattern: 36,
    top: '#3c4a44', belly: '#d2ccb6', accent: '#7c916b', group: [1, 2],
  },
};

/** Little fish that fill the water in schools. */
export const SCHOOLS: Record<string, Species> = {
  silverside: {
    id: 'silverside', length: 0.37,
    body: [[0, 0.014, 0.019, 0], [0.1, 0.049, 0.093, 0], [0.35, 0.063, 0.132, 0], [0.65, 0.042, 0.085, 0], [0.86, 0.017, 0.031, 0], [1, 0.006, 0.009, 0]],
    fins: [
      { kind: 'dorsal', at: 0.33, shape: [[0, 0], [0.12, 0.083], [0.15, 0.048], [0.32, -0.068]] },
      { kind: 'anal', at: 0.56, shape: [[0, 0], [0.14, 0.046], [0.17, -0.052]] },
      { kind: 'caudal', at: 0.86, shape: FISH_TAIL.map(([a, b]) => [a * 0.9, b * 0.9] as [number, number]) },
    ],
    swim: 'lateral', freq: 3.5, amp: 0.08, wave: 4, speed: 1.6, pattern: 20, top: '#3d6e8c', belly: '#e9f3f7', accent: '#ffffff', group: [0, 0],
  },
  tang: {
    id: 'tang', length: 0.38,
    body: [[0, 0.014, 0.022, 0], [0.08, 0.035, 0.112, 0], [0.3, 0.049, 0.19, 0], [0.6, 0.042, 0.168, 0], [0.82, 0.021, 0.067, 0], [1, 0.007, 0.011, 0]],
    fins: [
      { kind: 'dorsal', at: 0.33, shape: [[0, 0], [0.12, 0.083], [0.15, 0.048], [0.32, -0.068]] },
      { kind: 'anal', at: 0.56, shape: [[0, 0], [0.14, 0.046], [0.17, -0.052]] },
      { kind: 'caudal', at: 0.84, shape: FISH_TAIL },
    ],
    swim: 'lateral', freq: 3, amp: 0.07, wave: 3.4, speed: 1.0, pattern: 21, top: '#ffd23e', belly: '#2a6dff', accent: '#ff7a3d', group: [0, 0],
  },
  sardine: {
    id: 'sardine', length: 0.35,
    body: [[0, 0.011, 0.016, 0], [0.1, 0.042, 0.078, 0], [0.4, 0.056, 0.109, 0], [0.7, 0.035, 0.07, 0], [0.88, 0.014, 0.025, 0], [1, 0.006, 0.008, 0]],
    fins: [
      { kind: 'dorsal', at: 0.33, shape: [[0, 0], [0.12, 0.083], [0.15, 0.048], [0.32, -0.068]] },
      { kind: 'anal', at: 0.56, shape: [[0, 0], [0.14, 0.046], [0.17, -0.052]] },
      { kind: 'caudal', at: 0.87, shape: FISH_TAIL },
    ],
    swim: 'lateral', freq: 4, amp: 0.08, wave: 4, speed: 1.8, pattern: 22, top: '#2f5a6e', belly: '#dfeaf0', accent: '#ffffff', group: [0, 0],
  },
  lantern: {
    id: 'lantern', length: 0.34,
    body: [[0, 0.021, 0.031, 0], [0.1, 0.056, 0.093, 0], [0.4, 0.063, 0.109, 0], [0.7, 0.042, 0.07, 0], [0.88, 0.017, 0.025, 0], [1, 0.006, 0.008, 0]],
    fins: [
      { kind: 'dorsal', at: 0.33, shape: [[0, 0], [0.12, 0.083], [0.15, 0.048], [0.32, -0.068]] },
      { kind: 'anal', at: 0.56, shape: [[0, 0], [0.14, 0.046], [0.17, -0.052]] },
      { kind: 'caudal', at: 0.87, shape: FISH_TAIL },
    ],
    swim: 'lateral', freq: 2.5, amp: 0.07, wave: 3.5, speed: 0.8, pattern: 23, top: '#0c1016', belly: '#1d2630', accent: '#7fe8ff', group: [0, 0], glow: 1,
  },
  trilobite: {
    // three-lobed and armoured, with a curved shield over the head: once the most common animals in the sea
    id: 'trilobite', length: 0.42, flat: 0.85,
    body: [[0, 0.17, 0.025, 0], [0.04, 0.29, 0.045, 0.005], [0.16, 0.33, 0.07, 0.01], [0.32, 0.29, 0.08, 0.01], [0.56, 0.23, 0.07, 0.008], [0.8, 0.14, 0.05, 0.004], [0.95, 0.06, 0.03, 0], [1, 0.02, 0.01, 0]],
    fins: [{ kind: 'horns', at: 0.06, shape: [[0, 0], [0.16, 0.05], [0.34, 0.07], [0.16, 0.02]] }],
    swim: 'lateral', freq: 1.4, amp: 0.012, wave: 2, speed: 0.55, pattern: 24, top: '#6e5b43', belly: '#3a2f25', accent: '#d4b07c', group: [0, 0],
  },
};

SPECIES.seal = {
  ...SPECIES.beluga, id: 'seal', length: 2, pattern: 40, top: '#665446', belly: '#ead4ab', accent: '#291f22',
  body: [[0,.04,.04, .06],[.09,.091,.095,.07],[.21,.083,.08,.044],[.43,.14,.15,0],[.72,.109,.1,0],[1,.03,.02,-.02]],
  fins: [.29,.91].map(at => ({ kind: 'flipper', at, droop: at < .5 ? .7 : .1, shape: [[0,0],[.13,.15],[.2,.16],[.17,.06],[.09,0]] })),
};
SPECIES.octopus = {
  ...SPECIES.ammonite, shell: undefined, id: 'octopus', length: 1, pattern: 41,
  top: '#773b31', belly: '#a78365', accent: '#bd825c', freq: .58,
  body: [[0,.055,.08,-.049],[.1,.124,.113,-.016],[.22,.158,.147,.014],[.33,.132,.129,.043],[.48,.194,.168,.095],[.65,.233,.221,.12],[.83,.191,.193,.145],[.95,.098,.094,.159],[1,.013,.016,.164]],
  fins: [{kind:'tentacles', at:.04, count:8, shape:[[0,0],[.72,.065]]}],
};
SPECIES.angler = {
  ...SCHOOLS.lantern, id:'angler', length:1, pattern:42, freq:1, group:[1,2], top:'#273052', belly:'#755173',
  body:[[0,.09,.18,0],[.16,.25,.3,0],[.35,.26,.32,.02],[.64,.15,.16,0],[.85,.047,.05,0],[1,.01,.02,0]],
  fins:[...SCHOOLS.lantern.fins,{kind:'lure',at:.25,shape:[]}],
};
SPECIES.parrotfish = {
  ...SCHOOLS.tang, id:'parrotfish', length:.9, pattern:43, freq:1.6, group:[2,4],
  top:'#05ad93', belly:'#ff9686', accent:'#6a39cf',
};

// Each habitat has enough local species for every layer, including custom mixes.
export const SHOALS: Record<string, string[]> = {
  tang: 'tang clownfish butterflyfish wrasse anthias damselfish chromis bannerfish goby goatfish sweetlips snapper surgeonfish fusilier'.split(' '),
  silverside: 'silverside flyingFish needlefish bonito scad herring anchovy saury halfbeak mackerel mullet ballyhoo jack pompano'.split(' '),
  sardine: 'sardine garibaldi kelpBass perch rockfish senorita opaleye sheephead halfmoon blacksmith greenling smelt cabezon gunnel'.split(' '),
  cod: 'cod capelin char pollock haddock wolffish lumpfish sculpin cisco whitefish eelpout halibut snailfish sandLance'.split(' '),
  shrimp: 'shrimp rattail brotula cuskEel slickhead grenadier chimera hagfish beardfish prickleback cutthroatEel roughy dory oreo'.split(' '),
  lantern: 'lantern hatchetfish viperfish bristlemouth dragonfish fangtooth barreleye lightfish gulper loosejaw blackSwallower pearlEye sabertooth wolftrap'.split(' '),
};
const colours: Record<string, string[]> = {
  tang:['#ff7521','#fff4c1','#252145'], silverside:['#095dae','#c2fcff','#12b9df'],
  sardine:['#ee5917','#ffcd45','#aa3517'], cod:['#4779bf','#ecffff','#8defff'],
  shrimp:['#dc331c','#ffa04e','#ffdb96'], lantern:['#492449','#854c89','#e4b6aa'],
};
for (const [habitat, ids] of Object.entries(SHOALS)) {
  ids.forEach((id, i) => {
    if (SCHOOLS[id]) return;
    const base = i % 3 === 1 ? SCHOOLS.tang : SCHOOLS.sardine;
    const [top, belly, accent] = colours[habitat];
    SCHOOLS[id] = {
      ...base, id, top, belly, accent, pattern: habitat === 'lantern' ? 23 : 44 + i % 3,
      body: base.body.map(([u,x,y,h]) => [u,x,y * (.8 + i * .055),h + .04 * Math.sin(u * Math.PI * (1 + i % 2))]),
      freq: 1.4 + i % 4 * .35, wave: 3 + i * .2,
    };
  });
}
SCHOOLS.flyingFish.fins = [...SCHOOLS.silverside.fins, {kind:'pectoral',at:.22,shape:[[0,0],[.33,.53],[.53,.6],[.55,.28],[.26,0]]}];
SCHOOLS.shrimp = {
  ...SCHOOLS.shrimp, pattern: 47, swim: 'paddle', freq: 1.8, top: '#a45038', belly: '#bf9680', accent: '#71392d',
  body: [[0,.017,.031,.065],[.08,.058,.072,.056],[.24,.072,.093,.047],
    [.42,.065,.092,.012],[.55,.058,.082,-.016],[.7,.047,.066,-.061],[.84,.036,.046,-.116],[1,.021,.031,-.157]],
  fins: [{kind:'tentacles',at:.02,count:2,shape:[[0,0],[.64,.005]]},
    {kind:'swimmerets',at:.14,shape:[]},
    {kind:'fluke',at:.94,shape:mirror([[0,0],[.075,.07],[.13,.09],[.16,.076],[.19,.036],[.2,0]])}],
};

export const SPECIES_IDS = Object.keys(SPECIES);
