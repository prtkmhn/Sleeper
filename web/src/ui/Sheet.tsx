import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject, type SyntheticEvent } from 'react';
import { Back, Down } from './icons';
import { useDrop } from './water/Controls';
import { settings } from '../state/store';
import { followers, level, surface, want } from './water/tide';

/** One of the three drops at the bottom of a menu. */
export interface FootDrop { label: string; icon: ReactNode; onClick(): void; name?: string; pressed?: boolean }

/** The way down to everything else on a page. It lifts the water and brings the rest into sight. */
export function More({ children }: { children: ReactNode }) {
  return <button type="button" className="easy-more">{children}<Down /></button>;
}

interface Props {
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** The Sounds screen: always as high as it goes, with the song's name still floating on top. */
  variant?: 'library';
  initialFocus?: string;
  onBack?: () => void;
  backLabel?: string;
  left?: FootDrop;
  /** What the middle drop does; closes the menu when left out. */
  main?: FootDrop;
  right?: FootDrop;
  /** The words that float on the water, when they say more than the title. */
  heading?: string;
  /** What hangs above the water, in the open. */
  sky?: ReactNode;
  /** One plain sentence for the first time someone opens this. */
  about?: string;
}

/** The words go first; the water then sinks by itself, and the screen changes under it. */
export function sink(then: () => void): void {
  const open = document.querySelector('dialog.sheet-backdrop');
  want.menu = null; want.pull = 0;
  if (!open) { then(); return; }
  open.classList.add('gone');
  window.setTimeout(then, 180);
}

/** The water follows a thumb down and drains, from anywhere on it that is not scrolled. */
function usePullToClose(ref: RefObject<HTMLElement>, onClose: () => void) {
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const sheet = ref.current!;
    let start: { x: number; y: number; t: number } | undefined, pull = 0;
    const down = (e: TouchEvent) => {
      const on = e.target as Element, body = sheet.querySelector('.sheet-body');
      start = undefined;
      if (e.touches.length !== 1 || on.closest('input, select, textarea, .slide-line, .swell, .places, .sky')) return;
      if (body?.contains(on) && body.scrollTop > 0) return;
      start = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: e.timeStamp };
      pull = 0;
    };
    const move = (e: TouchEvent) => {
      if (!start) return;
      const x = e.touches[0].clientX - start.x, y = e.touches[0].clientY - start.y;
      if (!pull && Math.hypot(x, y) < 8) return;
      if (!pull && y < Math.abs(x) * 1.2) { start = undefined; return; }
      e.preventDefault();
      want.pull = pull = Math.max(1, y);
    };
    const up = (e: TouchEvent) => {
      const far = pull > 110 || pull > 36 && pull / (e.timeStamp - (start?.t ?? 0)) > .5;
      if (start && far) sink(() => close.current());
      want.pull = pull = 0; start = undefined;
    };
    sheet.addEventListener('touchstart', down, { passive: true });
    sheet.addEventListener('touchmove', move, { passive: false });
    sheet.addEventListener('touchend', up);
    sheet.addEventListener('touchcancel', up);
    return () => {
      sheet.removeEventListener('touchstart', down);
      sheet.removeEventListener('touchmove', move);
      sheet.removeEventListener('touchend', up);
      sheet.removeEventListener('touchcancel', up);
    };
  }, [ref]);
}

function keepTabInSheet(event: KeyboardEvent<HTMLDialogElement>) {
  if (event.key !== 'Tab' || event.altKey || event.ctrlKey || event.metaKey) return;
  const items = Array.from(event.currentTarget.querySelectorAll<HTMLElement>(
    'button, input, select, textarea, a[href], summary, [tabindex]',
  )).filter((element) => element.tabIndex >= 0 && !element.matches(':disabled') && element.getClientRects().length);
  const first = items[0];
  const last = items.at(-1);
  if (!first || !last) return;
  const edge = event.shiftKey ? first : last;
  if (document.activeElement !== edge) return;
  event.preventDefault();
  (event.shiftKey ? last : first).focus();
}

function Berth({ i, drop }: { i: 0 | 1 | 2; drop?: FootDrop }) {
  const d = useDrop(i);
  return <span className="berth">{drop && <>
    <button {...d} type="button" className={i === 1 ? 'drop big' : 'drop'} aria-label={drop.name ?? drop.label} aria-pressed={drop.pressed} onClick={drop.onClick}>{drop.icon}</button>
    <i className={i === 1 ? 'play-word' : undefined} aria-hidden="true">{drop.label}</i>
  </>}</span>;
}

