import { beforeEach, describe, expect, it } from 'vitest';
import { STAGES } from '../../../core/stage';
import { selectMode, setMixLevel } from '../../../state/session';
import { settings } from '../../../state/store';
import { levelOf, setLevel } from './level';

describe('how loud a thing is, 0..2, and 1 as the song was written', () => {
  beforeEach(() => { settings.set({ mixes: {}, trims: {}, parts: {} }); selectMode('ocean'); });
  it('starts as written, for everything the song has', () => {
    expect(levelOf('waves', 'ocean')).toBeCloseTo(1, 1); expect(levelOf('melody', 'ocean')).toBeCloseTo(1, 1); expect(levelOf('bass', 'ocean')).toBeCloseTo(1, 1);
  });
  it('says nothing for what the song does not have, and a pull brings it', () => {
    const silent = (['rain', 'thunder', 'fire'] as const).find((n) => !STAGES.ocean.ambience[n])!;
    expect(levelOf(silent, 'ocean')).toBe(0); setLevel(silent, 1); expect(levelOf(silent, 'ocean')).toBeCloseTo(1, 1);
  });
  it.each(['waves', 'melody', 'bass', 'bells'])('%s: what you pull is what it says, all the way', (id) => {
    for (const v of [0, .3, 1, 1.6, 2]) { setLevel(id, v); expect(levelOf(id, 'ocean')).toBeCloseTo(v, 1); }
  });
  it('one thing never moves another', () => { setLevel('waves', .2); expect(levelOf('melody', 'ocean')).toBeCloseTo(1, 1); expect(levelOf('bass', 'ocean')).toBeCloseTo(1, 1); });
  it('is still there when all of nature was off', () => { setMixLevel('ambience', 0); expect(levelOf('waves', 'ocean')).toBe(0); setLevel('waves', 1); expect(levelOf('waves', 'ocean')).toBeGreaterThan(.5); });
});
