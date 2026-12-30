// Every world with a country of its own, one file each.
import type { Vista } from './kind';
import { lullaby } from './lullaby';
import { fire } from './fire';
import { hibernation } from './hibernation';
import { ice } from './ice';
import { odyssey } from './odyssey';
import { sleep } from './sleep';
import { uplift } from './uplift';
import { focus } from './focus';
import { recovery } from './recovery';
import { deeperfocus } from './deeperfocus';
import { relax } from './relax';
import { nature } from './nature';
import { study } from './study';
import { rain } from './rain';

export const VISTAS: Record<string, Vista> = {
  lullaby,
  fire, hibernation, ice, odyssey, sleep,
  uplift, focus, recovery, deeperfocus, relax, nature, study, rain,
};
