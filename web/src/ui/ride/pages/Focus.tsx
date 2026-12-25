import { useState, type CSSProperties } from 'react';
import { setTimer, toggle, useSession } from '../../../state/session';
import { settings, useSettings } from '../../../state/store';
import { Page, Pill, Pills, usePull, useRide, useStep, type Box, type Scene } from '../kit';
import { flat, wave, type Pt } from '../strand';
import { clamp, clockOf, mix, onSide, Under, useGlide } from './time';

export const WORK = [15, 20, 25, 30, 45, 50, 60, 90], REST = [3, 5, 10, 15, 20];
type Lengths = readonly number[];
/** Every length is one equal step of the line. */
export const partOf = (list: Lengths, m: number) => { const i = Math.max(1, list.findIndex((v) => v >= Math.min(m, list[list.length - 1]))); return (i - 1 + clamp((m - list[i - 1]) / (list[i] - list[i - 1]))) / (list.length - 1); };
export const lengthAt = (list: Lengths, k: number) => list[Math.round(clamp(k) * (list.length - 1))];
export const nextLength = (list: Lengths, m: number, by: number) => list[clamp(Math.round(partOf(list, m) * (list.length - 1)) + by, 0, list.length - 1)];

export interface StepsPlace { x: number; base: number; low: number; high: number; deep: number }
/** Work stands high above the ground, rest lies a little below it. */
export function stepsIn(b: Box): StepsPlace {
  const { u } = b, side = onSide(b), deep = 40 * u, words = 34 * u, foot = side ? b.y1 : b.y1 - 62 * u, room = foot - words - deep - b.y0 - 18 * u, high = Math.min(290 * u, room);
  return { x: side ? b.x0 + (b.x1 - b.x0) * .33 : (b.x0 + b.x1) / 2, base: b.y0 + 18 * u + high + (room - high) * .4, low: Math.min(136 * u, high * .8), high, deep };
}
export const workTop = (p: StepsPlace, k: number) => p.base - mix(p.low, p.high, clamp(k));
export const restFloor = (p: StepsPlace, k: number) => p.base + p.deep * clamp(k);
const soft = (v: number) => { v = clamp(v); return v * v * (3 - 2 * v); };
/** Up for work, down for rest, up again. Counted from the middle, in units. */
const up = (d: number) => { const a = Math.abs(d); return soft((a - 40) / 24) * (1 - soft((a - 140) / 24)); };
const stepsLine = (w: number, p: StepsPlace, top: number, floor: number, u: number, t: number): Pt[] => {
  const o: Pt[] = [[-20, floor]];
  for (let d = -172; d <= 172; d += 2) o.push([p.x + d * u, mix(floor, top, up(d)) + 1.3 * u * Math.sin(d * .05 + t * 1.1)]);
  o.push([w + 20, floor]);
  return o;
};

