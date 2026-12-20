import { whyOf } from '../core/garden';

const reasons: Record<string, string> = {
  focus: 'A steady beat and regular chord changes to work to.',
  deeperfocus: 'A firmer pulse and quick ripples for an active stretch of work.',
  study: 'Soft piano and a little vinyl hiss for reading.',
  relax: 'Warm piano and swaying chords to unwind.',
  recovery: 'Long swells leave room for slow breaths.',
  sleep: 'Slow harp over dark, sustained chords that soften through the night.',
  hibernation: 'Deep bass and our longest chords for a long night.',
  lullaby: 'A clear music box melody to follow into sleep.',
  winddown: 'Soft piano and night insects ease the day to a close.',
  move: 'A quick beat that can follow your steps.',
  wake: 'Bright notes and morning birds for a gentle start.',
  uplift: 'Light marimba and rising ripples for a lift.',
  rain: 'Steady rain softens the edges of quiet piano notes.',
  fireside: 'Fire crackles between slow harp phrases for a quiet evening.',
  ocean: 'Long waves rise and fall under sustained strings.',
  nature: 'Start beside a stream and mix in the sounds of the shore.',
  asmr: 'Close vinyl crackle and fine rain for listening in detail.',
  noise: 'An even wash of noise to soften distractions.',
  tinnitus: 'A high, steady tone with soft noise for masking.',
  solfeggio: 'Sustained tones over slow chords for quiet listening.',
  binaural: 'A different tone in each ear creates a beat. Use headphones.',
  orbit: 'A slow circle of sound for still moments with headphones.',
  odyssey: 'Follow a quicker, circling melody in headphones.',
};

export const reasonFor = (id: string) => reasons[id] ?? whyOf(id);
