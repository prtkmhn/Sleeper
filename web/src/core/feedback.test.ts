import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { bedId, feedbackText, keepFeedback, keepNotes, nameOf, readFeedback, readNotes, STORAGE, withReview } from './auditions';

let box: Map<string, string>;
beforeEach(() => {
  box = new Map();
  vi.stubGlobal('localStorage', { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => { box.set(k, v); } });
});
afterEach(() => vi.unstubAllGlobals());

it('reads votes saved before there was a Hate: a Pass counts as one', () => {
  box.set(STORAGE, '{"bed:focus-22":{"heard":true,"vote":"Pass"},"bed:focus-3":{"heard":true,"vote":"Love"},"bed:x":{"heard":true,"vote":"Odd"},"bad":7}');
  const votes = readFeedback();
  expect(votes.get('bed:focus-22')).toEqual({ heard: true, vote: 'Pass' });
  expect(votes.get('bed:x')?.vote).toBeUndefined();
  expect(votes.has('bad')).toBe(false);
  expect(feedbackText(votes, [])).toBe('What I think of Lull\n\nLove\n- Focus 3\n\nHate\n- Focus 22');
});

it('keeps a vote, and takes it back on the second press', () => {
  const id = bedId('focus-22.m4a'), once = withReview(readFeedback(), id, 'Love');
  expect(keepFeedback(once)).toBe(true);
  expect(readFeedback().get('bed:focus-22')?.vote).toBe('Love');
  expect(withReview(once, id, 'Love').get(id)?.vote).toBeUndefined();
  expect(withReview(once, id, 'Pass').get(id)?.vote).toBe('Pass');
});

it('keeps your words, and throws away what is broken', () => {
  const note = { at: 5, about: 'Focus 22', text: 'soft, "good"' };
  expect(keepNotes([note])).toBe(true);
  expect(readNotes()).toEqual([note]);
  expect(feedbackText(new Map(), [note])).toContain('Focus 22: soft, "good"');
  for (const bad of ['{', '7', '[null,{"text":3}]']) { box.set('lull.notes.v1', bad); expect(readNotes()).toEqual([]); }
});

it('says so when the browser cannot keep anything', () => {
  vi.stubGlobal('localStorage', { getItem: () => { throw new Error('no'); }, setItem: () => { throw new Error('full'); } });
  expect(readNotes()).toEqual([]);
  expect(readFeedback().size).toBe(0);
  expect(keepNotes([])).toBe(false);
  expect(keepFeedback(new Map())).toBe(false);
});

it('names what you voted on in plain words', () => {
  expect(nameOf('animals:focus')).toBe('Focus, the animals');
  expect(nameOf('look:focus')).toBe('Focus, the picture');
  expect(nameOf('engine:focus')).toBe('Focus, all of it');
});
