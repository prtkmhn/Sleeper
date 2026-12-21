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
