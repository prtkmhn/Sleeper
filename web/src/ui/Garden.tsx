// Deep Garden: the whole app is one world of open water. You float among drifting islands; each soundscape is its
// own realm (a sunlit lagoon, a kelp cathedral, an ember rift...), depth is the mood (shallow to wake and focus,
// the sea floor to sleep), today's animals swim through it, and the sea sings along with the music.
// Gestures on the water do everything, and glass bubbles, a sonar gauge, a timer ring and light cords give
// precise control. Tilt the phone to look around.
import { useCallback, useEffect, useRef, useState } from 'react';
import { player } from '../audio/player';
import { modesInRealm, songsInRealm, whyOf, worldMusicFor, ANIMAL_NAMES, BAND_FEEL, BANDS, type Band, type Era, JOURNEY, REALM_NAMES, bandOf, bandStep, eraAt, journeyScene, modesInBand, nextInBand, realmOf, sceneFor } from '../core/garden';
import { daylightAt } from '../core/context';
import { modeById } from '../core/modes';
import { sessionById } from '../core/sessions';
import { smartPick } from '../core/smartpick';
import { type Voice, VOICE_LABEL, VOICES } from '../core/voices';
import { growInRealm } from '../state/compose';
import { endSession, play, resetTrims, selectMode, setOceanLevel, setTimer, setTrim, setVolume, startSession, toggle, useSession } from '../state/session';
import { settings, toggleFavorite, useSettings } from '../state/store';
import { canRunWorld } from '../world/support';
import type { World } from '../world';
import { countdown, leadingLine } from './format';
import { Visual } from './Visual';
import { type Gesture, readGesture } from './gestures';
import { type Cord, Dock, GhostGuide, MixCords, ShellButton, SonarGauge, TimerDial, WorldCard, ZoneCard, topLayers } from './GardenControls';
import { LAYER_LABEL } from './Sheets';
import { askTilt, startTilt, tiltNeedsAsk, tiltSupported } from './tilt';

export type GardenSheet = 'library' | 'timer' | 'mix' | 'sensors' | 'settings' | 'describe';

const getTelemetry = () => player.telemetry;
const clampN = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** One line at the bottom suggests the next thing you haven't tried yet, until you've tried them all. */
const HINTS: [string, string][] = [
  ['group', 'Each animal plays one part. Drag it up or down: that part louder or softer'],
  ['swipe', 'Swipe sideways for another sound, down to sink toward sleep'],
  ['draw', 'Draw on the water to play notes'],
  ['map', 'Pinch out or scroll for the ocean map'],
];
const worldOk = () => typeof document !== 'undefined' && !new URLSearchParams(location.search).has('flat') && canRunWorld();

type Status = { state: 'loading' | 'ready' | 'flat'; text: string; f: number };
/** One world per canvas, kept across React's double mount in development. */
let shared: { canvas: HTMLCanvasElement; promise: Promise<World>; world?: World; refs: number; timer: number; listen: (s: Status) => void; arrive: (realm: string) => void } | null = null;

/** Keeps the 3D water alive for the life of the screen. */
function useWorld(canvas: React.RefObject<HTMLCanvasElement | null>, onArrive: (realm: string) => void) {
  const [api, setApi] = useState<World | null>(null);
  const [ok] = useState(worldOk);
  const [status, setStatus] = useState<Status>(ok ? { state: 'loading', text: 'Filling the water…', f: 0 } : { state: 'flat', text: '', f: 1 });
  const arrive = useRef(onArrive); arrive.current = onArrive;
  useEffect(() => {
    const el = canvas.current;
    if (!ok || !el) return;
    let dead = false;
    if (!shared || shared.canvas !== el) {
      const sh = { canvas: el, refs: 0, timer: 0, listen: (_s: Status) => {}, arrive: (_r: string) => {} } as NonNullable<typeof shared>;
      sh.promise = import('../world').then(({ createWorld }) => createWorld(el, {
        scene: getSessionScene(),
        level: urlLevel(),
        progress: (text, f) => sh.listen({ state: 'loading', text, f }),
        onLost: () => sh.listen({ state: 'flat', text: '', f: 1 }),
        onArrive: (realm) => sh.arrive(realm),
      })).then((w) => { sh.world = w; w.setMaxFps(30); w.start(); return w; }); // still water at 30, touches at 60
      shared = sh;
    }
    const sh = shared;
    sh.refs++; window.clearTimeout(sh.timer);
    sh.listen = (st) => { if (!dead) setStatus(st); };
    sh.arrive = (r) => { if (!dead) arrive.current(r); };
    sh.promise.then((w) => { if (!dead) { setApi(w); setStatus({ state: 'ready', text: '', f: 1 }); if (import.meta.env.DEV) (window as unknown as { lullWorld: World }).lullWorld = w; } })
      .catch(() => { if (!dead) setStatus({ state: 'flat', text: '', f: 1 }); });
    const vis = () => { const w = sh.world; if (!w) return; if (document.hidden) w.stop(); else w.start(); };
    document.addEventListener('visibilitychange', vis);
    return () => {
      dead = true; document.removeEventListener('visibilitychange', vis);
      sh.refs--;
      sh.timer = window.setTimeout(() => {
        if (sh.refs > 0) return;
        if (shared === sh) shared = null;
        void sh.promise.then((w) => w.destroy()).catch(() => {});
      }, 200);
    };
  }, [canvas, ok]);
  return { api, status, ok };
}

const urlLevel = (): number | null => { const v = new URLSearchParams(location.search).get('lv'); return v === null ? null : +v; };

let sceneSource: () => ReturnType<typeof sceneFor> = () => sceneFor('focus', { date: new Date(), daylight: 1 });
const getSessionScene = () => sceneSource();

function hourNow(): number { const d = new Date(); return d.getHours() + d.getMinutes() / 60; }

interface Ripple { x: number; y: number; t: number; s: number }
interface Pt { x: number; y: number; t: number }
type Pane = 'timer' | 'mix' | null;

