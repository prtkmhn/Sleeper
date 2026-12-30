import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SESSIONS } from '../../core/sessions';
import type { ToolId } from '../Tools';
import type { Box, PageId, RideApi } from '../ride/kit';

vi.mock('../../audio/player', () => ({ player: new Proxy({}, { get: (_, key) => key === 'ready' ? true : key === 'beds' ? { current: '', judge() {} } : key === 'telemetry' ? { level: 0 } : key === 'then' ? undefined : vi.fn() }) }));

const SIZES: [number, number][] = [[390, 844], [320, 568], [430, 932], [844, 390], [1440, 900]];
const load = async () => ({
  kit: await import('../ride/kit'), pages: (await import('./pages')).OCEAN_PAGES, parts: await import('./parts'), store: await import('../../state/store'), session: await import('../../state/session'), clock: await import('./time/clock'), sky: await import('../../world/ride/sky'),
  time: await import('./time/Time'), alarm: await import('./time/Alarm'), focus: await import('./time/Focus'), guided: await import('./time/Guided'), beat: await import('./calm/beat'), paces: await import('../ride/pages/Breathe'), ink: await import('./calm/ink'), letgo: await import('./calm/LetGo'),
  mounts: await import('./calm/Mounts'), gear: await import('./gear/Gear'), settings: await import('./gear/Settings'), help: await import('./gear/Help'), shows: await import('./gear/shows'), moves: await import('../ride/ocean-hand'), enter: await import('../ride/enter'), stage: await import('../../core/stage'),
});
let all: Awaited<ReturnType<typeof load>>;
const size = ([w, h]: [number, number]) => { vi.stubGlobal('innerWidth', w); vi.stubGlobal('innerHeight', h); };
beforeEach(async () => {
  const tell = console.error; vi.spyOn(console, 'error').mockImplementation((...a) => { if (!String(a[0]).includes('useLayoutEffect does nothing on the server')) tell(...a); });
  const kept = new Map<string, string>(); vi.stubGlobal('window', globalThis); vi.stubGlobal('navigator', {}); vi.stubGlobal('DeviceOrientationEvent', class {}); vi.stubGlobal('matchMedia', () => ({ matches: true }));
  vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => { kept.set(k, v); } });
  size([390, 844]); all = await load(); all.session.selectMode('focus');
});
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.resetModules(); });

const sea = { ocean: true, at: 'focus', place: { song: 'focus', name: 'manta', ground: 'the sand', friends: [], night: false, sky: false }, sunAt: { x: -.6, y: .7, r: .06 }, lantern: { x: 0, y: -.3, r: .1 }, clock: 1 };
const show = (page: ReactElement) => renderToStaticMarkup(<all.kit.RideCtx.Provider value={{ kind: 'reef', ride: sea, world: { lights: undefined }, go() {}, back() {}, close() {}, say() {}, sheet() {}, tool() {} } as unknown as RideApi}>{page}</all.kit.RideCtx.Provider>).replace(/&amp;/g, '&').replace(/&#x27;/g, "'");
const page = (id: PageId) => { const P = all.pages[id]!; return show(<P />); };
/** What each button, switch and field is called: its own name, or the words on it. */
const names = (html: string) => [...html.matchAll(/<(button|label|input|textarea)([^>]*)>(.*?)(?=<\/\1>|$)/g)].map(([, , tag, inside]) => /aria-label="([^"]*)"/.exec(tag)?.[1] ?? inside.replace(/<small.*$/, '').replace(/<[^>]*>/g, '').trim());
const sliders = (html: string) => [...html.matchAll(/role="slider"[^>]*aria-label="([^"]*)"/g)].map((m) => m[1]);

