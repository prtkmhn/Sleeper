import type { Step } from '../GardenControls';
import type { ToolId } from '../Tools';

/** The movement a finger makes. */
export type Move = 'tap' | 'double' | 'hold' | 'drag' | 'side' | 'swipe' | 'down' | 'flick' | 'pinch' | 'spread' | 'rest' | 'circle' | 'draw' | 'meet' | 'off';
export interface Lesson {
  id: Step;
  move: Move;
  /** Whose move it is: one animal up close, or the whole sea. Left out when it works in both. */
  near?: boolean;
  title: string;
  text: string;
  /** Said instead with a mouse. `null`: a mouse cannot do it. */
  mouse?: { title?: string; text?: string } | null;
  /** The answer when it is done. */
  yes?: string;
}

/** Every gesture on the open sea. The first four are the tour. */
export const SEA: Lesson[] = [
  { id: 'tap', move: 'tap', near: false, title: 'Tap an animal', text: 'It swims up close and plays a few notes.', mouse: { title: 'Click an animal', text: 'It plays a few notes.' } },
  { id: 'lead', move: 'drag', near: false, title: 'Drag an animal to a light', text: 'Higher up it plays higher, lower down deeper. It stays there.', yes: 'It lives there now.' },
  { id: 'tide', move: 'side', title: 'Slide calm to full', text: 'Left is the music alone. Right adds animals, bass and movement.', yes: 'Set it any time.' },
  { id: 'swipe', move: 'swipe', near: false, title: 'Swipe sideways', text: 'The next song. Each sea has four.', yes: 'A new song.' },
  { id: 'gather', move: 'hold', near: false, title: 'Hold the open water', text: 'Everyone swims to your finger.', mouse: null },
  { id: 'waterLine', move: 'draw', near: false, title: 'Hold, then draw a line', text: 'The nearest animal plays your line as a tune.', mouse: null },
  { id: 'pair', move: 'meet', near: false, title: 'Drag one animal to another', text: 'Let go there and they play together.' },
  { id: 'trick', move: 'flick', near: false, title: 'Flick an animal up', text: 'It does a trick.', mouse: null },
  { id: 'scatter', move: 'down', near: false, title: 'Swipe down through them', text: 'They dart apart and come back.' },
  { id: 'free', move: 'off', near: false, title: 'Drag it off the side', text: 'It is free again and swims where it likes.' },
  { id: 'hush', move: 'rest', near: false, title: 'Rest two fingers', text: 'Everything calms down.', mouse: null },
  { id: 'wide', move: 'pinch', near: false, title: 'Pinch in', text: 'See more of the sea. Spread to come back.', mouse: { title: 'Scroll', text: 'See more of the sea, or less.' } },
  { id: 'map', move: 'spread', near: false, title: 'Spread two fingers', text: 'Opens the ocean map with all four seas.', mouse: null },
  { id: 'swim', move: 'double', near: false, title: 'Tap the water twice', text: 'You swim over there.' },
];

/** What one animal answers to once it has swum up. A mouse stays with the whole sea. */
export const CLOSE: Lesson[] = [
  { id: 'feature', move: 'tap', near: true, title: 'Tap it', text: 'It plays a phrase.' },
  { id: 'solo', move: 'hold', near: true, title: 'Hold it', text: 'It plays alone until you let go.' },
  { id: 'lead', move: 'drag', near: true, title: 'Drag it', text: 'It plays along with your finger.' },
  { id: 'trick', move: 'flick', near: true, title: 'Flick it up', text: 'It does a trick.' },
  { id: 'choir', move: 'circle', near: true, title: 'Draw a circle', text: 'It sings in harmony.' },
  { id: 'duet', move: 'meet', near: true, title: 'Tap the one behind it', text: 'They play together.' },
  { id: 'tune', move: 'draw', near: true, title: 'Hold, then draw a line', text: 'Your line becomes its tune.' },
  { id: 'next', move: 'swipe', near: true, title: 'Swipe sideways', text: 'Goes to the next animal.' },
  { id: 'back', move: 'pinch', near: true, title: 'Pinch in', text: 'Back to the whole sea. The arrow at the side does the same.' },
];

