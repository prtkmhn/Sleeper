// The written tunes: every animal has its own in every song, and three of them, for the height it is left at.
// High = a light quick melody, middle = the main tune, low = few, long, deep notes (struck voices repeat them slowly).
//
// How to read a line: "4/2 3 ./2 1/4 | 0/6". A number is a step of the song's own scale (0 = the key note, a five-note
// scale has the next key note at 5, a seven-note one at 7, minus goes below). After the slash its length in eighth notes,
// 1 when left out. A dot is a rest. The bar parts the question from its answer; they are sung in turn.
import { scaleNote } from '../core/music';
import type { Stage } from '../core/stage';
import { PARTS, type Row } from '../core/voices';
import type { Part } from '../core/types';
import type { Card } from './animal-cards';
import { chance, scoreFor } from './score';

type Lines = Record<Row, string>;
const t = (high: string, middle: string, low: string): Lines => ({ high, middle, low });

const sheet: Record<string, Partial<Record<Part, Lines>>> = {
  // A C D E G. Everything sinks.
  sleep: {
    bass: t('3/3 4/3 3/6 | 4/3 2/3 1/6', '3/4 2/4 0/8 | 1/4 2/4 0/10', '0/8 ./4 -2/10 | 0/8 ./4 -1/10'),
    arp: t('5/2 4/2 3/2 1/6 | 3/2 4/2 5/2 3/6', '1/2 2/2 3/8 | 4/3 3/3 1/8', '0/6 ./2 0/8 | -2/6 ./2 0/8'),
    bells: t('4/5 5/10 | 5/5 3/10', '3/8 1/10 | 2/8 3/10', '0/18 | -2/18'),
  },
  // D E F# A B, three in a bar. A cradle rocks between two notes.
  lullaby: {
    pad: t('5/2 4 3/3 4/6 | 3/2 4 5/3 3/6', '3/4 2/2 3/6 | 4/4 3/2 2/3 0/9', '0/12 -2/12 | -1/12 0/12'),
    bells: t('4/3 5/3 7/6 | 5/3 4/3 3/6', '2/3 3/3 0/6 | 1/3 2/3 0/6', '0/15 | -2/15'),
    arp: t('5 4 3 4 5/2 7/6 | 7 5 4 5 4/2 3/6', '3/2 2 0/2 2 3/6 | 4/2 3 1/2 2 0/6', '0/3 -2/3 0/6 | -1/3 -2/3 0/6'),
  },
  // C D Eb F G A Bb. Slow lights in very still water.
  hibernation: {
    pad: t('4/6 6/4 4/10 | 7/6 6/4 4/10', '4/8 2/12 | 3/8 0/12', '0/24 | -3/24'),
    bells: t('7/2 6/2 4/6 | 4/2 6/2 8/6', '2/3 4/3 3/8 | 4/3 2/3 0/8', '0/6 ./3 0/8 | -3/6 ./3 0/8'),
  },
  // E F# G# A# B C# D#. The raised fourth keeps it floating.
  odyssey: {
    pad: t('4/4 3/2 4/8 | 6/4 5/2 4/8', '0/4 2/2 3/8 | 4/4 3/2 1/8', '0/16 -3/12 | 1/16 0/12'),
    arp: t('4 6 8/2 7/4 | 9 8 6/2 4/4', '0/3 1/3 2/6 | 4/3 3/3 1/6', '0/6 4/8 | -1/6 3/8'),
    bells: t('7 8 9 11/3 9/4 | 11 9 8 7/3 4/4', '0 2 4 6/3 4/4 | 6 4 3 1/3 0/4', '0/4 -3/4 0/8 | 1/4 -3/4 -1/8'),
  },
  // F G A Bb C D E. Lazy, a little behind the beat.
  study: {
    bells: t('7 6 4/2 ./1 5 4 2/3 | 4 5 7/2 ./1 6 5 4/3', '4/3 2 3/2 1/4 | 1/3 2 4/2 0/4', '0/6 -2/8 | -3/6 0/8'),
    pulse: t('0 0 ./1 0 ./1 0 0/2 | 0 ./1 0 0 0 ./1 0/2', '0/2 0 ./1 0/2 0/2 | 0 ./1 0/2 0 0/2', '0/2 ./4 0/2 | 0/2 ./2 0/2'),
    arp: t('7 ./1 5 4 ./1 5 4 2 | 4 ./1 5 7 ./1 6 5 4', '2 ./1 4 2 1/2 | 4 ./1 2 1 0/2', '0 ./3 -3 ./3 0 | 0 ./3 -2 ./1 -3 0'),
  },
  // Bb C D F G. Floating on its back.
  relax: {
    bells: t('5 7 5/2 4/2 3/4 | 3 4 5/2 7/2 5/4', '2/2 3/4 1/2 2/6 | 3/2 4/4 3/2 1/6', '0/8 -1/8 | -2/8 0/8'),
    pad: t('3/3 5/3 4/6 | 5/3 4/3 2/6', '0/6 2/8 | 3/6 1/8', '0/14 | -2/14'),
    arp: t('3 4 5 7/4 | 7 5 4 3/4', '0/2 1 2 3/4 | 3/2 2 1 0/4', '0/4 -2/6 | -1/4 0/6'),
  },
  // G A Bb C D Eb F. Every line falls like the rain.
  rain: {
    arp: t('9/2 8 7/2 6 4/6 | 7/2 8 9/2 8 7/6', '4/4 3/2 2/2 1/6 | 2/4 1/2 -1/2 0/8', '0/10 -3/10 | -2/10 0/10'),
    bells: t('7 ./1 6 ./1 4/2 2 1 | 4 ./1 6 ./1 7/2 6 4', '4/2 ./1 2 0/3 | 2/2 ./1 1 -1/3', '0/2 ./4 0 ./1 -3/3 | 0/2 ./4 -3 ./1 0/3'),
    pad: t('4/2 6/2 7/6 | 7/2 6/2 4/6', '2/4 1/4 0/8 | 0/4 1/4 2/8', '0/12 | -3/12'),
  },
  // D E F# G A B C. A folk tune in the open air.
  nature: {
    bells: t('7 8 9 7 4/2 7/3 | 9 8 7 6 4/2 4/3', '4 4 6 7/2 6 4/3 | 4 3 2 1/2 -1 0/4', '0/4 4/4 0/6 | 0/4 3/4 -1/6'),
    arp: t('4 6 7 9 8 6 7/2 | 9 7 6 4 5 6 7/2', '0 2 4 ./1 1 3/3 | 4 2 1 ./1 0 0/3', '0/3 -3/3 0/4 | -1/3 -3/3 0/4'),
  },
  // G A B D E. Plain and clear, few notes, always the same pace.
  focus: {
    pad: t('5/4 7/4 6/8 | 7/4 5/4 3/8', '0/6 3/6 2/6 | 2/6 1/6 0/6', '0/16 | -2/16'),
    bells: t('5 5 7 5 ./1 6 5/2 | 7 7 6 5 ./1 3 5/2', '0 ./1 2 3 ./2 2 | 3 ./1 2 0 ./2 1', '0 ./3 0 ./3 -2 | 0 ./3 -2 ./3 0'),
    arp: t('7 5 ./1 7 8/2 | 8 7 ./1 5 3/2', '3 2 ./1 3 5/2 | 3 1 ./1 2 0/2', '0/2 ./2 -2/2 0/2 | -1/2 ./2 -2/2 0/2'),
  },
  // C D Eb F G A Bb. Patterns that turn on the spot.
  deeperfocus: {
    pad: t('7 7 ./1 6 4 ./1 6 7/2 | 4 4 ./1 6 7 ./1 9 7/2', '0 0 ./2 2 2 ./2 3 0 | 4 4 ./2 3 3 ./2 1 0', '0/2 0/2 ./4 -3/2 0/2 | 0/2 0/2 ./4 -1/2 -3/2'),
    arp: t('4 6 7 6 4 6 9 7 | 9 7 6 7 4 6 3 4', '0 2 3 2 0 -1 | 4 3 2 0 2 3', '0 ./2 0 ./2 -3 ./1 0 | -1 ./2 -1 ./2 -3 ./1 0'),
    pulse: t('4 ./1 4 ./1 6 | 6 ./1 4 ./1 2', '0/2 ./2 2/2 | 2/2 ./2 0/2', '0/2 ./6 0/2 | -3/2 ./6 0/2'),
  },
  // A B C# D E F# G. Climbs, looks around, climbs.
  uplift: {
    bells: t('4 5 7/2 6 7 9/4 | 9 7 6/2 5 4 7/4', '0/2 1/2 2/2 4/4 | 5/2 4/2 2/2 4/6', '0/6 4/8 | 3/6 0/8'),
    arp: t('7 9 ./1 7 8 9/2 | 9 8 ./1 7 6 7/2', '2 4 ./1 5 4 ./1 2 | 4 5 ./1 4 2 ./1 0', '0 ./2 -3 0 ./2 | -1 ./2 -3 -1 0'),
    pulse: t('4 4 ./1 4 5 ./1 4 2 | 4 4 ./1 7 6 ./1 5 4', '0 ./1 0 2 ./1 0 | 0 ./1 0 4 ./1 2', '0 ./3 0 0 | -3 ./3 -3 0'),
  },
  // E F# G# B C#. In for four counts of a second, out for six.
  recovery: {
    bells: t('3/3 4/3 5/3 7/9 | 5/3 4/3 3/3 5/9', '0/4 2/4 3/6 2/6 | 3/4 4/4 3/6 0/6', '0/8 -2/12 | -1/8 0/12'),
    pad: t('5/8 4/12 | 3/8 5/12', '2/8 0/12 | 1/8 2/12', '0/20 | -2/20'),
  },
  // D E F# G A B C#. On the run.
  move: {
    bells: t('4 5 7/2 9/2 8 7 4/3 | 7 8 9/2 11/2 9 8 7/3', '0/2 4/3 3 2/2 4/4 | 4/2 5/3 4 2/2 0/4', '0/6 -3/6 0/8 | 3/6 1/6 0/8'),
    arp: t('4 5 7 9/3 ./1 8 7/2 | 9 8 7 5/3 ./1 4 7/2', '0 2 4/3 ./1 5 4/2 | 4 2 5/3 ./1 1 0/2', '0/4 0/2 -3/6 | -2/4 -3/2 0/6'),
    pulse: t('7 9 ./1 7 8 9 11/2 | 11 9 ./1 7 8 4 7/2', '0 ./1 0 4 ./1 2 4 | 4 ./1 4 2 ./1 1 0', '0 ./3 -3 ./3 0 | 0 ./3 -2 ./3 -3'),
  },
  // C D E F G A B. Only rises.
  wake: {
    bells: t('4 5 6 7/2 9/4 | 7 8 9 11/2 9/4', '0/3 2/3 4/6 | 2/3 4/3 7/6', '-3/6 0/8 | -1/6 0/8'),
    arp: t('7 9 11 9 7 9/2 | 4 7 9 8 7 7/2', '0 2 4 2 4/3 | 1 3 5 4 4/3', '0/2 2/2 0/4 | -3/2 -1/2 0/4'),
  },
  // F Ab Bb C Eb. One long swell, up and over.
  ocean: {
    pad: t('5/3 6/2 7/6 5/5 | 8/3 7/2 5/6 4/5', '0/4 2/3 3/7 1/6 | 3/4 4/3 3/7 0/8', '0/16 -2/12 | -1/16 0/12'),
  },
  // G A B D E. Hop, hop, hop, and gone.
  skipping: {
    bells: t('5 7 8 7 ./1 5 7/2 | 8 7 5 3 ./1 4 5/2', '0 0 2 3/2 ./1 2 1/2 | 3 3 2 1/2 ./1 -1 0/2', '0/2 -2/2 0/3 | -1/2 -2/2 0/3'),
    arp: t('5 7 ./1 5 7 8/2 | 7 5 ./1 4 5 5/2', '3/2 2 0 1/2 3/2 | 4/2 3 1 2/2 0/2', '0/4 -2/4 | -1/4 0/4'),
    pulse: t('7 5 4 3 | 8 7 5 4', '4 ./1 2 ./1 0 | 3 ./1 1 ./1 0', '0/2 ./2 -2/2 | -1/2 ./2 -2/2'),
  },
  // C D F G A. One climb of five notes, 0 1 2 3 5. The glow holds pieces of it, the shoal scatters it, the reed walks it,
  // and only the whale sings it whole.
  journey: {
    pad: t('3/8 5/8 | 4/6 3/10', '0/8 1/8 | 2/6 1/10', '0/20 | -2/20'),
    arp: t('5 6 7 8/2 5/3 | 8 7 6 5/2 3/3', '0 1 2 3/2 5/3 | 5 3 2 1/2 0/3', '0/3 1/3 0/6 | -2/3 -1/3 0/6'),
    pulse: t('5 5/2 ./5 5 5/2 | 5 5/2 ./5 3 3/2', '0 0/2 ./5 0 0/2 | 0 0/2 ./5 -2 0/2', '0/2 0/3 ./3 0/3 | 0/2 0/3 ./3 -2/3'),
    bells: t('5/2 6/2 7/4 8/6 | 8/3 7/2 6/2 5/6', '3/3 2 1/2 2/6 | 3/3 5/2 3/2 2/6', '0/6 1/2 0/8 | -1/6 0/10'),
    bass: t('5/3 6/2 7/3 8/4 10/8 | 8/4 7/3 6/2 5/9', '0/3 1/2 2/3 3/4 5/8 | 5/4 3/3 2/2 0/9', '0/12 -2/10 | -1/12 0/12'),
  },
  // G A B D E. Three notes down, and the last one is left hanging like a drop.
  ice: {
    bells: t('7/3 5/2 6/8 | 8/3 7/2 5/9', '4/4 3/2 1/8 | 2/4 3/2 0/9', '0/8 -1/10 | -2/8 0/10'),
    pad: t('5/6 7/4 6/10 | 7/6 5/4 4/10', '2/8 0/12 | 3/8 1/12', '0/20 | -2/20'),
  },
  // E G A B D. Low and near, two notes that lean on each other.
  fire: {
    pad: t('4/8 3/10 | 5/6 4/4 3/10', '1/8 0/12 | 2/6 1/4 0/12', '0/24 | -2/24'),
    bells: t('5/3 4/2 3/9 | 4/3 3/2 1/9', '2/4 1/2 0/9 | 1/4 0/12', '0/8 -2/10 | -1/8 0/12'),
  },
};
/** The humpback's calf is not a player of its own. It copies her, higher and shorter. */
const calves: Record<string, Lines> = {
  ocean: t('7/2 8/2 7/5 | 5/2 7/2 8/5', '5/2 7/2 5/5 | 7/2 5/2 4/5', '3/4 5/8 | 5/4 3/8'),
};

