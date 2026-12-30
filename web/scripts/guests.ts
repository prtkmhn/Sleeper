// Listens to the recordings in public/auditions and writes what the player has to know about them: node --import tsx scripts/guests.ts
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { hear } from '../src/audio/hear';
import { OCEAN_SONGS, stageFor } from '../src/core/stage';

const rate = 48000, list = JSON.parse(readFileSync('public/auditions/index.json', 'utf8')) as { id: string; title: string; source: string; category: string; url: string }[];
const all = list.map((t) => {
  const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', 'public' + t.url, '-ac', '2', '-ar', String(rate), '-f', 'f32le', '-'], { maxBuffer: 2 ** 30 }), x = new Float32Array(raw.buffer, raw.byteOffset, raw.byteLength / 4);
  const sides = [0, 1].map((c) => Float32Array.from({ length: x.length / 2 }, (_, i) => x[i * 2 + c])), home = OCEAN_SONGS.find((id) => stageFor(id)!.name === t.category || id === t.category.toLowerCase()) ?? 'relax';
  const piece = { file: '..' + t.url, ...hear(sides, rate) }; console.log(t.title.padEnd(26), home.padEnd(12), piece.start, piece.end, piece.gain, JSON.stringify(piece.notes.slice(0, 3)));
  return { id: 'g-' + t.id, name: t.title, by: t.source, home, song: { key: 'C', tempo: stageFor(home)!.tempo.start, pieces: [piece] } };
});
writeFileSync('src/core/guests.json', JSON.stringify(all) + '\n');
