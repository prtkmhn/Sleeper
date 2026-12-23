import { afterEach, expect, it, vi } from 'vitest';
import { engines, feedbackJson, imported, readFeedback, recordings, STORAGE, withReview } from '../src/core/auditions';

afterEach(() => vi.unstubAllGlobals());

it('offers a unique engine preview per stage and isolates broken or duplicate candidates', () => {
  expect(new Set(engines.map(t => t.id)).size).toBe(16);
  const good = { id: 'calm', source: 'A', category: 'Ocean', title: 'Calm', url: '/auditions/calm.m4a' };
  const list = recordings([null, {}, good, good, { ...good, id: 'engine:sleep' },
    { ...good, id: 'bad', url: 'https://elsewhere.example/audio' }]);
  expect(list).toHaveLength(1);
  expect(list[0]).toMatchObject(good);
  expect(recordings({})).toEqual([]);
});

it('keeps votes independent of hearing, allows changing and withdrawing votes and survives reload', () => {
  const heard = withReview(new Map(), 'a');
  const loved = withReview(heard, 'b', 'Love');
  const saved = withReview(loved, 'b');
  const store = new Map([[STORAGE, JSON.stringify(Object.fromEntries(saved))]]);
  vi.stubGlobal('localStorage', { getItem: (key: string) => store.get(key) });
  expect(readFeedback()).toEqual(saved);
  expect(loved.get('b')).toEqual({ heard: false, vote: 'Love' });
  expect(saved.get('b')).toEqual({ heard: true, vote: 'Love' });
  const passed = withReview(saved, 'b', 'Pass');
  expect(passed.get('b')?.vote).toBe('Pass');
  expect(withReview(passed, 'b', 'Pass').get('b')?.vote).toBeUndefined();
  expect(withReview(heard, 'a')).toBe(heard);
  store.set(STORAGE, '{');
  expect(readFeedback().size).toBe(0);
});

it('uses stable local file IDs and omits private filenames, dates and audio from feedback', () => {
  const file = { name: 'Private song.mp3', size: 3456789, lastModified: 1760000000000 } as File;
  const track = imported(file);
  expect(imported(file).id).toBe(track.id);
  const json = feedbackJson(withReview(new Map(), track.id, 'Pass'), [track]);
  expect(json).not.toContain('Private song');
  expect(json).not.toContain(String(file.lastModified));
  expect(JSON.parse(json)[0]).toEqual({ id: track.id, category: 'Private', source: 'My files', vote: 'Pass', heard: false });
});
