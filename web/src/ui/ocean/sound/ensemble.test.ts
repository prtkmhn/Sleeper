import { describe, expect, it } from 'vitest';
import { OCEAN_SONGS } from '../../../core/stage';
import { worldSongs } from '../../../core/worlds';
import { settings } from '../../../state/store';
import { selectMode } from '../../../state/session';
import { CAST, KIND } from '../../../world/ocean/kinds';
import { castList, PLAYERS } from '../../../world/ocean/ensemble';
import { instrumentRows } from './faders';
import { levelOf, setLevel } from './level';

const catalogue = [...OCEAN_SONGS, ...worldSongs().flatMap(w => w.songs.map(s => s.id))];
describe('fine controls follow the swimmer', () => {
  it('covers every catalogue entry and destination', () => {
    expect(new Set(catalogue).size).toBe(103);
    expect(OCEAN_SONGS.length).toBe(18);
  });
  it.each(OCEAN_SONGS)('keeps the %s companions even with music from elsewhere', world => {
    const pairs = castList(world, 'white').slice(0,4);
    for (const song of catalogue) {
      const rows = instrumentRows(world, song, settings.get());
      expect(rows.map(r => r.name)).toEqual(['Strings','Clarinet','Piano','Flute']);
      expect(rows.map(r => r.animal)).toEqual(CAST[world].map(f => KIND[f.kind].name));
      expect(rows.map(r => r.id)).toEqual(pairs.map(r => r.id));
    }
  });
  it.each([catalogue[0], catalogue[18]])('changes only the requested player in %s and reflects the water gesture', song => {
    selectMode(song);
    const rows = () => instrumentRows('lullaby', song, settings.get());
    for (const [index, part] of PLAYERS.entries()) {
      const before = rows().map(r => r.value);
      rows()[index].set(0);
      expect(levelOf('player-' + part, song)).toBe(0);
      setLevel('player-' + part, 1.26);
      before[index] = .63;
      expect(rows().map(r => r.value)).toEqual(before);
    }
  });
});
