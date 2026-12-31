import { describe, expect, it, vi } from 'vitest';
vi.mock('../../../audio/player', () => ({ player: {} }));
import { PARTED } from '../../../core/parted';
import { realOf } from '../../../core/real';
import { songLists } from './lists';

const real = realOf('rain').map((r) => r.id);
describe('the songs of a world', () => {
  it('Rain shows its six real songs and nothing else; everything else stands under All', () => {
    const l = songLists('rain', [], real[0]); expect(l.lists['This World']).toEqual(real); expect(l.here).toBe(6);
    for (const id of ['rain', 'old-rain', 'sleep', ...real]) expect(l.lists.All, id).toContain(id);
    expect(l.lists.All.length).toBeGreaterThan(120); expect(new Set(l.lists.All).size).toBe(l.lists.All.length);
  });
  it('what is heard is always there, also while it is something else', () => { expect(songLists('rain', [], 'sleep').lists['This World']).toEqual(['sleep', ...real]); expect(songLists('rain', []).lists['This World'][0]).toBe('rain'); });
  it('a world without real songs is as it was: its own first, then all the others', () => { const l = songLists('sleep', []); expect(l.lists['This World'][0]).toBe('sleep'); expect(l.lists['This World'].length).toBe(l.lists.All.length); });
  it('the song a machine made stands in no list', () => { const { All } = songLists('rain', []).lists; for (const p of PARTED) expect(All).not.toContain(p.id); });
});
