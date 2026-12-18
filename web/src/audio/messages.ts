import type { LayerTrims, ModeSpec, NoiseColor, SoundParams } from '../core/types';
import type { EngineTelemetry } from '../dsp/engine';
import type { SampleBank } from '../dsp/sampler';
import type { OceanParams } from '../dsp/ocean';

export type ToEngine =
  | { type: 'mode'; mode: ModeSpec; params: SoundParams }
  | { type: 'params'; params: SoundParams }
  | { type: 'trims'; trims: LayerTrims }
  | { type: 'volume'; volume: number }
  | { type: 'noise'; color: NoiseColor }
  | { type: 'play' }
  | { type: 'pause' }
  | { type: 'chime' }
  | { type: 'bank'; bank: SampleBank }
  | { type: 'ocean'; ocean: OceanParams }
  | { type: 'pluck'; x: number; y: number };

export type FromEngine = { type: 'telemetry'; t: EngineTelemetry; silent: boolean };

/** Shared by the AudioWorklet and the ScriptProcessor fallback. */
export function applyMessage(e: import('../dsp/engine').LullEngine, m: ToEngine): void {
  switch (m.type) {
    case 'mode': e.setMode(m.mode, m.params); break;
    case 'params': e.setParams(m.params); break;
    case 'trims': e.setTrims(m.trims); break;
    case 'volume': e.setVolume(m.volume); break;
    case 'noise': e.setNoiseColor(m.color); break;
    case 'play': e.play(); break;
    case 'pause': e.pause(); break;
    case 'chime': e.chime(); break;
    case 'bank': e.setBank(m.bank); break;
    case 'ocean': e.setOcean(m.ocean); break;
    case 'pluck': e.pluck(m.x, m.y); break;
  }
}
