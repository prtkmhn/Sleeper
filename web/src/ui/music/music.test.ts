import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { STAGE_IDS } from '../../core/stage';
import { withReview, type Feedback } from '../../core/auditions';
import { pick, songs } from './pieces';
import { solo, wav } from './solo';

const beds = JSON.parse(readFileSync('public/beds/beds.json', 'utf8'));
const all = songs(beds), none: Feedback = new Map();
const pieces = all.flatMap(s => s.pieces);

describe('the page with every piece of music', () => {
  it('holds every recording of all sixteen songs once, with a file that is there', () => {
    expect(all.map(s => s.id).sort()).toEqual([...STAGE_IDS].sort());
    expect(pieces.length).toBe(Object.values(beds.songs as Record<string, { pieces: unknown[] }>).reduce((n, s) => n + s.pieces.length, 0));
    expect(new Set(all.flatMap(s => [...s.pieces, ...s.animals.flatMap(a => a.items)]).map(i => i.id)).size)
      .toBe(pieces.length + all.reduce((n, s) => n + s.animals.length * 3, 0));
    for (const p of pieces) expect(readFileSync('public' + p.url!).length).toBeGreaterThan(1000);
  });
  it('says who made each piece', () => {
    for (const p of pieces) expect(p.by).toMatch(p.maker === 'chatgpt' ? /^ChatGPT$/ : / by HoliznaCC0$/);
    expect(pieces.some(p => /Â|\d+-\d+ s/.test(p.by))).toBe(false);
  });
  it('filters by song, maker and what is loved', () => {
    expect(pick(all, { song: 'rain', maker: '', loved: false }, none)).toHaveLength(1);
    const ai = pick(all, { song: '', maker: 'chatgpt', loved: false }, none);
    expect(ai.flatMap(s => s.pieces).every(p => p.maker === 'chatgpt')).toBe(true);
    expect(ai.every(s => !s.animals.length)).toBe(true);
    expect(pick(all, { song: '', maker: '', loved: true }, none)).toEqual([]);
    const loved = pick(all, { song: '', maker: '', loved: true }, withReview(none, pieces[3].id, 'Love'));
    expect(loved.flatMap(s => s.pieces)).toEqual([pieces[3]]);
  });
  it.each(all.map(s => [s.id, s] as const))('%s: every animal can be heard alone, high, middle and low', (id, song) => {
    for (const { items } of song.animals) {
      const heard = items.map(({ solo: s }) => {
        const [l, r] = solo(id, s!.part, s!.pitch, 24, 12000);
        const rms = (from: number, to: number) => Math.sqrt(l.subarray(from, to).reduce((t, v) => t + v * v, 0) / (to - from));
        expect(rms(0, 6 * 12000), `${items[0].title} ${s!.part} ${s!.pitch} starts within 6 s`).toBeGreaterThan(1e-4);
        expect(wav(l, r, 12000).byteLength).toBe(44 + l.length * 4);
        return l;
      });
      expect(heard[0].some((v, i) => v !== heard[2][i]), items[0].title + ' high and low differ').toBe(true);
    }
  });
});
