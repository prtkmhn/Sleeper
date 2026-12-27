import { useRide, type PageId } from '../../ride/kit';
import { Sheet } from '../kit';
import { Line, Lines } from '../parts';

/** What is not music, sound, time or calm: seven lines. What few people look for is behind Settings. */
export const GEAR: readonly (readonly [PageId, string, string])[] = [
  ['settings', 'Settings', 'How the sea looks and answers'],
  ['body', 'Body and weather', 'Your heart, your steps, the rain'],
  ['week', 'Your week', 'How long you listened'],
  ['help', 'How to play', 'The sea shows you every move'],
  ['output', 'Sound output', 'Where the music comes out'],
  ['feel', 'How is it?', 'Say what you love'],
  ['night', 'Dark now', 'The music plays on'],
];
export function Gear() {
  const { go } = useRide();
  return <Sheet title="More" door="calm" scroll><Lines plain>{GEAR.map(([id, word, line]) => <Line key={id} small={line} onClick={() => go(id)}>{word}</Line>)}</Lines></Sheet>;
}
