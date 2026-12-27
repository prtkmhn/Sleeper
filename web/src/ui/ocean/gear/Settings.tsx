import { settings, useSettings } from '../../../state/store';
import { dive, lookNow, type Look } from '../../ride/enter';
import { useRide } from '../../ride/kit';
import { askTilt, tiltNeedsAsk, tiltSupported } from '../../tilt';
import { Sheet } from '../kit';
import { Line, Lines, Note, OnOff, Pick } from '../parts';

export const LOOKS: readonly (readonly [Look, string, string])[] = [
  ['ocean', 'One ocean', 'You swim anywhere, from the deep up to the clouds'],
  ['ride', 'The ride', 'Four places, one after the other'],
  ['sea', 'The old sea', 'Lull as it was before'],
];

/** Where you are, and how the sea answers you. Changing the look keeps your song, and the way back is in the Settings of every look. */
export function Settings() {
  const { close, say } = useRide(), st = useSettings(), now = lookNow();
  // First the page goes, then the world changes behind it.
  const move = (to: Look) => { if (to === now) return; close(); window.setTimeout(() => dive(to), 200); };
  // The phone asks its own question, and only inside this tap.
  const tilt = async (on: boolean) => { if (on && tiltNeedsAsk() && await askTilt() !== 'granted') { say('Motion access is off for this site'); return; } settings.set({ tilt: on }); };
  return <Sheet title="Settings" door="calm" scroll>
    <h3 className="group-word">Where you are</h3>
    <Lines name="Where you are">{LOOKS.map(([id, name, line]) => <Line key={id} on={id === now} small={line} onClick={() => move(id)}>{name}</Line>)}</Lines>
    <h3 className="group-word">In the water</h3>
    <Lines name="In the water">
      <OnOff on={st.tips} onChange={(tips) => settings.set({ tips })} small="A hint now and then">Show new moves</OnOff>
      <OnOff on={st.breathGuide} onChange={(breathGuide) => settings.set({ breathGuide })} small="The numbers while you breathe">Breathing guide</OnOff>
      {tiltSupported() && <OnOff on={st.tilt} onChange={(on) => void tilt(on)} small="Move the phone to look around">Tilt to look</OnOff>}
    </Lines>
    <h3 className="group-word">In the old sea</h3>
    <Lines name="In the old sea">
      <OnOff on={st.easy} onChange={(easy) => settings.set({ easy })} small="Big words and the easy choices first. Off: everything in sight">Simple look</OnOff>
      <OnOff on={st.dive} onChange={(dive) => settings.set({ dive })} small="With a timer it grows dark as the time runs">The sea falls asleep with you</OnOff>
      <div className="line still"><b>Touching the sea</b><small>{st.touch === 2 ? 'Spread to go closer. Animals follow your finger at once.' : 'As it always was. Version 2 zooms like a phone.'}</small></div>
      <Pick name="Touching the sea" now={st.touch} list={[[1, 'Version 1'], [2, 'Version 2']] as const} onPick={(touch) => settings.set({ touch: touch as 1 | 2 })} />
    </Lines>
    <div className="credits"><Note>Some music is made with AI. Some is by HoliznaCC0 (public domain).</Note>
      <Note>Water rendering inspired by Maksymilian Dendura’s <a href="https://github.com/Noniv/abyssal-garden" target="_blank" rel="noreferrer">Abyssal Garden</a>.</Note></div>
  </Sheet>;
}
