import { heartRateSupported } from '../../../inputs/heart';
import { onPhone } from '../../../state/phone';
import { enableLocation, toggleHeart, toggleSteps, useSession } from '../../../state/session';
import { settings, useSettings } from '../../../state/store';
import { clock, condLabel, tempLabel } from '../../format';
import { Sheet } from '../kit';
import { Lines, Note, OnOff, StepBow } from '../parts';

const LOW = 40, HIGH = 90;
/** What may shape the sound: your heart, the weather, your steps, the hour. */
export function Body() {
  const s = useSession(), st = useSettings(), able = heartRateSupported(), rate = s.heartRate, weather = st.useLocation && !!s.place, now = new Date();
  const rest = (v: number) => settings.set({ restingHeartRate: Math.min(HIGH, Math.max(LOW, v)) }, true);
  return <Sheet title="Body and weather" door="calm" scroll>
    {!s.heartDevice && !weather && !s.stepsOn && <Note>Lull can follow your day. Turn on only what you like.</Note>}
    <Lines>
      <OnOff on={!!s.heartDevice} disabled={!able && !s.heartDevice} onChange={() => void toggleHeart()}
        small={s.heartDevice ? `${rate ?? '–'} beats a minute, from ${s.heartDevice}` : onPhone ? 'Read from your Apple Watch through Health.' : able ? 'From a Bluetooth chest strap or a watch that sends it.' : 'This browser can’t use Bluetooth. The iPhone app reads it from Apple Health.'}>Heart</OnOff>
      {able && <div className="line still"><b>At rest</b><i>{st.restingHeartRate}</i><small>Your pulse when you sit still</small>
        <StepBow name="Resting heart rate" value={(st.restingHeartRate - LOW) / (HIGH - LOW)} says={`${st.restingHeartRate} beats a minute`} wide={220} onChange={(v) => rest(Math.round(LOW + v * (HIGH - LOW)))} onNudge={(by) => rest(st.restingHeartRate + by)} /></div>}
      <OnOff on={weather} onChange={(on) => { if (on) void enableLocation(); else settings.set({ useLocation: false }); }}
        small={weather ? [s.weather && `${tempLabel(s.weather.temperatureC)} ${condLabel(s.weather.condition)}.`, s.sunrise !== undefined && `The sun rises at ${clock(s.sunrise)} and sets at ${clock(s.sunset!)}.`].filter(Boolean).join(' ')
          : s.place ? 'Off. What it knows of today is forgotten when you open Lull again.' : 'Uses your rough location. It never leaves this device except to ask for the weather.'}>Weather</OnOff>
      <OnOff on={s.stepsOn} onChange={() => void toggleSteps()}
        small={s.stepsOn ? s.cadence > 0 ? `${Math.round(s.cadence)} steps a minute` : 'Listening. Start to walk' : 'The song Move keeps pace with your walk or run.'}>Steps</OnOff>
      <OnOff on always small={`${clock(now.getHours() + now.getMinutes() / 60)}. Always on.`}>Time of day</OnOff>
    </Lines>
  </Sheet>;
}
