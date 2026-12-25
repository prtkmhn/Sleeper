// What the pages about sound and time share: lines you pull across, one hill you lift, and a few plain words about time.
import { useCallback, useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { timerFadeMs } from '../../../state/session';
import { clock } from '../../format';
import { Glyph } from '../glyphs';
import { usePull, type Box, type Scene } from '../kit';
import { rows, type Pt } from '../strand';
import './time.css';

export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const mix = (a: number, b: number, k: number) => a + (b - a) * k;
/** A phone on its side: the picture stands left, its words right of it. */
export const onSide = (b: Box) => b.h < 480 && b.w > b.h;

/** Heights that glide to where they belong. They live in the picture, never in React. */
export function useGlide() {
  const now = useRef<number[]>([]), last = useRef(0);
  return useCallback((goal: readonly number[], t: number, quick?: boolean) => {
    const dt = Math.min(.1, t - last.current), k = quick || dt <= 0 ? 1 : 1 - Math.exp(-dt * 9); last.current = t;
    return now.current = goal.map((g, i) => (now.current[i] ?? g) + (g - (now.current[i] ?? g)) * k);
  }, []);
}
/** A quiet word that leads somewhere. */
export const Quiet = ({ children, onClick, end, name }: { children: ReactNode; onClick(): void; /** It does something here instead of leading on. */ end?: boolean; name?: string }) =>
  <button type="button" className="st-quiet" aria-label={name} onClick={onClick}>{children}{!end && <Glyph name="chevron-right" size={17} />}</button>;

// ---- lines you pull across ----
export interface Fader { id: string; name: string; /** For a screen reader, when the name is short. */ long?: string; sign: ReactNode; /** How far along the line, 0..1. */ at: number; says: string; set(at: number): void; /** A place it likes to stop at: as the song was written. */ rest?: number }
export interface RowPlace { x0: number; x1: number; ys: number[]; step: number }
/** `n` lines, one under the other, between the title and whatever needs `foot` units below them. */
export function rowsIn({ x0, x1, y0, y1, u, w, h }: Box, n: number, foot = 0): RowPlace {
  const mid = (x0 + x1) / 2, half = Math.min((h < 480 && w > h ? 250 : 190) * u, (x1 - x0) / 2 - 52 * u), high = y1 - y0 - foot * u, head = Math.min(48 * u, high / (n + .5) * .8), low = 14 * u;
  const step = n > 1 ? Math.min(100 * u, (high - head - low) / (n - 1)) : 100 * u, top = y0 + head + (high - head - low - step * (n - 1)) * .3;
  return { x0: mid - half, x1: mid + half, ys: Array.from({ length: n }, (_, i) => top + i * step), step };
}
export const alongOf = (p: { x0: number; x1: number }, at: number) => mix(p.x0, p.x1, clamp(at));
export const atOf = (p: { x0: number; x1: number }, x: number) => clamp((x - p.x0) / (p.x1 - p.x0));
/** Waves up to the light, higher the louder it is, and flat after it. */
export const ripple = (at: number, high: number, many: number, t: number) => (q: number) => q < at ? high * Math.sin(q * many - t) * Math.min(1, (at - q) * 9) : 0;
export function rowScene(box: Box, p: RowPlace, at: readonly number[], t: number): Scene {
  const { u } = box, many = Math.PI * 2 * (p.x1 - p.x0) / (47 * u), room = Math.min(1, p.step / (92 * u));
  return {
    lines: [{ p: rows(box.w, p.x0, p.x1, p.ys.map((y, i) => ({ y, f: ripple(at[i], (2.5 + 11.5 * at[i]) * u * room, many, t * 2.4 - i) }))), look: { plain: true, size: 1.15 * u } }],
    grips: p.ys.map((y, i) => [alongOf(p, at[i]), y, 12.5 * u * Math.max(.8, room)]),
  };
}
export function Rows({ box, place, list, onLive }: { box: Box; place: RowPlace; list: readonly Fader[]; onLive(on: boolean): void }) {
  return <>{list.map((f, i) => <Row key={f.id} f={f} place={place} y={place.ys[i]} u={box.u} onLive={onLive} />)}</>;
}
function Row({ f, place, y, u, onLive }: { f: Fader; place: RowPlace; y: number; u: number; onLive(on: boolean): void }) {
  const long = place.x1 - place.x0, { step } = place, up = step * .66;
  const set = (at: number) => {
    // It holds a moment where the song was written.
    const v = f.rest !== undefined && Math.abs(at - f.rest) < .022 ? f.rest : at;
    if (v === f.at) return;
    if (v === f.rest || v === 0 || v === 1) navigator.vibrate?.(8);
    f.set(v);
  };
  const pull = usePull({ value: f.at, dir: 'across', length: long, set, nudge: (by) => f.set(clamp(Math.round(f.at * 20 + by) / 20)), tap: (e) => { if (Math.abs(e.clientX - alongOf(place, f.at)) > 30 * u) set(atOf(place, e.clientX)); } });
  useEffect(() => { if (!pull.live) return; onLive(true); return () => onLive(false); }, [pull.live, onLive]);
  return <div className="st-fader" role="slider" tabIndex={0} aria-label={f.long ?? f.name} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(f.at * 100)} aria-valuetext={f.says}
    style={{ left: place.x0 - 26 * u, width: long + 52 * u, top: y - up, height: step, fontSize: Math.min(21 * u, step * .32), '--low': step - up + Math.min(18 * u, step * .22) + 'px' } as CSSProperties} {...pull.on}>
    <span>{f.sign}{f.name}</span><b aria-hidden="true">{f.says}</b></div>;
}

