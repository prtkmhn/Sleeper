import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NATURE_NAMES, READY, readyMix, type NatureName } from '../../../core/mix';
import { SESSIONS } from '../../../core/sessions';
import { minutesAt } from '../../../world/ride/sky';
import type { Box, PageId, RideApi } from '../kit';

vi.mock('../../../audio/player', () => ({ player: new Proxy({}, { get: (_, key) => key === 'ready' ? true : key === 'then' ? undefined : vi.fn() }) }));

const SIZES: [number, number][] = [[390, 844], [320, 568], [844, 390], [820, 1180], [1440, 900]];
const load = async () => ({
  kit: await import('../kit'), time: await import('./time'), store: await import('../../../state/store'),
  mix: await import('./Mix'), ready: await import('./Ready'), nature: await import('./Nature'), timer: await import('./Timer'), alarm: await import('./Alarm'), focus: await import('./Focus'), guided: await import('./Guided'),
});
let all: Awaited<ReturnType<typeof load>>, went: PageId[];
const size = ([w, h]: [number, number]) => { vi.stubGlobal('innerWidth', w); vi.stubGlobal('innerHeight', h); };
const boxes = (): [string, Box][] => SIZES.map((s) => { size(s); return [s.join(' by '), all.kit.guess()]; });

beforeEach(async () => {
  // React says each time that a layout effect does not run in plain text. That is what we want here; anything else it says still shows.
  const tell = console.error; vi.spyOn(console, 'error').mockImplementation((...a) => { if (!String(a[0]).includes('useLayoutEffect does nothing on the server')) tell(...a); });
  const kept = new Map<string, string>();
  vi.stubGlobal('window', globalThis);
  vi.stubGlobal('navigator', {});
  vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => { kept.set(k, v); } });
  size([390, 844]);
  all = await load(); went = [];
  (await import('../../../state/session')).selectMode('ocean');   // otherwise the hour of the day picks the song
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.resetModules(); });

/** The page as plain text with tags. Nothing moves in it, but everything a person can reach is there. */
const show = (page: ReactElement) => renderToStaticMarkup(<all.kit.RideCtx.Provider value={{ kind: 'reef', go: (id: PageId) => { went.push(id); }, back() {}, close() {}, say() {}, sheet() {} } as unknown as RideApi}>{page}</all.kit.RideCtx.Provider>);
const plain = (html: string) => html.replace(/&amp;/g, '&').replace(/&#x27;/g, "'");
/** What each button is called: its own name, or the words on it. */
const buttons = (html: string) => [...plain(html).matchAll(/<button([^>]*)>(.*?)<\/button>/g)].map(([, tag, inside]) => /aria-label="([^"]*)"/.exec(tag)?.[1] ?? inside.replace(/<[^>]*>/g, '').trim());
const pills = (html: string) => [...plain(html).matchAll(/<button([^>]*class="tab"[^>]*)>(.*?)<\/button>/g)].map(([, tag, inside]) => ({ name: inside.replace(/<[^>]*>/g, ''), on: tag.includes('aria-pressed="true"') }));
const sliders = (html: string) => [...plain(html).matchAll(/role="slider"[^>]*aria-label="([^"]*)"/g)].map((m) => m[1]);