export function GardenScreen({ onSheet }: { onSheet: (s: GardenSheet | { session: string }) => void }) {
  const s = useSession();
  const st = useSettings();
  const sRef = useRef(s); sRef.current = s;
  const canvas = useRef<HTMLCanvasElement>(null);
  const overlay = useRef<HTMLCanvasElement>(null);
  const [zone, setZone] = useState({ name: '', feel: '', line: '', stamp: 0 });
  const showZone = useCallback((realm: string) => {
    const ss = sRef.current;
    const era = journeyEra(ss);
    if (era && era.realm === realm) { setZone({ name: REALM_NAMES[era.realm], feel: era.when, line: era.line, stamp: Date.now() }); return; }
    setZone({ name: REALM_NAMES[realm as keyof typeof REALM_NAMES] ?? realm, feel: BAND_FEEL[bandOf(ss.modeId)], line: '', stamp: Date.now() });
  }, []);
  const { api, status, ok } = useWorld(canvas, showZone);
  const [menu, setMenu] = useState(false);
  const [pane, setPane] = useState<Pane>(null);
  const [guide, setGuide] = useState(false);
  const [toast, setToast] = useState<string>('');
  const [pickWhy, setPickWhy] = useState<string>('');
  const [now, setNow] = useState(Date.now());
  const ripples = useRef<Ripple[]>([]);
  const path = useRef<Pt[]>([]);
  const trail = useRef<Pt[]>([]);
  const plucked = useRef(0);
  /** The notes you drew, where you drew them: the composer plays them back and each lights up again. */
  const drawn = useRef<Pt[]>([]);
  const echoGlow = useRef<Pt[]>([]);
  const holdTimer = useRef(0);
  const toastTimer = useRef(0);
  const tiltStop = useRef<(() => void) | null>(null);
  const asking = useRef(false);
  const toldDenied = useRef(false);
  const apiRef = useRef(api); apiRef.current = api;
  // two fingers: pinch out to the ocean map and back in, or turn them to stir
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ d0: number; a0: number; from: number; z: number; kind: '' | 'zoom' | 'stir'; turn: number } | null>(null);
  const [mapOn, setMapOn] = useState(false);
  /** The world tapped on the map: its songs show, and a second tap dives in. */
  const [peek, setPeek] = useState('');
  const [, setGrown] = useState(0);
  const wheel = useRef({ z: 0, t: 0 });
  /** A group of animals you're holding: drag up or down for its part louder or softer, tap to silence it. */
  // Drag up or down for louder or softer, sideways for higher or lower; a second finger pinches it busier or calmer.
  const grab = useRef<{
    i: number; id: string; voice: Voice; pid: number; x0: number; y0: number; v0: number; p0: number; b0: number;
    moved: number; lx: number; ly: number; axis: '' | 'level' | 'pitch'; pinch: { d0: number } | null; pinched: boolean;
  } | null>(null);
  /** The group under the mouse, or -1. */
  const hoverI = useRef(-1);
  /** When the music started or the scene changed: every group shows its name for a few seconds. */
  const introAt = useRef(0);
  const trimOf = (v: Voice) => settings.get().trims[sRef.current.modeId]?.[v] ?? 1;
  const partOf = (v: Voice) => settings.get().parts[sRef.current.modeId]?.[v] ?? {};
  const tried = (k: string) => { const t = settings.get().tried; if (!t.includes(k)) settings.set({ tried: [...t, k] }); };
  const groupName = (id: string) => { const n = ANIMAL_NAMES[id as keyof typeof ANIMAL_NAMES] ?? 'the fish'; return n[0].toUpperCase() + n.slice(1); };
  const sayGroup = (id: string, v: Voice, level: number) => say(level < 0.05 ? `${groupName(id)} · ${VOICE_LABEL[v]} hushed` : `${groupName(id)} · ${VOICE_LABEL[v]} ${Math.round(level * 100)}%`);
  const callAnimal = useCallback(() => {
    apiRef.current?.inspect('hero');
    player.callAnimal();
  }, []);

  const era = journeyEra(s);
  const eraIdx = era ? JOURNEY.indexOf(era) : -1;
  const mode = modeById(s.onBreak ? 'relax' : era ? era.mode : s.modeId);
  const base = modeById(s.modeId);
  const date = new Date(now);
  const daylight = daylightAt(hourNow(), s.sunrise, s.sunset);
  const sceneIn = { date, daylight, weather: s.weather?.condition, tempoBpm: s.params.tempo, playing: s.playing };
  // in the Journey of Life the sea rises through the eras of life; otherwise each soundscape has its own place
  const scene = era ? journeyScene(s.sessionProgress, sceneIn) : sceneFor(base.id, sceneIn);
  const band = era ? bandAtDepth(era.depth) : bandOf(base.id);
  const realm = era ? era.realm : realmOf(base.id);
  sceneSource = () => scene;
  const voices = era ? era.voices : scene.species;
  const sp = s.sessionId ? sessionById(s.sessionId) : undefined;
  const title = s.label ?? sp?.name ?? base.name;

  useEffect(() => { const i = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(i); }, []);
  // the short guide waits until the sound has played a few seconds, so you hear it before you're taught anything
  useEffect(() => {
    if (!s.playing || settings.get().gardenHints) return;
    const t = window.setTimeout(() => { if (!settings.get().gardenHints) setGuide(true); }, 6000);
    return () => window.clearTimeout(t);
  }, [s.playing]);
  // space plays or pauses from anywhere on the page, not only when the water has focus
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key !== ' ' || e.repeat) return;
      const el = e.target as HTMLElement | null;
      if (el && (el.closest('input,textarea,select,button,[contenteditable]') || el.classList.contains('garden-touch'))) return;
      e.preventDefault(); toggle();
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);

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

  // Without the 3D water, still show where you are when you move.
  useEffect(() => { if (status.state === 'flat') showZone(realm); }, [realm, band, status.state, showZone]);

  // Each world gives the music its own voice.
  useEffect(() => { player.setWorld(worldMusicFor(realm)); }, [realm]);
  useEffect(() => { player.setTexture(settings.get().texture); }, []);
  useEffect(() => { player.setAmbience(st.ambience); }, [st.ambience]);
  // each group of animals plays one part of the music; the world shows how loud by how brightly it glows
  const trimsKey = JSON.stringify(st.trims[base.id] ?? {});
  useEffect(() => { api?.setMix(mode.layers, st.trims[base.id] ?? {}); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [api, mode.id, base.id, trimsKey]);

  // The sea sings with the music: today's animals, at this depth.
  const speciesKey = voices.join(',');
  useEffect(() => {
    player.setOcean({ amount: st.ocean, depth: BANDS.indexOf(band) / (BANDS.length - 1), animals: voices });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [band, speciesKey, st.ocean]);

  // Tilt to look around. Started on the first touch, because iPhone asks inside a tap.
  const wantTilt = st.tilt && tiltSupported();
  const ensureTilt = useCallback(() => {
    if (!wantTilt || tiltStop.current) return;
    const go = () => { tiltStop.current = startTilt((y, p) => apiRef.current?.look(y, p)); };
    if (!tiltNeedsAsk()) { go(); return; }
    if (asking.current) return;
    asking.current = true;
    void askTilt().then((r) => {
      asking.current = false;
      if (r === 'granted') { if (!tiltStop.current) go(); }
      else if (r === 'denied' && !toldDenied.current) { toldDenied.current = true; setToast('Motion is off for this site: Settings, Safari, Motion & Orientation Access'); window.clearTimeout(toastTimer.current); toastTimer.current = window.setTimeout(() => setToast(''), 6000); }
    });
  }, [wantTilt]);
  useEffect(() => { if (!wantTilt && tiltStop.current) { tiltStop.current(); tiltStop.current = null; } }, [wantTilt]);
  useEffect(() => () => { tiltStop.current?.(); tiltStop.current = null; }, []);

  const say = useCallback((t: string) => {
    setToast(t); window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(''), 2600);
  }, []);

  const goMode = useCallback((id: string) => {
    if (sRef.current.playing) void play(id); else selectMode(id);
    setPickWhy('');
  }, []);

  const side = useCallback((dir: 1 | -1) => goMode(nextInBand(sRef.current.modeId, dir)), [goMode]);
  const sink = useCallback((dir: 1 | -1) => {
    const next = bandStep(sRef.current.modeId, dir);
    if (!next) { say(dir > 0 ? 'This is the sea floor' : 'This is the surface'); return; }
    goMode(next);
  }, [goMode, say]);
  const toBand = useCallback((b: Band) => { if (b !== bandOf(sRef.current.modeId)) goMode(modesInBand(b)[0]); }, [goMode]);


  const act = useCallback((g: Gesture) => {
    if (g.kind === 'tap') {
      // one tap, one meaning: play or pause
      toggle();
      return;
    }
    if (g.kind === 'hold') { tried('hold'); setMenu(true); return; }
    if (g.kind === 'swipe') {
      tried('swipe');
      if (g.dir === 'left' || g.dir === 'right') side(g.dir === 'left' ? 1 : -1);
      else sink(g.dir === 'down' ? 1 : -1);
    }
  }, [side, sink]);

  // The ocean map
  const openMap = useCallback((on: boolean) => {
    apiRef.current?.zoom(on ? 1 : 0);
    setMapOn(on);
    setPeek('');
    if (on) { say('The ocean'); tried('map'); }
  }, [say]);
  const pickRealm = useCallback((id: string, song?: string) => {
    apiRef.current?.diveInto(id);
    setMapOn(false);
    setPeek('');
    const target = song ?? (id === realm ? '' : modesInRealm(id)[0]);
    if (!target || target === sRef.current.modeId) return;
    if (journeyEra(sRef.current)) endSession();
    if (song) void play(song); else selectMode(target);
  }, [realm]);
  const peekRealm = useCallback((id: string) => { setPeek(id); apiRef.current?.mapHover(id); if (id) say(REALM_NAMES[id as keyof typeof REALM_NAMES] ?? id); }, [say]);
  const grow = useCallback((id: string) => {
    const c = growInRealm(id);
    if (!c) return;
    setGrown((n) => n + 1);
    say(`New: ${c.mode.name}`);
  }, [say]);
  // Pointer handling on the water
  const centre = () => { const el = overlay.current!; return { cx: el.clientWidth / 2, cy: el.clientHeight * 0.5, r: Math.min(el.clientWidth, el.clientHeight) * 0.13 }; };
  const norm = (x: number, y: number) => { const el = overlay.current!; return [(x / el.clientWidth) * 2 - 1, 1 - (y / el.clientHeight) * 2] as const; };
  const onDown = (e: React.PointerEvent) => {
    if (menu) return;
    pointers.current.set(e.pointerId, { x: e.nativeEvent.offsetX, y: e.nativeEvent.offsetY });
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      window.clearTimeout(holdTimer.current);
      if (grab.current) return;
      path.current = [];
      pinch.current = { d0: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)), a0: Math.atan2(b.y - a.y, b.x - a.x), from: apiRef.current?.zoomed ?? 0, z: apiRef.current?.zoomed ?? 0, kind: '', turn: 0 };
      return;
    }
    if (pointers.current.size > 2) return;
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    const x = e.nativeEvent.offsetX, y = e.nativeEvent.offsetY;
    // a finger on a group of animals takes hold of it and its part of the music
    const [gx, gy] = norm(x, y);
    const c = centre(), onGlow = Math.hypot(x - c.cx, y - c.cy) < c.r * 1.3;
    // the glow wins: a press there is for play and volume, even with fish passing behind it
    const gi = onGlow ? -1 : apiRef.current?.groupAt(gx, gy) ?? -1;
    const grp = gi >= 0 ? apiRef.current!.groups[gi] : null;
    if (grp) {
      const ps = partOf(grp.voice);
      grab.current = { i: gi, id: grp.id, voice: grp.voice, pid: e.pointerId, x0: x, y0: y, v0: trimOf(grp.voice), p0: ps.pitch ?? 0, b0: ps.busy ?? 1, moved: 0, lx: x, ly: y, axis: '', pinch: null, pinched: false };
      apiRef.current!.hold(gi);
      overlay.current!.style.cursor = 'grabbing';
      sayGroup(grp.id, grp.voice, trimOf(grp.voice));
      path.current = [];
      return;
    }
    path.current = [{ x, y, t: e.timeStamp }];
    trail.current = [{ x, y, t: performance.now() }];
    plucked.current = 0;
    window.clearTimeout(holdTimer.current);
    holdTimer.current = window.setTimeout(() => {
      const p = path.current; if (!p.length) return;
      let len = 0; for (let i = 1; i < p.length; i++) len += Math.hypot(p[i].x - p[i - 1].x, p[i].y - p[i - 1].y);
      if (len < 12) {
        const [nx, ny] = norm(p[0].x, p[0].y);
        apiRef.current?.touch(nx, ny, 'hold');
        path.current = []; act({ kind: 'hold' });
      }
    }, 550);
  };
  const onMove = (e: React.PointerEvent) => {
    const x = e.nativeEvent.offsetX, y = e.nativeEvent.offsetY;
    if (pointers.current.has(e.pointerId)) pointers.current.set(e.pointerId, { x, y });
    const pz = pinch.current;
    if (pz && pointers.current.size >= 2) {
      const [a, b] = [...pointers.current.values()];
      const ratio = Math.hypot(a.x - b.x, a.y - b.y) / pz.d0;
      let da = Math.atan2(b.y - a.y, b.x - a.x) - pz.a0;
      while (da > Math.PI) da -= Math.PI * 2; while (da < -Math.PI) da += Math.PI * 2;
      if (!pz.kind) pz.kind = Math.abs(Math.log(ratio)) > 0.07 ? 'zoom' : '';
      if (pz.kind === 'zoom') {
        pz.z = pz.from < 0.5 ? Math.max(0, Math.min(1, (1 - ratio) / 0.45)) : Math.max(0, Math.min(1, 1 - (ratio - 1) / 0.7));
        apiRef.current?.zoom(pz.z, true);
        const [mx, my] = norm((a.x + b.x) / 2, (a.y + b.y) / 2);
        if (pz.from >= 0.5) apiRef.current?.mapHover(apiRef.current.mapHit(mx, my));
      }
      return;
    }
    const gb = grab.current;
    if (gb) {
      if (e.pointerId !== gb.pid) return;
      gb.moved += Math.hypot(x - gb.lx, y - gb.ly); gb.lx = x; gb.ly = y;
      const [nx, ny] = norm(x, y);
      apiRef.current?.lead(gb.i, nx, ny);
      if (gb.moved > 12) {
        // up and down is how loud its part plays; pitch and busyness live in the Mix panel
        const dy = gb.y0 - y;
        const level = Math.round(clampN(gb.v0 + dy / 160, 0, 2) * 20) / 20;
        if (level !== trimOf(gb.voice)) { setTrim(gb.voice, level); sayGroup(gb.id, gb.voice, level); }
        tried('group');
      }
      return;
    }
    const p = path.current;
    if (!p.length) {
      // a mouse resting over the water leans the view a little, like tilting a phone
      if (e.pointerType === 'mouse' && api) {
        const [nx, ny] = norm(x, y); api.look(nx * 0.22, ny * 0.14);
        // an animal under the mouse lights up and shows its name and what you can do with it
        const c = centre(), hi = Math.hypot(x - c.cx, y - c.cy) < c.r * 1.3 ? -1 : api.groupAt(nx, ny);
        if (hi !== hoverI.current) { hoverI.current = hi; api.hover(hi); overlay.current!.style.cursor = hi >= 0 ? 'grab' : ''; }
      }
      return;
    }
    const last = p[p.length - 1];
    const d = Math.hypot(x - last.x, y - last.y);
    if (d < 3) return;
    p.push({ x, y, t: e.timeStamp });
    trail.current.push({ x, y, t: performance.now() });
    if (trail.current.length > 80) trail.current.shift();
    const [nx, ny] = norm(x, y);
    api?.touch(nx, ny, 'move');
    // drawing on the water plays notes, one for every stretch of finger travel
    plucked.current += d;
    if (sRef.current.playing && plucked.current > 70) {
      plucked.current = 0; player.pluck(nx, ny); tried('draw');
      const t = performance.now();
      ripples.current.push({ x, y, t, s: 0.7 });
      // the same rule the composer keeps: a pause of 6 s starts a new melody, and it holds the last 8 notes
      const d = drawn.current;
      if (d.length && t - d[d.length - 1].t > 6000) d.length = 0;
      d.push({ x, y, t }); if (d.length > 8) d.shift();
    }
  };
  const onUp = (e: React.PointerEvent) => {
    window.clearTimeout(holdTimer.current);
    // iOS only lets a tap's end ask for motion
    ensureTilt();
    pointers.current.delete(e.pointerId);
    const gb = grab.current;
    if (gb) {
      if (e.pointerId !== gb.pid) { gb.pinch = null; return; }
      grab.current = null;
      apiRef.current?.hold(-1);
      overlay.current!.style.cursor = hoverI.current >= 0 ? 'grab' : '';
      return;
    }
    const pz = pinch.current;
    if (pz) {
      if (pointers.current.size === 0) {
        pinch.current = null;
        if (pz.kind === 'zoom') {
          if (pz.from < 0.5) openMap(pz.z > 0.3);
          else if (pz.z < 0.75) {
            const [nx, ny] = norm(e.nativeEvent.offsetX, e.nativeEvent.offsetY);
            pickRealm(apiRef.current?.mapHit(nx, ny) || realm);
          } else openMap(true);
        }
      }
      path.current = [];
      return;
    }
    // on the map, a tap picks a world or, on open water, goes back in
    if ((apiRef.current?.zoomed ?? 0) > 0.6) {
      const [nx, ny] = norm(e.nativeEvent.offsetX, e.nativeEvent.offsetY);
      const hit = apiRef.current?.mapHit(nx, ny) ?? '';
      path.current = [];
      if (hit) { if (hit === peek) pickRealm(hit); else peekRealm(hit); } else if (peek) peekRealm(''); else openMap(false);
      return;
    }
    const p = path.current; path.current = [];
    if (!p.length) { api?.touch(0, 0, 'release'); return; }
    p.push({ x: e.nativeEvent.offsetX, y: e.nativeEvent.offsetY, t: e.timeStamp });
    const { cx, cy, r } = centre();
    const g = readGesture(p, cx, cy, r);
    const [nx, ny] = norm(p[0].x, p[0].y);
    if (g.kind === 'tap') { ripples.current.push({ x: p[0].x, y: p[0].y, t: performance.now(), s: 1.4 }); api?.touch(nx, ny, 'tap'); }
    api?.touch(nx, ny, 'release');
    act(g);
  };
  const onKey = (e: React.KeyboardEvent) => {
    const k: Record<string, Gesture> = {
      ' ': { kind: 'tap' }, Enter: { kind: 'hold' }, ArrowUp: { kind: 'swipe', dir: 'up' }, ArrowDown: { kind: 'swipe', dir: 'down' },
      ArrowLeft: { kind: 'swipe', dir: 'right' }, ArrowRight: { kind: 'swipe', dir: 'left' },
    };
    if (e.key === 'm') { e.preventDefault(); openMap(!mapOn); return; }
    if (e.key === 'c') { e.preventDefault(); callAnimal(); return; }
    const g = k[e.key]; if (!g) return;
    e.preventDefault(); act(g);
  };

  // Over the water every frame: the glow, the timer ring, the finger's trail, the loop filling as you circle, ripples.
  useEffect(() => {
    const el = overlay.current; if (!el) return;
    const ctx = el.getContext('2d')!;
    let raf = 0, beats = 0, pulse = 0, glow = 0, echoes = player.telemetry.echoes;
    let lastHits = [...(player.telemetry.hits ?? [0, 0, 0, 0, 0])], wasPlaying = false, lastScene = '';
    const rings: { x: number; y: number; r: number; t: number }[] = [];
    const ringAt: number[] = [];
    let livesAt = 0;
    const draw = (t: number) => {
      raf = requestAnimationFrame(draw);
      const dpr = Math.min(2, window.devicePixelRatio || 1), w = el.clientWidth, h = el.clientHeight;
      if (el.width !== Math.round(w * dpr)) { el.width = Math.round(w * dpr); el.height = Math.round(h * dpr); }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h);
      const ss = sRef.current, tel = player.telemetry, m = modeById(ss.onBreak ? 'relax' : ss.modeId);
      if (tel.beats !== beats) { beats = tel.beats; pulse = 1; } else pulse *= 0.92;
      glow += ((ss.playing ? 1 : 0.35) - glow) * 0.04;
      const breath = ss.playing ? tel.breath : 0.3 + 0.2 * Math.sin(t / 1800);
      apiRef.current?.setLevel(breath, pulse * (ss.playing ? 1 : 0));
      const cx = w / 2, cy = h * 0.5, R = Math.min(w, h) * 0.13 * (0.82 + 0.25 * breath + 0.04 * pulse) * (0.7 + 0.3 * glow);
      const [c0, c1, c2] = m.palette;
      for (const [rr, col, a] of [[3.2, c1, 0.07], [1.9, c2, 0.11], [1.0, c2, 0.22]] as [number, string, number][]) {
        const gr = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * rr);
        gr.addColorStop(0, hexA(col, a * glow * 1.4)); gr.addColorStop(0.45, hexA(col, a * glow)); gr.addColorStop(1, hexA(c0, 0));
        ctx.fillStyle = gr; ctx.fillRect(cx - R * rr, cy - R * rr, R * rr * 2, R * rr * 2);
      }
      // the timer ring empties as time runs out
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
      const now2 = performance.now();
      // the finger's trail: a glowing line that fades from the tail
      if (!path.current.length) trail.current = trail.current.filter((q) => now2 - q.t < 900);
      const tr = trail.current;
      if (tr.length > 1) {
        ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        for (let i = 1; i < tr.length; i++) {
          const a = Math.max(0, 1 - (now2 - tr[i].t) / 900);
          if (a <= 0) continue;
          ctx.strokeStyle = `rgba(225,248,255,${(a * 0.55).toFixed(3)})`; ctx.lineWidth = 1 + a * 3.5;
          ctx.shadowColor = hexA(c2, a); ctx.shadowBlur = 12;
          ctx.beginPath(); ctx.moveTo(tr[i - 1].x, tr[i - 1].y); ctx.lineTo(tr[i].x, tr[i].y); ctx.stroke();
        }
        ctx.shadowBlur = 0;
      }
      // your melody coming back: each note lights the spot where you drew it, and the water there
      if (tel.echoes !== echoes) {
        echoes = tel.echoes;
        const d = drawn.current[tel.echoAt];
        if (d) {
          echoGlow.current.push({ x: d.x, y: d.y, t: now2 });
          apiRef.current?.touch((d.x / w) * 2 - 1, 1 - (d.y / h) * 2, 'move');
        }
      }
      const eg = echoGlow.current = echoGlow.current.filter((q) => now2 - q.t < 2400);
      for (let i = 0; i < eg.length; i++) {
        const q = eg[i], a = 1 - (now2 - q.t) / 2400, r = 10 + 26 * (1 - a * a);
        if (i > 0) {
          const pa = Math.min(a, 1 - (now2 - eg[i - 1].t) / 2400);
          ctx.strokeStyle = hexA(c2, pa * 0.5); ctx.lineWidth = 1 + 2 * pa; ctx.shadowColor = hexA(c2, pa); ctx.shadowBlur = 14;
          ctx.beginPath(); ctx.moveTo(eg[i - 1].x, eg[i - 1].y); ctx.lineTo(q.x, q.y); ctx.stroke(); ctx.shadowBlur = 0;
        }
        const gr = ctx.createRadialGradient(q.x, q.y, 0, q.x, q.y, r);
        gr.addColorStop(0, `rgba(245,253,255,${(0.9 * a).toFixed(3)})`); gr.addColorStop(0.35, hexA(c2, 0.55 * a)); gr.addColorStop(1, hexA(c2, 0));
        ctx.fillStyle = gr; ctx.fillRect(q.x - r, q.y - r, r * 2, r * 2);
      }
      ripples.current = ripples.current.filter((r) => now2 - r.t < 1600);
      for (const r of ripples.current) {
        const k = (now2 - r.t) / 1600;
        ctx.strokeStyle = `rgba(220,245,255,${(1 - k) * 0.35 * r.s})`; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.ellipse(r.x, r.y, 8 + k * 70 * r.s, (8 + k * 70 * r.s) * 0.55, 0, 0, Math.PI * 2); ctx.stroke();
      }
      drawGroups(now2, w, h, ss, tel, c2);
    };
    // The animals and their parts: each note lights its group and sends out a ring, every group shows its name
    // when the music starts, the one under the mouse or finger says what it does, and a hushed one says so.
    const drawGroups = (now2: number, w: number, h: number, ss: typeof sRef.current, tel: typeof player.telemetry, c2: string) => {
      const A = apiRef.current;
      if (!A) return;
      const gs = A.groups;
      const sceneKey = ss.modeId + gs.map((g) => g.id).join();
      if ((ss.playing && !wasPlaying) || sceneKey !== lastScene) introAt.current = now2;
      wasPlaying = ss.playing; lastScene = sceneKey;
      // the animals' moods and places steer the music a few times a second
      if (ss.playing && now2 - livesAt > 300) { livesAt = now2; player.setLives(A.lives()); }
      const spot = (i: number) => {
        const sc = A.groupScreen(i);
        if (!sc) return null;
        return { x: ((sc.x + 1) / 2) * w, y: ((1 - sc.y) / 2) * h, r: clampN(sc.r * Math.min(w, h) * 0.4, 30, 140) };
      };
      const hits = tel.hits ?? lastHits;
      for (let k = 0; k < VOICES.length; k++) {
        if (hits[k] === lastHits[k]) continue;
        const more = hits[k] > lastHits[k];
        lastHits[k] = hits[k];
        if (!ss.playing || !more) continue;
        A.note(VOICES[k]);
        gs.forEach((g, i) => {
          if (g.voice !== VOICES[k] || now2 - (ringAt[i] ?? 0) < 220) return;
          const p = spot(i);
          if (p) { ringAt[i] = now2; rings.push({ x: p.x, y: p.y, r: p.r, t: now2 }); }
        });
      }
      for (let j = rings.length - 1; j >= 0; j--) {
        const q = rings[j], k = (now2 - q.t) / 1400;
        if (k >= 1) { rings.splice(j, 1); continue; }
        ctx.strokeStyle = hexA(c2, (1 - k) * 0.45); ctx.lineWidth = 1.5 * (1 - k) + 0.5;
        ctx.beginPath(); ctx.arc(q.x, q.y, q.r * (0.35 + 0.9 * k), 0, Math.PI * 2); ctx.stroke();
      }
      if ((A.zoomed ?? 0) > 0.1) return;
      // each group's route, a faint loop on the water: the pattern the music swims in
      ctx.lineWidth = 1; ctx.setLineDash([2, 9]);
      A.routePaths().forEach((pts, i) => {
        const lit = (A.groupFlash(i) ?? 0) * 0.12 + (grab.current?.i === i || hoverI.current === i ? 0.14 : 0);
        ctx.strokeStyle = hexA(c2, 0.07 + lit);
        ctx.beginPath();
        let pen = false;
        for (const [x, y] of pts) {
          if (Number.isNaN(x)) { pen = false; continue; }
          const sx = ((x + 1) / 2) * w, sy = ((1 - y) / 2) * h;
          if (pen) ctx.lineTo(sx, sy); else { ctx.moveTo(sx, sy); pen = true; }
        }
        ctx.stroke();
      });
      ctx.setLineDash([]);
      const st0 = settings.get(), trims = st0.trims[ss.modeId] ?? {};
      const fresh = !st0.tried.includes('group'), since = now2 - introAt.current, mouse = matchMedia('(hover: hover)').matches;
      ctx.textAlign = 'center';
      // until you've led one, the animal nearest the middle keeps its name and says how to play it
      let guide = -1;
      if (fresh && ss.playing) {
        const mx = w / 2, my = h / 2;
        let bd = 1e9;
        gs.forEach((_, i) => { const q = spot(i); if (q) { const d = Math.hypot(q.x - mx, q.y - my); if (d < bd) { bd = d; guide = i; } } });
      }
      // one name per part and animal: two schools of the same fish share one label
      const named = new Set<string>();
      gs.forEach((g, i) => {
        const p = spot(i);
        if (!p) return;
        const key = g.id + g.voice, twin = named.has(key);
        named.add(key);
        const lv = trims[g.voice] ?? 1, hushed = lv < 0.05, held = grab.current?.i === i, hov = hoverI.current === i;
        // until you've led one, the guide animal breathes a soft ring to say it can be touched
        if (fresh && ss.playing && !held && i === guide) {
          ctx.strokeStyle = hexA(c2, 0.16 + 0.12 * Math.sin(now2 / 520 + i * 1.7)); ctx.lineWidth = 1.2;
          ctx.setLineDash([3, 7]); ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 0.85, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
        }
        if (held) {
          // how loud it plays, as an arc around it (full circle is double)
          const R = p.r * 0.8;
          ctx.lineCap = 'round'; ctx.lineWidth = 3;
          ctx.strokeStyle = hexA(c2, 0.22); ctx.beginPath(); ctx.arc(p.x, p.y, R, 0, Math.PI * 2); ctx.stroke();
          ctx.strokeStyle = 'rgba(240,252,255,.9)'; ctx.shadowColor = hexA(c2, 1); ctx.shadowBlur = 14;
          ctx.beginPath(); ctx.arc(p.x, p.y, R, -Math.PI / 2, -Math.PI / 2 + (lv / 2) * Math.PI * 2); ctx.stroke(); ctx.shadowBlur = 0;
        }
        // names come up one by one when the music starts, then fade, so the water stays clear
        const intro = ss.playing && !twin ? clampN((7000 - since) / 1500, 0, 1) * clampN((since - i * 700) / 600, 0, 1) : 0;
        const a = held || hov ? 1 : i === guide ? Math.max(intro, 0.8) : intro;
        if (a < 0.02) return;
        const name = `${groupName(g.id)} · ${VOICE_LABEL[g.voice]}${hushed ? ' · off' : ''}`;
        const top = p.y - p.r * (held ? 0.8 : 0.6) - 14;
        ctx.shadowColor = 'rgba(0,10,25,.85)'; ctx.shadowBlur = 10;
        ctx.font = '500 14px system-ui, sans-serif'; ctx.fillStyle = `rgba(240,252,255,${(0.95 * a).toFixed(3)})`;
        ctx.fillText(name, p.x, top);
        let more = '';
        if (held) more = `${Math.round(lv * 100)}%`;
        else if (hov) more = 'drag up or down: louder or softer';
        else if (i === guide) more = mouse ? 'drag me up or down' : 'touch and drag me up or down';
        if (more) {
          ctx.font = '400 12px system-ui, sans-serif'; ctx.fillStyle = `rgba(225,245,255,${(0.75 * a).toFixed(3)})`;
          ctx.fillText(more, p.x, held ? p.y + p.r * 0.8 + 40 : top + 17);
        }
        ctx.shadowBlur = 0;
      });
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);

  let timerText = '', timerFrac = 0;
  if (s.playing && s.timerEndsAt) {
    timerText = `${Math.max(1, Math.ceil((s.timerEndsAt - now) / 60000))}`;
    timerFrac = Math.max(0, Math.min(1, (s.timerEndsAt - now) / (s.timerMinutes * 60000)));
  } else if (s.timerKind === 'fixed') timerText = `${s.timerMinutes}`;
  let timerLabel = '';
  if (s.playing && s.timerEndsAt) timerLabel = countdown(s.timerEndsAt - now);
  else if (s.playing && s.phaseEndsAt) timerLabel = `${s.onBreak ? 'Break' : 'Focus'} ${countdown(s.phaseEndsAt - now)}`;
  const favKey = sp ? `s:${sp.id}` : `m:${base.id}`;
  const trims = st.trims[base.id] ?? {};
  const cords: Cord[] = [
    { id: 'volume', label: 'Volume', value: st.volume, max: 1, set: setVolume },
    { id: 'ocean', label: 'The sea', value: st.ocean, max: 1, set: setOceanLevel },
    { id: 'ambience', label: 'Background', value: st.ambience, max: 1, set: (v: number) => settings.set({ ambience: Math.max(0, Math.min(1, v)) }) },
    ...topLayers(base.layers, 4).map((k) => ({ id: k, label: LAYER_LABEL[k], value: trims[k] ?? 1, max: 2, set: (v: number) => setTrim(k, v) })),
  ];
  const hint = s.playing && !mapOn ? HINTS.find(([k]) => !st.tried.includes(k))?.[1] ?? '' : '';
  const closeGuide = useCallback(() => { setGuide(false); settings.set({ gardenHints: true }); }, []);

  return (
    <main className={`garden ${status.state} ${mapOn ? 'mapview' : ''}`} style={{ ['--a' as string]: mode.palette[0], ['--b' as string]: mode.palette[1], ['--c' as string]: mode.palette[2] }}>
      {status.state !== 'ready' && <Visual className="bg" palette={mode.palette} telemetry={getTelemetry} bright={s.params.brightness} density={s.params.density} orb={0} />}
      {ok && <canvas ref={canvas} className={`garden-gl ${status.state === 'ready' ? 'on' : ''}`} />}
      <canvas ref={overlay} className="garden-touch" tabIndex={0} aria-label={`${title}. ${s.playing ? 'Playing' : 'Paused'}. Space to play or pause, arrows to move, Enter for more.`}
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp}
        onPointerCancel={(e) => { pointers.current.delete(e.pointerId); pinch.current = null; path.current = []; window.clearTimeout(holdTimer.current); api?.touch(0, 0, 'release'); }}
        onWheel={(e) => {
          // a trackpad pinch or a wheel: out to the map, in to the water
          const w = wheel.current, now2 = performance.now();
          if (now2 - w.t > 400) w.z = 0;
          w.t = now2; w.z += e.deltaY;
          if (w.z > 120 && !mapOn) { w.z = 0; openMap(true); }
          else if (w.z < -120 && mapOn) { w.z = 0; pickRealm(realm); }
        }}
        onPointerLeave={(e) => { if (e.pointerType === 'mouse' && !path.current.length) { api?.look(0, 0); hoverI.current = -1; api?.hover(-1); } }}
        onKeyDown={onKey} onContextMenu={(e) => e.preventDefault()} />

      <header className="g-head">
        {era && <p className="g-eyebrow">{`${eraIdx + 1} of ${JOURNEY.length} · ${era.when}`}</p>}
        <h1 className="g-title">{era ? REALM_NAMES[realm] : title}</h1>
        <p className="g-sub">{s.onBreak ? 'Break · look away from the screen' : era ? title : pickWhy || mode.tagline}</p>
      </header>
      <ShellButton onClick={() => setMenu(true)} />

      <SonarGauge band={band} realmName={REALM_NAMES[realm]} onPick={toBand} />

      <div className="g-centre" aria-live="polite">
        {status.state === 'loading' && <p className="g-load">{status.text}<i style={{ width: `${Math.round(status.f * 100)}%` }} /></p>}
        {toast ? <p className="g-toast">{toast}</p> : !s.playing && status.state !== 'loading' && !guide ? <p className="g-toast soft">Tap the water</p> : null}
      </div>

      <ZoneCard name={zone.name} feel={zone.feel} line={zone.line} stamp={zone.stamp} />
      {era && <EraTrail at={s.sessionProgress} />}
      {mapOn && peek && (
        <WorldCard name={REALM_NAMES[peek as keyof typeof REALM_NAMES] ?? peek} songs={songsInRealm(peek).map((id) => ({ id, name: modeById(id).name, why: whyOf(id) }))}
          current={s.modeId} onPick={(id) => pickRealm(peek, id)} onGrow={() => grow(peek)} onDive={() => pickRealm(peek)} onClose={() => peekRealm('')} />
      )}

      <footer className="g-foot">
        {timerLabel && <p className="g-timer">{timerLabel}</p>}
        {hint && <p className="g-hint" key={hint}>{hint}</p>}
        <p className="g-lead">{s.playing ? leadingLine(s.params, s) : ''}</p>
        <Dock playing={s.playing} timerFrac={timerFrac} timerText={timerText}
          onPrev={() => side(-1)} onNext={() => side(1)} onToggle={() => { ensureTilt(); toggle(); }}
          onTimer={() => setPane('timer')} onMix={() => setPane('mix')} />
      </footer>

      {pane === 'timer' && (
        <TimerDial minutes={s.timerKind === 'fixed' ? s.timerMinutes : 30} running={s.timerKind !== 'none'}
          onSet={(m) => { if (!sRef.current.playing) void play(); setTimer('fixed', m); say(`Timer ${m} min`); }}
          onOff={() => { setTimer('none'); say('Plays until you stop it'); }} onClose={() => setPane(null)} />
      )}
      {pane === 'mix' && <MixCords cords={cords} colour={mode.palette[2]} onClose={() => setPane(null)} onMore={() => { setPane(null); onSheet('mix'); }}
        onReset={() => { resetTrims(); setVolume(0.8); setOceanLevel(0.5); settings.set({ ambience: 0.25 }); say('Mix reset'); }} />}
      {guide && <GhostGuide onDone={closeGuide} withTilt={tiltSupported()} />}

      {menu && (
        <Words
          fav={st.favorites.includes(favKey)} hasSession={!!(s.sessionId && s.sessionPhase)} tilt={tiltSupported() ? st.tilt : null} inJourney={!!era}
          onPick={(w) => {
            setMenu(false); settings.set({ gardenHints: true });
            if (w === 'fav') toggleFavorite(favKey);
            else if (w === 'end') endSession();
            else if (w === 'guide') setGuide(true);
            else if (w === 'find') api?.inspect('hero');
            else if (w === 'tilt') settings.set({ tilt: !settings.get().tilt });
            else if (w === 'journey') { ensureTilt(); void startSession('journey'); }
            else if (w === 'map') openMap(true);
            else if (w === 'timer' || w === 'mix') setPane(w);
            else if (w !== 'close') onSheet(w);
          }} />
      )}
    </main>
  );
}

