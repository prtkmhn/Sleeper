import type { ReactNode } from 'react';
import { mixFor } from '../core/mix';
import { soundingModeId, useSession } from '../state/session';
import { useSettings } from '../state/store';
import { tempLabel } from './format';
import { Gear, Globe, Headphones, Heart, Sensors, Smile } from './icons';
import { NOISE_ICON, PIECE_ICON } from './mixer/sounds';
import { Sheet } from './Sheet';
import { tiltSupported } from './tilt';

const line = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
const draw = (d: string, more?: ReactNode) => <svg viewBox="0 0 24 24" aria-hidden="true" {...line}><path d={d} />{more}</svg>;
export const MixIcon = () => draw('M2 16c3.2 0 3.8-8.5 7-8.5S12.8 16 16 16s3-3.5 6-3.5M4.5 20h15', <circle cx="9" cy="3.8" r="1.7" fill="currentColor" stroke="none" />);
/** The keeper of the tools: an octopus, an arm for everything, sitting on its drop with the tips over the rim. */
export const ToolsIcon = () => <svg className="octo" viewBox="0 0 48 48" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="3.7" strokeLinecap="round">
  <path className="arm" d="M16 27C15 33.5 10 36 6.2 33.4 3.6 31.500 4.800 27.800 7.800 28.600" /><path className="arm" d="M32 27C33 33.500 38 36 41.800 33.400 44.400 31.500 43.200 27.800 40.200 28.600" />
  <path className="arm" d="M19.500 28C19.500 35.500 17 39.500 12.500 41.500" /><path className="arm" d="M28.500 28C28.500 35.500 31 39.500 35.500 41.500" /><path className="arm" d="M24 28C24 35 25.200 38.500 23 44" />
  <path d="M24 4.500C15.500 4.500 10.600 10.600 10.600 17.600 10.600 22.600 13.300 25 14.300 29.500H33.700C34.700 25 37.400 22.600 37.400 17.600 37.400 10.600 32.500 4.500 24 4.500Z" fill="currentColor" stroke="none" />
  <g className="eyes" fill="#0a2b3a" stroke="none"><ellipse cx="19" cy="20.500" rx="2.300" ry="2.900" /><ellipse cx="29" cy="20.500" rx="2.300" ry="2.900" /></g>
</svg>;

export type ToolId = 'breathe' | 'letgo' | 'draw' | 'mix' | 'noise' | 'mood' | 'favorite' | 'day' | 'tilt' | 'output' | 'map' | 'help' | 'journey' | 'music' | 'feel' | 'settings' | 'end';

/** The names, for the page that explains them. */
export const TOOL_NAMES: Record<ToolId, string> = { breathe: 'Breathe', letgo: 'Let go', draw: 'Draw', mix: 'Mix', noise: 'Noise', mood: 'Mood', favorite: 'Favorite', day: 'Body and weather', tilt: 'Tilt to look', output: 'Audio output',
  map: 'Ocean map', journey: 'Journey of life', music: 'All the music', feel: 'How is it?', help: 'How to play', settings: 'Settings', end: 'End session' };

/** The simple look: three shelves, every tool on one of them. */
export const TOOL_GROUPS: [string, ToolId[]][] = [
  ['Magic', ['breathe', 'letgo', 'draw']],
  ['Sound', ['mix', 'noise', 'music', 'output', 'favorite', 'feel', 'end']],
  ['Sea', ['map', 'journey', 'tilt']],
  ['You', ['mood', 'day', 'help', 'settings']],
];