/** A note of a tune: when and how long in eighth notes, its pitch, how loud. `weak`: short and between two others, so any
 * note of the scale may stand there. The strong ones are moved to a note that is in the music at that moment. */
export interface Note { at: number; length: number; midi: number; gain: number; weak: boolean }
/** `length` counts the rests too. */
export interface Tune { notes: Note[]; length: number }
export interface Sung { voice: Card['voice']; halves: [Tune, Tune]; scale: number[] }

const LOWEST = 33, HIGHEST = 76;
function read(line: string) {
  let at = 0;
  const steps: { at: number; length: number; step: number }[] = [];
  for (const word of line.trim().split(/\s+/)) {
    const [step, length = 1] = word.split('/').map(p => p === '.' ? NaN : +p);
    if (!Number.isNaN(step)) steps.push({ at, length, step });
    at += length;
  }
  return { steps, length: at };
}

/** The three tunes of one animal, set in the part of its range where each belongs. */
export function tunesFor(stage: Stage, part: Part, card: Card, calf = false): Record<Row, Sung> {
  const { root, scale } = scoreFor(stage), lines = calf ? calves[stage.id] : sheet[stage.id][part]!;
  const top = stage.id === 'sleep' ? 60 : HIGHEST;
  const middle = (card.low + card.high) / 2, rows = (['high', 'middle', 'low'] as const).map(row => {
    const [low, high, goal] = row === 'high' ? [middle, Math.min(top, card.high + 7), card.high]
      : row === 'low' ? [Math.max(LOWEST, card.low - 9), middle, card.low] : [card.low - 3, card.high + 3, middle];
    const halves = lines[row].split('|').map(read), all = halves.flatMap(h => h.steps.map(s => scaleNote(root, scale, s.step)));
    const mean = all.reduce((a, b) => a + b, 0) / all.length;
    // Every octave the tune could stand in, and how far it would be from its place or out of the range.
    const places = [-4, -3, -2, -1, 0, 1, 2, 3].map(k => ({ shift: 12 * k, mean: mean + 12 * k, cost: Math.abs(mean + 12 * k - goal)
      + 3 * all.reduce((sum, m) => sum + Math.max(0, m + 12 * k - high) + Math.max(0, low - m - 12 * k), 0) }));
    return { halves, places };
  });
  // The three are placed together: high has to sound higher than the middle, and low deeper.
  let best = Infinity, shifts = [0, 0, 0];
  for (const h of rows[0].places) for (const m of rows[1].places) for (const l of rows[2].places) {
    const cost = h.cost + m.cost + l.cost + 40 * (Math.max(0, 4 - h.mean + m.mean) + Math.max(0, 4 - m.mean + l.mean));
    if (cost < best) { best = cost; shifts = [h.shift, m.shift, l.shift]; }
  }
  const set = (row: Row): Sung => {
    const i = ['high', 'middle', 'low'].indexOf(row), { halves } = rows[i], shift = shifts[i];
    const tune = (h: ReturnType<typeof read>): Tune => ({ length: h.length, notes: h.steps.map((s, i) => {
      let midi = scaleNote(root, scale, s.step) + shift;
      while (midi > top) midi -= 12;
      while (midi < LOWEST) midi += 12;
      return { at: s.at, length: s.length, midi, gain: i ? .88 : 1, weak: s.length <= 1 && s.at % 2 === 1 && i > 0 && i < h.steps.length - 1 };
    }) });
    return { voice: card.voice, halves: [tune(halves[0]), tune(halves[1] ?? halves[0])], scale: scale.map(d => (root + d) % 12) };
  };
  return { high: set('high'), middle: set('middle'), low: set('low') };
}
export const hasTune = (stage: Stage, part: Part) => !!sheet[stage.id]?.[part];

