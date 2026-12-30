import type { LayerTrims, ModeSpec, NoiseColor, SoundParams } from '../core/types';
import type { EngineTelemetry } from '../dsp/engine';
import type { SampleBank } from '../dsp/sampler';
import type { FieldSound } from '../dsp/field';
import type { NatureName } from '../core/mix';
import type { BedPlan } from '../dsp/bed';
import type { OceanParams } from '../dsp/ocean';
import type { WorldMusic } from '../dsp/composer';
import type { Lives, Parts } from '../core/voices';

export type ToEngine =
  | { type: 'mode'; mode: ModeSpec; params: SoundParams }
  | { type: 'params'; params: SoundParams }
  | { type: 'trims'; trims: LayerTrims; mix?: import('../core/mix').SongMix }
  | { type: 'parts'; parts: Parts }
  | { type: 'lives'; lives: Lives }
  | { type: 'volume'; volume: number }
  | { type: 'noise'; color: NoiseColor }
  | { type: 'hush'; level: number; color: NoiseColor }
  | { type: 'turn'; angle: number }
  | { type: 'play' }
  | { type: 'pause' }
  | { type: 'chime' }
  | { type: 'bank'; bank: SampleBank }
  | { type: 'field'; name: NatureName; sound: FieldSound | null }
  | { type: 'ocean'; ocean: OceanParams }
  | { type: 'phrase'; part: import('../core/types').Part; tap: boolean }
  | { type: 'pluck'; x: number; y: number }
  | { type: 'world'; world: WorldMusic | null }
  | { type: 'texture'; t: number }
  | { type: 'ambience'; a: number }
  | { type: 'call' }
  | { type: 'bed'; plan: BedPlan }
  | { type: 'beside'; id: string; share: number; mix?: import('../core/mix').SongMix; trims?: LayerTrims }
  | { type: 'bends'; on: boolean }
  | { type: 'conduct'; cmd: import('../core/stage').ConductCmd };

export type FromEngine = { type: 'telemetry'; t: EngineTelemetry; silent: boolean };

/** Shared by the AudioWorklet and the ScriptProcessor fallback. */
export function applyMessage(e: import('../dsp/engine').LullEngine, m: ToEngine): void {
  switch (m.type) {
    case 'mode': e.setMode(m.mode, m.params); break;
    case 'params': e.setParams(m.params); break;
    case 'trims': e.setTrims(m.trims, m.mix); break;
    case 'parts': e.setParts(m.parts); break;
    case 'lives': e.setLives(m.lives); break;
    case 'volume': e.setVolume(m.volume); break;
    case 'noise': e.setNoiseColor(m.color); break;
    case 'hush': e.setHush(m.level, m.color); break;
    case 'turn': e.setTurn(m.angle); break;
    case 'play': e.play(); break;
    case 'pause': e.pause(); break;
    case 'chime': e.chime(); break;
    case 'bank': e.setBank(m.bank); break;
    case 'field': e.setField(m.name, m.sound); break;
    case 'ocean': e.setOcean(m.ocean); break;
    case 'phrase': e.phrase(m.part, m.tap); break;
    case 'pluck': e.pluck(m.x, m.y); break;
    case 'world': e.setWorld(m.world); break;
    case 'texture': e.setTexture(m.t); break;
    case 'ambience': e.setAmbience(m.a); break;
    case 'call': e.callAnimal(); break;
    case 'bed': e.setBed(m.plan); break;
    case 'beside': e.setBeside(m.id, m.share, m.mix, m.trims); break;
    case 'bends': e.setBends(m.on); break;
    case 'conduct': e.conduct(m.cmd); break;
  }
}