// ---- the hill ----
export interface HillPlace { x: number; /** The ground, the lowest top and the highest. */ foot: number; low: number; high: number; /** How big its number may be. */ k: number }
/** The hill stands above the words that need `below` units. The number always fits inside. */
export function hillIn(b: Box, below: number): HillPlace {
  const side = onSide(b), room = (side ? b.y1 - 12 * b.u : b.y1 - below * b.u) - b.y0 - 18 * b.u, high = Math.min(330 * b.u, room), k = Math.min(1, high / (236 * b.u));
  return { x: side ? b.x0 + (b.x1 - b.x0) * .31 : (b.x0 + b.x1) / 2, foot: b.y0 + 18 * b.u + high + (room - high) * .4, low: 166 * b.u * k, high, k };
}
export const topOf = (p: HillPlace, v: number) => p.foot - mix(p.low, p.high, clamp(v));
/** One soft hill from edge to edge. */
export function hillLine(w: number, p: HillPlace, top: number, t: number, u: number): Pt[] {
  const wide = 92 * u * mix(1, p.k, .6), o: Pt[] = [[-20, p.foot]];
  for (let i = -44; i <= 44; i++) { const d = i / 44 * 2.7, x = p.x + d * wide; o.push([x, p.foot - (p.foot - top) * Math.exp(-(Math.abs(d) ** 2.15)) + 1.6 * u * Math.sin(x * .021 + t * 1.1)]); }
  o.push([w + 20, p.foot]);
  return o;
}
export function hillScene(box: Box, p: HillPlace, v: number, t: number): Scene {
  const top = topOf(p, v), { u } = box;
  return { lines: [{ p: hillLine(box.w, p, top, t, u), look: { size: u, few: true } }], grips: [[p.x, top + 1.6 * u * Math.sin(p.x * .021 + t * 1.1), 15 * u]] };
}
/** What you lift: the whole hill, wherever you take hold of it. Its number stands inside. */
export function Hill({ box, place: p, value, set, done, nudge, name, says, max, now, big, word, onLive }: {
  box: Box; place: HillPlace; value: number; set(v: number): void; done?(): void; nudge(by: number): void; name: string; says: string; now: number; max: number; big: string; word: string; onLive(on: boolean): void }) {
  const { u } = box, wide = Math.min(p.x - box.x0, 172 * u);
  const pull = usePull({ value, dir: 'up', length: Math.max(p.high - p.low, 210 * u), set, done, nudge });
  useEffect(() => { if (!pull.live) return; onLive(true); return () => onLive(false); }, [pull.live, onLive]);
  return <div className="st-hill" role="slider" tabIndex={0} aria-label={name} aria-orientation="vertical" aria-valuemin={0} aria-valuemax={max} aria-valuenow={now} aria-valuetext={says}
    style={{ left: p.x - wide, width: wide * 2, top: box.y0, height: p.foot - box.y0 }} {...pull.on}>
    <i className="st-hill-top" style={{ top: topOf(p, value) - box.y0 }} />
    <p aria-hidden="true" className={big.length > 4 ? 'st-hill-words' : undefined} style={{ '--k': p.k } as CSSProperties}><b>{big.replace('½', '')}{big.endsWith('½') && <small>½</small>}</b>{word && <span>{word}</span>}</p>
  </div>;
}
/** The words under the hill, or beside it on a phone on its side. */
export const Under = ({ box, place, children }: { box: Box; place: { foot: number; x: number }; children: ReactNode }) =>
  <div className="st-under" style={onSide(box) ? { left: mix(box.x0, box.x1, .57), right: 12 * box.u, top: box.y0, bottom: box.h - box.y1 + 34 * box.u, justifyContent: 'center' } : { top: place.foot + 20 * box.u, bottom: box.h - box.y1 }}>{children}</div>;

// ---- words about time ----
/** The number inside the hill, and the word below it. */
export function bigMinutes(m: number): [string, string] {
  const h = Math.floor(m / 60), rest = m % 60;
  if (m < 120) return [String(m), m === 1 ? 'minute' : 'minutes'];
  return [rest === 30 ? `${h}½` : rest ? `${h}:${String(rest).padStart(2, '0')}` : String(h), 'hours'];
}
/** 11:40 pm, so many minutes from now. */
export const clockIn = (minutes: number, now = Date.now()) => clockOf(new Date(now + minutes * 60000));
export const clockOf = (d: Date) => clock(d.getHours() + d.getMinutes() / 60).toLowerCase();
/** How the end sounds, as the timer really does it. */
export function fadeWords(mode: string, minutes: number, journey?: boolean): string {
  const s = Math.round((journey ? 30_000 : timerFadeMs(mode, minutes)) / 1000);
  return s < 60 ? `The last ${s} seconds fade out.` : s < 120 ? 'The last minute fades out.' : `The last ${Math.round(s / 60)} minutes fade out.`;
}
