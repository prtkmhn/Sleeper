import { createElement as h, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { READY } from '../src/core/mix';
import { STAGE_IDS, STAGES } from '../src/core/stage';
import { getSession } from '../src/state/session';
import { settings } from '../src/state/store';
import { SettingsSheet, TimerSheet } from '../src/ui/Sheets';
import { closeMoves, seaMoves } from '../src/ui/guide/lessons';
import { Mixer } from '../src/ui/mixer/Mixer';
import { EASY_SOUNDS, SoundPicker } from '../src/ui/picker/SoundPicker';
import { type PageId, type RidePageId, RideCtx, type RideApi, type RingItem } from '../src/ui/ride/kit';
import { PAGES } from '../src/ui/ride/pages';
import { WHERE } from '../src/ui/ride/pages/where';
import { RideHud } from '../src/ui/ride/RideHud';
import { TOOL_GROUPS, TOOL_NAMES, Tools, type ToolId } from '../src/ui/Tools';

// The list of everything Lull can do. The simple look may move things and make them bigger; it may never lose one.
// The page itself is not drawn here, only what is on it: its title, its three drops and its words.
interface Drop { label: string; name?: string }
vi.mock('../src/ui/Sheet', () => ({
  sink: (f: () => void) => f(),
  More: ({ children }: { children: ReactNode }) => h('button', { className: 'easy-more' }, children),
  Sheet: ({ children, left, right, sky }: { children: ReactNode; left?: Drop; right?: Drop; sky?: ReactNode }) =>
    h('div', null, sky, children, ...[left, right].map((d, i) => d && h('button', { key: i, 'aria-label': d.name ?? d.label }))),
}));
// The rings of the ride are drawn as always. They are also written down here, so the test can open one.
const drawn = vi.hoisted(() => ({ rings: [] as unknown[] }));
vi.mock('../src/ui/ride/kit', async (real) => {
  const kit = await real<typeof import('../src/ui/ride/kit')>();
  return { ...kit, Rings: (props: Parameters<typeof kit.Rings>[0]) => { drawn.rings.push(...props.items); return h(kit.Rings, props); } };
});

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

describe('the ride has a place for everything', () => {
  const went: string[] = [];
  const place = { song: 'ocean', name: 'whale', ground: 'the clouds', friends: [], night: false, sky: true };
  const ride = { place, with: [], steer: no, veil: no, sun: no, height: no, sunAt: { x: 0, y: .5, r: .1 }, lantern: { x: 0, y: 0, r: .1 }, there: true, light: .4 };
  const world = { ride, lights: { put: no, wipe: no, letGo: no, breathe: no, sink: no } };
  const api = { kind: 'clouds', world, ride, title: 'Ocean', favorite: false, onFavorite: no, back: no, close: no, song: no, step: no, say: no,
    go: (page: PageId) => { went.push(page); }, tool: (id: ToolId) => { went.push('tool ' + id); }, sheet: (id: unknown) => { went.push('sheet ' + String(id)); } } as unknown as RideApi;
  /** What is written on a page of the ride, and what its buttons are called. */
  const read = (page: RidePageId | 'ride') => {
    const html = renderToStaticMarkup(page === 'ride'
      ? h(RideHud, { world, pad: {}, title: 'Ocean', now: 0, favorite: false, away: false, onFavorite: no, onStep: no, onPage: no } as unknown as Parameters<typeof RideHud>[0])
      : h(RideCtx.Provider, { value: api }, h(PAGES[page])));
    return words(html) + ' ' + [...html.matchAll(/aria-label="([^"]*)"/g)].map((m) => m[1]).join(' ');
  };
  const names = Object.keys(PAGES) as RidePageId[], keep = getSession().sessionId;
  beforeEach(() => {
    // React says each time that a layout effect does not run in plain text. That is what we want here.
    const tell = console.error; vi.spyOn(console, 'error').mockImplementation((...a) => { if (!String(a[0]).includes('useLayoutEffect does nothing on the server')) tell(...a); });
    // A phone in the hand, one that can be tilted.
    vi.stubGlobal('window', globalThis); vi.stubGlobal('innerWidth', 390); vi.stubGlobal('innerHeight', 844);
    vi.stubGlobal('Audio', class { preload = ''; }); vi.stubGlobal('DeviceOrientationEvent', class {}); vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('coarse'), addEventListener: no, removeEventListener: no }));
    settings.set({ look: 'ride' }); went.length = 0; drawn.rings.length = 0;
  });
  afterEach(() => { Object.assign(getSession(), { sessionId: keep }); settings.set({ look: 'sea' }); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

  it.each(names)('%s: the page can be drawn, with a title and a way back', (page) => {
    expect(read(page)).toMatch(/\S.*\bBack\b/);
  });
  it('knows where every tool is', () => {
    expect(Object.keys(WHERE).sort()).toEqual(Object.keys(TOOL_NAMES).sort());
    for (const [page] of Object.values(WHERE)) expect(['ride', ...names]).toContain(page);
  });
  it.each(Object.entries(WHERE))('%s is really there', (id, [page, says]) => {
    // The way to end something is there while something runs.
    if (id === 'end') Object.assign(getSession(), { sessionId: 'deepwork' });
    expect(read(page as RidePageId | 'ride')).toContain(says);
  });
  it('opens all nine from More, and six from the menu', () => {
    const open = (page: RidePageId) => { drawn.rings.length = 0; went.length = 0; read(page); for (const r of drawn.rings as RingItem[]) r.onOpen({ x: 0, y: 0 }); return [...went]; };
    expect(open('more').sort()).toEqual(['body', 'focus', 'guided', 'help', 'mood', 'nature', 'settings', 'tool journey', 'tool map']);
    expect(open('menu').sort()).toEqual(['breathe', 'letgo', 'mix', 'places', 'songs', 'timer']);
    expect(read('menu')).toContain('More');
  });
});