type Word = GardenSheet | 'fav' | 'end' | 'close' | 'guide' | 'find' | 'tilt' | 'journey' | 'map';

/** The menu: words that drift up through the water. */
function Words({ fav, hasSession, tilt, inJourney, onPick }: { fav: boolean; hasSession: boolean; tilt: boolean | null; inJourney: boolean; onPick: (w: Word) => void }) {
  const words: [Word, string][] = [
    ['map', 'The ocean map'], ['timer', 'Sleep timer'], ['mix', 'Mix the sound'],
    ...(inJourney ? [] : [['journey', 'Journey of life'] as [Word, string]]),
    ['library', 'All soundscapes'], ['describe', 'Describe a mood'], ['find', 'Find the animal'],
    ['fav', fav ? 'Unfavorite' : 'Favorite'], ['sensors', 'What shapes the sound'],
    ...(tilt === null ? [] : [['tilt', tilt ? 'Stop tilting the view' : 'Tilt to look around'] as [Word, string]]),
    ['guide', 'Show the gestures'], ['settings', 'You'],
    ...(hasSession ? [['end', 'End session'] as [Word, string]] : []),
  ];
  return (
    <div className="words" onClick={() => onPick('close')}>
      {words.map(([id, label], i) => (
        <button key={id} className="word" style={{ ['--i' as string]: i, ['--x' as string]: `${((i * 37) % 60) - 30}px` }}
          onClick={(e) => { e.stopPropagation(); onPick(id); }}>{label}</button>
      ))}
    </div>
  );
}

/** The era of the Journey of Life that is showing, or null outside it. */
function journeyEra(s: { sessionId: string | null; sessionPhase: string | null; sessionProgress: number }): Era | null {
  if (!s.sessionId || !s.sessionPhase || !sessionById(s.sessionId)?.journey) return null;
  return eraAt(s.sessionProgress).era;
}

function bandAtDepth(d: number): Band { return d > -12 ? 'shallow' : d > -30 ? 'mid' : d > -60 ? 'deep' : 'floor'; }

/** A thin line of seven beads up the side: the eras of life, with a glow where you are now. */
function EraTrail({ at }: { at: number }) {
  const { index } = eraAt(at);
  return (
    <ol className="era-trail" aria-label={`Era ${index + 1} of ${JOURNEY.length}`}>
      {JOURNEY.map((e, i) => (
        <li key={e.realm} className={i < index ? 'past' : i === index ? 'now' : ''} title={`${REALM_NAMES[e.realm]} · ${e.when}`} />
      )).reverse()}
      <i style={{ height: `${Math.min(100, at * 100)}%` }} />
    </ol>
  );
}

function hexA(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${Math.max(0, Math.min(1, a)).toFixed(3)})`;
}
