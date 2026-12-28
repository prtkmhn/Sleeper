// node --import tsx scripts/live-voices.ts [seconds] > voices.csv
// With a duration, count actual sampler starts in the live score only. The
// oscillator test bank exercises scheduling without writing any audio. A rest
// during this excerpt does not prove that the whole piece omits that voice.
import { computeSoundParams } from '../src/core/context';
import { modeById } from '../src/core/modes';
import { RECORDINGS, type InstrumentId } from '../src/core/types';
import { oceanMode, worldSongs } from '../src/core/worlds';
import { LullEngine } from '../src/dsp/engine';
import { SamplerVoice } from '../src/dsp/sampler';
import { testBank } from '../src/dsp/testbank';

const seconds = Number(process.argv[2] ?? 0), sr = 16000;
if (!(seconds >= 0 && Number.isFinite(seconds))) throw new Error('Expected duration in seconds');
const songs = worldSongs().flatMap(world => world.songs.map(song => oceanMode(modeById(song.id))));
const bank = testBank(), l = new Float32Array(256), r = new Float32Array(256);
const tally = () => ({ strings: 0, piano: 0, flute: 0, clarinet: 0 });
const assigned = tally(), observed = tally();
let counts = tally(), full = 0, allStarted = 0;
const start = SamplerVoice.prototype.start;
SamplerVoice.prototype.start = function (...args) {
  counts[args[0]]++;
  start.apply(this, args);
};
try {
  console.log(['song','melody','assigned','outside_orchestra', ...(seconds ? RECORDINGS : [])].join(','));
  for (const mode of songs) {
    const o = mode.orchestra;
    const roles = new Set<InstrumentId>(['strings', o.melody]);
    if (mode.layers.arp > 0) roles.add(o.arp);
    if (o.sparkle !== 'none') roles.add(o.sparkle);
    for (const role of roles) assigned[role]++;
    if (roles.size === 4) full++;
    counts = tally();
    if (seconds) {
      const engine = new LullEngine(sr, 3);
      engine.setBank(bank);
      engine.begin(mode, computeSoundParams(mode, { hour: 14 }));
      for (let t = 0; t < seconds * sr; t += l.length) engine.process(l, r, Math.min(l.length, Math.ceil(seconds * sr - t)));
      for (const voice of RECORDINGS) if (counts[voice]) observed[voice]++;
      if (RECORDINGS.every(v => counts[v])) allStarted++;
    }
    console.log([mode.id, o.melody, [...roles].join('|'), RECORDINGS.filter(v => !roles.has(v)).join('|'),
      ...(seconds ? RECORDINGS.map(v => counts[v]) : [])].join(','));
  }
} finally {
  SamplerVoice.prototype.start = start;
}
console.error({ songs: songs.length, assigned, full, ...(seconds ? { seconds, observed, allStarted } : {}) });
