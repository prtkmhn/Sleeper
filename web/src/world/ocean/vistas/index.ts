// Every world with a country of its own, one file each.
import type { Vista } from './kind';
import { lullaby } from './lullaby';
import { fire } from './fire';
import { hibernation } from './hibernation';
import { ice } from './ice';
import { odyssey } from './odyssey';
import { sleep } from './sleep';

export const VISTAS: Record<string, Vista> = {
  lullaby,
  fire, hibernation, ice, odyssey, sleep,
};
