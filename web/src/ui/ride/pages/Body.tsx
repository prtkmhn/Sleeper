import { useMemo, useRef } from 'react';
import { heartRateSupported } from '../../../inputs/heart';
import { onPhone } from '../../../state/phone';
import { enableLocation, toggleHeart, toggleSteps, useSession } from '../../../state/session';
import { settings, useSettings } from '../../../state/store';
import { clock, condLabel, tempLabel } from '../../format';
import { Glyph } from '../glyphs';
import { Page, Switch, type Box, type Scene } from '../kit';
import { flat } from '../strand';
import { List } from './List';

/** The shape of one heartbeat, `d` from its middle: a small wave, the beat, a small wave. */
const PULSE = [[-.17, .04, -.11], [-.05, .018, .22], [0, .02, -1], [.05, .02, .37], [.23, .05, -.17]] as const;
export const beat = (d: number) => PULSE.reduce((s, [at, wide, high]) => s + high * Math.exp(-(((d - at) / wide) ** 2)), 0);
/** How high a beat still stands, so many beats after it came. */
const stands = (age: number) => age < 0 ? 0 : Math.min(1, age * 9) * Math.exp(-Math.max(0, age - .12) * 1.1);
const LOW = 40, HIGH = 90;

/** What may shape the sound: your heart, the weather, your steps. The line beats with a real pulse, and lies calm without one. */
export function Body() {
  const s = useSession(), st = useSettings(), able = heartRateSupported(), rate = s.heartRate, weather = st.useLocation && !!s.place;
  const heart = useRef<HTMLSpanElement>(null), pulse = useRef({ at: 0, last: 0 }), calm = useMemo(() => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  const top = (b: Box) => b.h < 480 ? 0 : Math.min((rate ? 206 : 158) * b.u, (b.y1 - b.y0) * .42);
  const scene = (t: number, box: Box): Scene => {
    const { u, w, y0 } = box, high = top(box), y = high ? y0 + high * (rate ? .42 : .20) : y0 + 6 * u, p = pulse.current, now = performance.now();
    p.at += Math.min(.1, (now - p.last) / 1000) * (rate ?? 0) / 60; p.last = now;
    if (!rate) return { lines: [{ p: flat(w, y, (q) => 3.5 * u * Math.sin(q * 9 + t * .7)), look: { plain: true, size: u, beat: .3 } }] };
    // One beat on the left, the next on the right: there is always one that comes and one that fades.
    const n = Math.floor(p.at), up = (side: number) => calm ? .8 : stands(p.at - (n % 2 === side ? n : n - 1)), a = up(0), b = up(1), size = (high ? high * .34 : 26 * u);
    if (heart.current) heart.current.style.transform = `scale(${(1 + (calm ? 0 : .16 * stands(p.at - n))).toFixed(3)})`;
    return { lines: [{ p: flat(w, y, (q) => size * (a * beat((q - .24) * 2.2) + b * beat((q - .70) * 2.2)) + 1.5 * u * Math.sin(q * 9 + t * .7), 260), look: { plain: true, size: u, beat: .5 } }] };
  };
  const rest = (by: number) => settings.set({ restingHeartRate: Math.min(HIGH, Math.max(LOW, st.restingHeartRate + by)) });
  return <Page title="Body and weather" scene={scene}>{(box) => <>
    {top(box) > 0 && <div className="body-now" style={{ top: box.y0 + top(box) * (rate ? .66 : .42), height: top(box) * (rate ? .34 : .50), right: box.w - box.x1 }}>
      {rate ? <p className="body-rate" aria-label={`${rate} beats a minute`}><span ref={heart}><Glyph name="heart" size={34 * box.u} solid /></span>{rate}</p>
        : <p className="page-note">Lull can follow your day.<br />Turn on only what you like.</p>}
    </div>}
    <List box={box} top={box.y0 + top(box) + (top(box) ? 6 : 26) * box.u}><div className="told">
      <Switch icon="heart-pulse" on={!!s.heartDevice} disabled={!able && !s.heartDevice} onChange={() => void toggleHeart()}
        small={s.heartDevice ? `${s.heartDevice} · ${rate ?? '–'} bpm` : onPhone ? 'Read from your Apple Watch through Health.' : able ? 'Connect a Bluetooth chest strap or watch that broadcasts heart rate.' : 'This browser can’t use Bluetooth. The iPhone app reads it from Apple Health.'}>Heart</Switch>
      {able && <div className="row calm-step" role="group" aria-label="Resting heart rate"><Glyph name="heart" /><span>At rest<small>Your pulse when you sit still</small></span>
        <span><button type="button" aria-label="Lower" disabled={st.restingHeartRate <= LOW} onClick={() => rest(-1)}><Glyph name="minus" size={22} /></button><b role="status">{st.restingHeartRate}</b><button type="button" aria-label="Higher" disabled={st.restingHeartRate >= HIGH} onClick={() => rest(1)}><Glyph name="plus" size={22} /></button></span></div>}
      <Switch icon="cloud-sun" on={weather} onChange={(on) => { if (on) void enableLocation(); else settings.set({ useLocation: false }); }}
        small={weather ? [s.weather && `${tempLabel(s.weather.temperatureC)} ${condLabel(s.weather.condition)}`, s.sunrise !== undefined && `sunrise ${clock(s.sunrise)}, sunset ${clock(s.sunset!)}`].filter(Boolean).join(' · ')
          : s.place ? 'Off. What it knows of today is forgotten when you open Lull again.' : 'Uses your rough location. It never leaves this device except to ask for the weather.'}>Weather</Switch>
      <Switch icon="footprints" on={s.stepsOn} onChange={() => void toggleSteps()}
        small={s.stepsOn ? s.cadence > 0 ? `${Math.round(s.cadence)} steps per minute` : 'Listening, start walking' : 'Move mode keeps pace with your walk or run. Uses the phone’s motion sensor.'}>Steps</Switch>
      <Switch icon="clock" on disabled small={`${clock(new Date().getHours() + new Date().getMinutes() / 60)} · always on`}>Time of day</Switch>
    </div></List>
  </>}</Page>;
}
