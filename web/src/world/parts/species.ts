// The animals of Lull's sea, each described as a body shape, fins, a way of swimming and a skin pattern.
// Every body is lofted from these numbers in creatures.ts; nothing is loaded from a model file.
// Body coordinates: x runs from head (+L/2) to tail (-L/2), y is up, z is the animal's right side.
// `body` lists stations along the body: [u (0 head .. 1 tail), half width, half height, centre lift], in body lengths.

import { REEF_SURFACE_SPECIES } from './species-reef-surface';

export type SwimStyle = 'vertical' | 'lateral' | 'wing' | 'paddle' | 'drift';
export type FinKind = 'dorsal' | 'anal' | 'caudal' | 'fluke' | 'pectoral' | 'flipper' | 'foil' | 'tusk' | 'horns' | 'claw' | 'tentacles' | 'lure' | 'cephalic' | 'swimmerets' | 'fangs';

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
      { kind: 'pectoral', at: 0.26, shape: [[0, 0], [.013,.049],[.036,.102],[.076,.147],[.096,.152],[.088,.092],[.066,.032],[.055,0]], droop: .85, sweep: .54 },
      { kind: 'fluke', at: .948, shape: [[0,0],[.021,.068],[.051,.132],[.101,.176],[.111,.18],[.088,.119],[.078,.046],[.059,0]] },
    ],
    swim: 'vertical', freq: .28, amp: .062, wave: 3.1, speed: 2.6, pattern: 6,
    top: '#203d59', belly: '#738999', accent: '#92acc7', group: [1, 1],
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
    id: 'spermWhale', length: 15, flat: .15, section: .72,
    body: [[0,.067,.066,.035],[.009,.086,.092,.034],[.043,.099,.102,.028],[.18,.106,.103,.02],
      [.29,.109,.107,.014],[.36,.107,.114,.004],[.47,.096,.102,-.004],[.6,.076,.078,-.005],
      [.677,.058,.073,.009],[.72,.049,.053,0],[.815,.032,.039,-.003],[.934,.014,.024,0],[1,.014,.009,0]],
    fins: [
      { kind: 'dorsal', at: .619, shape: [[0,-.006],[.032,.019],[.058,.036],[.068,.033],[.088,.004],[.116,-.024]] },
      { kind: 'pectoral', at: .331, shape: [[0,0],[.002,.056],[.018,.099],[.041,.118],[.058,.113],[.07,.064],[.059,0]], droop: .64, sweep: .51 },
      { kind: 'fluke', at: .936, shape: [[0,0],[.018,.079],[.072,.17],[.132,.208],[.142,.195],[.124,.126],[.115,.048],[.086,0]] },
    ],
    swim: 'vertical', freq: .37, amp: .067, wave: 3.12, speed: 2.0, pattern: 13,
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
      { kind: 'flipper', at: 0.22, shape: [[0, 0], [0.04, 0.12], [0.1, 0.38], [0.15, 0.5], [0.16, 0.48], [0.12, 0.25], [0.1, 0.06], [0.08, 0]], droop: 0.39, sweep: 0.72 },
      { kind: 'flipper', at: 0.8, shape: [[0, 0], [0.04, 0.06], [0.09, 0.12], [0.1, 0.1], [0.07, 0]], droop: 0.1, sweep: 1.2 },
    ],
    swim: 'paddle', freq: 0.3, amp: 0.4, wave: 0.5, speed: 0.9, pattern: 8,
    top: '#354f29', belly: '#b1ad61', accent: '#172c23', group: [1, 2],
  },
  mola: {
    id: 'mola', length: 2.2,
    body: [[0,.009,.017,-.058],[.033,.055,.082,-.036],[.12,.088,.274,-.009],[.29,.093,.397,-.003],[.52,.077,.391,.002],[.73,.048,.321,.01],[.89,.03,.216,.008],[1,.021,.125,.005]],
    fins: [
      { kind: 'dorsal', at: 0.64, shape: [[0,0],[.017,.12],[.072,.28],[.143,.46],[.171,.495],[.18,.46],[.18,.35],[.206,.21],[.29,0]] },
      { kind: 'anal', at: 0.64, shape: [[0,0],[.017,.12],[.072,.28],[.143,.46],[.171,.495],[.18,.46],[.18,.35],[.206,.21],[.29,0]] },
      { kind: 'caudal', at: 0.98, shape: [[0,.145],[.039,.128],[.051,.092],[.042,.061],[.061,.028],[.053,0],[.06,-.03],[.04,-.066],[.047,-.093],[.025,-.124],[0,-.133]] },
      { kind: 'pectoral', at: 0.32, shape: [[0, 0], [0.03, 0.04], [0.06, 0.05], [0.05, 0]], droop: 0.2, sweep: 0.2 },
    ],
    swim: 'drift', freq: 0.5, amp: 0.02, wave: 1.0, speed: 0.6, pattern: 10,
    top: '#27363f', belly: '#798782', accent: '#647170', group: [1, 1],
  },
  sailfish: {
    id: 'sailfish', length: 2.9,
    body: [[0, 0.003, 0.003, 0], [0.16, 0.008, 0.008, 0], [0.2, 0.03, 0.035, 0], [0.3, 0.05, 0.065, 0.004], [0.5, 0.05, 0.065, 0.004],
      [0.7, 0.035, 0.045, 0], [0.86, 0.015, 0.02, 0], [1, 0.005, 0.006, 0]],
    fins: [
      { kind: 'dorsal', at: 0.26, shape: [[0, 0], [0.02, 0.18], [0.08, 0.245], [0.18, 0.27], [0.3, 0.22], [0.36, 0.08], [0.4, 0]] },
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
  body: [[0,.029,.026,.009],[.024,.055,.046,.007],[.055,.071,.061,.014],[.095,.085,.081,.023],
    [.14,.087,.083,.021],[.197,.078,.074,.008],[.232,.087,.083,.004],[.314,.111,.106,.003],
    [.47,.126,.116,-.004],[.64,.111,.096,-.008],[.77,.072,.057,-.013],[.88,.045,.032,-.018],[1,.012,.01,-.019]],
  freq:1.04,
  fins: [
    {kind:'flipper',at:.279,droop:.85,sweep:.51,shape:[[0,0],[.005,.064],[.031,.131],[.056,.193],[.084,.173],[.108,.131],[.094,.068],[.08,0]]},
    {kind:'flipper',at:.871,droop:.09,sweep:.89,shape:[[0,0],[.013,.061],[.036,.138],[.064,.177],[.086,.164],[.091,.133],[.124,.145],[.103,.06],[.088,0]]},
  ],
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

// The first six species in each habitat live there even with a sparse mix.
export const SHOALS: Record<string, string[]> = {
  tang: 'tang clownfish butterflyfish angelfish wrasse goby anthias damselfish chromis bannerfish goatfish sweetlips snapper surgeonfish fusilier'.split(' '),
  silverside: 'silverside flyingFish herring anchovy mackerel needlefish bonito scad saury halfbeak mullet ballyhoo jack pompano'.split(' '),
  sardine: 'sardine garibaldi kelpBass rockfish sheephead senorita perch opaleye halfmoon blacksmith greenling smelt cabezon gunnel'.split(' '),
  cod: 'cod halibut lumpfish char wolffish capelin pollock haddock sculpin cisco whitefish eelpout snailfish sandLance'.split(' '),
  shrimp: 'shrimp rattail cuskEel chimera dory roughy brotula slickhead grenadier hagfish beardfish prickleback cutthroatEel oreo'.split(' '),
  lantern: 'lantern hatchetfish viperfish dragonfish gulper barreleye bristlemouth fangtooth lightfish loosejaw blackSwallower pearlEye sabertooth wolftrap'.split(' '),
};

type Profile = 'disc' | 'angel' | 'oval' | 'clown' | 'wrasse' | 'goby' | 'silver' | 'sprat' | 'needle' | 'mackerel'
  | 'bass' | 'rockfish' | 'cod' | 'flatfish' | 'round' | 'eel' | 'rattail' | 'chimera' | 'hatchet' | 'fang' | 'gulper' | 'barrel';

interface FishProfile {
  // Width, height and lift at the nose, head, shoulder, waist and tail root.
  section: [number,number,number][];
  dorsal: [number,number][];
  tail: 'fork' | 'fan' | 'point';
}

const profiles: Record<Profile,FishProfile> = {
  disc: {section:[[.008,.02,0],[.04,.13,0],[.054,.245,0],[.039,.174,0],[.013,.039,0]], dorsal:[[0,0],[.07,.105],[.16,.11],[.47,0]],tail:'fan'},
  angel:{section:[[.009,.024,-.02],[.04,.12,0],[.054,.218,0],[.038,.138,0],[.011,.033,0]], dorsal:[[0,0],[.07,.15],[.24,.35],[.35,.47],[.34,.17],[.49,0]],tail:'fan'},
  oval:{section:[[.012,.022,0],[.05,.10,0],[.082,.173,0],[.056,.139,0],[.016,.037,0]], dorsal:[[0,0],[.04,.066],[.17,.093],[.43,.04],[.48,0]],tail:'fan'},
  clown:{section:[[.018,.04,0],[.081,.09,0],[.105,.135,0],[.069,.105,0],[.02,.039,0]],dorsal:[[0,0],[.07,.078],[.2,.09],[.39,.043],[.44,0]],tail:'fan'},
  wrasse:{section:[[.006,.016,-.007],[.042,.052,.007],[.056,.081,0],[.039,.059,0],[.016,.024,0]],dorsal:[[0,0],[.08,.037],[.25,.056],[.5,.03],[.56,0]],tail:'fan'},
  goby:{section:[[.039,.027,-.012],[.102,.064,0],[.09,.067,0],[.049,.044,0],[.014,.025,0]],dorsal:[[0,0],[.035,.092],[.11,.08],[.17,0],[.27,.051],[.44,.027],[.49,0]],tail:'fan'},
  silver:{section:[[.01,.015,0],[.044,.051,0],[.052,.089,.005],[.033,.061,0],[.013,.019,0]],dorsal:[[0,0],[.08,.082],[.13,.045],[.22,0]],tail:'fork'},
  sprat:{section:[[.006,.009,-.012],[.024,.033,.002],[.032,.052,0],[.02,.043,0],[.008,.009,0]],dorsal:[[0,0],[.07,.046],[.13,.032],[.18,0]],tail:'fork'},
  needle:{section:[[.004,.006,-.025],[.012,.014,-.02],[.034,.044,0],[.035,.048,0],[.008,.009,0]],dorsal:[[0,0],[.35,.013],[.4,.062],[.48,.04],[.53,0]],tail:'fork'},
  mackerel:{section:[[.005,.012,0],[.045,.049,.006],[.063,.071,0],[.042,.056,0],[.008,.009,0]],dorsal:[[0,0],[.075,.09],[.127,.08],[.18,0],[.3,.041],[.43,0]],tail:'fork'},
  bass:{section:[[.021,.034,-.008],[.072,.082,.008],[.093,.114,0],[.063,.092,0],[.019,.038,0]],dorsal:[[0,0],[.035,.093],[.096,.139],[.173,.065],[.29,.053],[.52,0]],tail:'fan'},
  rockfish:{section:[[.025,.045,0],[.087,.124,.017],[.102,.154,.014],[.059,.082,0],[.015,.026,0]],dorsal:[[0,0],[.038,.137],[.085,.098],[.115,.121],[.16,.085],[.21,.095],[.42,.028],[.47,0]],tail:'fan'},
  cod:{section:[[.022,.027,-.024],[.081,.079,0],[.091,.111,.005],[.06,.079,0],[.018,.03,0]],dorsal:[[0,0],[.05,.086],[.13,.08],[.18,0],[.24,.068],[.3,0],[.37,.034],[.48,0]],tail:'fan'},
  flatfish:{section:[[.034,.01,0],[.18,.024,0],[.253,.03,0],[.146,.025,0],[.032,.012,0]],dorsal:[[0,0],[.04,.035],[.21,.045],[.46,.04],[.59,0]],tail:'fan'},
  round:{section:[[.02,.028,-.012],[.108,.14,.022],[.145,.178,.024],[.09,.12,0],[.026,.04,0]],dorsal:[[0,0],[.085,.08],[.15,.068],[.29,0]],tail:'fan'},
  eel:{section:[[.023,.022,0],[.044,.036,0],[.04,.044,.001],[.028,.029,0],[.011,.009,0]],dorsal:[[0,0],[.05,.025],[.19,.031],[.4,.028],[.66,.005]],tail:'point'},
  rattail:{section:[[.012,.025,-.023],[.08,.078,0],[.073,.087,.01],[.025,.036,0],[.004,.005,0]],dorsal:[[0,0],[.043,.125],[.09,.145],[.15,.031],[.54,.008],[.59,0]],tail:'point'},
  chimera:{section:[[.01,.024,-.019],[.085,.072,0],[.084,.088,0],[.034,.044,0],[.004,.004,0]],dorsal:[[0,0],[.044,.145],[.078,.15],[.11,.02],[.51,0]],tail:'point'},
  hatchet:{section:[[.008,.049,-.016],[.026,.147,-.033],[.034,.209,-.071],[.018,.076,.008],[.006,.017,.028]],dorsal:[[0,0],[.065,.101],[.092,.046],[.17,0]],tail:'fork'},
  fang:{section:[[.013,.043,-.009],[.05,.071,.002],[.043,.054,0],[.022,.026,.002],[.008,.012,0]],dorsal:[[0,0],[.39,.026],[.48,.051],[.54,0]],tail:'fork'},
  gulper:{section:[[.025,.083,-.035],[.10,.15,-.045],[.075,.11,-.026],[.021,.026,0],[.005,.006,0]],dorsal:[[0,0],[.33,.019],[.54,0]],tail:'point'},
  barrel:{section:[[.014,.037,.014],[.074,.091,.027],[.073,.078,.015],[.037,.051,0],[.013,.017,0]],dorsal:[[0,0],[.13,.051],[.22,.046],[.32,0]],tail:'fork'},
};

type Stock = [Profile, number, string, string, string];
const stock: Record<string,Stock> = {
  tang:['oval',48,'#1944b2','#466cce','#edc640'], clownfish:['clown',49,'#e16b23','#eea766','#e9e6d7'],
  butterflyfish:['disc',50,'#e6b838','#e1cc73','#252530'], angelfish:['angel',51,'#677677','#b4b7a6','#222a34'],
  wrasse:['wrasse',52,'#50815a','#d2948c','#ae4e71'], goby:['goby',54,'#787264','#d5b48e','#514250'],
  anthias:['silver',52,'#aa3f59','#e6a963','#d05888'], damselfish:['oval',54,'#233d78','#7284a3','#4e5bb4'],
  chromis:['silver',52,'#69a487','#b1bf9d','#3b897d'], bannerfish:['angel',51,'#e6d9a5','#e8e1c6','#2e2e36'],
  goatfish:['bass',52,'#ac572f','#d9be9a','#6f382d'], sweetlips:['clown',51,'#655349','#c6ae89','#362e32'],
  snapper:['bass',54,'#88413f','#bd8578','#dda792'], surgeonfish:['disc',48,'#3b716e','#8ca79a','#dad37f'],
  fusilier:['silver',52,'#475d8e','#9bb8bd','#d4bd52'],
  silverside:['silver',53,'#435e66','#bac8c6','#c4d2cf'], flyingFish:['sprat',53,'#354f67','#91afba','#a8c5cb'],
  herring:['silver',53,'#5d655b','#c6c8ae','#dde1ca'], anchovy:['sprat',53,'#596f71','#c4dbd9','#c8e0d9'],
  mackerel:['mackerel',55,'#596f43','#b4baa5','#263e36'], needlefish:['needle',53,'#4d715c','#b1c5af','#8bb096'],
  bonito:['mackerel',55,'#334e67','#b0bfc4','#2a3a4c'], scad:['silver',53,'#60755b','#adbda7','#bba754'],
  saury:['needle',53,'#466375','#afc0c0','#a3b3bb'], halfbeak:['needle',52,'#6d817e','#a9c0ac','#ad6443'],
  mullet:['cod',53,'#676b62','#b6b8a2','#9ea78c'], ballyhoo:['needle',53,'#526258','#bbc1a2','#e68856'],
  jack:['mackerel',53,'#48595c','#b4beb4','#d0aa54'], pompano:['disc',53,'#586c76','#c3c4ac','#d0bf70'],
  sardine:['silver',53,'#3d5861','#a8adab','#d2cfbd'], garibaldi:['round',52,'#b94316','#e47b2c','#cf5921'],
  kelpBass:['bass',54,'#666546','#b2a77d','#433b2b'], rockfish:['rockfish',54,'#814a3b','#bb8e6d','#482e35'],
  sheephead:['wrasse',51,'#733637','#a56158','#2d3039'], senorita:['needle',52,'#9a7848','#c1bc7f','#65563c'],
  perch:['bass',55,'#6d7854','#b3b590','#514d36'], opaleye:['oval',54,'#57634b','#949a73','#c6c288'],
  halfmoon:['disc',53,'#547071','#a4ab94','#5d7d79'], blacksmith:['oval',54,'#384b63','#7e8792','#292d3c'],
  greenling:['wrasse',54,'#5b6e52','#a1a87e','#ab6745'], smelt:['sprat',53,'#54645e','#b9c3b0','#a2ab75'],
  cabezon:['goby',54,'#756954','#ad9a79','#413d30'], gunnel:['eel',55,'#786747','#b3a37f','#403c35'],
  cod:['cod',54,'#74765f','#babaa7','#5c5948'], halibut:['flatfish',56,'#777363','#b7b1a0','#575345'],
  lumpfish:['round',54,'#536d71','#88a1a0','#364d59'], char:['wrasse',57,'#425a58','#c5835c','#d3ac87'],
  wolffish:['eel',55,'#525969','#8d929a','#363b48'], capelin:['sprat',53,'#598275','#aebdb4','#bed0c0'],
  pollock:['cod',53,'#5a685f','#9da9a2','#8a9b88'], haddock:['cod',54,'#686876','#aeb3ba','#292b38'],
  sculpin:['goby',54,'#615b50','#aa9272','#34393a'], cisco:['silver',53,'#54717b','#b0c5c8','#b3bdba'],
  whitefish:['silver',53,'#6c796f','#c1c5b3','#c3cbb9'], eelpout:['eel',54,'#777363','#9d8b6a','#554b3f'],
  snailfish:['rattail',52,'#82878b','#b9ac9f','#867c88'], sandLance:['needle',53,'#53736b','#b2c19d','#9aab83'],
  rattail:['rattail',54,'#756673','#b0a0a5','#5b4a56'], cuskEel:['eel',54,'#a46a57','#bea28e','#805347'],
  chimera:['chimera',54,'#7b786e','#ad9b8e','#514b52'], dory:['disc',54,'#938b65','#b3a681','#3e3e3e'],
  roughy:['bass',54,'#ad552f','#d39468','#6e473a'], brotula:['eel',54,'#8d6e62','#b49a89','#5c554c'],
  slickhead:['silver',53,'#534d52','#968789','#77686f'], grenadier:['rattail',54,'#817a68','#a5a18c','#655651'],
  hagfish:['eel',52,'#796c76','#b4a2a6','#927d8b'], beardfish:['silver',54,'#9e7456','#c6ab85','#71594d'],
  prickleback:['eel',55,'#6b4837','#a79675','#464344'], cutthroatEel:['eel',58,'#6f5150','#a48980','#a36654'],
  oreo:['oval',54,'#6c6069','#a49c9b','#524553'],
  hatchetfish:['hatchet',53,'#576973','#bcc4be','#d8dbcb'], viperfish:['fang',58,'#334650','#777d83','#b1c9bc'],
  dragonfish:['eel',58,'#403d56','#6a5e73','#c28a92'], gulper:['gulper',58,'#403c50','#74556c','#a68595'],
  barreleye:['barrel',59,'#394b4f','#758a82','#a5b796'], bristlemouth:['fang',58,'#564449','#805b5d','#d5a991'],
  fangtooth:['gulper',54,'#6e554c','#a7806a','#503e38'], lightfish:['sprat',58,'#505b65','#8c989a','#b9b4a0'],
  loosejaw:['fang',58,'#4c3e48','#876a70','#e49283'], blackSwallower:['gulper',54,'#4a4150','#827283','#54475f'],
  pearlEye:['barrel',59,'#4a6264','#8f9e99','#b1c5bb'], sabertooth:['fang',58,'#62616b','#a39699','#b89c9f'],
  wolftrap:['gulper',58,'#685362','#967d84','#ac9594'],
};

for (const [id,[profile,pattern,top,belly,accent]] of Object.entries(stock)) {
  const {section,dorsal,tail} = profiles[profile];
  const stations = [0,.15,.36,.66,.89];
  const fins: FinSpec[] = [{kind:'dorsal',at:.23,shape:dorsal},
    {kind:'anal',at:.6,shape:[[0,0],[.055,.043],[.129,.026],[.18,0]]}];
  if (tail !== 'point') fins.push({kind:'caudal',at:.9,shape:tail === 'fork' ? FISH_TAIL : [[0,.024],[.085,.084],[.126,.077],[.151,.035],[.158,0],[.151,-.035],[.126,-.077],[.085,-.084],[0,-.024]]});
  if (profile === 'angel') fins[1] = {kind:'anal',at:.33,shape:[[0,0],[.08,.14],[.27,.32],[.39,.43],[.35,.12],[.49,0]]};
  if (profile === 'flatfish') fins.splice(0,fins.length,{kind:'foil',at:.17,shape:mirror([[0,0],[.13,.20],[.26,.26],[.44,.22],[.59,.12],[.68,0]])});
  if (id === 'flyingFish' || id === 'chimera') fins.push({kind:'pectoral',at:.25,shape:[[0,0],[.23,.32],[.47,.5],[.51,.24],[.26,.04]],droop:.17,sweep:.65});
  if (id === 'viperfish') fins.push({kind:'fangs',at:.07,shape:[]});
  if (id === 'herring') fins[0] = {kind:'dorsal',at:.38,shape:[[0,0],[.035,.092],[.086,.07],[.16,0]]};
  if (id === 'anchovy') fins[0] = {kind:'dorsal',at:.39,shape:[[0,0],[.055,.037],[.096,.028],[.13,0]]};
  const proportions = id === 'herring' ? [1.15,1.17] : id === 'anchovy' ? [.81,.89] : [1,1];
  SCHOOLS[id] = {...SCHOOLS.sardine, id, pattern, top, belly, accent, fins,
    body:[...section.map(([w,h,y],i): Species['body'][number] => [stations[i],w*proportions[0],h*proportions[1],id==='anchovy' && i===0 ? -.023 : y]), [1,.004,.005,0]],
    freq:profile === 'eel' ? 1.75 : 2.6, amp:profile === 'eel' ? .14 : .065,
    wave:profile === 'eel' ? 7.8 : 4.2,
  };
}

export function habitatShoals(schoolKind: string, controls: number): string[] {
  const native = SHOALS[schoolKind];
  return native ? native.slice(0, Math.max(6, controls)) : [];
}

SCHOOLS.shrimp = {
  ...SCHOOLS.sardine, id: 'shrimp', pattern: 47, swim: 'paddle', freq: 1.8, top: '#a45038', belly: '#bf9680', accent: '#71392d',
  body: [[0,.017,.031,.065],[.08,.058,.072,.056],[.24,.072,.093,.047],
    [.42,.065,.092,.012],[.55,.058,.082,-.016],[.7,.047,.066,-.061],[.84,.036,.046,-.116],[1,.021,.031,-.157]],
  fins: [{kind:'tentacles',at:.02,count:2,shape:[[0,0],[.64,.005]]},
    {kind:'swimmerets',at:.14,shape:[]},
    {kind:'fluke',at:.94,shape:mirror([[0,0],[.075,.07],[.13,.09],[.16,.076],[.19,.036],[.2,0]])}],
};

const drifting = (id:string, pattern:number, top:string, accent:string): Species => ({
  ...SPECIES.mola, id, pattern, top, accent, belly:'#ffcedd', fins:[], length:1, swim:'drift', freq:.42, speed:.32,
});
SPECIES.combJelly=drifting('combJelly',77,'#3757bb','#ffabfc');
SPECIES.babyHumpback={
  ...SPECIES.humpback,id:'babyHumpback',length:4.7,top:'#394772',belly:'#c3c4e6',freq:.54,amp:.066,
  fins:REEF_SURFACE_SPECIES.humpback.fins,
  body:[[0,.032,.022,-.016],[.06,.081,.051,-.01],[.16,.109,.085,-.002],[.31,.125,.118,0],
    [.48,.119,.114,-.005],[.65,.074,.074,0],[.81,.039,.041,0],[1,.017,.018,.002]],
};
SPECIES.jelly = drifting('jelly',70,'#955eed','#ff98cf');
SPECIES.siphonophore = drifting('siphonophore',71,'#29227c','#76bdff');
SPECIES.anemone = drifting('anemone',72,'#902457','#ffae85');
SPECIES.fireflySquid = {
  ...drifting('fireflySquid',73,'#472575','#23cdff'),
  body:[[0,.008,.01,0],[.07,.076,.074,0],[.28,.1,.093,0],[.49,.08,.08,0],[.52,.052,.05,0],[.59,.08,.074,0],[.66,.046,.048,0],[1,.002,.001,.01]],
  fins:[{kind:'pectoral',at:.02,shape:[[0,0],[.09,.13],[.18,.14],[.32,0]],droop:0,sweep:.1}],
};
SPECIES.seal.top='#536170';
SPECIES.seal.belly='#c6d3d2';
SPECIES.seaLion={...SPECIES.seal,id:'seaLion',pattern:74,top:'#483428',belly:'#c59766',
  body:[[0,.024,.028,.014],[.035,.044,.039,.014],[.077,.058,.052,.024],[.116,.071,.072,.036],
    [.154,.073,.076,.034],[.22,.081,.085,.021],[.29,.102,.103,.014],[.365,.118,.122,0],
    [.47,.112,.112,-.004],[.61,.091,.09,-.012],[.77,.063,.058,-.018],[.927,.036,.028,-.018],[1,.01,.012,-.02]],
  freq:.79,
  fins:[{kind:'flipper',at:.293,sweep:.42,droop:.54,shape:[[0,0],[.001,.066],[.013,.148],[.038,.231],
    [.079,.309],[.11,.347],[.123,.336],[.125,.269],[.115,.183],[.12,.068],[.098,0]]},SPECIES.seal.fins[1]]};
SPECIES.seaOtter={...SPECIES.seal,id:'seaOtter',pattern:75,top:'#523325',belly:'#34231d',freq:.68,
  body:[[0,.042,.034,.138],[.036,.077,.052,.141],[.078,.108,.079,.143],[.13,.112,.082,.134],
    [.166,.097,.072,.115],[.226,.08,.073,.065],[.304,.106,.098,.024],[.434,.127,.12,.005],
    [.595,.135,.126,-.003],[.713,.11,.094,-.01],[.79,.069,.056,-.028],[.848,.047,.038,-.039],
    [.95,.031,.025,-.06],[1,.022,.017,-.069]],
  fins:[{kind:'flipper',at:.725,sweep:.91,droop:.17,shape:[[0,0],[.012,.1],[.048,.17],[.07,.176],
    [.088,.149],[.106,.144],[.119,.123],[.089,.049],[.065,0]]}]};
SPECIES.batRay={...SPECIES.eagleRay,id:'batRay',pattern:76,top:'#312836',freq:.43,section:1.08,
  body:[[0,.057,.03,.014],[.055,.128,.052,.011],[.113,.242,.068,.008],[.207,.59,.085,.004],
    [.3,.817,.078,.004],[.354,.611,.066,0],[.435,.279,.051,-.004],[.515,.094,.034,-.006],[.58,.012,.013,-.009],[1,.003,.003,-.03]]};
SPECIES.garibaldi={...SCHOOLS.garibaldi,top:'#ff6708',belly:'#ffb327'};
SPECIES.rockfish={...SCHOOLS.rockfish,top:'#983a20'};
// Round 5: the Reef and Surface species (their own file) go last, so they override earlier stand-ins like parrotfish.
Object.assign(SPECIES, REEF_SURFACE_SPECIES);
export const SPECIES_IDS = Object.keys(SPECIES);

