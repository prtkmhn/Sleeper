import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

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