type View = 'line' | 'change';
/** Work and rest by turns: the line goes up and down with them. */
export function Focus({ open = 'line' }: { open?: View }) {
  const { kind, close, say } = useRide(), s = useSession(), st = useSettings(), glide = useGlide(), [view, setView] = useState<View>(open);
  const { focusWork: work, focusBreak: rest } = st, [held, setHeld] = useState<{ part: 'work' | 'rest'; k: number } | null>(null);
  const runs = s.timerKind === 'intervals' && s.playing && s.phaseEndsAt > 0, left = Math.max(1, Math.ceil((s.phaseEndsAt - Date.now()) / 60000));
  const kw = held?.part === 'work' ? held.k : partOf(WORK, work), kr = held?.part === 'rest' ? held.k : partOf(REST, rest);
  const back = () => setView('line');
  useStep(view === 'change', back);
  const scene = (t: number, box: Box): Scene => {
    if (view === 'change') return { lines: [{ p: flat(box.w, box.y0 + 8 * box.u, wave(4 * box.u, 9, t)), look: { size: box.u, few: true } }] };
    const p = stepsIn(box), { u } = box, [a, b] = glide([kw, kr], t, !!held), top = workTop(p, a), floor = restFloor(p, b), at = (d: number) => mix(floor, top, up(d)) + 1.3 * u * Math.sin(d * .05 + t * 1.1);
    // While it runs one light goes along the part you are in, as its time goes by.
    const gone = runs ? clamp(1 - (s.phaseEndsAt - Date.now()) / 60000 / (s.onBreak ? rest : work)) : 0, d = s.onBreak ? mix(-34, 34, gone) : mix(-134, -70, gone);
    return { lines: [{ p: stepsLine(box.w, p, top, floor, u, t), look: kind === 'clouds' ? { size: 1.4 * u, plain: true } : { size: u, few: true } /* up here so long a line would carry nine clouds */ }], grips: runs ? [[p.x + d * u, at(d), 13 * u]] : [[p.x - 102 * u, at(-102), 13 * u], [p.x, at(0), 9.5 * u]] };
  };
  const start = () => {
    if (runs) { setTimer('none'); say('The music plays on.'); return; }
    if (!s.playing && !s.starting) toggle();
    setTimer('intervals'); close();
  };
  const main = runs ? { icon: 'square', label: 'Stop', name: 'Stop work and rest by turns', onClick: start } as const : { icon: 'play', label: 'Start', onClick: start } as const;
  if (view === 'change') return <Page key="change" title="Focus" main={main} left={{ icon: 'chevron-left', label: 'Back', onClick: back }} right={{ icon: 'check', label: 'Done', onClick: back }} scene={scene}>
    <div className="st-choose">
      {([['Work', WORK, work, 'focusWork'], ['Rest', REST, rest, 'focusBreak']] as const).map(([word, list, now, key]) => <section key={key} style={{ '--n': key === 'focusWork' ? 4 : 5 } as CSSProperties}>
        <h3>{word}</h3><Pills label={word + ', minutes'}>{list.map((m) => <Pill key={m} on={now === m} name={m + ' minutes'} onClick={() => settings.set({ [key]: m })}>{m}</Pill>)}</Pills></section>)}
    </div>
  </Page>;
  const ends = clockOf(new Date(s.phaseEndsAt)), now = runs ? s.onBreak ? 'rest' : 'work' : '';
  return <Page key="line" title="Focus" live={!!held} main={main} right={{ icon: 'sliders-horizontal', label: 'Change', name: 'Change how long', onClick: () => setView('change') }} scene={scene}>{(box) => {
    const p = stepsIn(box), { u } = box, floor = restFloor(p, kr), says = (d: number, y: number, m: number, word: string, small?: boolean, off?: boolean) =>
      <p className={small ? 'st-part-says rest' : 'st-part-says'} data-off={off || undefined} aria-hidden="true" style={{ left: p.x + d * u, top: y }}><b>{m}</b>{!small && <span>{word}</span>}</p>;
    return <>
      <Part box={box} name="Work" k={kw} now={work} max={90} left={p.x - 158 * u} width={118 * u} top={box.y0} bottom={p.base} length={Math.max(p.high - p.low, 190 * u)} both={p.x + 40 * u}
        set={(k) => { setHeld({ part: 'work', k }); settings.set({ focusWork: lengthAt(WORK, k) }, true); }} done={() => setHeld(null)} nudge={(by) => settings.set({ focusWork: nextLength(WORK, work, by) })} />
      <Part box={box} name="Rest" down k={kr} now={rest} max={20} left={p.x - 40 * u} width={80 * u} top={p.base - 84 * u} bottom={p.base + p.deep + 32 * u} length={130 * u}
        set={(k) => { setHeld({ part: 'rest', k }); settings.set({ focusBreak: lengthAt(REST, k) }, true); }} done={() => setHeld(null)} nudge={(by) => settings.set({ focusBreak: nextLength(REST, rest, by) })} />
      {says(-102, p.base - 22 * u, now === 'work' ? left : work, now === 'work' ? 'left' : 'work', false, now === 'rest')}{says(102, p.base - 22 * u, work, 'work', false, !!now)}
      {says(0, floor - 13 * u, now === 'rest' ? left : rest, '', true, now === 'work')}
      <p className="st-part-says rest" aria-hidden="true" data-off={now === 'work' || undefined} style={{ left: p.x, top: floor + 37 * u }}><span>{now === 'rest' ? 'left' : 'rest'}</span></p>
      <Under box={box} place={{ foot: p.base + p.deep + 18 * u, x: p.x }}><p className="page-note" role="status">{runs
        ? s.onBreak ? `Rest until ${ends}. Then ${work} minutes of work.` : `Work until ${ends}. Then ${rest} minutes of rest.`
        : `${work} minutes of work, ${rest} of rest with calmer sound, again and again. Three soft notes mark each change.`}</p></Under>
    </>;
  }}</Page>;
}
/** The piece of the line you pull: up for more work, down for more rest. */
function Part({ box, name, k, now, max, left, width, top, bottom, length, both, down, set, done, nudge }: {
  box: Box; name: string; k: number; now: number; max: number; left: number; width: number; top: number; bottom: number; length: number; /** Where the same part stands a second time. */ both?: number; down?: boolean; set(k: number): void; done(): void; nudge(by: number): void }) {
  const turn = (v: number) => down ? 1 - v : v, pull = usePull({ value: turn(k), dir: 'up', length, set: (v) => set(turn(v)), done, nudge });
  const { onKeyDown, ...touch } = pull.on, at = { top, height: bottom - top, width, borderRadius: 22 * box.u };
  return <><div className="st-part" role="slider" tabIndex={0} aria-label={name + ', minutes'} aria-orientation="vertical" aria-valuemin={0} aria-valuemax={max} aria-valuenow={now} aria-valuetext={now + ' minutes'} style={{ ...at, left }} onKeyDown={onKeyDown} {...touch} />
    {both !== undefined && <div className="st-part" aria-hidden="true" style={{ ...at, left: both }} {...touch} />}</>;
}
