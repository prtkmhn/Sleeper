import { NOISE_COLORS } from '../../../core/modes';
import type { NoiseColor } from '../../../core/types';
import { setHush, useSession } from '../../../state/session';
import { useSettings } from '../../../state/store';
import { cap } from '../../mixer/Mixer';
import { guess, useRide, useUnit } from '../../ride/kit';
import { Bow, Sheet, Word } from '../kit';
import './sound.css';

/** What each of them is like, for people who never heard its name. */
const LIKE: Record<NoiseColor, string> = { white: 'steam', pink: 'rain', brown: 'a waterfall', green: 'leaves', blue: 'spray', violet: 'a fine hiss', grey: 'an even hush', deep: 'far thunder', soft: 'a slow breath' };
/** Steady noise that covers what is around you: which colour, and how loud. */
export function Noise() {
  useSession(); const { go } = useRide(), { hush, hushColor } = useSettings(), u = useUnit(), wide = Math.round(Math.min(330 * u, guess().x1 * .8));
  return <Sheet title="Noise" door="sound" scroll more={[{ label: 'Nature', onClick: () => go('nature') }, { label: 'Every slider', onClick: () => go('mix') }]}>
    <div className="noise"><p className="page-note">It covers the sounds around you.</p>
      <Bow name="How loud the noise is" value={hush} wide={wide} says={hush < .005 ? 'off' : String(Math.round(hush * 100))} onChange={(v) => setHush(v)} /><p className="page-note" aria-hidden="true">{hush < .005 ? 'Off' : hush < .34 ? 'Soft' : hush < .7 ? 'Clear' : 'Loud'}</p>
      <div className="noise-colours" role="group" aria-label="Noise color">{NOISE_COLORS.map((c) => { const on = hush > 0 && hushColor === c; return <Word key={c} name={cap(c)} on={on} small={LIKE[c]} onClick={() => on ? setHush(0) : setHush(hush || .5, c)}>{cap(c)}</Word>; })}</div></div>
  </Sheet>;
}
