// Deep Garden: the whole app is one underwater world. Depth is the mood (shallow and bright to wake and focus,
// the dark sea floor to sleep), today's sea animal swims through it, and the water answers your touch.
// No buttons or sliders on the water: tap, swipe, circle and hold. Everything else lives in the drifting words.
import { useCallback, useEffect, useRef, useState } from 'react';
import { player } from '../audio/player';
import { ANIMAL_NAMES, BAND_FEEL, BANDS, type Band, bandOf, bandStep, modesInBand, nextInBand, sceneFor } from '../core/garden';
import { daylightAt } from '../core/context';
import { modeById } from '../core/modes';
import { sessionById } from '../core/sessions';
import { smartPick } from '../core/smartpick';
import { endSession, play, selectMode, setTimer, toggle, useSession } from '../state/session';
import { settings, toggleFavorite, useSettings } from '../state/store';
import { countdown, leadingLine } from './format';
import { Visual } from './Visual';
import { type Gesture, readGesture } from './gestures';

export type GardenSheet = 'library' | 'timer' | 'mix' | 'sensors' | 'settings' | 'describe';
type GardenApi = import('virtual:garden-engine').Garden;

const getTelemetry = () => player.telemetry;
const hasGpu = () => typeof navigator !== 'undefined' && 'gpu' in navigator && !new URLSearchParams(location.search).has('flat');

type Status = { state: 'loading' | 'ready' | 'flat'; text: string; f: number };
/** One garden per canvas, kept across React's double mount in development so two GPU devices never share the canvas. */
let shared: { canvas: HTMLCanvasElement; promise: Promise<GardenApi>; garden?: GardenApi; refs: number; timer: number; listen: (s: Status) => void } | null = null;

/** Keeps the WebGPU garden alive for the life of the screen and feeds it the scene. */
function useGardenEngine(canvas: React.RefObject<HTMLCanvasElement | null>) {
  const [api, setApi] = useState<GardenApi | null>(null);
  const [status, setStatus] = useState<Status>(hasGpu() ? { state: 'loading', text: 'Filling the water…', f: 0 } : { state: 'flat', text: '', f: 1 });
  useEffect(() => {
    const el = canvas.current;
    if (!hasGpu() || !el) return;
    let dead = false;
    if (!shared || shared.canvas !== el) {
      const sh = { canvas: el, refs: 0, timer: 0, listen: (_s: Status) => {} } as NonNullable<typeof shared>;
      sh.promise = import('virtual:garden-engine').then(({ default: createGarden }) => createGarden(el, {
        scene: getSessionScene(),
        level: urlLevel(),
        progress: (text, f) => sh.listen({ state: 'loading', text, f }),
        onLost: () => sh.listen({ state: 'flat', text: '', f: 1 }),
      })).then((g) => { sh.garden = g; g.start(); return g; });
      shared = sh;
    }
    const sh = shared;
    sh.refs++; window.clearTimeout(sh.timer);
    sh.listen = (st) => { if (!dead) setStatus(st); };
    sh.promise.then((g) => { if (!dead) { setApi(g); setStatus({ state: 'ready', text: '', f: 1 }); } })
      .catch(() => { if (!dead) setStatus({ state: 'flat', text: '', f: 1 }); });
    const vis = () => { const g = sh.garden; if (!g) return; if (document.hidden) g.stop(); else g.start(); };
    document.addEventListener('visibilitychange', vis);
    return () => {
      dead = true; document.removeEventListener('visibilitychange', vis);
      sh.refs--;
      sh.timer = window.setTimeout(() => {
        if (sh.refs > 0) return;
        if (shared === sh) shared = null;
        void sh.promise.then((g) => g.destroy()).catch(() => {});
      }, 200);
    };
  }, [canvas]);
  return { api, status };
}

const urlLevel = (): number | null => { const v = new URLSearchParams(location.search).get('lv'); return v === null ? null : +v; };

let sceneSource: () => ReturnType<typeof sceneFor> = () => sceneFor('focus', { date: new Date(), daylight: 1 });
const getSessionScene = () => sceneSource();

function hourNow(): number { const d = new Date(); return d.getHours() + d.getMinutes() / 60; }

interface Ripple { x: number; y: number; t: number; s: number }