describe('everything can be reached', () => {
  it('has a ring for every sound of nature', () => {
    const { Nature, FIRST, OTHERS, nameOf } = all.nature;
    expect([...FIRST, ...OTHERS].sort()).toEqual([...NATURE_NAMES].sort());
    const first = buttons(show(<Nature />)), others = buttons(show(<Nature open="others" />));
    for (const n of FIRST) expect(first).toContain(nameOf(n));
    for (const n of OTHERS) expect(others).toContain(nameOf(n));
    for (const s of SIZES) { size(s); expect(buttons(show(<Nature />)).some((b) => b.startsWith(`${OTHERS.length} more`)), s.join()).toBe(true); }
    expect(new Set(NATURE_NAMES.map(nameOf)).size).toBe(NATURE_NAMES.length);
  });

  it('shows in gold what is on, and gives each of them a line of its own', () => {
    const { Nature, pagesOf, nameOf } = all.nature;
    all.store.settings.set({ mixes: { ocean: { sea: 1, weather: 1 } }, trims: { ocean: { ...Object.fromEntries(NATURE_NAMES.map((n) => [n, 0])), rain: .4, vinyl: .7 } } });
    const pressed = (html: string) => [...plain(html).matchAll(/class="ring"[^>]*aria-label="([^"]*)" aria-pressed="true"/g)].map((m) => m[1]);
    expect(pressed(show(<Nature />))).toEqual([nameOf('rain')]);
    expect(pressed(show(<Nature open="others" />))).toEqual([nameOf('vinyl')]);
    expect(sliders(show(<Nature open="louder" />))).toEqual([nameOf('rain'), nameOf('vinyl')]);
    expect(pagesOf<NatureName>(NATURE_NAMES).flat()).toEqual([...NATURE_NAMES]);
  });

  it('has every ready mix, lights the one that is on, and shows the one you kept', () => {
    const { Ready } = all.ready, names = Object.keys(READY);
    expect(names).toHaveLength(9);
    expect(pills(show(<Ready />)).map((p) => p.name)).toEqual(names);
    for (const name of names) {
      const m = readyMix('ocean', name);
      all.store.settings.set({ mixes: { ocean: m.mix }, trims: { ocean: m.trims } });
      expect(pills(show(<Ready />)).filter((p) => p.on).map((p) => p.name), name).toContain(name);
    }
    all.store.settings.set({ kept: { ocean: { mix: { music: .3 }, trims: {}, hush: 0, hushColor: 'pink' } } });
    expect(pills(show(<Ready />)).map((p) => p.name)).toEqual(['My mix', ...names]);
    expect(buttons(show(<Ready />))).toEqual(expect.arrayContaining(['Keep this mix', 'Start over: the song as it was written']));
  });

  it('has a ring for every guided session but the journey', () => {
    const { Guided, BEST, FURTHER } = all.guided, here = SESSIONS.filter((x) => !x.journey);
    expect([...BEST, ...FURTHER].sort()).toEqual(here.map((x) => x.id).sort());
    const best = buttons(show(<Guided />)), more = buttons(show(<Guided open="further" />));
    expect(best).toContain(`${FURTHER.length} more`);
    for (const x of here) expect(BEST.includes(x.id) ? best : more).toContain(x.name);
    for (const x of here.filter((it) => !it.intervals)) {
      const one = plain(show(<Guided open={x.id} />));
      expect(one).toContain(x.tagline);
      expect(sliders(one)).toEqual(['Length']);
      expect(buttons(one)).toEqual(expect.arrayContaining(['Start', 'Favorite']));
      expect(one.includes('Use headphones'), x.id).toBe(!!x.headphones);
    }
  });

  it('has every length for work, rest and the timer', () => {
    const { Focus, WORK, REST } = all.focus, { Timer, SHORT } = all.timer;
    expect(pills(show(<Focus open="change" />)).map((p) => +p.name)).toEqual([...WORK, ...REST]);
    expect(pills(show(<Focus open="change" />)).filter((p) => p.on).map((p) => +p.name)).toEqual([25, 5]);
    expect(sliders(show(<Focus />))).toEqual(['Work, minutes', 'Rest, minutes']);
    expect(pills(show(<Timer />)).map((p) => p.name)).toEqual([...SHORT.map(String), 'No end']);
    expect(buttons(show(<Timer />))).toEqual(expect.arrayContaining(['Guided', 'Focus', 'Wake-up alarm', 'Start']));
  });

  it('has five lines to pull in the mix, a way to the old mixer, and an alarm you can type', () => {
    const { Mix } = all.mix, { Alarm } = all.alarm;
    expect(sliders(show(<Mix />))).toEqual(['Volume', 'All music', 'All animals', 'Sea and weather', 'Noise that covers the sounds around you']);
    for (const s of SIZES) { size(s); expect(buttons(show(<Mix />)), s.join()).toEqual(expect.arrayContaining(['Every sound', 'Ready mixes'])); }
    all.store.settings.set({ alarm: { on: true, hour: 6, minute: 5 } });
    const html = show(<Alarm />);
    expect(html).toContain('type="time"'); expect(html).toContain('value="06:05"');
    expect(html).toContain('starts at 5:45, 20 minutes early');
    expect(buttons(html)).toEqual(expect.arrayContaining(['Set the alarm', 'Timer']));
  });
});