/** Up or down so many steps of the scale. */
function along(midi: number, scale: readonly number[], steps: number) {
  const way = Math.sign(steps);
  for (let left = Math.abs(steps); left > 0;) if (scale.includes((midi += way) % 12)) left--;
  return midi;
}
const under = (midi: number) => { while (midi > HIGHEST) midi -= 12; return midi; };
const forms = [0, 0, 1, 0, -1, 0, 2, -2];
/** The nth time an animal sings: question, answer, question, answer, each time a little different. The first pair is as
 * written. After that it may start on another step, leave a note out, or hold the last one, so no two hours are alike. */
export function vary(sung: Sung, n: number, seed: number, shift = 0): Tune {
  const half = sung.halves[n % 2], pass = n >> 1;
  if (!pass && !shift) return half;
  const move = shift + forms[pass && Math.floor(chance(seed + pass * 17) * forms.length)], drop = pass > 0 && chance(seed + n * 31) < .3 && half.notes.length > 3;
  const hold = pass > 0 && chance(seed + n * 13) < .35, gone = 1 + Math.floor(chance(seed + n * 7) * (half.notes.length - 2)), end = half.notes.length - 1;
  const notes = half.notes.filter((_, i) => !drop || i !== gone).map((note, i, all) => ({
    ...note, midi: note === half.notes[end] && !shift ? note.midi : under(along(note.midi, sung.scale, move)),
    length: hold && i === all.length - 1 ? note.length * 1.5 : note.length,
  }));
  return { notes, length: Math.max(half.length, ...notes.map(o => o.at + o.length)) };
}

/** Which height an animal sings at while nobody has placed it. Every seven minutes the band changes places, so a song that
 * runs all night keeps finding new combinations. The first chapter is the song as written. */
export const CHAPTER = 420;
export function rowOf(part: Part, leads: boolean, seconds: number): Row {
  const chapter = Math.floor(seconds / CHAPTER), k = PARTS.indexOf(part);
  if (leads) return (['middle', 'middle', 'high', 'middle', 'low'] as const)[chapter % 5];
  return (['middle', 'high', 'low', 'middle'] as const)[(chapter + (chapter ? k : 0)) % 4];
}
