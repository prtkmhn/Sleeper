import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Heart, Smile } from '../icons';
import { Swimmer } from './Swimmer';
import { MixIcon, ToolsIcon } from '../Tools';
import { followers, push, surface, want } from './tide';
import { within } from '../taps';
import { settings } from '../../state/store';

/** Tells the water where a round button is, and dents it under a finger. */
export function useDrop(i: number) {
  const ref = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    const d = want.drops[i], el = ref.current;
    if (!el) { d.r = 0; return; }
    // While a menu is open its own three drops sit in these places.
    if (want.menu !== null && !el.closest('dialog')) return;
    const r = el.getBoundingClientRect();
    d.x = r.left + r.width / 2; d.y = r.top + r.width / 2; d.r = r.width / 2;
  });
  const set = (down: boolean) => {
    const d = want.drops[i];
    if (d.down === down) return;
    d.down = down;
    if (down) navigator.vibrate?.(5);
    push(d.x, down ? 90 : -120, d.r * .9);
  };
  return { ref, onPointerDown: () => set(true), onPointerUp: () => set(false), onPointerCancel: () => set(false), onPointerLeave: () => set(false) };
}

const PAUSE = [7.2, 5.2, 9.8, 5.2, 9.8, 18.8, 7.2, 18.8, 14.2, 5.2, 16.8, 5.2, 16.8, 18.8, 14.2, 18.8];
const PLAY = [8.2, 5.2, 13.6, 8.5, 13.6, 15.5, 8.2, 18.8, 13.6, 8.5, 19.2, 12, 19.2, 12, 13.6, 15.5];
/** Two bars that close into an arrow and open again. */
function PlayGlyph({ playing }: { playing: boolean }) {
  const path = useRef<SVGPathElement>(null), k = useRef(playing ? 1 : 0);
  useLayoutEffect(() => {
    let raf = 0, last = performance.now();
    const goal = playing ? 1 : 0;
    const draw = (now: number) => {
      k.current += (goal - k.current) * (1 - Math.exp(-Math.max(0, now - last) / 60)); last = now;
      if (Math.abs(goal - k.current) < .004) k.current = goal;
      const p = PLAY.map((v, i) => (v + (PAUSE[i] - v) * k.current).toFixed(2));
      path.current!.setAttribute('d', [0, 8].map((o) => 'M' + [0, 2, 4, 6].map((j) => p[o + j] + ' ' + p[o + j + 1]).join('L') + 'Z').join(''));
      if (k.current !== goal) raf = requestAnimationFrame(draw);
    };
    draw(last);
    return () => cancelAnimationFrame(raf);
  }, [playing]);
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path ref={path} fill="currentColor" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" /></svg>;
}

/** The moon: as much of it is lit as there is time left. */
export function Moon({ lit }: { lit: number }) {
  const f = Math.max(.02, Math.min(1, lit)), rx = 9 * Math.abs(1 - 2 * f);
  return <svg viewBox="0 0 24 24" aria-hidden="true" className="moon">
    <circle cx="12" cy="12" r="9" fill="#f4e9cf" opacity=".16" />
    <path d={`M12 3A9 9 0 0 1 12 21A${rx.toFixed(2)} 9 0 0 ${f > .5 ? 1 : 0} 12 3Z`} fill="#f4e9cf" transform="rotate(-24 12 12)" />
  </svg>;
}

