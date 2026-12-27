import { readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { BedFile } from '../audio/beds';
import { fits, mayFetch, megabytes, planOf, sizeOf } from './offline';

const piece = (file: string, end = 60) => ({ file, start: 0, end, notes: [] });
const song = (...files: string[]) => ({ key: 'C', tempo: 60, pieces: files.map((f) => piece(f)) });
const songs = { rain: song('r1', 'r2'), sleep: song('s1'), focus: song('f1', 's1'), ocean: song('o1') };
const files = (...a: Parameters<typeof planOf>) => planOf(...a).map((p) => p.file);

describe('keeping songs', () => {
  it('fetches what you love first, then what you played lately, and nothing twice', () => {
    expect(files(songs, 'all', ['m:ocean'], ['m:focus', 's:nap'], () => false)).toEqual(['o1', 'f1', 's1', 'r1', 'r2']);
    expect(files(songs, 'all', [], [], (f) => f === 's1')).toEqual(['s1', 'f1', 'r1', 'r2', 'o1']);
  });
  it('keeps only the songs you love when you say so', () => {
    expect(files(songs, 'loved', ['m:rain'], ['m:focus'], () => false)).toEqual(['r1', 'r2']);
    expect(files(songs, 'loved', [], ['m:focus'], () => false)).toEqual([]);
  });
  it('says the size nearly right before anything is fetched', () => {
    const dir = new URL('../../public/beds/', import.meta.url), { songs: all } = JSON.parse(readFileSync(new URL('beds.json', dir), 'utf8')) as BedFile;
    const pieces = planOf(all, 'all', [], [], () => false), real = pieces.reduce((a, p) => a + statSync(new URL(p.file, dir)).size, 0);
    expect(Math.abs(sizeOf(pieces) / real - 1)).toBeLessThan(.1); expect(megabytes(real)).toMatch(/^\d+ MB$/);
  });
  it('never takes mobile data unless a finger said so', () => {
    for (const net of [{ online: true, type: 'cellular' }, { online: true, type: 'wifi', saveData: true }]) { expect(mayFetch(net, false, false, true)).toBe('ask'); expect(mayFetch(net, true, false, true)).toBe('yes'); }
    expect(mayFetch({ online: true, type: 'wifi' }, false, true, true)).toBe('yes'); expect(mayFetch({ online: false }, true, false, true)).toBe('off');
  });
  it('goes on by itself only where that is surely free', () => {
    expect(mayFetch({ online: true }, false, true, true)).toBe('ask'); expect(mayFetch({ online: true }, false, false, true)).toBe('yes'); expect(mayFetch({ online: true }, false, true, false)).toBe('yes');
  });
  it('looks for free space first', () => {
    expect(fits(180e6, { quota: 1e9, usage: 1e8 })).toBe(true); expect(fits(180e6, { quota: 2e8, usage: 1e7 })).toBe(false); expect(fits(180e6)).toBe(true);
  });
});
