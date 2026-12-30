import { useRide } from '../../ride/kit';
import { Sheet, Word } from '../kit';

/** Five large words on the water, and the small gear in the corner. */
export function Calm() {
  const { go } = useRide();
  return <Sheet title="Calm" door="calm" gear><div className="four five">
    <Word small="The sea breathes with you" onClick={() => go('breathe')}>Breathe</Word>
    <Word small="Kind words over the music" onClick={() => go('voice')}>Voice</Word>
    <Word small="Write it, and it is gone" onClick={() => go('letgo')}>Let go</Word>
    <Word small="Music for how you feel" onClick={() => go('mood')}>Mood</Word>
    <Word small="Who carries you" onClick={() => go('mounts')}>Your animal</Word>
  </div></Sheet>;
}
