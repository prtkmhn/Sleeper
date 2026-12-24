import { expect, it } from 'vitest';
import beds from '../../public/beds/beds.json';
import { computeSoundParams } from '../core/context';
import { JOURNEY, journeyMusic } from '../core/garden';
import { MODES, modeById } from '../core/modes';
import { DEFAULT_MIX } from '../core/mix';
import { STAGE_IDS, stageFor } from '../core/stage';
import { VOICES } from '../core/voices';
import { LullEngine } from './engine';

it('the Journey has a song of its own that is not one of the sixteen', () => {
  expect(stageFor('journey')!.cast).toHaveLength(5);
  expect(STAGE_IDS).toHaveLength(16);
  expect(STAGE_IDS).not.toContain('journey');
  expect(MODES.map(m => m.id)).not.toContain('journey');
});

it('life only adds players until the whales, and every recording is in its key', () => {
  let before = 0;
  for (const [i, era] of JOURNEY.entries()) {
    const alive = VOICES.filter(v => journeyMusic((i + .9) / JOURNEY.length).sings[v]).length;
    expect(alive).toBeGreaterThanOrEqual(before);
    before = alive;
    expect(beds.songs[era.music.bed as 'wake'].key).toBe(stageFor('journey')!.key);
  }
  expect(before).toBe(5);
});

it('nothing jumps from one era to the next', () => {
  for (let i = 1; i < JOURNEY.length; i++) {
    const a = journeyMusic(i / JOURNEY.length - 1e-6), b = journeyMusic(i / JOURNEY.length + 1e-6);
    expect(b.pace).toBeCloseTo(a.pace, 3);
    expect(b.energy).toBeCloseTo(a.energy, 3);
    for (const v of VOICES) expect(b.sings[v] ?? 0).toBeCloseTo(a.sings[v] ?? 0, 3);
  }
});

const rate = 8000;
function hear(p: number, seconds = 60) {
  const engine = new LullEngine(rate, 7), mode = modeById('journey'), { sings } = journeyMusic(p);
  engine.setMode(mode, computeSoundParams(mode, { hour: 12, sessionMinutes: 0 }));
  engine.setTrims({ ...Object.fromEntries(VOICES.map(v => [v, 0])), ...sings }, { ...DEFAULT_MIX });
  const heard = new Set<string>();
  for (const seat of engine.band!.seats) for (const voice of seat.pool) {
    const start = voice.start;
    voice.start = function (...args) { heard.add(seat.part); start.apply(this, args); };
  }
  engine.play();
  const left = new Float32Array(32), right = new Float32Array(32);
  let peak = 0, sum = 0;
  for (let f = 0; f < seconds * rate; f += 32) {
    engine.process(left, right, 32);
    for (let i = 0; i < 32; i++) { peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i])); if (f > rate * 20) sum += left[i] ** 2; }
  }
  return { heard: [...heard].sort(), peak, loud: 10 * Math.log10(sum / ((seconds - 20) * rate)) };
}
it('first the glow alone, at the end everyone', () => {
  const dawn = hear(.1), whales = hear(.84);
  expect(dawn.heard).toEqual(['pad']);
  expect(whales.heard).toEqual([...VOICES].sort());
  for (const { peak, loud } of [dawn, whales]) { expect(peak).toBeLessThan(1); expect(loud).toBeGreaterThan(-50); }
  if (process.env.SHOW) console.log(dawn, whales);
});