describe('numbers and places on the line agree both ways', () => {
  it('for the lines of the mix', () => {
    const { rowsIn, alongOf, atOf } = all.time;
    for (const [name, b] of boxes()) { const p = rowsIn(b, 5, 52); for (let v = 0; v <= 1; v += .05) expect(atOf(p, alongOf(p, v)), name).toBeCloseTo(v, 6); }
  });

  it('for the timer: every length the hill can show comes back from its height', () => {
    const { hillIn, topOf } = all.time, { hillOf, stepTime } = all.timer, seen = new Set<number>();
    for (let h = 0; h <= 1; h += .0005) seen.add(minutesAt(h));
    for (const m of [...all.timer.SHORT, 5, 90, 120, 240, 480, 0]) expect(seen, String(m)).toContain(m);
    for (const m of seen) expect(minutesAt(hillOf(m)), `${m} minutes`).toBe(m);
    // More time is always a higher hill, and its top says how high it is.
    for (const [name, b] of boxes()) {
      const p = hillIn(b, 150), tops = [...seen].sort((x, y) => (x || 999) - (y || 999)).map((m) => topOf(p, hillOf(m)));
      tops.forEach((y, i) => { if (i) expect(y, name).toBeLessThan(tops[i - 1]); });
      for (const m of seen) expect((p.foot - topOf(p, hillOf(m)) - p.low) / (p.high - p.low), `${name}, ${m} minutes`).toBeCloseTo(hillOf(m), 6);
    }
    // The arrow keys walk through all of them, up to no end and down again.
    const up = [5]; while (up[up.length - 1] && up.length < 200) up.push(stepTime(up[up.length - 1], 1));
    expect(new Set(up)).toEqual(seen);
    const down = [0]; while (down[down.length - 1] !== 5 && down.length < 200) down.push(stepTime(down[down.length - 1], -1));
    expect(down.reverse()).toEqual(up);
  });

  it('for the guided sessions', () => {
    const { stepOf, heightFor, minutesFor } = all.guided;
    for (const x of SESSIONS.filter((it) => !it.journey && !it.intervals)) {
      expect([heightFor(x, x.minMinutes), heightFor(x, x.maxMinutes)], x.id).toEqual([0, 1]);
      for (let m = x.minMinutes; m <= x.maxMinutes; m += stepOf(x)) expect(minutesFor(x, heightFor(x, m)), `${x.id}, ${m}`).toBe(m);
      expect(minutesFor(x, heightFor(x, x.defaultMinutes)), x.id).toBe(x.defaultMinutes);
    }
  });

  it('for work and rest', () => {
    const { WORK, REST, partOf, lengthAt, nextLength } = all.focus;
    for (const list of [WORK, REST]) {
      list.forEach((m, i) => { expect(lengthAt(list, partOf(list, m))).toBe(m); expect(nextLength(list, m, 1)).toBe(list[Math.min(list.length - 1, i + 1)]); });
      expect([partOf(list, list[0]), partOf(list, list[list.length - 1])]).toEqual([0, 1]);
      expect([nextLength(list, list[2], 99), nextLength(list, list[2], -99)]).toEqual([list[list.length - 1], list[0]]);
    }
  });

  it('for the alarm: every five minutes of the day', () => {
    const { sunOf, timeOf, five, DAY } = all.alarm;
    for (let m = 0; m < DAY; m += 5) { expect(five(timeOf(sunOf(m), m)), String(m)).toBe(m); expect(sunOf(m)).toBeGreaterThanOrEqual(0); expect(sunOf(m)).toBeLessThan(1); }
    expect(sunOf(7 * 60)).toBe(.5);
  });

  it('says the time as a person would', () => {
    const { bigMinutes } = all.time, { sayClock, partOfDay } = all.alarm;
    expect([1, 30, 90, 120, 150, 200, 480].map(bigMinutes)).toEqual([['1', 'minute'], ['30', 'minutes'], ['90', 'minutes'], ['2', 'hours'], ['2½', 'hours'], ['3:20', 'hours'], ['8', 'hours']]);
    expect([0, 425, 720, 1300].map((m) => `${sayClock(m)} ${partOfDay(m)}`)).toEqual(['12:00 at night', '7:05 in the morning', '12:00 in the afternoon', '9:40 in the evening']);
  });
});

it('stands between the title and the buttons on every screen', () => {
  const { rowsIn, hillIn, topOf } = all.time, { domeIn, lightAt } = all.alarm, { stepsIn, workTop, restFloor } = all.focus, { grid } = all.kit;
  for (const [name, b] of boxes()) {
    const inside = (what: string, x: number, y: number, r = 0) => {
      expect(x - r, `${what} left, ${name}`).toBeGreaterThanOrEqual(b.x0 - .5); expect(x + r, `${what} right, ${name}`).toBeLessThanOrEqual(b.x1 + .5);
      expect(y - r, `${what} top, ${name}`).toBeGreaterThanOrEqual(b.y0 - .5); expect(y + r, `${what} bottom, ${name}`).toBeLessThanOrEqual(b.y1 + .5);
    };
    for (let n = 1; n <= 5; n++) { const p = rowsIn(b, n); for (const y of p.ys) { inside('line', p.x0, y); inside('line', p.x1, y); } if (n > 1) expect(p.step, name).toBeGreaterThanOrEqual(44); }
    for (const v of [0, 1]) { const p = hillIn(b, 150); inside('hill', p.x, topOf(p, v)); inside('ground', p.x, p.foot); }
    const dome = domeIn(b); for (const q of [0, .25, .5, .75, 1]) inside('sun', ...lightAt(dome, q));
    const steps = stepsIn(b); for (const k of [0, 1]) { inside('work', steps.x - 102 * b.u, workTop(steps, k)); inside('rest', steps.x, restFloor(steps, k)); }
    for (const n of [all.nature.FIRST.length, all.nature.OTHERS.length, all.guided.FURTHER.length]) for (const q of grid(b, n, { cols: 3, r: 46, under: 26 }).rings) { inside('ring', q.x, q.y, q.r); expect(q.r * 2, `ring, ${name}`).toBeGreaterThanOrEqual(44); }
  }
});
