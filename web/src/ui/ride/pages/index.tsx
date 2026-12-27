// All pages of the ride, in one place: which there are, how you get from one to the next, and what lies behind them.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentType, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { kindVars, RideCtx, useUnit, type From, type PageId, type RideApi, type RidePageId } from '../kit';
import { isOcean } from '../../../world/ocean/view';
import { OCEAN_PAGES, SOFT } from '../../ocean/pages';
import { All } from './All';
import { Alarm } from './Alarm';
import { Body } from './Body';
import { Breathe } from './Breathe';
import { Focus } from './Focus';
import { Guided } from './Guided';
import { Help } from './Help';
import { LetGo } from './LetGo';
import { Menu } from './Menu';
import { Mix } from './Mix';
import { Mood } from './Mood';
import { More } from './More';
import { Nature } from './Nature';
import { Places } from './Places';
import { Ready } from './Ready';
import { Settings } from './Settings';
import { Songs } from './Songs';
import { Timer } from './Timer';

export const PAGES: Record<RidePageId, ComponentType> = {
  menu: Menu, places: Places, songs: Songs, all: All, mix: Mix, ready: Ready, nature: Nature, timer: Timer, alarm: Alarm, breathe: Breathe, letgo: LetGo,
  guided: Guided, focus: Focus, mood: Mood, body: Body, more: More, settings: Settings, help: Help,
};
/** On these pages the picture itself is what you look at, so it stays clear. */
const CLEAR: Partial<Record<PageId, number>> = { breathe: .15, letgo: .1 };
/** Swimming through a ring, and coming back out. */
const THROUGH = 230, LEAVE = 170;

/** How long the whole way may take. Who asked for less motion waits for nothing. */
const pause = (ms: number) => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : ms;
/** In the ocean its own page comes first. */
const Shown = ({ id, sea }: { id: PageId; sea: boolean }): ReactNode => { const One = sea && OCEAN_PAGES[id] || PAGES[id as RidePageId] || PAGES.menu; return <One />; };

type Rest = Omit<RideApi, 'go' | 'back' | 'close' | 'say'>;
/** The pages stand in front of the ride, one at a time. `open`: which one first. */
export function RidePages({ open, onClose, ...api }: Rest & { open: PageId; onClose(): void }) {
  const [trail, setTrail] = useState<PageId[]>([open]), [way, setWay] = useState<'in' | 'back'>('in'), [going, setGoing] = useState<'in' | 'back' | 'out' | null>(null), [toast, setToast] = useState('');
  const ref = useRef<HTMLDialogElement>(null), timer = useRef(0), words = useRef(0), busy = useRef(false), unit = useUnit(), page = trail[trail.length - 1], { ride, kind } = api, sea = isOcean(ride), own = sea && !!OCEAN_PAGES[page];
  useEffect(() => {
    clearTimeout(timer.current);
    busy.current = false;
    setGoing(null);
    setTrail(t => t[t.length - 1] === open ? t : [open]);
  }, [open]);
  useLayoutEffect(() => { const el = ref.current!, back = document.activeElement as HTMLElement | null; if (!el.open) el.showModal(); return () => { el.close(); back?.focus?.({ preventScroll: true }); }; }, []);
  useEffect(() => () => { clearTimeout(timer.current); clearTimeout(words.current); }, []);
  useEffect(() => { ride.veil(own ? SOFT[page] ?? .35 : CLEAR[page] ?? 1); }, [ride, page, own]);
  useEffect(() => () => ride.veil(0), [ride]);
  useEffect(() => { ref.current?.querySelector<HTMLElement>('.page-body')?.scrollTo?.(0, 0); }, [page]);

  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog || !own) return;
    const heading = dialog.querySelector('#ocean-heading');
    if (heading) dialog.setAttribute('aria-labelledby', heading.id);
    else dialog.removeAttribute('aria-labelledby');
    if (document.activeElement === document.body || document.activeElement === dialog) {
      dialog.querySelector<HTMLElement>('.ocean-back, .night-touch')?.focus({ preventScroll: true });
    }
  }, [page, own]);

  const leave = useCallback((how: 'in' | 'back' | 'out', from: From | undefined, then: () => void) => {
    if (busy.current) {
      if (!sea) return;
      // The controls stay live during the fade. A later request replaces
      // the pending destination, even when it is Back or Escape.
      clearTimeout(timer.current);
    }
    busy.current = true;
    const el = ref.current!;
    el.style.setProperty('--ox', from ? from.x + 'px' : '50%'); el.style.setProperty('--oy', from ? from.y + 'px' : '45%');
    setGoing(how);
    timer.current = window.setTimeout(() => { busy.current = false; el.style.setProperty('--ox', '50%'); el.style.setProperty('--oy', '45%'); setGoing(null); then(); }, pause(sea ? 180 : how === 'in' ? THROUGH : LEAVE));
  }, [sea]);
  const go = useCallback((to: PageId, from?: From) => leave('in', from, () => { setWay('in'); setTrail((t) => t.includes(to) ? t.slice(0, t.indexOf(to) + 1) : [...t, to]); }), [leave]);
  const close = useCallback(() => leave('out', undefined, onClose), [leave, onClose]);
  const back = useCallback(() => { if (trail.length < 2) close(); else leave('back', undefined, () => { setWay('back'); setTrail((t) => t.slice(0, -1)); }); }, [leave, close, trail.length]);
  const say = useCallback((text: string) => { setToast(text); clearTimeout(words.current); words.current = window.setTimeout(() => setToast(''), 2600); }, []);
  const value = useMemo<RideApi>(() => ({ ...api, go, back, close, say }), [api, go, back, close, say]);
  // Going back twice in a row, a phone or browser closes the whole dialog without asking. It counts as one step back, like the first.
  const shut = () => { const el = ref.current; if (!el || el.open) return; if (trail.length < 2) onClose(); else { el.showModal(); back(); } };
  const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); back(); } };
  return <RideCtx.Provider value={value}>
    <dialog ref={ref} className="pages" data-ocean={own || undefined} style={{ ...kindVars(kind), '--u': unit + 'px' } as CSSProperties} data-page={page} data-way={way} data-going={going ?? undefined} data-clear={CLEAR[page] !== undefined || undefined} aria-label={page} onKeyDown={key} onCancel={(e) => { e.preventDefault(); back(); }} onClose={shut}>
      <Shown key={page} id={page} sea={sea} />
      {toast && <p key={toast} className="page-toast" role="status">{toast}</p>}
    </dialog>
  </RideCtx.Provider>;
}