/** Every tool as a bubble that already says how it stands. */
export function Tools({ onPick, onClose, favorite, map, journey, inSession, without = [] }: {
  without?: ToolId[]; onPick(id: ToolId): void; onClose(): void; favorite: boolean; map: boolean; journey: boolean; inSession: boolean;
}) {
  const s = useSession(), st = useSettings(), id = soundingModeId();
  const written = mixFor(id, { ...st, mixes: {} }), now = mixFor(id, st);
  const changed = Object.values(st.trims[id] ?? {}).some((v) => v !== 1) || (Object.keys(now) as (keyof typeof now)[]).some((k) => now[k] !== written[k]);
  const day = [s.heartRate && `${s.heartRate} bpm`, s.weather && tempLabel(s.weather.temperatureC), s.stepsOn && 'steps'].filter(Boolean).join(' · ');
  const all: [ToolId, string, string, ReactNode, boolean?][] = [
    ...(map ? [
      ['breathe', 'Breathe', without.length ? 'with the whale' : 'with the sea', draw('M3.5 13C3.5 7.500 7.200 4 12 4s8.500 3.500 8.500 9c-2 1.300-3.600 1.300-5.600 0-2 1.300-3.800 1.300-5.800 0-2 1.300-3.600 1.300-5.600 0ZM8 16.500c-.8 1.500.6 2.500-.2 4M12 16.500c-.8 1.500.6 2.500-.2 4M16 16.500c-.8 1.500.6 2.500-.2 4')],
      ['letgo', 'Let go', 'of a worry', draw('M3 9.500c3-3.800 7-3.800 10 0l3-2.300v4.600l-3-2.300c-3 3.800-7 3.800-10 0ZM11 18c1.800-2.200 4.200-2.200 6 0l2-1.500v3L17 18c-1.800 2.200-4.200 2.200-6 0Z')],
      ['draw', 'Draw', st.drawn.length ? st.drawn.length + ' of yours' : 'an animal', draw('m4 20 1.200-4.500L16.500 4.200a1.800 1.800 0 0 1 2.600 0l.7.7a1.800 1.800 0 0 1 0 2.600L8.500 18.800 4 20ZM14.500 6.200l3.300 3.300'), st.drawn.length > 0],
    ] as [ToolId, string, string, ReactNode, boolean?][] : []),
    ['mix', 'Mix', changed ? 'yours' : 'as written', <MixIcon />, changed],
    ['noise', 'Noise', st.hush > 0 ? st.hushColor : 'off', NOISE_ICON, st.hush > 0],
    ['mood', 'Mood', 'say how you feel', draw('M4 11.5c0-4 3.6-7 8-7s8 3 8 7-3.6 7-8 7c-1 0-2-.2-3-.5L4.5 20l1-3.6C4.5 15 4 13.4 4 11.5ZM8.8 12.5c1.9 2 4.5 2 6.4 0')],
    ['favorite', 'Favorite', favorite ? 'kept' : 'add', <Heart on={favorite} />, favorite],
    ['day', 'Body and weather', day || 'off', <Sensors />, !!day],
    ...(tiltSupported() ? [['tilt', 'Tilt to look', st.tilt ? 'on' : 'off', draw('M8.2 4.2 15 2.4a1.5 1.5 0 0 1 1.8 1.1l3.6 13.3a1.5 1.5 0 0 1-1 1.8L12.6 20.5a1.5 1.5 0 0 1-1.9-1L7.1 6a1.5 1.5 0 0 1 1.1-1.8ZM4 9.5C2.5 13 3 17 5.5 20'), st.tilt] as [ToolId, string, string, ReactNode, boolean]] : []),
    ['output', 'Audio output', 'where it plays', <Headphones />],
    ...(map ? [['map', 'Ocean map', 'four worlds', <Globe />] as [ToolId, string, string, ReactNode]] : []),
    ...(journey ? [['journey', 'Journey of life', 'the long story', draw('M12 12c0-1 1.5-1 1.5.500 0 2-3.5 2-3.5-1 0-3.5 6-3.5 6 1 0 5.5-8.5 5-8.5-1.5C7.5 4.5 18.5 4 19 12c.3 5-4 8.5-9 8')] as [ToolId, string, string, ReactNode]] : []),
    ['music', 'All the music', 'every piece', PIECE_ICON],
    ['feel', 'How is it?', 'love, like, hate', <Smile />],
    ['help', 'How to play', 'every gesture', draw('M9 12V5.5a1.6 1.6 0 0 1 3.2 0V11m0-1a1.6 1.6 0 0 1 3.2 0v1.5m0-.5a1.5 1.5 0 0 1 3 0V15c0 3.5-2.2 6-5.7 6-2.7 0-4-1-5.3-3.2L5 13.8c-.7-1.4 1.2-2.5 2.2-1.3L9 14.5')],
    ['settings', 'Settings', 'and your week', <Gear />],
    ...(inSession ? [['end', 'End session', 'back to the song', draw('M7 7h10v10H7z')] as [ToolId, string, string, ReactNode]] : []),
  ], list = all.filter(([tool]) => !without.includes(tool));
  const bubble = ([tool, name, state, icon, on]: (typeof list)[number]) => <button key={tool} className={on ? 'tool on' : 'tool'} onClick={() => onPick(tool)}>
    <span className="tool-drop">{icon}</span><b>{name}</b><i>{state}</i>
  </button>;
  return <Sheet title="Tools" onClose={onClose} about="Tap one to open it. The small word says how it is set now.">
    {st.easy ? TOOL_GROUPS.map(([group, ids]) => <section key={group} aria-label={group}>
      <h3>{group}</h3>
      <div className="tools">{list.filter(([tool]) => ids.includes(tool)).map(bubble)}</div>
    </section>) : <div className="tools">{list.map(bubble)}</div>}
  </Sheet>;
}
