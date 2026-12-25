// Things that stand in the places of the ride, sculpted and painted the way the animals are.
import type { Form } from './sculpt';
import { rider } from './props-rider';
import { DEEP_PROPS } from './props-deep';
import { REEF_PROPS } from './props-reef';

export const PROPS: Record<string, () => Form> = { rider, ...REEF_PROPS, ...DEEP_PROPS };
