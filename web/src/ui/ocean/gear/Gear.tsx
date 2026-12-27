import type { PageId } from '../../ride/kit';
import { useRide } from '../../ride/kit';
import { Sheet } from '../kit';
import { Line, Lines } from '../parts';

/** Everything that is not music, sound, time or calm, in a plain list. */
export function Gear() {
  const { go, tool, world, close } = useRide(), to = (id: string) => () => go(id as PageId);
  return <Sheet title="More" door="calm" scroll><Lines>
    <Line onClick={to('settings')} small="How the sea looks and answers">Settings</Line>
    <Line onClick={to('body')} small="Your heart, the weather, your steps">Body and weather</Line>
    <Line onClick={to('week')} small="How long you listened">Your week</Line>
    <Line onClick={to('help')} small="Every move of your hand">How to play</Line>
    <Line onClick={to('output')} small="Speaker or headphones, and is it on">Sound output</Line>
    <Line onClick={to('feel')} small="Say what you love and what you do not">How is it?</Line>
    <Line onClick={to('night')} small="The music plays on. One touch, and it is light again">Dark now</Line>
    <Line onClick={() => { close(); window.setTimeout(() => world.reach?.(1), 200); }} small="From far above, with every place">See the whole ocean</Line>
    <Line onClick={() => tool('map')} small="All the animals, zone by zone, in the old sea">The old map</Line>
  </Lines></Sheet>;
}
