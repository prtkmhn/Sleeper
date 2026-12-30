// Things that stand in the places of the ride, sculpted and painted the way the animals are.
import type { Form } from './sculpt';
import { AIR_PROPS } from './props-air';
import { rider } from './props-rider';
import { BELOW_PROPS } from './props-below';
import { CORAL_PROPS } from './props-coral';
import { DEEP_PROPS } from './props-deep';
import { KELP_PROPS } from './props-kelp';
import { MOON_PROPS } from './props-moon';
import { DREAM_PROPS } from './props-dream';
import { REEF_PROPS } from './props-reef';
import { SKY_PROPS } from './props-sky';

export const PROPS: Record<string, () => Form> = { rider, ...REEF_PROPS, ...KELP_PROPS, ...SKY_PROPS, ...AIR_PROPS, ...DEEP_PROPS, ...BELOW_PROPS, ...MOON_PROPS, ...DREAM_PROPS, ...CORAL_PROPS };