/** Version 2 of the touch: two fingers zoom, and the map opens from its button only. */
const ZOOM: Lesson[] = [
  { id: 'closer', move: 'spread', near: false, title: 'Spread two fingers', text: 'Go closer. Do it on an animal and it swims up to you.', mouse: null },
  { id: 'wide', move: 'pinch', near: false, title: 'Pinch in', text: 'See more of the sea.', mouse: { title: 'Scroll', text: 'See more of the sea, or less.' } },
];
/** Still there up close in version 2, but not what you need to know first. */
export const EXTRA = ['choir', 'duet', 'tune'];
const NEWER: Partial<Record<Step, string>> = {
  feature: 'It turns to you and plays a phrase.', solo: 'It comes right up to you and plays alone.', lead: 'It swims with your finger and plays along.',
  trick: 'It does its own trick. Every animal has another one.', back: 'Back to the whole sea. It stays close until you do this, or tap the arrow.',
};
export const seaMoves = (touch: 1 | 2): Lesson[] => touch === 2 ? SEA.flatMap((l) => l.id === 'wide' ? ZOOM : l.id === 'map' ? [] : [l]) : SEA;
export const closeMoves = (touch: 1 | 2): Lesson[] => touch !== 2 ? CLOSE
  : [...CLOSE].sort((a, b) => +EXTRA.includes(a.id) - +EXTRA.includes(b.id)).map((l) => NEWER[l.id] ? { ...l, text: NEWER[l.id]! } : l);

/** The real buttons, shown where they are. `at` finds one on the screen. */
export interface Point { at: string; title: string; text: string }
export const BUTTONS: Point[] = [
  { at: '.dock .drop.big', title: 'Play and pause', text: 'The big one in the middle.' },
  { at: '.dock .drop[aria-label="Sounds"]', title: 'Sounds', text: 'Every song, from the surface down to the deep.' },
  { at: '.dock .drop[aria-label^="Timer"]', title: 'Timer', text: 'Stops the music by itself. The alarm is in there too.' },
  { at: '.dock .drop[aria-label="Mix"]', title: 'Mix', text: 'Make any animal louder or softer. Add rain, waves or noise.' },
  { at: '.dock .drop[aria-label="Tools"]', title: 'Tools', text: 'Everything else. “How to play” in there shows every move again.' },
  { at: '.heart', title: 'The heart', text: 'Keeps this song in Favorites.' },
  { at: '.feel-open', title: 'The little face', text: 'Love, like or hate it. Music you hate never plays again.' },
  { at: '.world-name', title: 'The name of the sea', text: 'Opens the ocean map: four seas, four songs in each.' },
  { at: '.now-line', title: 'What the music follows', text: 'The hour, and if you like the weather, your pulse or your steps.' },
];

/** The simple look keeps two of them in Tools, so that is where they are shown. */
const IN_TOOLS: Record<string, Point> = {
  '.world-name': { at: '.dock .drop[aria-label="Tools"]', title: 'Ocean map', text: 'It is in Tools: four seas, four songs in each.' },
  '.now-line': { at: '.dock .drop[aria-label="Tools"]', title: 'What the music follows', text: 'It is in Tools, under Body and weather: the hour, the weather, your pulse or your steps.' },
};
export const buttons = (easy: boolean): Point[] => easy ? BUTTONS.map((b) => IN_TOOLS[b.at] ?? b) : BUTTONS;