export function Dock({ song, playing, timerText, timerLeft, onToggle, onTimer, onSounds, onMix, onTools }: {
  song: string; playing: boolean; timerText: string; timerLeft: number;
  onToggle(): void; onTimer(): void; onSounds(): void; onMix(): void; onTools(): void;
}) {
  const hold = useRef(0), held = useRef(false), a = useDrop(0), b = useDrop(1), c = useDrop(2), mix = useDrop(3), tools = useDrop(4);
  const touch = useRef<{ id: number; x: number; y: number }>();
  const fallback = useRef(0), lifted = useRef(-1e9);
  const toggle = () => { push(want.drops[1].x, playing ? 260 : -420, 60); onToggle(); };
  useEffect(() => () => { clearTimeout(hold.current); clearTimeout(fallback.current); }, []);
  const drop = () => { clearTimeout(hold.current); touch.current = undefined; };
  return <nav className="dock" aria-label="Controls">
    <span className="berth"><button {...mix} className="drop small" aria-label="Mix" onClick={onMix}><MixIcon /></button><i aria-hidden="true">Mix</i></span>
    <span className="berth"><button {...a} className="drop" title="Hold for tools" aria-label="Sounds"
      onClick={e => {
        clearTimeout(fallback.current);
        if (!held.current || !e.detail) onSounds();
        held.current = false;
      }}
      onPointerDown={e => {
        clearTimeout(fallback.current);
        drop();
        if (!e.isPrimary || e.button !== 0) return;
        a.onPointerDown(); held.current = false;
        if (e.pointerType === 'touch') touch.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
        hold.current = window.setTimeout(() => { held.current = true; a.onPointerUp(); onTools(); }, 600);
      }}
      onPointerMove={e => {
        const t = touch.current;
        if (t && Math.hypot(e.clientX - t.x, e.clientY - t.y) > 12) { held.current = true; drop(); }
      }}
      onPointerUp={e => {
        // A touch click can arrive after pointerup. Let it activate the original
        // button before mounting a sheet with another control in the same place.
        // Some browsers omit click after a slider drag, so keep a short fallback.
        const t = touch.current;
        drop(); a.onPointerUp();
        if (t?.id === e.pointerId && !held.current && Math.hypot(e.clientX - t.x, e.clientY - t.y) <= 12) {
          fallback.current = window.setTimeout(() => {
            if (!document.querySelector('dialog[open]')) onSounds();
          }, 150);
        }
      }} onPointerCancel={() => { drop(); a.onPointerCancel(); }} onPointerLeave={() => { drop(); a.onPointerLeave(); }}
      onContextMenu={(e) => e.preventDefault()}>
      <Swimmer id={song} size={44} moving={playing} />
    </button><i aria-hidden="true">Sounds</i></span>
    <span className="berth"><button {...b} className="drop big" aria-label={playing ? 'Pause' : 'Play'}
      // A finger acts as it lifts off. The browser's own click comes late, or never after a small slide, so it is not waited for.
      onPointerUp={e => {
        b.onPointerUp();
        if (e.pointerType !== 'touch' || !within(e.currentTarget.getBoundingClientRect(), e.clientX, e.clientY)) return;
        lifted.current = performance.now(); toggle();
      }}
      onClick={e => { if (!e.detail || performance.now() - lifted.current > 700) toggle(); }}><PlayGlyph playing={playing} /></button><i className="play-word" aria-hidden="true">{playing ? 'Pause' : 'Play'}</i></span>
    <span className="berth"><button {...c} className="drop" onClick={onTimer} aria-label={timerText ? 'Timer, ' + timerText : 'Timer'}><Moon lit={timerText ? timerLeft : .3} /></button>
      <i aria-hidden="true">{timerText || 'Timer'}</i></span>
    <span className="berth"><button {...tools} className="drop small" aria-label="Tools" onClick={onTools}><ToolsIcon /></button><i aria-hidden="true">Tools</i></span>
  </nav>;
}

