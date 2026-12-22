import { describe, expect, it } from 'vitest';
import { pickMood, understand } from '../src/core/smartpick';
import { STAGE_IDS, STAGES } from '../src/core/stage';

it.each([
  ['Rainy evening, cozy', 'rain'],
  ['a gentle DRIZZLE', 'rain'],
  ['stormy outside', 'rain'],
  ['help me fall asleep', 'sleep'],
  ['a short nap', 'sleep'],
  ['DEEP SLEEP tonight', 'hibernation'],
  ['very still water', 'hibernation'],
  ['a music-box melody', 'lullaby'],
  ['wind down before bedtime', 'lullaby'],
  ['floating in space', 'odyssey'],
  ['some spatial audio', 'odyssey'],
  ['read a book', 'study'],
  ['lo-fi for homework', 'study'],
  ['time to concentrate', 'focus'],
  ['coding at my desk', 'focus'],
  ['deep work and concentration', 'deeperfocus'],
  ['I want to get in the zone', 'deeperfocus'],
  ['a little energy', 'uplift'],
  ['something to cheer up', 'uplift'],
  ['morning sunlight', 'wake'],
  ['the first light at daybreak', 'wake'],
  ['a running soundtrack', 'move'],
  ['gym time', 'move'],
  ['help me breathe', 'recovery'],
  ['anxious after my shift', 'recovery'],
  ['quiet and cosy', 'relax'],
  ['let me unwind', 'relax'],
  ['birds in the woods', 'nature'],
  ['a forest stream', 'nature'],
  ['ocean waves at the beach', 'ocean'],
  ['a whale song', 'ocean'],
  ['pebble ripples', 'skipping'],
  ['  Nature Elements  ', 'nature'],
  ['some seafood', 'relax'],
  ['✨', 'relax'],
])('matches %s to %s', (phrase, id) => expect(pickMood(phrase)).toBe(id));

it('accepts every stage name, with a stage-only fallback', () => {
  for (const id of STAGE_IDS) expect(pickMood(STAGES[id].name)).toBe(id);
  expect(pickMood('???', 'study')).toBe('study');
  expect(pickMood('???', 'fireside')).toBe('relax');
});

describe('what someone asks for', () => {
  it.each([
    ['brown noise', { mode: null, noise: 'brown', session: null, minutes: null }],
    ['20 minutes', { mode: null, noise: null, session: null, minutes: 20 }],
    ['power nap', { session: 'powernap', minutes: null }],
    ['rain for 30 min', { mode: 'rain', session: null, minutes: 30 }],
    ['calm rainy reading for 45 min', { session: 'read', minutes: 45 }],
    ['Focus', { mode: 'focus', session: null }],
    ['work', { mode: 'focus', session: null }],
    ['ocean with pink noise', { mode: 'ocean', noise: 'pink' }],
    ['???', { mode: 'relax', session: null }],
  ])('%s', (words, wish) => expect(understand(words)).toMatchObject(wish));
  it('brings the rain along', () => expect(understand('calm rainy reading for 45 min').layers.rain).toBeGreaterThan(0));
});