export const TOOL_ABOUT: Record<ToolId, string> = {
  breathe: 'A great jellyfish of light breathes with you.',
  letgo: 'Write a worry on the water. It turns into fish and swims away.',
  draw: 'Draw an animal. It wakes up and lives in your sea.',
  mix: 'Make each animal and sound louder, softer or silent.',
  noise: 'Steady noise that covers the sounds around you.',
  mood: 'Write how you feel, and Lull finds a song for it.',
  favorite: 'Keeps the song that is playing.',
  day: 'Lets your pulse, your steps and the weather shape the music.',
  tilt: 'Look around by tilting the phone.',
  output: 'See and test where the sound comes out.',
  map: 'All four seas at once. Tap one to dive in.',
  journey: 'The story of life, told by one long piece of music.',
  music: 'Every piece of music in Lull, one by one.',
  feel: 'Love, like or hate what you hear and see. It changes what plays.',
  help: 'This page.',
  settings: 'Breathing guide, audio output and your week of listening.',
  end: 'Leaves the session and goes back to the song.',
};

let pointer: string | undefined;
if (typeof window !== 'undefined') window.addEventListener('pointerdown', (e) => { pointer = e.pointerType; }, true);
/** Whether the person here uses a finger. What they touched last decides. */
export const touching = () => pointer ? pointer !== 'mouse' : typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

/** The lesson in the words for this hand, or nothing where it cannot be done. */
export function inHand(l: Lesson, touch: boolean): Lesson | undefined {
  if (touch) return l;
  return l.near || l.mouse === null ? undefined : { ...l, ...l.mouse };
}
export type Stop = Lesson | Point;
export const isPoint = (s: Stop): s is Point => 'at' in s;

/** The first visit: four moves done for real, then where the buttons are. */
export const tour = (touch: boolean): Stop[] => [...SEA.slice(0, 4).map((l) => inHand(l, touch)!), ...BUTTONS.slice(1, 5)];
/** Someone who already found their way around is not taught again. */
export const isNew = (s: { onboarded: boolean; guided: boolean; tried: string[] }) =>
  s.onboarded && !s.guided && SEA.slice(0, 4).filter((l) => s.tried.includes(l.id)).length < 2;

export interface Spot { x: number; y: number }
const ease = (k: number) => { const c = Math.max(0, Math.min(1, k)); return c * c * (3 - 2 * c); };
/** Where the fingers are `k` (0..1) through a move that starts at `a`, and whether they touch the water. */
export function stroke(move: Move, k: number, a: Spot, b: Spot, w: number): { tips: Spot[]; down: boolean } {
  const go = (from: number, to: number) => ease((k - from) / (to - from));
  const between = (t: number) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
  const two = (half: number) => [{ x: a.x - half, y: a.y + half * .5 }, { x: a.x + half, y: a.y - half * .5 }];
  switch (move) {
    case 'tap': return { tips: [a], down: k > .38 && k < .52 };
    case 'double': return { tips: [a], down: k > .3 && k < .4 || k > .5 && k < .6 };
    case 'hold': return { tips: [a], down: k > .16 && k < .86 };
    case 'swipe': return { tips: [between(go(.36, .52))], down: k > .35 && k < .52 };
    case 'down': case 'flick': return { tips: [between(go(.37, .46))], down: k > .365 && k < .46 };
    case 'side': return { tips: [between(k < .5 ? go(.12, .46) : 1 - go(.56, .9))], down: k > .06 && k < .94 };
    case 'pinch': return { tips: two(84 - 56 * go(.19, .62)), down: k > .19 && k < .74 };
    case 'spread': return { tips: two(24 + 74 * go(.19, .62)), down: k > .19 && k < .74 };
    case 'rest': return { tips: two(38), down: k > .16 && k < .88 };
    case 'circle': { const t = 2 * Math.PI * go(.15, .85) - Math.PI / 2; return { tips: [{ x: a.x + 62 * Math.cos(t), y: a.y + 62 * Math.sin(t) }], down: k > .148 && k < .87 }; }
    case 'draw': { const t = go(.36, .88), room = Math.min(120, w - a.x - 30); return { tips: [{ x: a.x + room * t, y: a.y - 34 * Math.sin(t * Math.PI * 2) }], down: k > .1 && k < .9 }; }
    default: return { tips: [between(go(.2, .56))], down: k > .195 && k < .76 };
  }
}