describe('nothing from the old pages is lost', () => {
  it('leads to every tool that is not music or sound', () => {
    // [the page, the words you touch there]. The four of the doors Music and Sound are in the hands of their own tests.
    const where: Record<Exclude<ToolId, 'mix' | 'noise' | 'music' | 'favorite'>, [PageId, string]> = {
      breathe: ['calm', 'Breathe'], letgo: ['calm', 'Let go'], mood: ['calm', 'Mood'], day: ['gear', 'Body and weather'], help: ['gear', 'How to play'], output: ['gear', 'Sound output'], feel: ['gear', 'How is it?'], settings: ['gear', 'Settings'],
      tilt: ['settings', 'Tilt to look'], map: ['settings', 'The old map'], journey: ['guided', 'Journey of Life'], end: ['time', 'End '],
    };
    void all.session.startSession('read'); Object.assign(all.session.getSession(), { playing: true });
    for (const [tool, [id, words]] of Object.entries(where)) expect(names(page(id)).some((n) => n.startsWith(words)), `${tool} on ${id}`).toBe(true);
  });
  it('has its own page for each word of the gear, at most seven, and the gear stands on Calm', () => {
    expect(all.gear.GEAR.length).toBeLessThanOrEqual(7);
    for (const [id] of all.gear.GEAR) expect(all.pages[id], id).toBeTruthy();
    expect(names(page('calm'))).toEqual(expect.arrayContaining(['Settings and more', 'Your animal']));
  });
  it('lists every guided session with its line, and each has its length and a start', () => {
    const list = page('guided'); expect(SESSIONS).toHaveLength(17); expect([...all.guided.LISTED].sort()).toEqual(SESSIONS.map((x) => x.id).sort());
    for (const x of SESSIONS) {
      expect(list).toContain(x.tagline); if (x.intervals || x.journey) continue;
      const one = show(<all.guided.Guided open={x.id} />); expect(sliders(one)).toEqual(['Length']); expect(names(one)).toEqual(expect.arrayContaining(['Start', 'Love it'])); if (x.headphones) expect(one).toContain('Use headphones');
    }
  });
  it('has every setting, and all three looks', () => {
    const n = names(page('settings')).join('|');
    for (const w of ['One ocean', 'The ride', 'The old sea', 'Show new moves', 'Breathing guide', 'Tilt to look', 'Simple look', 'It sleeps with you', 'Version 1', 'Version 2', 'See the whole ocean']) expect(n).toContain(w);
    const body = names(page('body')).join('|'); for (const w of ['Heart', 'Weather', 'Steps', 'Time of day']) expect(body).toContain(w);
  });
  it('goes from one look to another and the same way back', () => {
    const { dive, lookNow, knowsOcean } = all.enter; expect(knowsOcean()).toBe(false);
    dive('ocean'); expect(lookNow()).toBe('ocean'); dive('ride'); expect(lookNow()).toBe('ride'); expect(knowsOcean()).toBe(true);
    dive('ocean'); dive('sea'); expect(lookNow()).toBe('sea'); expect(knowsOcean()).toBe(true); dive('ocean'); expect(lookNow()).toBe('ocean');
  });
  it('tells every move of the hand, and the sea can show each of them and leaves nothing changed', () => {
    const list = names(page('help')); expect(list.filter((n) => n && n !== 'Back').length).toBeGreaterThanOrEqual(all.moves.OCEAN_MOVES.length);
    for (const { id } of all.moves.OCEAN_MOVES) {
      const s = all.shows.SHOWS[id], did: string[] = [], last: Record<string, unknown> = {}, ride = new Proxy({ ...sea } as Record<string, unknown>, { get: (o, k: string) => k in o ? o[k] : (...a: unknown[]) => { did.push(k); last[k] = a[a.length - 1]; } });
      const it_ = { ride, world: { reach: (v: number) => { did.push('reach'); last.reach = v; } }, tide: .4 } as never, who = { on: 'calf', who: 1, band: 2 } as never; let tips = 0;
      s.start?.(it_, who, [0, 0]); for (let k = 0; k < 1; k += .02) { tips = Math.max(tips, s.tips(k, [.2, .1]).length); s.run?.(it_, k, who, [.2, .1]); } s.end?.(it_, who);
      expect(did.length, id).toBeGreaterThan(0); expect(tips, id).toBe(['ocean-far', 'ocean-calm'].includes(id) ? 2 : 1);
      if ('lead' in last) expect(last.lead).toBeNull(); if ('lure' in last) expect(last.lure).toBe(0); if ('height' in last) expect(last.height).toBe(.4); if ('reach' in last) expect(last.reach).toBe(0); if ('hold' in last) expect(last.hold).toBeNull();
    }
  });
});