/** Going back twice in a row, a browser closes a dialog without asking. Whoever opened it does not know, so it stays until they close it. */
export const stay = (e: SyntheticEvent<HTMLDialogElement>) => { const el = e.currentTarget; if (!el.open && el.isConnected) el.showModal(); };

/** A menu is the same water, risen as high as its words need. It drains when you leave. */
export function Sheet({ title, onClose, children, variant, initialFocus, onBack, backLabel = 'Back', left, main, right, heading, sky, about }: Props) {
  const [first] = useState(() => !!about && !settings.get().tried.includes('about ' + title));
  useEffect(() => { if (first) settings.set((s) => ({ tried: [...s.tried, 'about ' + title] })); }, [first, title]);
  const ref = useRef<HTMLDialogElement>(null);
  const close = () => sink(onClose);
  usePullToClose(ref, onClose);
  const risen = useRef(false), relay = useRef(() => {});
  const rise = () => { if (!risen.current) { risen.current = true; relay.current(); } };
  const [, laidOut] = useState(0);
  useLayoutEffect(() => {
    const dialog = ref.current!, root = document.documentElement;
    const [panel, head, flow, foot] = ['.sheet', '.sheet-head', '.sheet-flow', '.sheet-foot'].map((s) => dialog.querySelector<HTMLElement>(s)!);
    dialog.showModal();
    root.dataset.sheet = variant ?? 'menu';
    let top = 0;
    const lay = () => {
      const roof = parseFloat(getComputedStyle(dialog).paddingTop) + Math.max(66, innerHeight * .1);
      // A page that starts easy rises only as high as its first part, until someone wants the rest.
      const first = risen.current ? null : flow.querySelector<HTMLElement>('.easy-first');
      const tall = first ? first.offsetTop - flow.offsetTop + first.offsetHeight + 34 : flow.scrollHeight;
      top = variant ? roof : Math.round(Math.max(roof, Math.min(innerHeight * .74, innerHeight - foot.offsetHeight - tall - 26)));
      dialog.style.setProperty('--top', top + 'px');
      // On the ride no water rises: the words stand in the air, and the picture grows soft behind them.
      if (!dialog.classList.contains('gone')) want.menu = want.ride ? null : top;
      laidOut((n) => n + 1);
    };
    // Everything in the menu is carried by the water: it comes up with it and goes down with it.
    const ride = () => {
      if (want.ride) { panel.style.transform = want.pull ? `translateY(${(want.pull * .8).toFixed(1)}px)` : ''; head.style.transform = ''; return; }
      panel.style.transform = `translateY(${(level() - top).toFixed(2)}px)`;
      const x = head.offsetLeft + panel.offsetLeft, a = surface(x + 20), b = surface(x + 110);
      head.style.transform = `translateY(${((a + b) / 2 - level()).toFixed(2)}px) rotate(${(Math.atan2(b - a, 90) * .5).toFixed(4)}rad)`;
    };
    relay.current = lay;
    lay(); ride();
    const watch = new ResizeObserver(lay);
    watch.observe(flow);
    addEventListener('resize', lay);
    followers.add(ride);
    return () => {
      followers.delete(ride); watch.disconnect(); removeEventListener('resize', lay);
      want.menu = null; delete root.dataset.sheet;
      dialog.close();
    };
  }, [variant]);
  useLayoutEffect(() => {
    if (initialFocus) ref.current?.querySelector<HTMLElement>(initialFocus)?.focus();
  }, [initialFocus]);

  return (
    <dialog ref={ref} className={`sheet-backdrop${variant ? ` picker-${variant}` : ''}`}
      role="dialog" aria-label={title} onKeyDown={keepTabInSheet}
      onCancel={(event) => { event.preventDefault(); close(); }} onClose={stay}
      onClick={(event) => { if (event.target === event.currentTarget) close(); }}>
      {sky}
      <div className="sheet">
        <h2 className="sheet-head">{heading ?? title}</h2>
        <div className="sheet-body" onScroll={(e) => { if (e.currentTarget.scrollTop > 6) rise(); }}><div className="sheet-flow" onClick={(e) => {
          const on = e.target as Element, more = on.closest('.easy-more');
          if (more || !on.closest('.easy-first, .first-word')) rise();
          if (!more) return;
          requestAnimationFrame(() => more.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }));
        }}>{first && <p className="hint first-word">{about}</p>}{children}</div></div>
      </div>
      <div className="sheet-foot"><nav className="dock" aria-label="Menu">
        <Berth i={0} drop={onBack ? { label: 'Back', name: backLabel, icon: <Back />, onClick: onBack } : left} />
        <Berth i={1} drop={main ?? { label: 'Close', icon: <Down />, onClick: close }} />
        <Berth i={2} drop={right} />
      </nav></div>
    </dialog>
  );
}
