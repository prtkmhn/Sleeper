import { readFileSync, writeFileSync } from 'node:fs';
import { STAGES } from '../src/core/stage';

const path = process.argv[2] ?? '.build/r5-sound/renders';
type Row = { name: string, bpm: number, rate: number, centroid: number, rms: number, bands: number[], peak: number, clicks: number, jump: number, speed: number, instruments: string[], entries: Record<string, number> };
const rows: Row[] = JSON.parse(readFileSync(path + '/stats.json', 'utf8'));
const features = rows.map(r => [r.rate, r.centroid, ...r.bands]);
const columns = features[0].map((_, j) => features.map(a => a[j]));
const sd = columns.map(c => {
  const mean = c.reduce((a, b) => a + b) / c.length;
  return Math.sqrt(c.reduce((a, b) => a + (b - mean) ** 2, 0) / c.length);
});
const lines = ['# Stage distances', '',
  'All measurements cover 45 seconds, including entrances, without ocean ambience. Spectral centroid is power weighted. Bands are percent energy below 250 Hz, 250–2000 Hz and above. Flux onsets/s use a local 17-frame peak test on 2048-point Hann spectra, 512-sample hop. BPM uses the median of half-beat-quantized audio-clock trigger intervals within 0.14 beat of the starting grid. Sparse sustained voices require a metrical prior. RMS and peak are stereo dBFS and 4× oversampled dBTP estimates. Clicks count channel steps >0.18 FS. Speed includes instrumentation, excludes bank load and analysis.',
  '', '|Stage|BPM|Onsets/s|Hz|RMS|L/M/H %|Peak|Clicks|Max step|Speed ×|Instruments|Dry RMS entries s|',
  '|---|---|---|---|---|---|---|---|---|---|---|---|'];
for (const r of rows) lines.push('|' + [r.name, r.bpm, r.rate, r.centroid, r.rms, r.bands.join('/'), r.peak, r.clicks, r.jump, r.speed, r.instruments.join(', '), Object.entries(r.entries).map(([k, t]) => k + ' ' + t).join(', ')].join('|') + '|');
lines.push('', '## Euclidean distance in standard deviations', '',
  'Features are flux rate, centroid and three band shares. Population SDs are ' + sd.map(n => n.toFixed(3)).join(', ') + '. No tempo, key, instrument labels or level in the distance. Screening threshold 0.5 means half a population SD on one axis or smaller changes across several. Require at least two differences ≥0.10 SD as well. This is a descriptive separation check, not a listening-test JND.', '',
  '|Stage|' + rows.map(r => r.name).join('|') + '|', '|---' + '|---'.repeat(rows.length) + '|');
const siblings: string[] = [];
let min = Infinity;
for (const [i, r] of rows.entries()) {
  const dist = rows.map((s, j) => {
    const diff = features[i].map((v, k) => Math.abs(v - features[j][k]) / sd[k]);
    const d = Math.hypot(...diff);
    if (j > i && STAGES[r.name].world === STAGES[s.name].world) {
      min = Math.min(min, d);
      const same = r.instruments.join() === s.instruments.join() && STAGES[r.name].tempo.start === STAGES[s.name].tempo.start;
      siblings.push('- ' + r.name + ' / ' + s.name + ' ' + d.toFixed(3) + ' · ' + diff.filter(x => x >= 0.1).length + ' axes' + (same ? ' · SAME TEMPO AND SET' : ''));
    }
    return d.toFixed(2);
  });
  lines.push('|' + r.name + '|' + dist.join('|') + '|');
}
lines.push('', 'Minimum sibling distance ' + min.toFixed(3), '', ...siblings);
writeFileSync(path + '/distinct.md', lines.join('\n') + '\n');
console.log('Minimum sibling distance', min, ...siblings.filter(s => /· [01] axes|SAME/.test(s)));
