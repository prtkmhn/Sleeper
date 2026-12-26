import { describe, expect, it } from 'vitest';
import { curves } from './index';
import { lacks, type Need, order } from './workshop';

const need = (id: string, wide: number, rough?: Need): Need => ({ id, details: [.6], wide, rough });

describe('the workshop of the ride', () => {
  it('makes your animal first, then you, both rough before anything is made fine', () => {
    const jobs = order([need('whale', 1200, need('whale', 340)), need('rider', 300, need('rider', 110)), need('calf', 400), need('rock', 500)]);
    expect(jobs.map((j) => `${j.need.id} ${j.fine ? 'fine' : 'rough'}`)).toEqual(['whale rough', 'rider rough', 'whale fine', 'rider fine', 'calf fine', 'rock fine']);
  });
  it('makes nothing twice, but a small friend you now ride on gets a finer skin', () => {
    const big = { need: need('turtle', 1000), fine: true }, small = { need: need('turtle', 270), fine: true }, rough = { need: need('turtle', 340), fine: false };
    expect(lacks(undefined, rough)).toBe(true); expect(lacks({ fine: false, asked: 340 }, rough)).toBe(false); expect(lacks({ fine: false, asked: 340 }, big)).toBe(true);
    expect(lacks({ fine: true, asked: 270 }, big)).toBe(true); expect(lacks({ fine: true, asked: 1000 }, small)).toBe(false); expect(lacks({ fine: true, asked: 1000 }, big)).toBe(false);
  });
});
describe('a body in a turn', () => {
  it('bends to one side at both ends, and the stiff middle stays where it is', () => {
    const arc = [.32, .22, .02], nose = curves([.5, 0, 0], arc), tail = curves([-.5, 0, 0], arc);
    expect(nose[2]).toBeGreaterThan(.05); expect(tail[2]).toBeGreaterThan(.04);
    expect(curves([.02, .1, .1], arc)).toEqual([.02, .1, .1]); expect(curves([.3, .1, 0], [0, 0, 0])).toEqual([.3, .1, 0]);
  });
});
