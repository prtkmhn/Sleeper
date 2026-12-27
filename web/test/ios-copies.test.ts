import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { growSong, songsInRealm } from '../src/core/garden';
import { recipeToMode, sketchRecipe } from '../src/core/recipe';
import { parsePrompt } from '../src/core/sessions';
import garden from '../../shared/garden.json';

// The iPhone package carries copies of the shared spec and fixtures (SwiftPM can't
// reach outside its folder). This keeps the copies from drifting.
const root = join(__dirname, '..', '..');
const shared = join(root, 'shared');
const ios = join(root, 'ios', 'LullCore');

describe('iOS copies of shared files', () => {
  it('modes.json matches', () => {
    expect(readFileSync(join(ios, 'Sources/LullCore/Resources/modes.json'), 'utf8')).toBe(
      readFileSync(join(shared, 'modes.json'), 'utf8'),
    );
  });
  it('sessions.json matches', () => {
    expect(readFileSync(join(ios, 'Sources/LullCore/Resources/sessions.json'), 'utf8')).toBe(
      readFileSync(join(shared, 'sessions.json'), 'utf8'),
    );
  });

  it('garden.json matches', () => {
    expect(readFileSync(join(ios, 'Sources/LullCore/Resources/garden.json'), 'utf8')).toBe(
      readFileSync(join(shared, 'garden.json'), 'utf8'),
    );
  });

  it('stages.json matches', () => {
    expect(readFileSync(join(ios, 'Sources/LullCore/Resources/stages.json'), 'utf8')).toBe(
      readFileSync(join(shared, 'stages.json'), 'utf8'),
    );
  });

  // What this app makes now, for the Swift tests to compare with: the songs of each world, and what comes of your words.
  // After a change on purpose: GEN_IOS=1 npx vitest run test/ios-copies.test.ts
  it('the iPhone tests know what the web makes now', () => {
    const now = {
      songs: Object.keys(garden.realmSongs).map((realm) => ({
        realm,
        songs: songsInRealm(realm),
        grown: Array.from({ length: 14 }, (_, n) => { const recipe = growSong(realm, n)!; return { n, recipe, id: recipeToMode(recipe).mode.id }; }),
      })),
      recipes: ['rain on a tin roof in kyoto at 2am, a little lonely', 'floating through a nebula', 'cozy cabin, snow outside, fire crackling',
        'sunny cafe with a record playing', 'desert temple at dusk', 'running in the forest at sunrise', 'whimsical fairy garden',
        'stormy night at sea', 'deep focus coding session', 'something', ''].map((prompt) => {
        const recipe = sketchRecipe(prompt), { mode, realm, base } = recipeToMode(recipe);
        const { id, rootMidi, scale, progression, tempo, chordSeconds, brightness, density, layers, orchestra, palette, name } = mode;
        return { prompt, recipe, id, realm, base, rootMidi, scale, progression, tempo, chordSeconds, brightness, density, layers, orchestra, palette, name };
      }),
      prompts: ['calm rainy reading', 'deep work for 2 hours', 'power nap 25 min', 'help me sleep', 'stormy night by the fire', 'quick task, emails',
        'I feel anxious', 'baby bedtime lullaby', 'morning run', 'birds and a stream in the forest', '40hz gamma focus', 'ASMR crackle 30 mins',
        'something happy and bright', 'ocean waves to unwind 1.5h', 'tinnitus', '', 'cook dinner', 'lofi vinyl study', 'sunset wind down',
        'hibernate long', 'meditate 10m', 'spatial orbit'].map((text) => ({ text, expected: parsePrompt(text) })),
    };
    const file = join(ios, 'Tests/LullCoreTests/Fixtures/web-now.json');
    if (process.env.GEN_IOS === '1') writeFileSync(file, JSON.stringify(now));
    expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual(JSON.parse(JSON.stringify(now)));
  });

  it('fixtures match', () => {
    const names = readdirSync(join(shared, 'fixtures')).filter((f) => f.endsWith('.json'));
    expect(names.length).toBeGreaterThanOrEqual(4);
    for (const f of names) {
      expect(readFileSync(join(ios, 'Tests/LullCoreTests/Fixtures', f), 'utf8'), f).toBe(
        readFileSync(join(shared, 'fixtures', f), 'utf8'),
      );
    }
  });
});

// A Mac takes Names.tsx and names.ts for one module, and the app cannot be built there.
it('no two modules differ only in capitals', () => {
  const src = join(__dirname, '..', 'src'), all = (readdirSync(src, { recursive: true }) as string[]).filter((f) => /\.tsx?$/.test(f)).map((f) => f.replace(/\.tsx?$/, ''));
  const seen = new Map<string, string>(), twice: string[] = [];
  for (const f of all) { const was = seen.get(f.toLowerCase()); if (was && was !== f) twice.push(`${was} and ${f}`); seen.set(f.toLowerCase(), f); }
  expect(twice).toEqual([]);
});
