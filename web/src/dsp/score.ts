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