describe('the sun on its way', () => {
  const boxes = (): [string, Box][] => SIZES.map((s) => { size(s); return [s.join(' by '), all.kit.guess()]; });
  it('keeps the timer shortcuts fully on screen with a separate thumb width for each', () => {
    for (const [name, box] of boxes()) {
      const { keys } = all.time.shortcuts(box);
      const times = keys.slice(1);
      expect(times.map(k => k.n)).toEqual(all.time.QUICK);
      for (let i=0; i<times.length; i++) {
        const { x, y } = times[i];
        expect(x, name).toBeGreaterThanOrEqual(0);
        expect(x + 44, name).toBeLessThanOrEqual(box.w);
        expect(y - 22, name).toBeGreaterThanOrEqual(0);
        expect(y + 22, name).toBeLessThanOrEqual(box.y1);
        if (i) expect(y - times[i-1].y, name).toBeGreaterThanOrEqual(44);
      }
    }
  });
  it('stays in the picture on every screen, with the sun right under the thumb', () => {
    for (const [name, b] of boxes()) for (const aside of [false, true]) {
      const p = all.parts.arcIn(b, aside), r = all.parts.SUN_R * b.h / 2; let last = -1e9;
      for (let a = -1; a <= 1.001; a += .05) {
        const [x, y] = all.parts.pointAt(p, a); expect(x - r, name).toBeGreaterThan(0); expect(x + r, name).toBeLessThan(b.w); expect(y - r, name).toBeGreaterThan(-1); expect(x).toBeGreaterThanOrEqual(last); last = x;
        const [near, far] = all.parts.nearest(p, x, y, -1); expect(far).toBeLessThan(4); expect(Math.abs(near - a)).toBeLessThan(.03);
        // A thumb that goes along the way, step by step, brings the sun with it.
        if (a < .95) { const [X, Y] = all.parts.pointAt(p, a + .05); if (a < -.06 || a >= -.001) expect(all.parts.stepBy(p, a < 0 ? a : Math.max(0, a), X - x, Y - y)).toBeCloseTo(.05, 3); }
      }
    }
  });
  it('sets the time you saw when you let go of it', () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date(2026, 11, 22, 19, 30));
    Object.assign(all.session.getSession(), { playing: true });
    expect(all.clock.minutesOn(0)).toBe(0); expect(all.clock.minutesOn(1)).toBe(5);
    for (let a = 0; a <= 1; a += .04) {
      const m = all.clock.minutesOn(a); all.clock.setTime(m); const s = all.session.getSession();
      if (!m) { expect(s.timerKind).toBe('none'); expect(page('time')).toContain('No end'); continue; }
      expect(s.timerKind).toBe('fixed'); expect((s.timerEndsAt - Date.now()) / 60000).toBe(m);
      const html = page('time'); expect(html).toContain(all.clock.sayLong(m)); expect(html).toContain(`Ends at ${all.clock.shortClock(Date.now() + m * 60000)}`);
    }
    for (const n of all.time.QUICK) expect(all.clock.minutesOn(all.clock.placeOf(n))).toBe(n);
    expect(names(page('time'))).toEqual(expect.arrayContaining(['No end', '15 minutes', '30 minutes', '45 minutes', 'Alarm', 'Focus', 'Guided']));
  });
  it('lights the sea by the clock, and never brighter than the hour allows', () => {
    expect(all.parts.lightFor(1, 23)).toBe(all.sky.restAt(23)); expect(all.parts.lightFor(.1, 23)).toBe(.1); expect(all.parts.lightFor(1, 13)).toBe(all.sky.restAt(13));
  });
  it('has the alarm: any time, typed too, on and off, and every song to wake with', () => {
    const html = page('alarm'); expect(sliders(html)).toEqual(['Wake-up time']); expect(names(html)).toEqual(expect.arrayContaining(['Off', 'Sound: Wake Up'])); expect(html).toContain('aria-label="Type the time"'); expect(html).toContain('7:00');
    const songs = names(show(<all.alarm.Alarm open />)); for (const id of all.stage.STAGE_IDS) expect(songs).toContain(id === 'wake' ? 'Wake Up' : all.stage.STAGES[id].name);
  });
});

describe('work and rest', () => {
  it('runs as many rounds as you chose, and then only the music plays on', () => {
    vi.useFakeTimers(); vi.stubGlobal('addEventListener', vi.fn()); all.session.boot(); all.store.settings.set({ focusWork: 15, focusBreak: 3, focusRounds: 2 }); Object.assign(all.session.getSession(), { playing: true });
    all.session.setTimer('intervals'); const min = (m: number) => vi.advanceTimersByTime(m * 60000 + 5000), now = () => all.session.getSession();
    expect(now()).toMatchObject({ round: 1, onBreak: false }); min(15); expect(now()).toMatchObject({ round: 1, onBreak: true }); min(3); expect(now()).toMatchObject({ round: 2, onBreak: false });
    min(15); expect(now()).toMatchObject({ timerKind: 'none', onBreak: false, playing: true, phaseEndsAt: 0 });
  });
  it('shows both lengths and the rounds', () => { const html = page('focus'); expect(sliders(html)).toEqual(['Work, minutes', 'Rest, minutes'].map((n) => n.replace('Work', 'minutes of work').replace('Rest', 'minutes of rest'))); expect(names(html)).toEqual(expect.arrayContaining(['Start', '2 rounds', 'As many rounds as you like'])); });
});