/** The surface itself is the slider: calm on the left, full on the right, and the drop of light says where you are. */
export function Line({ value: saved, onChange, onPreview }: {
  value: number; onChange(v: number): void; onPreview(v: number): void;
}) {
  const root = useRef<HTMLDivElement>(null);
  // The water and engine follow every move. Publish to the rest of the app
  // only when the gesture ends, so a long drag does not rerender the world.
  const pending = useRef<number>();
  const [draft, show] = useState<number>();
  const value = draft ?? saved;
  want.value = value;
  const [, turned] = useState(0);
  useEffect(() => {
    const on = () => turned((n) => n + 1);
    addEventListener('resize', on);
    return () => removeEventListener('resize', on);
  }, []);
  useLayoutEffect(() => {
    const r = root.current!.getBoundingClientRect();
    want.line = r.top + r.height / 2; want.left = r.left + 16; want.right = r.right - 16;
  });
  const set = (v: number) => {
    const to = Math.max(0, Math.min(1, v));
    if (to !== value && (to === 0 || to === 1)) navigator.vibrate?.(8);   // the end of the line can be felt
    if (to === (pending.current ?? saved)) return;
    if (want.holding) {
      pending.current = to;
      onPreview(to);
      show(to);
    } else onChange(to);
  };
  const jump = (e: React.PointerEvent) => { push(e.clientX, 150); set((e.clientX - want.left) / (want.right - want.left)); };
  // A thumb pushes the light from wherever it lands, a little further than it moves itself, so both ends are in reach.
  const thumb = useRef<{ x: number; from: number; moved: boolean }>();
  const end = () => {
    want.holding = false;
    if (pending.current !== undefined) onChange(pending.current);
    pending.current = undefined;
    show(undefined);
  };
  useEffect(() => {
    const stop = () => { if (pending.current !== undefined) end(); };
    window.addEventListener('pagehide', stop);
    return () => { window.removeEventListener('pagehide', stop); want.holding = false; };
  }, []);
  const description = value <= .12 ? 'Music alone' : value <= .5 ? 'Animals join' : 'Bass and movement';
  const readout = Math.round(value * 100) + '% · ' + description;
  return <div ref={root} className="line" role="slider" tabIndex={0} aria-label="Tide, calm to full"
    aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value * 100)}
    aria-valuetext={readout}
    onPointerDown={(e) => {
      e.currentTarget.setPointerCapture(e.pointerId);
      want.holding = true;
      thumb.current = e.pointerType === 'mouse' ? undefined : { x: e.clientX, from: value, moved: false };
      if (!thumb.current) jump(e);
    }}
    onPointerMove={(e) => {
      if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
      const t = thumb.current;
      if (!t) { set((e.clientX - want.left) / (want.right - want.left)); return; }
      t.moved ||= Math.abs(e.clientX - t.x) > 6;
      if (t.moved) set(t.from + 1.25 * (e.clientX - t.x) / (want.right - want.left));
    }}
    onPointerUp={(e) => { if (thumb.current && !thumb.current.moved) jump(e); end(); }} onPointerCancel={end} onLostPointerCapture={end}
    onKeyDown={(e) => {
      if (e.key === 'Home' || e.key === 'End') {
        e.preventDefault(); e.stopPropagation(); set(e.key === 'Home' ? 0 : 1); return;
      }
      const by = { ArrowRight: .05, ArrowUp: .05, ArrowLeft: -.05, ArrowDown: -.05 }[e.key];
      if (!by) return;
      e.preventDefault(); e.stopPropagation();
      set(value + by);
    }}>
    <span>calm</span>
    <span className="tide-readout" aria-hidden="true" data-dragging={draft !== undefined}>{readout}</span>
    <span>full</span>
  </div>;
}

const SMALL = .5, ease = (k: number) => k * k * (3 - 2 * k), clamp = (v: number) => Math.max(0, Math.min(1, v));
/**
 * The songs of a world float past on the water. The one that plays is large at the left; the next one waits small at
 * the right, and grows as you pull it over.
 */
