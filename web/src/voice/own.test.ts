import { expect, it, vi } from 'vitest';
import { loudness, trim, wav } from './level';
import { finish } from './level';
vi.mock('../state/session', () => ({ ENDING_MS: 60000, getSession: () => ({}), toggle: () => {} }));
vi.mock('../audio/player', () => ({ player: {} }));
import { linesOf, LONGEST, MOST } from './own';

it('makes one breath of every line you write', () => {
  expect(linesOf('I am proud of today\n\n  I can   rest now. \n...\n- \nReally?')).toEqual(['I am proud of today.', 'I can rest now.', 'Really?']);
  expect(linesOf('')).toEqual([]);
});
it('cuts a long text where its sentences end, loses no word, and knows a limit', () => {
  const text = Array.from({ length: 30 }, (_, i) => `This is sentence number ${i}, and it is calm.`).join(' '), l = linesOf(text);
  expect(l.every((t) => t.length <= LONGEST)).toBe(true); expect(l.join(' ')).toBe(text); expect(linesOf('word '.repeat(200)).join(' ').match(/word/g)).toHaveLength(200); expect(linesOf('a\n'.repeat(500))).toHaveLength(MOST);
});
const rate = 24000, tone = (quiet: number, a: number, s = 1) => Float32Array.from({ length: rate * (s + 2 * quiet) }, (_, i) => i > quiet * rate && i < (quiet + s) * rate ? a * Math.sin(i * 2 * Math.PI * 440 / rate) : 0);
it('makes loud and soft lines equally loud, without silence at the ends and without clipping', () => {
  for (const a of [.02, .2, .9]) { const y = finish(tone(1, a), rate); expect(loudness(y, rate)).toBeCloseTo(-20, 0); expect(y.length / rate).toBeLessThan(1.25); expect(Math.max(...y.map(Math.abs))).toBeLessThan(.71); }
  // A sine at full scale in one channel is -3 LUFS by definition, at 997 Hz.
  expect(loudness(Float32Array.from({ length: rate * 2 }, (_, i) => Math.sin(i * 2 * Math.PI * 997 / rate)), rate)).toBeCloseTo(-3.01, 1);
  expect(trim(new Float32Array(rate), rate)).toHaveLength(0); expect(finish(new Float32Array(rate), rate)).toHaveLength(0);
});
it('writes a wav that says what is in it', () => { const b = new DataView(wav(new Float32Array(10), rate)); expect(b.byteLength).toBe(64); expect(b.getUint32(24, true)).toBe(rate); expect(b.getUint32(40, true)).toBe(20); });
