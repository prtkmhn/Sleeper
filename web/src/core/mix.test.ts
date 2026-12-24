import { describe, expect, it } from 'vitest';
import { lift, mixFor, NATURE, NATURE_NAMES, natureLevel, READY, readyMix, SOFT, soften, songMix, unfold, type NatureName } from './mix';
import { STAGES } from './stage';

const st = { mixes: {}, ocean: .5, ambience: .25 };
const songs = Object.keys(STAGES), written = (id: string) => Object.keys(STAGES[id].ambience);

describe('a mix of any song', () => {
  it('starts with the sounds of nature it was written with, and those only', () => {
    for (const id of songs) for (const n of NATURE_NAMES) {
      const level = natureLevel(id, n, mixFor(id, st), {});
      if (written(id).includes(n)) expect(level, `${id} ${n}`).toBeGreaterThan(0);
      else if (n !== 'waves' && n !== 'rain') expect(level, `${id} ${n}`).toBe(0);
    }
  });
  it('moves one sound of nature and leaves every other where it was', () => {
    for (const id of songs) {
      const mix = mixFor(id, st), before = NATURE_NAMES.map((n) => natureLevel(id, n, mix, {}));
      const own = unfold(id, {}, mix, {});
      for (const moved of NATURE_NAMES) {
        const trims = { ...own.trims, [moved]: 1.7 }, after = mixFor(id, { ...st, mixes: { [id]: own.mix } });
        NATURE_NAMES.forEach((n, i) => expect(natureLevel(id, n, after, trims), `${id} ${moved} ${n}`).toBeCloseTo(n === moved ? 1.7 : before[i], 5));
      }
    }
  });
  it('raises evenly: silent at the bottom, as written in the middle, always louder further up', () => {
    expect([lift(0), lift(1)]).toEqual([0, 1]);
    for (let v = .1; v <= 2; v += .1) expect(lift(v)).toBeGreaterThan(lift(v - .1));
  });
});

describe('ready mixes', () => {
  const level = (id: string, name: string, n: NatureName) => { const m = readyMix(id, name); return natureLevel(id, n, songMix(m.mix), m.trims); };
  it('sound the same way in every song', () => {
    for (const id of songs) {
      expect(readyMix(id, 'As written')).toEqual({ mix: {}, trims: {} });
      for (const n of NATURE_NAMES) expect(level(id, 'Only music', n), `${id} ${n}`).toBe(0);
      expect(level(id, 'Rainy night', 'rain')).toBe(.5);
      expect(level(id, 'By the fire', 'fire')).toBe(.5);
      expect(readyMix(id, 'Only the sea').mix.music).toBe(0);
      expect(level(id, 'Only the sea', 'waves')).toBe(.5);
      expect(readyMix(id, 'No animals').mix.animals).toBe(0);
    }
  });
  it('keep every level inside its fader', () => {
    for (const id of songs) for (const name of Object.keys(READY)) for (const n of NATURE_NAMES) {
      expect(level(id, name, n)).toBeGreaterThanOrEqual(0);
      expect(level(id, name, n)).toBeLessThanOrEqual(2);
    }
  });
});

describe('nature stays behind the music', () => {
  const plain = { ...st, mixes: {} };
  it('starts at 40% in every song and no ready mix goes over 50%', () => {
    for (const id of songs) {
      for (const n of written(id)) if (n in NATURE) expect(natureLevel(id, n as never, mixFor(id, plain), {}), id + n).toBeCloseTo(SOFT);
      for (const name of Object.keys(READY)) {
        const { mix, trims } = readyMix(id, name);
        for (const n of NATURE_NAMES) expect(natureLevel(id, n, mixFor(id, { ...plain, mixes: { [id]: mix } }), trims), id + name + n).toBeLessThanOrEqual(.5);
      }
    }
  });
  it('turns loud saved nature down to half and leaves the music alone', () => {
    const now = soften({ mix: { music: 1.2, sea: 1.5, ambience: 1.4 }, trims: { bells: 1.5 } });
    expect(now).toEqual({ mix: { music: 1.2, sea: .5, ambience: 1 }, trims: { bells: 1.5 } });
    const own = soften({ mix: { sea: 1, weather: 1 }, trims: { waves: 1.4, rain: .2 } });
    expect(own).toEqual({ mix: { sea: 1, weather: 1 }, trims: { waves: .5, rain: .2 } });
    expect(soften(own)).toEqual(own);
  });
});