export function Names({ songs, current, favorite, onPick, onStep, onFavorite, onFeel }: {
  songs: { id: string; name: string }[]; current: string; favorite: boolean;
  onPick(id: string): void; onStep(dir: 1 | -1): void; onFavorite(): void; onFeel(): void;
}) {
  const root = useRef<HTMLDivElement>(null), heart = useRef<HTMLSpanElement>(null);
  const n = songs.length, index = Math.max(0, songs.findIndex((s) => s.id === current));
  // `at` runs on without wrapping, so going round from the last song to the first is one step like any other.
  const at = useRef(index), goal = useRef(index), drag = useRef<{ x: number; from: number; moved: boolean; t: number } | null>(null), speed = useRef(0);
  const shown = useRef(index);
  if (shown.current !== index) {
    let by = index - shown.current;
    if (n > 2) by = ((by + n + 1) % n) - 1;
    goal.current += by; shown.current = index;
  }
  useLayoutEffect(() => {
    const el = root.current!;
    let last = performance.now();
    const names = Array.from(el.querySelectorAll<HTMLElement>('.name'));
    let box = el.getBoundingClientRect(), wide = names.map((b) => b.offsetWidth);
    const measure = () => { box = el.getBoundingClientRect(); wide = names.map((b) => b.offsetWidth); };
    const draw = () => {
      const now = performance.now(), dt = Math.min(.05, (now - last) / 1000); last = now;
      if (!drag.current) {
        for (let left = dt; left > 0; left -= 1 / 120) {
          speed.current += ((goal.current - at.current) * 130 - speed.current * 19) / 120;
          at.current += speed.current / 120;
        }
        if (Math.abs(goal.current - at.current) < .001 && Math.abs(speed.current) < .01) { at.current = goal.current; speed.current = 0; }
      }
      names.forEach((b, i) => {
        let d = i - at.current;
        d -= Math.round((d - (n > 2 ? .5 : 0)) / n) * n;           // -1 .. n-1, or -.5 .. when there are only two
        if (n === 1) d = 0;
        const toRight = ease(clamp(d)), s = 1 - (1 - SMALL) * toRight, w = wide[i] * s;
        const x = d < 0 ? d * box.width * .8 : (box.width - w) * toRight + Math.max(0, d - 1) * 90;
        let show = d < 0 ? clamp(1 + d * 1.5) : d <= 1 ? 1 - .16 * toRight : clamp(1.7 - d) * .84;
        // Reserve the heart's 2px gap and 44px hit area while the next name rests on the right.
        if (i === (index + 1) % n && n > 1 && box.width - wide[i] * SMALL <= wide[index] + 2 + 44) {
          show *= clamp((.67 - d) * 3);
        }
        // Where the water has sunk away the name stays, alone in the sea.
        const l = Math.min(want.line + 14, surface(box.left + x + w * .15)), r = Math.min(want.line + 14, surface(box.left + x + w * .85));
        const lean = Math.atan2(r - l, Math.max(40, w * .7)) * .6;
        b.style.transform = `translate(${x.toFixed(2)}px,${((l + r) / 2 - want.line).toFixed(2)}px) rotate(${lean.toFixed(4)}rad) scale(${s.toFixed(4)})`;
        b.style.opacity = show.toFixed(3);
        b.style.visibility = show < .02 ? 'hidden' : '';
        if (i === index && heart.current) {
          heart.current.style.transform = `translate(${(x + w + 2).toFixed(2)}px,${(r - want.line).toFixed(2)}px)`;
          heart.current.style.opacity = clamp(1 - Math.abs(d) * 3).toFixed(3);
        }
      });
    };
    draw();
    followers.add(draw);
    addEventListener('resize', measure);
    void document.fonts?.ready.then(measure);
    return () => { followers.delete(draw); removeEventListener('resize', measure); };
  }, [songs.map((s) => s.name).join('|'), index]);
  // Version 2: a finger of a pinch that lands on the names never changes the song.
  useEffect(() => {
    const pinch = () => { drag.current = null; };
    addEventListener('lull-pinch', pinch);
    return () => removeEventListener('lull-pinch', pinch);
  }, []);
  const release = (e: React.PointerEvent) => {
    const d = drag.current; drag.current = null;
    if (!d?.moved) return;
    const gone = d.from - at.current, fast = (e.clientX - d.x) / Math.max(1, e.timeStamp - d.t);
    if (gone < -.22 || fast < -.45) onStep(1); else if (gone > .22 || fast > .45) onStep(-1);
  };
  return <div ref={root} className="names" role="group" aria-label="Sounds in this world"
    onPointerDown={(e) => { if (!e.isPrimary && settings.get().touch === 2) { drag.current = null; return; } if (n > 1) drag.current = { x: e.clientX, from: at.current, moved: false, t: e.timeStamp }; }}
    onPointerMove={(e) => {
      const d = drag.current;
      if (!d) return;
      if (!d.moved && Math.abs(e.clientX - d.x) > 8) { d.moved = true; e.currentTarget.setPointerCapture(e.pointerId); }
      if (d.moved) at.current = d.from - (e.clientX - d.x) / (root.current!.clientWidth * .72);
    }}
    onPointerUp={release} onPointerCancel={release}
    onClickCapture={(e) => { if (Math.abs(at.current - goal.current) > .08) e.stopPropagation(); }}>
    {songs.map((s) => <button key={s.id} type="button" className="name" aria-current={s.id === current} aria-label={s.name}
      tabIndex={s.id === current ? -1 : 0} onClick={() => { if (s.id !== current) onPick(s.id); }}>{s.name}</button>)}
    <span ref={heart} className="hearts">
      <button type="button" className="heart" aria-pressed={favorite} aria-label={favorite ? 'Remove from favorites' : 'Add to favorites'} onClick={onFavorite}><Heart on={favorite} /></button>
      <button type="button" className="heart feel-open" aria-label="Love, like or hate it" title="How is it?" onClick={onFeel}><Smile /></button>
    </span>
  </div>;
}

