import { useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import { onPhone } from '../../../state/phone';
import { setAlarm } from '../../../state/session';
import { useSettings } from '../../../state/store';
import { Page, Switch, useRide, type Box, type Scene } from '../kit';
import type { Pt } from '../strand';
import { onSide, Under, useGlide } from './time';

/** The sun rises at 3, stands highest at 7 and sets at 11. Go on, and it rises again: any hour of the day. */
export const RISE = 180, LONG = 480, DAY = 1440;
const round = (v: number, n: number) => ((v % n) + n) % n;
/** Where on its half circle the light stands, 0 left .. 1 right. */
export const sunOf = (m: number) => round(m - RISE, LONG) / LONG;
/** The time for a place on the half circle, in the same part of the day as `near`. */
export const timeOf = (q: number, near = 7 * 60) => round(RISE + Math.floor(round(near - RISE, DAY) / LONG) * LONG + q * LONG, DAY);
export const five = (m: number) => round(Math.round(m / 5) * 5, DAY);
export const sayClock = (m: number) => `${(Math.floor(m / 60) + 11) % 12 + 1}:${String(m % 60).padStart(2, '0')}`;
export const partOfDay = (m: number) => m < 240 || m >= 1320 ? 'at night' : m < 720 ? 'in the morning' : m < 1080 ? 'in the afternoon' : 'in the evening';

export interface DomePlace { x: number; foot: number; r: number; k: number }
export function domeIn(b: Box): DomePlace {
  const side = onSide(b), below = (onPhone ? 226 : 158) * b.u, high = (side ? b.y1 - 12 * b.u : b.y1 - below) - b.y0 - 18 * b.u, r = Math.min(134 * b.u, high);
  return { x: side ? b.x0 + (b.x1 - b.x0) * .31 : (b.x0 + b.x1) / 2, foot: b.y0 + 18 * b.u + r + (high - r) * (side ? 1 : .62), r, k: Math.min(1, r / (118 * b.u)) };
}
export const lightAt = (p: DomePlace, q: number): Pt => [p.x - Math.cos(Math.PI * q) * p.r, p.foot - Math.sin(Math.PI * q) * p.r];
const domeScene = (box: Box, p: DomePlace, q: number, t: number): Scene => {
  const line: Pt[] = [[-20, p.foot]], [x, y] = lightAt(p, q);
  for (let i = 0; i <= 72; i++) { const a = lightAt(p, i / 72); line.push([a[0], a[1] + 1.1 * box.u * Math.sin(i * .16 + t) * Math.sin(Math.PI * i / 72)]); }
  line.push([box.w + 20, p.foot]);
  return { lines: [{ p: line, look: { size: box.u, few: true } }], grips: [[x, y, 14 * box.u]] };
};

/** The sun over the line is the hour you wake. */
export function Alarm() {
  const { go, back, say } = useRide(), a = useSettings().alarm, glide = useGlide();
  const [m, setM] = useState(a.hour * 60 + a.minute), [raw, setRaw] = useState<number | null>(null), from = useRef<{ id: number; x: number; y: number; angle: number; m: number; moved: boolean }>(), wheel = useRef<HTMLInputElement>(null);
  const keep = (at: number, on = a.on) => setAlarm({ on, hour: Math.floor(at / 60), minute: at % 60 });
  // While it is on, a new time counts at once: nobody should sleep on because of a button.
  const take = (at: number) => { setM(at); if (a.on) keep(at); };
  const turn = (by: number) => take(five(m + by));
  const soft = sayClock(round(m - 20, DAY)), q = sunOf(raw ?? m);
  const pull = (p: DomePlace) => {
    const angle = (e: PointerEvent) => Math.atan2(e.clientY - p.foot, e.clientX - p.x);
    const end = (e: PointerEvent) => { const f = from.current; if (f?.id !== e.pointerId) return; from.current = undefined; setRaw(null); if (f.moved) take(five(f.m)); };
    return {
      onPointerDown: (e: PointerEvent) => { if (e.button !== 0 || from.current) return; from.current = { id: e.pointerId, x: e.clientX, y: e.clientY, angle: angle(e), m, moved: false }; },
      onPointerMove: (e: PointerEvent<HTMLElement>) => {
        const f = from.current;
        if (f?.id !== e.pointerId) return;
        if (!f.moved) { if (Math.hypot(e.clientX - f.x, e.clientY - f.y) < 8) return; f.moved = true; f.angle = angle(e); e.currentTarget.setPointerCapture(e.pointerId); navigator.vibrate?.(5); }
        const to = angle(e), by = Math.atan2(Math.sin(to - f.angle), Math.cos(to - f.angle)), was = five(f.m);
        // Close to the middle a small move is a big turn, so it counts for less there.
        f.angle = to; f.m = round(f.m + by / Math.PI * LONG * Math.min(1, Math.hypot(e.clientX - p.x, e.clientY - p.foot) / (p.r * .7)), DAY);
        if (five(f.m) !== was) navigator.vibrate?.(4);
        setRaw(f.m); setM(five(f.m));
      },
      onPointerUp: end, onPointerCancel: end,
      onKeyDown: (e: KeyboardEvent) => { if ((e.target as Element).matches('input')) return; const by = { ArrowUp: 5, ArrowRight: 5, ArrowDown: -5, ArrowLeft: -5, PageUp: 60, PageDown: -60 }[e.key]; if (by) { e.preventDefault(); e.stopPropagation(); turn(by); } },
    };
  };
  return <Page title="Wake me softly" live={raw !== null} right={{ icon: 'timer', label: 'Timer', onClick: () => go('timer') }}
    main={{ icon: 'check', label: 'Set', name: 'Set the alarm', onClick: () => { keep(m, true); say(`I will wake you at ${sayClock(m)} ${partOfDay(m)}`); back(); } }}
    scene={(t, box) => domeScene(box, domeIn(box), glide([q], t, raw !== null)[0], t)}>{(box) => {
    const p = domeIn(box), { u } = box, wide = Math.min(p.x - box.x0, p.r + 46 * u), [x, y] = lightAt(p, q), top = Math.max(box.y0, p.foot - p.r - 40 * u);
    return <>
      <div className="st-dawn" style={{ left: p.x - p.r * 1.7, width: p.r * 3.4, top: p.foot - p.r * 1.7, height: p.r * 1.7 }} />
      <div className="st-dome" role="slider" tabIndex={0} aria-label="Wake-up time" aria-valuemin={0} aria-valuemax={DAY - 5} aria-valuenow={m} aria-valuetext={`${sayClock(m)} ${partOfDay(m)}`}
        style={{ left: p.x - wide, width: wide * 2, top, height: p.foot - top + 8 * u, '--k': p.k } as CSSProperties} {...pull(p)}>
        <i className="st-hill-top" style={{ left: x - p.x + wide, top: y - top }} />
        <label className="st-dome-time" onClick={() => { try { wheel.current?.showPicker?.(); } catch { /* it opens by itself, or takes typed numbers */ } }}><b>{sayClock(m)}</b><span>{partOfDay(m)}</span>
          <input ref={wheel} type="time" aria-label="Type the time" value={`${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`} onChange={(e) => { const [h, min] = e.target.value.split(':').map(Number); if (!isNaN(h)) take(h * 60 + (min || 0)); }} /></label>
      </div>
      <Under box={box} place={p}>
        <Switch icon="alarm-clock" on={a.on} onChange={(on) => keep(m, on)}>Alarm</Switch>
        <p className="page-note">{onPhone
          ? `Soft music starts at ${soft}, 20 minutes early, while Lull runs. On iOS 26 or later, allow alarms: then it also rings at ${sayClock(m)}, even if Lull closes. If you stop the music early, that alarm skips today.`
          : `Soft music starts at ${soft}, 20 minutes early. Keep this browser tab open.`}</p>
      </Under>
    </>;
  }}</Page>;
}
