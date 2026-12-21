import type { Stage, StageInstrument } from '../core/stage';
import type { Part } from '../core/types';

const keys: Record<string, number> = { C:0, D:2, E:4, F:5, G:7, A:9, Bb:10 };
const scales: Record<string, number[]> = {
  major:[0,2,4,5,7,9,11], minor:[0,2,3,5,7,8,10],
  'major pentatonic':[0,2,4,7,9], 'minor pentatonic':[0,3,5,7,10],
  dorian:[0,2,3,5,7,9,10], lydian:[0,2,4,6,7,9,11], mixolydian:[0,2,4,5,7,9,10],
};

export function scoreFor(stage: Stage) {
  const instruments: Partial<Record<Part, StageInstrument>> = {};
  for (const { part, instrument } of stage.cast) instruments[part] = instrument;
  const order = [...new Set([...stage.intro.order, ...stage.cast.map(c => c.part)])].filter(k => instruments[k]);
  return { instruments, order, root:48 + keys[stage.key], scale:scales[stage.scale], bpm:stage.tempo.start };
}

export function tempoAt(stage:Stage, seconds:number, scale=1, cadence?:number) {
  const t=stage.tempo;
  const progress=Math.max(0,Math.min(1,seconds/(60*(t.overMinutes ?? 1))));
  const base=t.follows && cadence ? cadence : t.start+((t.end ?? t.start)-t.start)*progress;
  return Math.max(t.min ?? 0,Math.min(t.max ?? Infinity,base*Math.max(0.8,Math.min(1.25,scale))));
}

export function breathAt(stage:Stage, seconds:number) {
  if (!stage.breath) return 0;
  const {inSeconds:a,outSeconds:b}=stage.breath;
  const t=seconds%(a+b);
  return 0.5-0.5*Math.cos(Math.PI*(t<a ? t/a : (a+b-t)/b));
}

export function subdivision(stage:Stage, index:number) {
  return 0.5 + (index%2 ? -1 : 1)*(stage.swing ?? 0);
}

// Eighth-note positions in a two-bar question. Negative space belongs to the answer.
// Each contour also supplies the top line of solo string arrangements.
export const motifs: Record<string, [number[],number[],number[],number[]]> = {
  //            calls              contour           answer slots      harmonic rhythm (degrees)
  sleep:       [[0],               [3,2,1,0],        [4,7,10],        [0,0,3,2]],
  lullaby:     [[0,3,4,8,10,12],   [4,3,2,0,1,2],    [],              [0,3,1,0]],
  hibernation: [[0],               [4,2,1,0],        [],              [0,0,3,0]],
  odyssey:     [[0,2,3,6],         [0,2,4,3],        [8,9,11,12,14], [0,1,5,4]],
  study:       [[0,3,6,10],        [2,4,5,2],        [7,11,12,15],   [0,5,1,4]],
  relax:       [[0,4,7],           [2,3,1],          [10,12],        [0,1,3,0]],
  rain:        [[0,5,12],          [4,2,1],          [],             [0,5,2,6]],
  nature:      [[0,2,5,6],         [0,1,4,2],        [8,10,11,14],   [0,6,3,0]],
  focus:       [[0,2,5,8],         [0,2,3,2],        [4,9,10,12,14], [0,3,2,1]],
  deeperfocus: [[],                [0,4,2,6],        [1,3,5,9,11,13,15],[0,2,3,6]],
  uplift:      [[0,1,4,6,7],       [0,2,4,5,7],      [9,10,12,15],   [0,3,6,0]],
  recovery:    [[0,4,10],          [3,2,0],          [],             [0,2,1,0]],
  move:        [[0,2,3,6,8,10],    [0,4,2,5,7,4],    [1,5,9,11,12,13,14,15],[0,4,5,3]],
  wake:        [[0,4,6,8],         [0,1,2,4],        [10,11,14],     [0,3,5,4]],
  ocean:       [[],                [0,2,1,0],        [],             [0,2,3,0]],
  skipping:    [[0,3,5,6],         [0,3,4,2],        [8,11,13,14],   [0,2,3,1]],
};
