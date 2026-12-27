import { STAGES, WORLD_NAME, stageFor } from './stage';

export interface Track {
  id: string;
  title: string;
  source: string;
  category: string;
  url?: string;
  credit?: string;
  license?: string;
  sourceUrl?: string;
  engine?: string;
  file?: File;
}
export const engines: Track[] = Object.values(STAGES).map(({ id, name, world }) => ({
  id: 'engine:' + id, title: name, source: 'Lull engine', category: WORLD_NAME[world], engine: id,
}));

export function recordings(data: unknown): Track[] {
  const seen = new Set<string>();
  if (!Array.isArray(data)) return [];
  return data.flatMap(item => {
    if (!item || ![item.id, item.source, item.category, item.title, item.url].every(v => typeof v === 'string' && v.trim())) return [];
    const { id, title, source, category, url, credit, license, sourceUrl } = item;
    if (/^(file|engine):/.test(id) || seen.has(id) || !url.startsWith('/auditions/')) return [];
    seen.add(id);
    return [{ id, title, source, category, url: import.meta.env.BASE_URL + url.slice(1),
      credit: typeof credit === 'string' ? credit : undefined,
      license: typeof license === 'string' ? license : undefined,
      sourceUrl: typeof sourceUrl === 'string' && sourceUrl.startsWith('https://') ? sourceUrl : undefined }];
  });
}

export function imported(file: File): Track {
  // A repeatable local key, without writing a filename or the audio into storage.
  let key = 0;
  for (const char of `${file.name}:${file.size}:${file.lastModified}`) key = Math.imul(31, key) + char.codePointAt(0)! | 0;
  return { id: `file:${key >>> 0}`, title: file.name.replace(/\.[^.]+$/, ''),
    source: 'My files', category: 'Private', file };
}

/** Love plays more often, Pass is what the screen calls Hate: it never plays again. */
export type Vote = 'Love' | 'Like' | 'Pass';
export const VOTES: [Vote, string][] = [['Love', 'Love'], ['Like', 'Like'], ['Pass', 'Hate']];
export type Review = { heard: boolean; vote?: Vote };
export type Feedback = Map<string, Review>;
export const STORAGE = 'lull.listening.v1';

export function readFeedback(): Feedback {
  const saved: Feedback = new Map();
  try {
    const entries = JSON.parse(localStorage.getItem(STORAGE) ?? '{}');
    for (const [id, value] of Object.entries(entries as Record<string, Review>)) {
      if (!value || typeof value.heard !== 'boolean') continue;
      const { heard, vote } = value;
      saved.set(id, { heard, vote: VOTES.some(([v]) => v === vote) ? vote : undefined });
    }
  } catch { /* Storage may be unavailable. The current round still works. */ }
  return saved;
}

export function withReview(feedback: Feedback, id: string, vote?: Vote): Feedback {
  const current = feedback.get(id) ?? { heard: false };
  if (!vote && current.heard) return feedback;
  const next = new Map(feedback);
  next.set(id, vote ? { ...current, vote: current.vote === vote ? undefined : vote } : { ...current, heard: true });
  return next;
}

export function keepFeedback(feedback: Feedback): boolean {
  try { localStorage.setItem(STORAGE, JSON.stringify(Object.fromEntries(feedback))); return true; } catch { return false; }
}
/** The id of a recording, from its file. */
export const bedId = (file: string) => 'bed:' + file.replace(/\.\w+$/, '');

/** Your own words, with what was playing when you wrote them. */
export interface Note { at: number; about: string; text: string }
const NOTES = 'lull.notes.v1';
export function readNotes(): Note[] {
  try {
    const list = JSON.parse(localStorage.getItem(NOTES) ?? '[]');
    return Array.isArray(list) ? list.filter(n => typeof n?.text === 'string' && typeof n.about === 'string' && Number.isFinite(n.at)) : [];
  } catch { return []; }
}
export function keepNotes(notes: Note[]): boolean {
  try { localStorage.setItem(NOTES, JSON.stringify(notes)); return true; } catch { return false; }
}

const ABOUT: Record<string, string> = { engine: 'all of it', animals: 'the animals', look: 'the picture' };
/** "bed:focus-22" is Focus 22, "look:focus" is Focus, the picture. */
export function nameOf(id: string): string {
  const [kind, rest = '', ...more] = id.split(':'), [, song, n] = /^(.*?)(?:-(\d+))?$/.exec(rest)!;
  return [(stageFor(song)?.name ?? rest) + (n ? ' ' + n : ''), ABOUT[kind], ...more].filter(Boolean).join(', ');
}
/** Everything you said, as plain words to send to someone. */
export function feedbackText(feedback: Feedback, notes: Note[]): string {
  const said = [...feedback].filter(([, r]) => r.vote);
  const lists = VOTES.map(([v, word]) => [word, said.filter(([, r]) => r.vote === v).map(([id]) => '- ' + nameOf(id))] as const);
  return ['What I think of Lull', ...lists.filter(([, l]) => l.length).map(([word, l]) => word + '\n' + l.join('\n')),
    ...(notes.length ? ['In my words\n' + notes.map(n => `- ${new Date(n.at).toLocaleString()}, ${n.about}: ${n.text}`).join('\n')] : [])].join('\n\n');
}

export function feedbackJson(feedback: Feedback, tracks: Track[]) {
  const known = new Map(tracks.map(track => [track.id, track]));
  return JSON.stringify(Array.from(feedback, ([id, review]) => {
    const track = known.get(id);
    return { id, title: track?.file ? undefined : track?.title, source: track?.source, category: track?.category, ...review };
  }), null, 2);
}
