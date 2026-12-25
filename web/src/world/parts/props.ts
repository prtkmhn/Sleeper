// Things that stand in the places of the ride, sculpted and painted the way the animals are.
import type { Form } from './sculpt';
import { rider } from './props-rider';
import { REEF_PROPS } from './props-reef';
import { SKY_PROPS } from './props-sky';

export const PROPS: Record<string, () => Form> = { rider, ...REEF_PROPS, ...SKY_PROPS };
