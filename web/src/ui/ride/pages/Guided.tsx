import { useCallback, useState } from 'react';
import { modeById } from '../../../core/modes';
import { sessionById, SESSIONS, type SessionSpec } from '../../../core/sessions';
import { endSession, startSession, useSession } from '../../../state/session';
import { toggleFavorite, useSettings } from '../../../state/store';
import type { GlyphName } from '../glyphs';
import { Page, Rings, useRide, useStep, type Box } from '../kit';
import { bigMinutes, clamp, clockOf, Hill, hillIn, hillScene, onSide, Quiet, Under, useGlide } from './time';

/** The five on the first page. The Journey of Life has a ring of its own on More. */
export const BEST = ['deepwork', 'read', 'powernap', 'meditate', 'babysleep'];
export const FURTHER = SESSIONS.filter((x) => !x.journey && !BEST.includes(x.id)).map((x) => x.id);
const SIGN: Record<string, GlyphName> = { deepwork: 'briefcase', read: 'book-open', powernap: 'moon', meditate: 'flower-2', babysleep: 'baby', focustimer: 'timer', quicktask: 'zap', create: 'paintbrush', chores: 'house', wakeup: 'sunrise', selfcare: 'heart', anxiety: 'feather', tinnitus: 'waves', gamma40: 'target', brainmassage: 'headphones', asmr: 'sprout' };
/** The length of a session on its hill, both ways. */
export const stepOf = (x: SessionSpec) => x.maxMinutes > 60 ? 5 : 1;
export const heightFor = (x: SessionSpec, m: number) => clamp((m - x.minMinutes) / (x.maxMinutes - x.minMinutes));
export const minutesFor = (x: SessionSpec, h: number) => Math.min(x.maxMinutes, x.minMinutes + Math.round(clamp(h) * (x.maxMinutes - x.minMinutes) / stepOf(x)) * stepOf(x));

/** Sessions with a soft start, a length and a soft end. `open`: which step to begin with. */
export function Guided({ open = 'best' }: { open?: string }) {
  const { go } = useRide(), s = useSession(), [view, setView] = useState(open), [came, setCame] = useState('best'), back = () => setView(sessionById(view) ? came : 'best');
  useStep(view !== 'best', back);
  const x = sessionById(view);
  if (x) return <One key={view} x={x} back={back} />;
  const further = view === 'further', running = s.playing ? s.sessionId : null;
  const ring = (id: string) => { const it = sessionById(id)!; return { id, [further ? 'under' : 'label']: it.name, icon: SIGN[id] ?? 'sprout', on: running === id, onOpen: (at: { x: number; y: number }) => { if (it.intervals) go('focus', at); else { setCame(view); setView(id); } } }; };
  return <Page key={view} title={further ? 'More guided' : 'Guided'} left={further ? { icon: 'chevron-left', label: 'Back', onClick: back } : undefined}>{(box) => <Rings box={box} label="Guided sessions" cols={onSide(box) ? further ? Math.max(4, Math.min(6, Math.floor((box.x1 - box.x0) / (116 * box.u)))) : 3 : further ? 3 : 2} r={further ? 44 : 58} under={further ? 26 : 0}
    items={further ? FURTHER.map(ring) : [...BEST.map(ring), { id: 'further', label: `${FURTHER.length} more`, icon: 'ellipsis', on: !!running && FURTHER.includes(running), onOpen: () => setView('further') }]} />}</Page>;
}

/** One session: what it is, and how long. */
function One({ x, back }: { x: SessionSpec; back(): void }) {
  const { close, say } = useRide(), s = useSession(), st = useSettings(), glide = useGlide(), key = 's:' + x.id, loved = st.favorites.includes(key), runs = s.playing && s.sessionId === x.id;
  const [m, setM] = useState(runs ? s.sessionMinutes : x.defaultMinutes), [held, setHeld] = useState<number | null>(null), [live, setLive] = useState(false), onLive = useCallback((on: boolean) => setLive(on), []);
  const value = held ?? heightFor(x, m), [big, word] = bigMinutes(m), room = (b: Box) => 122 + (x.headphones ? 60 : 0) + (runs ? 12 + 44 / b.u : 0);
  return <Page title={x.name} live={live} left={{ icon: 'chevron-left', label: 'Back', onClick: back }} main={{ icon: 'play', label: runs ? 'Start again' : 'Start', onClick: () => { void startSession(x.id, m); close(); } }}
    right={{ icon: 'heart', label: loved ? 'Loved' : 'Love', name: 'Favorite', on: loved, solid: loved, onClick: () => toggleFavorite(key) }} scene={(t, box) => hillScene(box, hillIn(box, room(box)), glide([value], t, live)[0], t)}>{(box) => {
    const place = hillIn(box, room(box));
    return <>
      <Hill box={box} place={place} value={value} name="Length" max={x.maxMinutes} now={m} says={`${big} ${word}`} big={big} word={word} onLive={onLive}
        set={(h) => { const next = minutesFor(x, h); if (next !== m) navigator.vibrate?.(4); setHeld(h); setM(next); }} done={() => setHeld(null)} nudge={(by) => setM(clamp(m + by * stepOf(x), x.minMinutes, x.maxMinutes))} />
      <Under box={box} place={place}>
        <p className="page-note">{runs && s.timerEndsAt ? `It plays now, until ${clockOf(new Date(s.timerEndsAt))}. ` : ''}{x.tagline}. Plays {modeById(x.mode).name}{x.outroMode ? `, then ${modeById(x.outroMode).name} to finish` : ''}.</p>
        {x.headphones && <p className="page-note">Use headphones: each ear hears something different.</p>}
        {runs && <Quiet end onClick={() => { endSession(); say('The music plays on.'); }}>End it, keep playing</Quiet>}
      </Under>
    </>;
  }}</Page>;
}
