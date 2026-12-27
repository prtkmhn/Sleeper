import { useState } from 'react';
import { OCEAN_SONGS, stageFor } from '../../../core/stage';
import { SleptRow } from '../../../night/rows';
import { minutesByMode, streak, useStats, weekInsights } from '../../../state/store';
import { clock } from '../../format';
import { publicStage } from '../../sounds';
import { Sheet } from '../kit';
import { Note } from '../parts';

const DAY = 86400000;
const long = (m: number) => m < 60 ? `${m} minutes` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`;
/** How long you listened: one thin stroke for every day, and in words what stands out. */
export function Week() {
  const sessions = useStats().sessions.filter((x) => publicStage(x.mode)), [open, setOpen] = useState<number>();
  if (!sessions.length) return <Sheet title="Your week" door="calm"><div className="middle"><Note>Nothing yet. When you have listened a while, your week stands here.</Note></div></Sheet>;
  const ins = weekInsights(sessions), week = minutesByMode(sessions, Date.now() - 7 * DAY), total = Math.round(Object.values(week).reduce((a, b) => a + b, 0)), top = Math.max(1, ...ins.days), days = streak(sessions), more = ins.minutes - ins.lastWeekMinutes;
  const songs = OCEAN_SONGS.filter((id) => week[id]).sort((a, b) => week[b] - week[a]), most = Math.max(1, ...Object.values(week)), shown = open ?? ins.days.indexOf(Math.max(...ins.days)), name = (i: number) => new Date(Date.now() - (6 - i) * DAY).toLocaleDateString(undefined, { weekday: 'long' });
  const said = [
    `${days} ${days === 1 ? 'day' : 'days'} in a row, ${sessions.length} ${sessions.length === 1 ? 'time' : 'times'} in all.`,
    ins.lastWeekMinutes > 0 && more !== 0 && `${Math.abs(more)} minutes ${more > 0 ? 'more' : 'less'} than the week before.`,
    ins.usualHour !== null && `You usually begin around ${clock(ins.usualHour)}.`, ins.longest > 0 && `The longest was ${long(ins.longest)}.`,
  ].filter(Boolean);
  return <Sheet title="Your week" door="calm" scroll><div className="week-page">
    <p className="big-time">{total} min</p><p className="time-line">in seven days</p>
    <div className="days" role="group" aria-label="Minutes for each day">{ins.days.map((m, i) => <button key={i} type="button" data-on={i === shown || undefined} aria-label={`${name(i)}, ${Math.round(m)} minutes`} onClick={() => setOpen(i)} onPointerEnter={(e) => { if (e.pointerType === 'mouse') setOpen(i); }}>
      <em>{i === shown ? Math.round(m) : ''}</em><i style={{ height: `calc(${(m / top * 96).toFixed(1)} * var(--u) + 3px)` }} /><span>{ins.dayLabels[i]}</span></button>)}</div>
    {said.map((line) => <Note key={line as string}>{line}</Note>)}
    <SleptRow />
    {songs.length > 0 && <><h3 className="group-word">What you heard</h3><ul className="heard-week">{songs.map((id) => <li key={id}><span>{stageFor(id)!.name}</span><em>{Math.max(1, Math.round(week[id]))} min</em><i style={{ width: `${(week[id] / most * 100).toFixed(1)}%` }} /></li>)}</ul></>}
  </div></Sheet>;
}
