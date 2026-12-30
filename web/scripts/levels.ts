// Every song as it opens, side by side: how loud the music, the animals and nature stand, and the highest peak.
//   node --import tsx scripts/levels.ts 0/2
import { OCEAN_SONGS } from '../src/core/stage';
import { GUESTS } from '../src/core/guests';
import { worldSongs } from '../src/core/worlds';
import { modeById } from '../src/core/modes';
const [part, of] = (process.argv[2] ?? '0/1').split('/').map(Number); process.argv.splice(2);
const { render } = await import('./pieces');
const all = [...OCEAN_SONGS, ...worldSongs().flatMap((w) => w.songs.map((s) => s.id)), ...GUESTS.map((g) => g.id)].filter((_, i) => i % of === part);
for (const id of all) {
  const h = render(id); let peak = 0; for (const x of h.sound) for (const v of x) peak = Math.max(peak, Math.abs(v));
  console.log(JSON.stringify({ id, name: modeById(id).name, out: +h.out.toFixed(1), animals: +(h.animals - h.music).toFixed(1), nature: +(h.nature - h.music).toFixed(1), peak: +peak.toFixed(2) }));
}