describe('the breath', () => {
  it('has four parts, each as long as the pace says, and a number that counts them down', () => {
    for (const p of Object.values(all.paces.PACES)) {
      const b = all.beat.breathing(p, 0), long = [0, 0, 0, 0], first = [0, 0, 0, 0], dt = 1 / 60; let full = 0;
      for (let t = 0; t < p.in + p.hold + p.out + p.rest - dt; t += dt) { const s = b.step(dt); if (!long[s.part]) first[s.part] = s.count; long[s.part] += dt; full = Math.max(full, s.full); expect(s.count).toBeGreaterThan(0); }
      [p.in, p.hold, p.out, p.rest].forEach((want, i) => { expect(Math.abs(long[i] - want), `${p.name} ${i}`).toBeLessThan(.06); expect(first[i]).toBe(want); }); expect(full).toBeCloseTo(1, 2);
    }
  });
  it('ends by itself, and never in the middle of a breath', () => {
    const b = all.beat.breathing(all.paces.PACES.calm, 3); let t = 0, s = b.step(.05); while (!s.done && t < 400) { t += .05; s = b.step(.05); }
    expect(t).toBeGreaterThanOrEqual(179.9); expect(t).toBeLessThan(180 + 14.1); expect(s.full).toBeLessThan(.02);
    const never = all.beat.breathing(all.paces.PACES.even, 0); for (let i = 0; i < 9000; i++) expect(never.step(.1).done).toBe(false);
  });
  it('follows a thumb: in while it presses, out when it lets go, and the number counts up', () => {
    const b = all.beat.breathing(all.paces.PACES.calm, 0); for (let i = 0; i < 20; i++) b.step(.05); b.press(); let s = b.step(.05); for (let i = 0; i < 40; i++) s = b.step(.05); expect([s.part, s.count]).toEqual([0, 4]);
    b.release(); s = b.step(.05); expect(s.part).toBe(2); expect(s.count).toBe(1);
  });
  it('offers every pace and every length', () => { const n = names(page('breathe')); for (const p of Object.values(all.paces.PACES)) expect(n.some((x) => x.startsWith(p.name))).toBe(true); for (const m of all.beat.LASTS) expect(n).toContain(m ? `${m} minutes` : 'Until I stop'); });
});

describe('let go', () => {
  it('is gone within about two seconds, the end of the words first', () => {
    const { GROUPS, GUST, GONE, SWEPT } = all.letgo; expect((GROUPS - 1) * GUST + .1 + .95).toBeLessThanOrEqual(GONE); expect(GONE).toBeLessThanOrEqual(2); expect(SWEPT).toBeLessThan(3);
    expect(all.ink.turnOf(300, 0, 300, 5)).toBe(0); expect(all.ink.turnOf(0, 0, 300, 5)).toBe(4);
  });
  it('sows light only where there is ink, and never too much', () => {
    const w = 60, h = 40, px = new Uint8ClampedArray(w * h * 4); for (let y = 10; y < 30; y++) for (let x = 20; x < 50; x++) px[(y * w + x) * 4 + 3] = 255;
    const dots = all.ink.sow(px, w, h, 100); expect(dots.length).toBeGreaterThan(70); expect(dots.length).toBeLessThanOrEqual(130); for (const [x, y] of dots) { expect(x).toBeGreaterThanOrEqual(20); expect(x).toBeLessThan(50); expect(y).toBeGreaterThanOrEqual(10); expect(y).toBeLessThan(30); }
  });
  it('makes long thoughts small enough to fit', () => { expect(all.letgo.sizeFor('Rent')).toBe(48); for (const t of ['x'.repeat(30), 'the meeting on Monday and '.repeat(5)]) expect(all.letgo.sizeFor(t)).toBeLessThan(34); });
});

describe('your animal', () => {
  it('knows everybody who carries you, and puts the ones of this place first', async () => {
    const m = await all.mounts.carriers(); expect(new Set(m.map((x) => x.id)).size).toBe(m.length); for (const id of ['humpback', 'manta', 'seal', 'spermWhale']) expect(m.some((x) => x.id === id), id).toBe(true);
    expect(all.mounts.byPlace(m, 'kelp')[0][0]).toBe('kelp'); expect(all.mounts.byPlace(m, 'reef').flatMap(([, l]) => l)).toHaveLength(m.length);
  });
});

describe('the songs are not a dead end', () => {
  it('keeps the five words beside the wheel, and has two arrows for who does not swipe', () => {
    const n = names(page('music'));
    expect(n).toEqual(expect.arrayContaining(['Song before', 'Song after']));
    expect(n.some((w) => w === 'Play' || w === 'Pause')).toBe(true);
    expect(n.join('|')).toContain('Calm');
  });
});
