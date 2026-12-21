import type { Part } from '../../core/types';
import type { Stage } from '../../core/stage';

export const SCENERY_PLAYERS = ['kelpStalks', 'reefPulse', 'stones'] as const;
export type SceneryPlayer = typeof SCENERY_PLAYERS[number];

export function sceneryPlayer(stage: Stage | null, part: Part): SceneryPlayer | undefined {
  const member = stage?.cast.find(cast => cast.role === 'scenery' && cast.part === part);
  return SCENERY_PLAYERS.find(player => player === member?.species);
}

export const STONE_STEP = 0.31;
export const STONE_BOUNCES = 3;
export const STONE_LIFETIME = STONE_STEP * STONE_BOUNCES + 1.1;
export const NOTE_SLOTS = 4;
