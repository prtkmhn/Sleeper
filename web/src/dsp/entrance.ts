import { LAYER_NAMES, type LayerName, type ModeSpec, type Part, type SoundParams } from '../core/types';

export type { Part } from '../core/types';

// Continuous sounds take the first seat. Give rhythmic modes their pulse early,
// and let environmental modes establish the place before adding harmony.
export function entrance(mode: ModeSpec, p: SoundParams, sea: boolean): Part[] {
  const lead: Partial<Record<string, LayerName>> = {
    rain: 'rain', ocean: 'waves', fireside: 'fire', asmr: 'rain', nature: 'stream',
  };
  const first = lead[mode.id];
  const order: Part[] = [];
  if (mode.tone) order.push('tone');
  if (first && p.layers[first]) order.push(first);
  if (mode.id === 'asmr' && p.layers.vinyl) order.push('vinyl');
  for (const k of ['pad', 'pulse', 'bass', 'bells', 'arp', ...LAYER_NAMES] as LayerName[]) {
    if (p.layers[k] > 0 && !order.includes(k)) order.push(k);
  }
  if (sea) order.push('sea');
  return order;
}