export function GardenScreen({ onSheet }: { onSheet: (s: GardenSheet | { session: string }) => void }) {
  const s = useSession();
  const st = useSettings();
  const canvas = useRef<HTMLCanvasElement>(null);
  const overlay = useRef<HTMLCanvasElement>(null);
  const { api, status } = useGardenEngine(canvas);
  const [menu, setMenu] = useState(false);
  const [toast, setToast] = useState<string>('');
  const [pickWhy, setPickWhy] = useState<string>('');
  const [now, setNow] = useState(Date.now());
  const ripples = useRef<Ripple[]>([]);
  const path = useRef<{ x: number; y: number; t: number }[]>([]);
  const holdTimer = useRef(0);
  const toastTimer = useRef(0);
  const sRef = useRef(s); sRef.current = s;

  const mode = modeById(s.onBreak ? 'relax' : s.modeId);
  const base = modeById(s.modeId);
  const band = bandOf(base.id);
  const date = new Date(now);
  const daylight = daylightAt(hourNow(), s.sunrise, s.sunset);
  const scene = sceneFor(base.id, { date, daylight, weather: s.weather?.condition, tempoBpm: s.params.tempo, playing: s.playing });
  sceneSource = () => scene;
  const animal = ANIMAL_NAMES[scene.species[0]];
  const sp = s.sessionId ? sessionById(s.sessionId) : undefined;
  const title = s.label ?? sp?.name ?? base.name;

  useEffect(() => { const i = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(i); }, []);

  // Smart pick: open on the soundscape that fits right now, unless something is already playing.
  useEffect(() => {
    if (sRef.current.playing) return;
    const p = smartPick({ hour: hourNow(), daylight, weather: s.weather?.condition, cadence: s.cadence, heartRate: s.heartRate, restingHeartRate: settings.get().restingHeartRate });
    selectMode(p.mode); setPickWhy(p.why);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Feed the 3D world whenever the scene changes.
  const key = JSON.stringify(scene);
  useEffect(() => { api?.setScene(scene); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [api, key]);

  const say = useCallback((t: string) => {
    setToast(t); window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(''), 2600);
  }, []);

  const goMode = useCallback((id: string, how: string) => {
    if (sRef.current.playing) void play(id); else selectMode(id);
    setPickWhy('');
    const m = modeById(id);
    say(`${how} ${m.name}`);
  }, [say]);

  const act = useCallback((g: Gesture) => {
    const cur = sRef.current.modeId;
    if (g.kind === 'tap') { toggle(); return; }
    if (g.kind === 'hold') { setMenu(true); return; }
    if (g.kind === 'circle') {
      const st0 = sRef.current;
      const left = st0.timerEndsAt ? Math.max(0, Math.round((st0.timerEndsAt - Date.now()) / 60000)) : 0;
      const minutes = Math.min(240, left + 5 * g.loops);
      if (!st0.playing) void play();
      setTimer('fixed', minutes);
      say(`Timer ${minutes} min`);
      return;
    }
    if (g.kind === 'swipe') {
      if (g.dir === 'left' || g.dir === 'right') { goMode(nextInBand(cur, g.dir === 'left' ? 1 : -1), ''); return; }
      const next = bandStep(cur, g.dir === 'down' ? 1 : -1);
      if (!next) { say(g.dir === 'down' ? 'This is the sea floor' : 'This is the surface'); return; }
      goMode(next, g.dir === 'down' ? 'Deeper ·' : 'Up ·');
    }
  }, [goMode, say]);

  // Pointer handling on the water
  const centre = () => { const el = overlay.current!; return { cx: el.clientWidth / 2, cy: el.clientHeight * 0.5, r: Math.min(el.clientWidth, el.clientHeight) * 0.13 }; };
  const onDown = (e: React.PointerEvent) => {
    if (menu) return;
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    path.current = [{ x: e.nativeEvent.offsetX, y: e.nativeEvent.offsetY, t: performance.now() }];
    window.clearTimeout(holdTimer.current);
    holdTimer.current = window.setTimeout(() => {
      const p = path.current; if (!p.length) return;
      let len = 0; for (let i = 1; i < p.length; i++) len += Math.hypot(p[i].x - p[i - 1].x, p[i].y - p[i - 1].y);
      if (len < 12) { path.current = []; act({ kind: 'hold' }); }
    }, 550);
  };
  const onMove = (e: React.PointerEvent) => {
    const p = path.current; if (!p.length) return;
    const x = e.nativeEvent.offsetX, y = e.nativeEvent.offsetY, last = p[p.length - 1];
    if (Math.hypot(x - last.x, y - last.y) < 3) return;
    p.push({ x, y, t: performance.now() });
    const el = overlay.current!;
    if (p.length % 3 === 0) {
      ripples.current.push({ x, y, t: performance.now(), s: 0.5 });
      api?.stir((x / el.clientWidth) * 2 - 1, 1 - (y / el.clientHeight) * 2, 0.35);
    }
  };
  const onUp = (e: React.PointerEvent) => {
    window.clearTimeout(holdTimer.current);
    const p = path.current; path.current = [];
    if (!p.length) return;
    p.push({ x: e.nativeEvent.offsetX, y: e.nativeEvent.offsetY, t: performance.now() });
    const { cx, cy, r } = centre();
    const g = readGesture(p, cx, cy, r);
    if (g.kind === 'tap') ripples.current.push({ x: p[0].x, y: p[0].y, t: performance.now(), s: 1.4 });
    act(g);
  };
  const onKey = (e: React.KeyboardEvent) => {
    const k: Record<string, Gesture> = {
      ' ': { kind: 'tap' }, Enter: { kind: 'hold' }, ArrowUp: { kind: 'swipe', dir: 'up' }, ArrowDown: { kind: 'swipe', dir: 'down' },
      ArrowLeft: { kind: 'swipe', dir: 'right' }, ArrowRight: { kind: 'swipe', dir: 'left' }, t: { kind: 'circle', loops: 1 },
    };
    const g = k[e.key]; if (!g) return;
    e.preventDefault(); act(g);
  };

  // The glow, the timer ring and the ripples, drawn over the water every frame; the music's breath drives the garden too.
  useEffect(() => {
    const el = overlay.current; if (!el) return;
    const ctx = el.getContext('2d')!;
    let raf = 0, beats = 0, pulse = 0, glow = 0;
    const draw = (t: number) => {
      raf = requestAnimationFrame(draw);
      const dpr = Math.min(2, window.devicePixelRatio || 1), w = el.clientWidth, h = el.clientHeight;
      if (el.width !== Math.round(w * dpr)) { el.width = Math.round(w * dpr); el.height = Math.round(h * dpr); }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h);
      const ss = sRef.current, tel = player.telemetry, m = modeById(ss.onBreak ? 'relax' : ss.modeId);
      if (tel.beats !== beats) { beats = tel.beats; pulse = 1; } else pulse *= 0.92;
      glow += ((ss.playing ? 1 : 0.35) - glow) * 0.04;
      const breath = ss.playing ? tel.breath : 0.3 + 0.2 * Math.sin(t / 1800);
      api?.setLevel(breath, pulse * (ss.playing ? 1 : 0));
      const cx = w / 2, cy = h * 0.5, R = Math.min(w, h) * 0.13 * (0.82 + 0.25 * breath + 0.04 * pulse) * (0.7 + 0.3 * glow);
      // the aura: soft layered glow in the soundscape's colours
      const [c0, c1, c2] = m.palette;
      for (const [rr, col, a] of [[3.2, c1, 0.10], [1.9, c2, 0.16], [1.0, c2, 0.32]] as [number, string, number][]) {
        const gr = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * rr);
        gr.addColorStop(0, hexA(col, a * glow * 1.4)); gr.addColorStop(0.45, hexA(col, a * glow)); gr.addColorStop(1, hexA(c0, 0));
        ctx.fillStyle = gr; ctx.fillRect(cx - R * rr, cy - R * rr, R * rr * 2, R * rr * 2);
      }
      // the timer: a thin ring that empties as time runs out
      const end = ss.timerEndsAt || ss.phaseEndsAt;
      if (ss.playing && end) {
        const total = ss.timerEndsAt ? ss.timerMinutes * 60000 : (ss.onBreak ? settings.get().focusBreak : settings.get().focusWork) * 60000;
        const f = Math.max(0, Math.min(1, (end - Date.now()) / total));
        ctx.lineWidth = 2; ctx.lineCap = 'round';
        ctx.strokeStyle = hexA(c2, 0.18); ctx.beginPath(); ctx.arc(cx, cy, R * 1.55, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = hexA(c2, 0.75); ctx.beginPath(); ctx.arc(cx, cy, R * 1.55, -Math.PI / 2, -Math.PI / 2 + f * Math.PI * 2); ctx.stroke();
      }
      if (ss.sessionId && ss.sessionPhase) {
        ctx.lineWidth = 1.2; ctx.strokeStyle = hexA(c2, 0.35);
        ctx.beginPath(); ctx.arc(cx, cy, R * 1.75, -Math.PI / 2, -Math.PI / 2 + ss.sessionProgress * Math.PI * 2); ctx.stroke();
      }
      // ripples where you touched
      const now2 = performance.now();
      ripples.current = ripples.current.filter((r) => now2 - r.t < 1600);
      for (const r of ripples.current) {
        const k = (now2 - r.t) / 1600;
        ctx.strokeStyle = `rgba(220,245,255,${(1 - k) * 0.35 * r.s})`; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.ellipse(r.x, r.y, 8 + k * 70 * r.s, (8 + k * 70 * r.s) * 0.55, 0, 0, Math.PI * 2); ctx.stroke();
      }
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [api]);

  let timerLabel = '';
  if (s.playing && s.timerEndsAt) timerLabel = countdown(s.timerEndsAt - now);
  else if (s.playing && s.phaseEndsAt) timerLabel = `${s.onBreak ? 'Break' : 'Focus'} ${countdown(s.phaseEndsAt - now)}`;
  const firstVisit = !st.gardenHints;
  const favKey = sp ? `s:${sp.id}` : `m:${base.id}`;

  return (
    <main className={`garden ${status.state}`} style={{ ['--a' as string]: mode.palette[0], ['--b' as string]: mode.palette[1], ['--c' as string]: mode.palette[2] }}>
      {status.state !== 'ready' && <Visual className="bg" palette={mode.palette} telemetry={getTelemetry} bright={s.params.brightness} density={s.params.density} orb={0} />}
      {hasGpu() && <canvas ref={canvas} className={`garden-gl ${status.state === 'ready' ? 'on' : ''}`} />}
      <canvas ref={overlay} className="garden-touch" tabIndex={0} aria-label={`${title}. ${s.playing ? 'Playing' : 'Paused'}. Space to play or pause, arrows to move, Enter for more.`}
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={() => { path.current = []; window.clearTimeout(holdTimer.current); }}
        onKeyDown={onKey} onContextMenu={(e) => e.preventDefault()} />

      <header className="g-head">
        <p className="g-eyebrow">{pickWhy ? `Picked for you · ${pickWhy}` : BAND_FEEL[band]}</p>
        <h1 className="g-title">{title}</h1>
        <p className="g-sub">{s.onBreak ? 'Break · look away from the screen' : `${mode.tagline} · with the ${animal} today`}</p>
      </header>

      <nav className="g-depth" aria-label="Depth">
        {BANDS.map((b) => (
          <button key={b} className={`g-mark ${b === band ? 'on' : ''}`} onClick={() => { if (b !== band) goMode(pickIn(b), BANDS.indexOf(b) > BANDS.indexOf(band) ? 'Deeper ·' : 'Up ·'); }}>
            <i /><span>{BAND_FEEL[b]}</span>
          </button>
        ))}
      </nav>

      <div className="g-centre" aria-live="polite">
        {status.state === 'loading' && <p className="g-load">{status.text}<i style={{ width: `${Math.round(status.f * 100)}%` }} /></p>}
        {toast ? <p className="g-toast">{toast}</p> : !s.playing && status.state !== 'loading' ? <p className="g-toast soft">Tap the water</p> : null}
      </div>

      <footer className="g-foot">
        {timerLabel && <p className="g-timer">{timerLabel}</p>}
        <p className="g-lead">{s.playing ? leadingLine(s.params, s) : ''}</p>
        {firstVisit && (
          <p className="g-hint" onClick={() => settings.set({ gardenHints: true })}>
            Tap to play · swipe down to go deeper · swipe sideways for another sound · circle the glow for a timer · hold for more
          </p>
        )}
      </footer>

      {menu && (
        <Words
          fav={st.favorites.includes(favKey)} hasSession={!!(s.sessionId && s.sessionPhase)}
          onPick={(w) => {
            setMenu(false); settings.set({ gardenHints: true });
            if (w === 'fav') toggleFavorite(favKey);
            else if (w === 'end') endSession();
            else if (w !== 'close') onSheet(w);
          }} />
      )}
    </main>
  );
}

const pickIn = (b: Band): string => modesInBand(b)[0];

type Word = GardenSheet | 'fav' | 'end' | 'close';

/** The menu: words that drift up through the water. */
function Words({ fav, hasSession, onPick }: { fav: boolean; hasSession: boolean; onPick: (w: Word) => void }) {
  const words: [Word, string][] = [
    ['library', 'All soundscapes'], ['describe', 'Describe a mood'], ['timer', 'Timer'], ['mix', 'Mix'],
    ['fav', fav ? 'Unfavorite' : 'Favorite'], ['sensors', 'What shapes the sound'], ['settings', 'You'],
    ...(hasSession ? [['end', 'End session'] as [Word, string]] : []),
  ];
  return (
    <div className="words" onClick={() => onPick('close')}>
      {words.map(([id, label], i) => (
        <button key={id} className="word" style={{ ['--i' as string]: i, ['--x' as string]: `${((i * 37) % 60) - 30}px` }}
          onClick={(e) => { e.stopPropagation(); onPick(id); }}>{label}</button>
      ))}
      <p className="words-note">Abyssal Garden engine by Maksymilian Dendura (MIT)</p>
    </div>
  );
}

function hexA(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${Math.max(0, Math.min(1, a)).toFixed(3)})`;
}
