import { readFileSync, statSync } from 'node:fs';
import { expect, it } from 'vitest';
import type { BedFile } from '../audio/beds';
import { CARDS } from '../dsp/animal-cards';
import { LullEngine } from '../dsp/engine';
import { tunesFor } from '../dsp/song-sheet';
import { songs } from '../ui/music/pieces';
import { publicStage, savedStages } from '../ui/sounds';
import { nameOf } from './auditions';
import { computeSoundParams } from './context';
import { sceneFor, whyOf } from './garden';
import { MODES, modeById } from './modes';
import { understand } from './smartpick';
import { OCEAN_SONGS, STAGES, STAGE_IDS, stageFor } from './stage';

const beds = JSON.parse(readFileSync('public/beds/beds.json', 'utf8')) as BedFile & { songs: Record<string, { pieces: { file: string; seconds: number; from: string }[] }> };
const FAR = [['ice', 'Ice Cave'], ['fire', 'Fire Vents']] as const;

it('the ocean has eighteen songs, and everything that knows sixteen still does', () => {
  expect([...OCEAN_SONGS].sort()).toEqual([...STAGE_IDS, 'ice', 'fire'].sort());
  expect(STAGE_IDS).toHaveLength(16);
  expect(Object.keys(STAGES)).toHaveLength(16);
  expect(MODES).toHaveLength(16);
});

it.each(FAR)('%s has a name wherever one is shown', (id, name) => {
  expect([stageFor(id)!.name, modeById(id).name, publicStage(id)!.name, savedStages(['m:' + id])[0].name, nameOf('bed:' + id + '-1'), understand(name).mode]).toEqual([name, name, name, name, name + ' 1', id]);
  expect(whyOf(id)).toBe(stageFor(id)!.line);
  // The old Sea shows water it knows.
  const scene = sceneFor(id, { date: new Date('2026-12-26T22:00:00'), minutes: 0, trees: 0 } as unknown as Parameters<typeof sceneFor>[1]);
  expect(STAGE_IDS).toContain(scene.mode);
});

it.each(FAR)('%s has recordings of its own, all in its key, and every animal has its lines', (id) => {
  const stage = stageFor(id)!, bed = beds.songs[id];
  expect(bed.key).toBe(stage.key);
  expect(bed.pieces.length).toBeGreaterThanOrEqual(4);
  for (const p of bed.pieces) {
    expect(statSync('public/beds/' + p.file).size).toBeGreaterThan(2e5);
    expect(p.notes.length).toBeGreaterThanOrEqual(Math.floor(p.end / 2));
    expect(p.cuts).toHaveLength(3);
  }
  for (const c of stage.cast) for (const tune of Object.values(tunesFor(stage, c.part, CARDS[c.species]))) expect(tune.halves[0].notes.length).toBeGreaterThan(1);
  expect(songs(beds, OCEAN_SONGS).find((s) => s.id === id)!.pieces[0].by).toBe('Composed for Lull');
});

it.each(FAR)('%s also plays without its recordings, as loud as the others and never over', (id) => {
  const rate = 16000, loud = (song: string) => {
    const engine = new LullEngine(rate, 7), mode = modeById(song), left = new Float32Array(128), right = new Float32Array(128);
    engine.setMode(mode, computeSoundParams(mode, { hour: 22, sessionMinutes: 0 }));
    engine.play();
    let peak = 0, sum = 0, n = 0;
    for (let f = 0; f < 50 * rate; f += 128) {
      engine.process(left, right, 128);
      for (let i = 0; i < 128; i++) { peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i])); if (f > rate * 25) { sum += left[i] ** 2 + right[i] ** 2; n += 2; } }
    }
    return { peak, db: 10 * Math.log10(sum / n) };
  };
  const mine = loud(id);
  if (process.env.SHOW) console.log(id, mine, loud('recovery'), loud('hibernation'));
  expect(mine.peak).toBeLessThan(1);
  expect(mine.db).toBeGreaterThan(-40);
  expect(mine.db).toBeLessThan(-12);
});
