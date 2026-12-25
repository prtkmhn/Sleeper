import { createElement as h, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { READY } from '../src/core/mix';
import { STAGE_IDS, STAGES } from '../src/core/stage';
import { settings } from '../src/state/store';
import { SettingsSheet, TimerSheet } from '../src/ui/Sheets';
import { closeMoves, seaMoves } from '../src/ui/guide/lessons';
import { Mixer } from '../src/ui/mixer/Mixer';
import { EASY_SOUNDS, SoundPicker } from '../src/ui/picker/SoundPicker';
import { TOOL_GROUPS, TOOL_NAMES, Tools } from '../src/ui/Tools';

// The list of everything Lull can do. The simple look may move things and make them bigger; it may never lose one.
// The page itself is not drawn here, only what is on it: its title, its three drops and its words.
interface Drop { label: string; name?: string }
vi.mock('../src/ui/Sheet', () => ({
  sink: (f: () => void) => f(),
  More: ({ children }: { children: ReactNode }) => h('button', { className: 'easy-more' }, children),
  Sheet: ({ children, left, right, sky }: { children: ReactNode; left?: Drop; right?: Drop; sky?: ReactNode }) =>
    h('div', null, sky, children, ...[left, right].map((d, i) => d && h('button', { key: i, 'aria-label': d.name ?? d.label }))),
}));

const no = () => {};
const pages: Record<string, () => ReactNode> = {
  Sounds: () => h(SoundPicker, { onClose: no, onChoose: no, onAuto: no, onAsk: no, onNavigate: no }),
  Timer: () => h(TimerSheet, { onClose: no, onSession: no }),
  Mix: () => h(Mixer, { onClose: no }),
  Noise: () => h(Mixer, { onClose: no, noiseFirst: true }),
  Tools: () => h(Tools, { onClose: no, onPick: no, favorite: false, map: true, journey: true, inSession: true }),
  Settings: () => h(SettingsSheet, { onClose: no, onOutput: no }),
};
const words = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ').trim();
/** The name of every button, slider, switch and field, the way a screen reader says it. */
function controls(page: string, easy: boolean): string[] {
  settings.set({ easy });
  const html = renderToStaticMarkup(pages[page]());
  const names: string[] = [];
  for (const [, tag, attrs, inside] of html.matchAll(/<(button|summary)\b([^>]*)>(.*?)<\/\1>/g)) names.push(tag + ': ' + (attrs.match(/aria-label="([^"]*)"/)?.[1] ?? words(inside)));
  for (const [, attrs] of html.matchAll(/<input\b([^>]*)>/g)) names.push('input: ' + (attrs.match(/aria-label="([^"]*)"/)?.[1] ?? attrs.match(/type="([^"]*)"/)?.[1] ?? attrs.match(/ id="([^"]*)"/)?.[1]));
  return names;
}
afterEach(() => settings.set({ easy: true }));

describe('nothing goes missing', () => {
  it.each(Object.keys(pages))('%s: the simple look has every control of the classic one', (page) => {
    const simple = controls(page, true), classic = controls(page, false);
    expect(classic.length).toBeGreaterThan(3);
    for (const name of classic) expect(simple, `${name} is gone from ${page}`).toContain(name);
  });
  it.each(Object.keys(pages).filter((p) => p !== 'Timer'))('%s: on the ride it has every control it has in the sea', (page) => {
    const sea = controls(page, true); settings.set({ look: 'ride' });
    const ride = controls(page, true); settings.set({ look: 'sea' });
    for (const name of sea) expect(ride, `${name} is gone from ${page}`).toContain(name);
  });
  it('keeps all 16 songs, and four of them one tap away', () => {
    expect(STAGE_IDS).toHaveLength(16);
    const simple = controls('Sounds', true).join('\n');
    for (const id of STAGE_IDS) expect(simple).toContain(STAGES[id].name);
    for (const [id] of EASY_SOUNDS) expect(STAGE_IDS).toContain(id);
    for (const word of ['Auto', 'Favorites', 'Energy', 'Listening library', 'Mix', 'Ocean map', 'Tools', 'sound-mood']) expect(simple).toContain(word);
  });
  it('keeps every tool, each on exactly one shelf', () => {
    const shelved = TOOL_GROUPS.flatMap(([, ids]) => ids);
    expect([...shelved].sort()).toEqual(Object.keys(TOOL_NAMES).sort());
    // Sixteen: Draw was taken out because its owner asked for that. Nothing else may go.
    expect(shelved).toHaveLength(16);
  });
  it('keeps the ready mixes, the alarm, guided sessions and focus intervals', () => {
    const mix = controls('Mix', true).join('\n');
    expect(Object.keys(READY)).toHaveLength(9);
    for (const name of [...Object.keys(READY), 'Players', 'Nature', 'Whole song', 'Hear it alone', 'Reset mix', 'Keep this mix']) expect(mix).toContain(name);
    const timer = controls('Timer', true).join('\n');
    for (const name of ['15 min', '30 min', '1 hour', 'No timer', 'Wake-up alarm', 'Guided', 'Focus intervals', 'Timer, minutes']) expect(timer).toContain(name);
  });
  it('keeps every move of the hand', () => {
    expect([seaMoves(1).length, closeMoves(1).length, seaMoves(2).length, closeMoves(2).length]).toEqual([14, 9, 14, 9]);
  });
  it('switches back to the classic look with one tap', () => {
    for (const easy of [true, false]) for (const name of ['Simple', 'Classic', 'Version 1', 'Version 2']) expect(controls('Settings', easy)).toContain('button: ' + name);
  });
});
