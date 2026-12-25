import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { growSong, songsInRealm } from '../src/core/garden';
import { recipeToMode } from '../src/core/recipe';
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

  // The songs of each world as this app grows them now, for the Swift tests to compare with.
  // After a change on purpose: GEN_IOS=1 npx vitest run test/ios-copies.test.ts
  it('the iPhone tests know the songs of every world', () => {
    const now = Object.keys(garden.realmSongs).map((realm) => ({
      realm,
      songs: songsInRealm(realm),
      grown: Array.from({ length: 14 }, (_, n) => { const recipe = growSong(realm, n)!; return { n, recipe, id: recipeToMode(recipe).mode.id }; }),
    }));
    const file = join(ios, 'Tests/LullCoreTests/Fixtures/world-songs.json');
    if (process.env.GEN_IOS === '1') writeFileSync(file, JSON.stringify(now, null, 1));
    expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual(now);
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
