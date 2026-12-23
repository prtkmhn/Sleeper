import { STAGES, WORLD_NAME } from './stage';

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

export type Vote = 'Love' | 'Pass';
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
      saved.set(id, { heard, vote: vote === 'Love' || vote === 'Pass' ? vote : undefined });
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

export function feedbackJson(feedback: Feedback, tracks: Track[]) {
  const known = new Map(tracks.map(track => [track.id, track]));
  return JSON.stringify(Array.from(feedback, ([id, review]) => {
    const track = known.get(id);
    return { id, title: track?.file ? undefined : track?.title, source: track?.source, category: track?.category, ...review };
  }), null, 2);
}
