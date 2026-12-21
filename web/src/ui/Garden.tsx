import { useCallback, useEffect, useRef, useState } from 'react';
import { player } from '../audio/player';
import { bandStep, modesInBand, modesInRealm, songsInRealm, BAND_FEEL, BANDS, type Band, type Era, JOURNEY, REALM_NAMES, bandOf, eraAt, journeyScene, realmOf, sceneFor } from '../core/garden';
import { daylightAt } from '../core/context';
import { modeById } from '../core/modes';
import { sessionById } from '../core/sessions';
import { smartPick } from '../core/smartpick';
import { NATURE_LAYERS, type LayerName, type LayerTrims } from '../core/types';
import { PARTS, VOICES, type Voice, BUSY_MAX, BUSY_MIN } from '../core/voices';
import { growInRealm } from '../state/compose';
import { extendTimer, setVolume, endSession, getSession, play, recoverAudio, selectMode, setNatureLevel, setOceanLevel, setPart, setTrim, soundingModeId, settleJourneyReturn, startSession, toggle, useSession } from '../state/session';
import { settings, toggleFavorite, useSettings } from '../state/store';
import { canRunWorld } from '../world/support';
import type { World } from '../world';
import { classify, pairGesture } from './gestures';
import { countdown } from './format';
import { Visual } from './Visual';
import { Dock, GhostGuide, SonarGauge, WorldCard, ZoneCard } from './GardenControls';
import { animalName, fishAt, noteFishParts, type Fish } from './fish';
import { Sheet } from './Sheet';
import { Output } from './Output';
import { reasonFor } from './sounds';
import type { Part } from '../dsp/entrance';
import { LAYER_LABEL } from './Sheets';
import { askTilt, startTilt, tiltNeedsAsk, tiltSupported } from './tilt';

export type GardenSheet = 'library' | 'timer' | 'mix' | 'sensors' | 'settings' | 'describe';

const marks = [
  'M2 16Q7 10 12 16T22 16M7 11a5 5 0 0 1 10 0',
  'M12 21V4m0 10Q4 14 4 6m8 12q8 0 8-10M12 9q5 0 5-6',
  'M7 21C0 12 14 10 7 3m6 18C6 12 20 10 13 3m6 18c-6-7 4-9 0-15',
  'M12 2v20M3 7l18 10M3 17 21 7M9 5l3 3 3-3M9 19l3-3 3 3',
  'M12 2Q2 12 6 18T18 18Q22 12 12 2ZM12 20q-5-3 0-8 5 5 0 8',
  'M3 8Q12 24 21 8M6 4q6 11 12 0M9 19l3 3 3-3',
];
const getTelemetry = () => player.telemetry;
const clampN = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

const partLabel = (k: Part) => k === 'tone' ? 'Steady tones' : k === 'sea' ? 'Sea sounds' : LAYER_LABEL[k];
const background = (k: Part): k is LayerName => k !== 'tone' && k !== 'sea' && !VOICES.includes(k as Voice);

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
type Tool = 'listen' | 'map';
interface Pinch {
  mid: Pt; origin: Pt; angle: number; turn: number; texture: number; kind?: ReturnType<typeof pairGesture>;
  id: number; point: Pt; span: number; from: number; target: string }
interface Feedback { x: number; y: number; radius: number; fraction: number; word: string; at: number }
interface Press {
  path: Pt[]; orbit: boolean; volume?: number;
  resume?: Promise<void>;
  axis?: 'level' | 'pitch'; level: number; pitch: number; busy: number; sounded: number;
  pinch?: Pinch; id: number; tool: Tool; start: Pt; last: Pt; moved: boolean; fish: Fish | null }

export function GardenScreen({ onSheet }: { onSheet: (s: GardenSheet | { session: string }) => void }) {
  const s = useSession();
  const st = useSettings();
  const sRef = useRef(s); sRef.current = s;
  const canvas = useRef<HTMLCanvasElement>(null);
  const overlay = useRef<HTMLCanvasElement>(null);
  const [zone, setZone] = useState({ name: '', feel: '', line: '', stamp: 0 });
  const showZone = useCallback((realm: string) => {
    const ss = sRef.current;
    if (ss.journeyReturning && realm === realmOf(ss.modeId)) settleJourneyReturn();
    const era = journeyEra(ss);
    if (era && era.realm === realm) { setZone({ name: REALM_NAMES[era.realm], feel: era.when, line: era.line, stamp: Date.now() }); return; }
    setZone({ name: REALM_NAMES[realm as keyof typeof REALM_NAMES] ?? realm, feel: BAND_FEEL[bandOf(ss.modeId)], line: '', stamp: Date.now() });
  }, []);
  const { api, status, ok } = useWorld(canvas, showZone);
  useEffect(() => {
    if (status.state === 'loading') return;
    const frame = requestAnimationFrame(() => player.waterReady());
    return () => cancelAnimationFrame(frame);
  }, [status.state]);
  const [menu, setMenu] = useState(false);
  const [output, setOutput] = useState(false);
  const [tool, setTool] = useState<Tool>('listen');
  const [showGuide, setShowGuide] = useState(false);
  const previous = useRef<Pt>();
  const hold = useRef(0);
  const horizontal = useRef({ time: -Infinity, sum: 0, fired: false });
  const closeGuide = useCallback(() => setShowGuide(false), []);
  const press = useRef<Press | null>(null);
  const feedback = useRef<Feedback>();
  const mapOn = tool === 'map';
  const distance = useRef(0);
  const scroll = useRef({ at: 0, total: 0 });
  const [toast, setToast] = useState<string>('');
  const [now, setNow] = useState(Date.now());
  const ripples = useRef<Ripple[]>([]);
  const trail = useRef<Pt[]>([]);
  const plucked = useRef(0);
  /** The notes you drew, where you drew them: the composer plays them back and each lights up again. */
  const drawn = useRef<Pt[]>([]);
  const echoGlow = useRef<Pt[]>([]);
  useEffect(() => {
    trail.current = [];
    drawn.current = [];
    echoGlow.current = [];
    ripples.current = [];
  }, [s.modeId]);
  const toastTimer = useRef(0);
  const tiltStop = useRef<(() => void) | null>(null);
  const apiRef = useRef(api); apiRef.current = api;
  const [peek, setPeek] = useState('');
  const [, setGrown] = useState(0);
  const hoverI = useRef(-1);

  const era = journeyEra(s);
  const closingJourney = s.journeyReturning || (era != null && s.sessionPhase === 'done');
  const eraIdx = era ? JOURNEY.indexOf(era) : -1;
  const mode = modeById(soundingModeId());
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
  useEffect(() => {
    if (!s.playing || status.state !== 'ready' || settings.get().gardenHints) return;
    const appear = window.setTimeout(() => {
      if (settings.get().gardenHints || press.current || document.querySelector('[role="dialog"]')) return;
      setShowGuide(true);
      settings.set({ gardenHints: true });
    }, 3700);
    return () => { window.clearTimeout(appear); setShowGuide(false); };
  }, [s.playing, status.state]);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (document.querySelector('dialog[open], [role="dialog"]')) return;
      if (e.key === 'Escape') {
        if (peek) { api?.mapHover(''); setPeek(''); }
        else if (mapOn) openMap(false);
        else { setTool('listen'); }
      }
      if (!mapOn && !(e.target as HTMLElement)?.closest('input,select,textarea,[contenteditable]')) {
        const keys: Record<string, () => void> = {
          ArrowLeft: () => step(-1), ArrowRight: () => step(1),
          ArrowDown: () => sink(1), ArrowUp: () => sink(-1),
        };
        if (keys[e.key]) { e.preventDefault(); keys[e.key](); return; }
      }
      if (e.key !== ' ' || e.repeat || (e.target as HTMLElement)?.closest('input,textarea,select,button,[contenteditable]')) return;
      e.preventDefault(); toggle();
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [mapOn, peek, api]);

  // Smart pick: open on the soundscape that fits right now, unless something is already playing.
  useEffect(() => {
    if (sRef.current.playing || sRef.current.starting || sRef.current.audioError) return;
    const p = smartPick({ hour: hourNow(), daylight, weather: s.weather?.condition, cadence: s.cadence, heartRate: s.heartRate, restingHeartRate: settings.get().restingHeartRate });
    selectMode(p.mode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Feed the 3D world whenever the scene changes.
  const key = JSON.stringify(scene);
  useEffect(() => { api?.setScene(scene); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [api, key]);

  // Without the 3D water, still show where you are when you move.
  useEffect(() => { if (status.state === 'flat') showZone(realm); }, [realm, band, status.state, showZone]);

  // Each world gives the music its own voice.
  useEffect(() => { player.setTexture(settings.get().texture); }, []);
  useEffect(() => { player.setAmbience(st.ambience); }, [st.ambience]);
  const natureLayer = (k: Part): k is LayerName => mode.id === 'nature' && background(k) && NATURE_LAYERS.includes(k);
  const partLevel = (k: Part) => {
    const factor = natureLayer(k) ? (st.nature[k] ?? (mode.layers[k] || 0.5)) * 2 : 1;
    return Math.min(2, factor * (st.trims[base.id]?.[k] ?? 1));
  };
  useEffect(() => {
    const trims = { ...st.trims[base.id] };
    // Background and sea are master sliders in addition to individual trims.
    trims.sea = Math.min(2, st.ocean * 2 * (trims.sea ?? 1));
    for (const k of PARTS) {
      if (background(k)) trims[k] = Math.min(2, st.ambience * 4 * partLevel(k));
    }
    api?.setMix({ ...s.params.layers, tone: mode.tone?.level ?? 0, sea: 1 }, trims, st.parts[base.id] ?? {});
  }, [api, s.params.layers, mode, base.id, st.trims, st.parts, st.ocean, st.ambience, st.nature]);

  // The sea sings with the music: today's animals, at this depth.
  const speciesKey = voices.join(',');
  useEffect(() => {
    player.setOcean({ amount: st.ocean, depth: BANDS.indexOf(band) / (BANDS.length - 1), animals: voices });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [band, speciesKey, st.ocean]);

  useEffect(() => {
    if (!st.tilt || !tiltSupported() || !api) return;
    tiltStop.current = startTilt((y, p) => api.look(y, p));
    return () => { tiltStop.current?.(); api.look(0, 0); };
  }, [st.tilt, api]);

  useEffect(() => {
    if (press.current) api?.touch(0, 0, 'release');
    press.current = null;
    feedback.current = undefined;
    api?.hold(-1);
    hoverI.current = -1;
    api?.hover(-1);
    if (overlay.current) overlay.current.style.cursor = '';
  }, [tool, mode.id, api, speciesKey]);

  useEffect(() => {
    if (status.state === 'flat' && mapOn) setTool('listen');
  }, [status.state, mapOn]);

  const say = useCallback((t: string) => {
    setToast(t); window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(''), 2600);
  }, []);

  const navigate = (id: string) => {
    setShowGuide(false);
    selectMode(id);
    say(REALM_NAMES[realmOf(id)] + ' · ' + modeById(id).name);
  };
  const step = (dir: 1 | -1) => {
    const id = getSession().modeId, list = modesInRealm(realmOf(id));
    if (!list.length) return;
    const i = list.indexOf(id);
    navigate(list[i < 0 ? 0 : (i + dir + list.length) % list.length]);
  };
  const sink = (dir: 1 | -1) => {
    const next = bandStep(getSession().modeId, dir);
    if (next) navigate(next);
    else say(dir > 0 ? 'Asleep · 80 m' : 'Awake · 8 m');
  };
  const openMap = (on: boolean) => {
    api?.mapHover('');
    distance.current = on ? 1 : 0;
    api?.zoom(distance.current);
    setTool(on ? 'map' : 'listen');
    setPeek('');
  };
  const pickRealm = useCallback((id: string, song?: string) => {
    distance.current = 0;
    apiRef.current?.diveInto(id);
    setTool('listen');
    setPeek('');
    const target = song ?? (id === realm ? '' : modesInRealm(id)[0]);
    if (!target || (!song && target === sRef.current.modeId)) return;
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
  // Lock the target at contact. Neither a passing animal nor a second
  // finger can take ownership mid-stroke.
  const point = (e: React.PointerEvent<HTMLCanvasElement>): Pt => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top, t: performance.now() };
  };
  const norm = (p: Pt) => [2 * p.x / overlay.current!.clientWidth - 1, 1 - 2 * p.y / overlay.current!.clientHeight] as const;
  const fish = (p: Pt) => api && status.state === 'ready'
    ? fishAt(api, ...norm(p)) : null;
  // Dolly through the water first. Past the reef, finish rising into the map.
  const zoom = (z: number) => {
    distance.current = clampN(z, -1, 0.48);
    api?.zoom(distance.current);
  };
  useEffect(() => {
    const el = overlay.current;
    if (!el || !api) return;
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      if (!mapOn && Math.abs(event.deltaX) > Math.abs(event.deltaY)) {
        const h = horizontal.current, t = performance.now();
        if (t - h.time > 180 || event.deltaX * h.sum < 0) { h.sum = 0; h.fired = false; }
        h.time = t;
        h.sum += event.deltaX * (event.deltaMode ? 16 : 1);
        if (!h.fired && Math.abs(h.sum) > 42) { step(h.sum > 0 ? 1 : -1); h.fired = true; }
        return;
      }
      const held = press.current;
      if (held?.fish && !held.pinch) {
        // A mouse can spread or gather the school with the wheel while held.
        const k = held.fish.layer;
        const old = settings.get().parts[base.id]?.[k]?.busy ?? 1;
        const busy = clampN(old - event.deltaY * (event.deltaMode === 1 ? 0.08 : 0.003), BUSY_MIN, BUSY_MAX);
        setPart(k, { busy });
        held.moved = true;
        feedback.current = { ...held.last, at: performance.now(), radius: 36, fraction: (busy - BUSY_MIN) / (BUSY_MAX - BUSY_MIN),
          word: partLabel(k) + (busy < old ? ' · calmer' : ' · busier') };
        if (performance.now() - held.sounded > 310) { player.phrase(k, false); held.sounded = performance.now(); }
        return;
      }
      if (held) return;
      const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? el.clientHeight : event.ctrlKey ? 7 : 1);
      const track = scroll.current, t = performance.now();
      if (t - track.at > 300 || delta * track.total < 0) track.total = 0;
      track.at = t;
      track.total += delta;
      if (mapOn) {
        if (track.total < -55) pickRealm(api.mapHit(2 * event.offsetX / el.clientWidth - 1, 1 - 2 * event.offsetY / el.clientHeight) || realm);
      } else if (distance.current + delta / 550 >= 0.48) openMap(true);
      else zoom(distance.current + delta / 550);
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, [api, tool, pickRealm, realm, base.id]);
  const cancel = () => {
    if (!press.current) return;
    press.current = null;
    api?.hold(-1);
    if (feedback.current) feedback.current.at = performance.now();
    api?.touch(0, 0, 'release');
  };
  const onDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const orbit = e.pointerType === 'mouse' && (e.button === 1 || e.button === 2);
    if (e.button !== 0 && !orbit) return;
    setShowGuide(false);
    const p = point(e), a = press.current;
    if (a?.pinch || (!a && !e.isPrimary)) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    if (a) {
      const mid = { x: (a.last.x + p.x) / 2, y: (a.last.y + p.y) / 2, t: p.t };
      const target = api?.mapHit(...norm(mid)) || api?.mapHit(...norm(a.start)) || realm;
      a.pinch = { mid, origin: mid, angle: Math.atan2(p.y - a.last.y, p.x - a.last.x),
        turn: 0, texture: st.texture, id: e.pointerId, point: p, span: Math.max(16, Math.hypot(a.last.x - p.x, a.last.y - p.y)), from: distance.current, target };
      a.moved = true;
      if (mapOn) api?.mapHover(target);
      return;
    }
    const glow = !mapOn && !orbit && Math.hypot(p.x - e.currentTarget.clientWidth / 2, p.y - e.currentTarget.clientHeight / 2) <= 32;
    const hit = !orbit && !glow && !mapOn ? fish(p) : null;
    const shape = hit && st.parts[base.id]?.[hit.layer];
    const muted = hit && (hit.layer === 'sea' ? !st.ocean : background(hit.layer) && !st.ambience);
    const level = muted ? 0 : hit ? partLevel(hit.layer) : 1;
    press.current = { orbit, volume: glow ? st.volume : undefined, path: [p], id: e.pointerId, tool, start: p, last: p, moved: false, fish: hit,
      level, pitch: shape?.pitch ?? 0, busy: shape?.busy ?? 1, sounded: -Infinity };
    feedback.current = undefined;
    if (hit) {
      api?.hold(hit.group);
      feedback.current = { ...p, at: p.t, radius: 36, fraction: level / 2, word: partLabel(hit.layer) };
      if (!s.playing && !s.starting) press.current.resume = play(base.id, true);
    }
    plucked.current = 0;
    trail.current = [p];
    window.clearTimeout(hold.current);
    if (!mapOn && !orbit) hold.current = window.setTimeout(() => {
      if (press.current?.start === p && !press.current.moved) { cancel(); setMenu(true); }
    }, 530);
    if (!hit && !mapOn && !orbit && !s.playing && !s.starting) void play(base.id, true);
  };
  const shapePart = (a: Press, p: Pt, ratio?: number) => {
    if (!a.fish) return;
    const k = a.fish.layer;
    const shape = settings.get().parts[base.id]?.[k];
    const dx = p.x - a.start.x, dy = a.start.y - p.y;
    let word: string, fraction: number;
    let x = p.x, y = p.y, radius = 36;
    if (a.pinch && ratio !== undefined) {
      if (Math.abs(ratio - 1) < 0.035 && !Number.isFinite(a.sounded)) return;
      const busy = clampN(Math.round((a.busy + Math.log(ratio) * 1.45) * 20) / 20, BUSY_MIN, BUSY_MAX);
      if (busy !== (shape?.busy ?? 1)) setPart(k, { busy });
      word = (busy < a.busy ? 'calmer' : 'busier') + ' · ' + busy.toFixed(2) + '×';
      fraction = (busy - BUSY_MIN) / (BUSY_MAX - BUSY_MIN);
      x = (a.last.x + a.pinch.point.x) / 2;
      y = (a.last.y + a.pinch.point.y) / 2;
      radius += a.pinch.span * ratio / 2;
    } else if ((a.axis ??= Math.abs(dx) > Math.abs(dy) ? 'pitch' : 'level') === 'pitch') {
      // Perfect fourth, fifth and octave keep the movement consonant.
      const step = clampN(Math.round((a.pitch * 12 + dx / 10) / 4), -3, 3);
      const pitch = Math.sign(step) * [0, 5, 7, 12][Math.abs(step)] / 12;
      if (pitch !== (shape?.pitch ?? 0)) setPart(k, { pitch });
      word = background(k) ? (pitch < 0 ? 'darker' : pitch > 0 ? 'brighter' : 'natural') : dx < 0 ? 'lower' : 'higher';
      fraction = (pitch + 1) / 2;
    } else {
      const level = clampN(Math.round((a.level + dy / 128) * 40) / 40, 0, 2);
      if (k === 'sea' && level > 0 && st.ocean === 0) setOceanLevel(0.5);
      if (background(k) && level > 0 && !settings.get().ambience) {
        // Opening one ghost mustn't open every other weather part. Transfer
        // the mute to the other active sliders before raising the master.
        const now = settings.get(), trims: LayerTrims = { ...now.trims[base.id] };
        for (const other of PARTS) {
          if (other !== k && background(other) && s.params.layers[other]) trims[other] = 0;
        }
        settings.set({ ambience: 0.25, trims: { ...now.trims, [base.id]: trims } });
        player.setTrims(trims);
      }
      if (level !== partLevel(k)) {
        if (natureLayer(k)) setNatureLevel(k, level / 2);
        else setTrim(k, level);
      }
      word = !level ? 'off' : dy > 0 ? 'louder' : 'softer';
      fraction = level / 2;
    }
    feedback.current = { x, y, radius, at: p.t, fraction, word: partLabel(k) + ' · ' + word };
    if (s.playing && (p.t - a.sounded > 360 / (shape?.busy ?? 1) || (a.axis === 'level' && !fraction))) {
      player.phrase(k, false);
      a.sounded = p.t;
    }
  };
  const onMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const p = point(e), a = press.current;
    if (!a) {
      if (e.pointerType === 'mouse' && api && tool === 'listen') {
        const [x, y] = norm(p);
        api.look(x * 0.085, y * 0.05);
        const hi = fish(p)?.group ?? -1;
        hoverI.current = hi;
        api.hover(hi);
        e.currentTarget.style.cursor = hi >= 0 ? 'pointer' : '';
      }
      return;
    }
    if (a.pinch) {
      const b = a.pinch;
      if (a.id === e.pointerId) a.last = p;
      else if (b.id === e.pointerId) b.point = p;
      else return;
      const ratio = Math.max(8, Math.hypot(a.last.x - b.point.x, a.last.y - b.point.y)) / b.span;
      if (a.fish) { shapePart(a, p, ratio); return; }
      const angle = Math.atan2(b.point.y - a.last.y, b.point.x - a.last.x);
      b.turn += Math.atan2(Math.sin(angle - b.angle), Math.cos(angle - b.angle));
      b.angle = angle;
      const mid = { x: (a.last.x + b.point.x) / 2, y: (a.last.y + b.point.y) / 2, t: p.t };
      b.kind ??= mapOn ? 'zoom' : pairGesture(b.turn, ratio, Math.hypot(mid.x - b.origin.x, mid.y - b.origin.y));
      if (!b.kind) return;
      if (b.kind === 'orbit') {
        const scale = 2.3 / Math.min(680, e.currentTarget.clientWidth);
        api?.drag((b.mid.x - mid.x) * scale, (b.mid.y - mid.y) * scale * 0.55);
        b.mid = mid;
        return;
      }
      if (b.kind === 'twist') {
        const v = clampN(b.texture + b.turn / 1.35, 0, 1);
        player.setTexture(v);
        api?.stir(...norm(mid), v + 0.3);
        feedback.current = { ...mid, radius: 55, at: p.t, fraction: v, word: (v < 0.35 ? 'Sparse · ' : v > 0.65 ? 'Full · ' : 'Texture · ') + Math.round(v * 100) + '%' };
        return;
      }
      if (mapOn) {
        if (ratio > 1.24) { cancel(); pickRealm(b.target); }
      } else {
        const z = b.from - Math.log(ratio) * 0.95;
        if (z >= 0.48) { cancel(); openMap(true); }
        else zoom(z);
      }
      return;
    }
    if (a.id !== e.pointerId || a.tool !== tool) return;
    if (Math.hypot(p.x - a.start.x, p.y - a.start.y) > 10) a.moved = true;
    a.path.push(p);
    if (a.volume !== undefined && a.moved) {
      const v = clampN(a.volume + (a.start.y - p.y) / 240, 0, 1);
      setVolume(v);
      feedback.current = { ...p, radius: 40, at: p.t, fraction: v, word: 'Volume · ' + Math.round(v * 100) + '%' };
      return;
    }
    if (a.fish && a.moved) {
      a.last = p;
      shapePart(a, p);
      return;
    }
    if (a.orbit && a.moved) {
      const scale = 2.3 / Math.min(680, e.currentTarget.clientWidth);
      api?.drag((a.last.x - p.x) * scale, (a.last.y - p.y) * scale * 0.55);
      a.last = p;
    }
    if (mapOn || a.orbit || !a.moved) return;
    const distance = Math.hypot(p.x - a.last.x, p.y - a.last.y);
    if (distance < 3) return;
    a.last = p;
    trail.current.push(p);
    if (trail.current.length > 80) trail.current.shift();
    const [nx, ny] = norm(p);
    api?.touch(nx, ny, 'move');
    plucked.current += distance;
    if (s.playing && plucked.current >= 21 && p.t - a.sounded >= 48) {
      plucked.current = 0;
      a.sounded = p.t;
      player.pluck(nx, ny);
      ripples.current.push({ ...p, s: 0.7 });
      const d = drawn.current;
      if (d.length && p.t - d[d.length - 1].t > 6000) d.length = 0;
      d.push(p); if (d.length > 8) d.shift();
    }
  };
  const onUp = async (e: React.PointerEvent<HTMLCanvasElement>) => {
    const a = press.current;
    if (!a || (a.id !== e.pointerId && a.pinch?.id !== e.pointerId)) return;
    cancel();
    const p = point(e);
    if (a.pinch?.kind === 'twist') settings.set({ texture: clampN(a.pinch.texture + a.pinch.turn / 1.35, 0, 1) });
    if (a.pinch || a.orbit) return;
    if (!mapOn && !a.fish && a.volume === undefined) {
      const g = classify([...a.path, p], e.currentTarget.clientWidth / 2, e.currentTarget.clientHeight / 2, previous.current);
      previous.current = g.kind === 'tap' ? p : undefined;
      if (g.kind === 'swipe') {
        if (g.dir === 'left' || g.dir === 'right') step(g.dir === 'left' ? 1 : -1);
        else sink(g.dir === 'down' ? 1 : -1);
      } else if (g.kind === 'circle') {
        const minutes = (s.timerKind === 'fixed' ? s.timerMinutes : 0) + g.loops * 5;
        extendTimer(g.loops * 5);
        say('Sleep timer · ' + minutes + ' min');
      } else if (g.kind === 'double') {
        const name = (api as (World & { call?: () => string }) | null)?.call?.();
        if (name) say(name);
      } else if (g.kind === 'hold') setMenu(true);
    }
    if (tool !== a.tool || a.moved || Math.hypot(p.x - a.start.x, p.y - a.start.y) > 10) return;
    const [x, y] = norm(a.start);
    if (mapOn) {
      const id = api?.mapHit(x, y);
      if (id && p.t - a.start.t > 500) peekRealm(id);
      else if (id) pickRealm(id);
    } else if (tool === 'listen') {
      if (a.fish) {
        // A quick tap can finish before the audio context resumes.
        if (a.resume) await a.resume;
        const live = getSession();
        if (live.playing && live.modeId === base.id) player.phrase(a.fish.layer);
        return;
      }
      ripples.current.push({ ...p, s: 1.4 });
      api?.touch(x, y, 'tap');
      api?.touch(x, y, 'release');
    }
  };

  // Over the water every frame: the glow, the timer ring, the finger's trail, the loop filling as you circle, ripples.
  useEffect(() => {
    const el = overlay.current; if (!el) return;
    const ctx = el.getContext('2d')!;
    let raf = 0, beats = 0, pulse = 0, echoes = player.telemetry.echoes;
    const lastHits = [...player.telemetry.hits];
    let lastJoining: Part | undefined, since = 0;
    let lastGroups: World['groups'] | undefined;
    let livesAt = 0;
    const draw = (t: number) => {
      raf = requestAnimationFrame(draw);
      const dpr = Math.min(2, window.devicePixelRatio || 1), w = el.clientWidth, h = el.clientHeight;
      if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) { el.width = Math.round(w * dpr); el.height = Math.round(h * dpr); }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h);
      const ss = sRef.current, tel = player.telemetry, m = modeById(ss.onBreak ? 'relax' : ss.modeId);
      if (tel.beats !== beats) { beats = tel.beats; pulse = 1; } else pulse *= 0.92;
      const breath = ss.playing ? tel.breath : 0.3 + 0.2 * Math.sin(t / 1800);
      apiRef.current?.setLevel(breath, pulse * (ss.playing ? 1 : 0));
      const c2 = m.palette[2];
      const now2 = performance.now();
      // the finger's trail: a glowing line that fades from the tail
      if (!press.current) trail.current = trail.current.filter((q) => now2 - q.t < 1350);
      const tr = trail.current;
      if (tr.length > 1) {
        ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        for (let i = 1; i < tr.length; i++) {
          const a = Math.max(0, 1 - (now2 - tr[i].t) / 1350);
          if (a <= 0) continue;
          ctx.strokeStyle = `rgba(225,248,255,${(a * 0.86).toFixed(3)})`; ctx.lineWidth = 1 + a * 4.5;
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
        if (r.s < 1 && k < 0.6) {
          ctx.shadowColor = c2; ctx.shadowBlur = 14;
          ctx.fillStyle = hexA('#fffde5', 1 - k / 0.6);
          ctx.beginPath(); ctx.arc(r.x, r.y, 4.5 - k * 5, 0, Math.PI * 2); ctx.fill();
          ctx.shadowBlur = 0;
        }
        ctx.strokeStyle = `rgba(220,245,255,${(1 - k) * 0.35 * r.s})`; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.ellipse(r.x, r.y, 8 + k * 70 * r.s, (8 + k * 70 * r.s) * 0.55, 0, 0, Math.PI * 2); ctx.stroke();
      }
      drawGroups(now2, w, h, ss, tel);
      const touch = feedback.current;
      if (touch) {
        const alpha = press.current ? 1 : clampN(1 - (now2 - touch.at) / 950, 0, 1);
        if (!alpha) { feedback.current = undefined; return; }
        const { x, y, radius, fraction, word } = touch;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.lineCap = 'round'; ctx.lineWidth = 1.5;
        ctx.shadowColor = 'rgba(0,12,28,.95)'; ctx.shadowBlur = 6;
        ctx.strokeStyle = 'rgba(223,255,253,.94)';
        ctx.beginPath(); ctx.arc(x, y, radius, -Math.PI / 2, -Math.PI / 2 + Math.PI * (0.12 + 1.84 * fraction)); ctx.stroke();
        ctx.font = '500 14px system-ui, sans-serif'; ctx.textAlign = 'center';
        ctx.fillStyle = '#effffd';
        const edge = ctx.measureText(word).width / 2 + 10;
        const textY = y - radius < Math.min(175, h * 0.23) ? y + radius + 23 : y - radius - 23;
        const tx = clampN(x, edge, w - edge - 36), ty = clampN(textY, 32, h - 92);
        ctx.strokeStyle = 'rgba(0,12,28,.8)'; ctx.lineWidth = 3; ctx.lineJoin = 'round';
        ctx.strokeText(word, tx, ty);
        ctx.fillText(word, tx, ty);
        ctx.restore();
      }
    };
    // Audio events light the geometry. Keep only a fleeting name above it.
    const drawGroups = (now2: number, w: number, h: number, ss: typeof sRef.current, tel: typeof player.telemetry) => {
      const A = apiRef.current;
      if (!A) return;
      A.cues(ss.playing ? tel.joining : undefined, ss.playing ? tel.waiting : undefined);
      const gs = A.groups;
      // the animals' moods and places steer the music a few times a second
      if (ss.playing && now2 - livesAt > 300) { livesAt = now2; player.setLives(A.lives()); }
      const spot = (i: number) => {
        const sc = A.groupScreen(i);
        if (!sc) return null;
        return { x: ((sc.x + 1) / 2) * w, y: ((1 - sc.y) / 2) * h, r: clampN(sc.r * Math.min(w, h) * 0.4, 30, 140) };
      };
      const hits = tel.hits ?? lastHits;
      for (let k = 0; k < PARTS.length; k++) {
        if (hits[k] === lastHits[k]) continue;
        const more = hits[k] > lastHits[k];
        lastHits[k] = hits[k];
        if (!ss.playing || !more) continue;
        A.note(PARTS[k]);
      }
      if (gs !== lastGroups) { noteFishParts(gs); lastGroups = gs; }
      const coming = ss.playing ? tel.joining : undefined;
      if (coming !== lastJoining) { lastJoining = coming; since = now2; }
      if (feedback.current || A.zoomed > 0.48 || A.veiled > 0.3) return;
      ctx.save();
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(0, 12, 24, .92)'; ctx.shadowBlur = 6;
      ctx.font = '500 13px system-ui, sans-serif';
      gs.forEach((g, i) => {
        const hover = hoverI.current === i && !press.current;
        const age = now2 - since;
        const alpha = hover ? 0.88 : coming === g.voice ? 0.72 * clampN(age / 480, 0, 1) * clampN((1780 - age) / 600, 0, 1) : 0;
        if (alpha < 0.02) return;
        const p = spot(i);
        if (!p || p.x < 0 || p.x > w || p.y < 70 || p.y > h - 74) return;
        const label = hover ? animalName(g.id) + ' · ' + partLabel(g.voice) : partLabel(g.voice);
        const edge = ctx.measureText(label).width / 2 + 8;
        ctx.fillStyle = 'rgba(235,255,251,' + alpha + ')';
        const tx = clampN(p.x, edge, w - edge - 52), ty = p.y - p.r * 0.75 - 14;
        ctx.strokeStyle = 'rgba(0,12,28,' + alpha * 0.8 + ')'; ctx.lineWidth = 3; ctx.lineJoin = 'round';
        ctx.strokeText(label, tx, ty);
        ctx.fillText(label, tx, ty);
      });
      ctx.restore();
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);

  const timerText = s.playing && s.timerEndsAt ? countdown(s.timerEndsAt - now)
    : s.playing && s.phaseEndsAt ? countdown(s.phaseEndsAt - now)
    : s.timerKind === 'fixed' ? s.timerMinutes + 'm' : '';
  const favKey = sp ? `s:${sp.id}` : `m:${base.id}`;
  const interrupted = !s.starting && (s.audioError || (s.playing && (player.state !== 'running' || player.stalled)));
  const hint = s.starting ? 'Connecting audio…' : mapOn ? 'Tap to dive · Hold for sounds' : !s.playing ? 'Press Play to listen' : '';
  const pick = smartPick({ hour: hourNow(), daylight, weather: s.weather?.condition, cadence: s.cadence, heartRate: s.heartRate });
  const worlds = Object.keys(REALM_NAMES).filter(id => modesInRealm(id).length) as (keyof typeof REALM_NAMES)[];
  const minutes = s.timerEndsAt ? clampN(Math.ceil((s.timerEndsAt - now) / 60000), 1, s.timerMinutes) : s.timerKind === 'fixed' ? s.timerMinutes : 0;
  const fraction = s.timerEndsAt ? clampN((s.timerEndsAt - now) / (s.timerMinutes * 60000), 0, 1) : 0;
  return (
    <main className={`garden ${era?.realm === 'surface' ? 'journey-surface' : ''} ${status.state} ${mapOn ? 'mapview' : ''}`} style={{ ['--a' as string]: mode.palette[0], ['--b' as string]: mode.palette[1], ['--c' as string]: mode.palette[2] }}>
      {status.state !== 'ready' && <Visual className="bg" palette={mode.palette} telemetry={getTelemetry} bright={s.params.brightness} density={s.params.density} orb={0} />}
      {ok && <canvas ref={canvas} className={`garden-gl ${status.state === 'ready' ? 'on' : ''}`} />}
      <canvas ref={overlay} className="garden-touch" aria-label={title + ' · ' + tool}
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp}
        onLostPointerCapture={cancel} onPointerCancel={cancel}
        onPointerLeave={(e) => { if (e.pointerType === "mouse") api?.look(0, 0); api?.hover(-1); hoverI.current = -1; }}
        onContextMenu={(e) => e.preventDefault()} />

      {!mapOn && !era && !closingJourney && <>
        <div className="pearl" aria-hidden="true">
          {minutes > 0 && <svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="30" pathLength="1" strokeDasharray={fraction + ' 1'} /></svg>}
        </div>
        <SonarGauge band={band} realmName={REALM_NAMES[realm]} onPick={b => navigate(modesInBand(b)[0])} />
        <button className="more-water" aria-label="Tools" onClick={() => setMenu(true)}>•••</button>
      </>}
      <header key={base.id} className={s.playing && status.state !== 'loading' && !mapOn && !era && !closingJourney ? 'g-head listening' : 'g-head'}>
        <p className="g-eyebrow">{mapOn ? 'Explore' : closingJourney ? 'Journey of Life' : era ? `${eraIdx + 1} of ${JOURNEY.length} · ${era.when}` : REALM_NAMES[realm] + ' · ' + BAND_FEEL[band]}</p>
        <h1 className="g-title">{mapOn ? 'Ocean map' : closingJourney ? 'Back to the present' : era ? REALM_NAMES[realm] : title}</h1>
        {!mapOn && !era && !closingJourney && <>
          <nav className="sound-dots" aria-label="Sounds in this world">
            {modesInRealm(realm).map(id => <button key={id} title={modeById(id).name} aria-label={modeById(id).name}
              aria-current={base.id === id} onClick={() => navigate(id)}><i /></button>)}
          </nav>
          <nav className="worlds" aria-label="Worlds">
            {worlds.map((r, i) => <button key={r} aria-current={realm === r} title={REALM_NAMES[r]} aria-label={REALM_NAMES[r]}
              onClick={() => navigate(modesInRealm(r)[0])}>
              <svg viewBox="0 0 24 24"><path d={marks[i]} /></svg>
            </button>)}
          </nav>
          {pick.mode === base.id && !sp && status.state !== 'loading' && <div className="picked">
            <b>Picked for you · {pick.why}</b>
            <p>with the {voices.slice(0, 2).map(id => id === 'beluga' ? 'belugas' : animalName(id)).join(' and the ')} today</p>
          </div>}
        </>}
        {era && !closingJourney && !mapOn && <p className="g-sub">{s.onBreak ? 'Break · rest your eyes' : title}{timerText && s.playing ? ' · ' + timerText : ''}</p>}
      </header>

      <div className="g-centre" aria-live="polite">
        {status.state === 'loading' && <p className="g-load">{status.text}<i style={{ width: Math.round(status.f * 100) + '%' }} /></p>}
        {toast && <p key={toast} className="g-toast">{toast}</p>}
      </div>
      {closingJourney && !mapOn && (
        <section className="journey-closing" aria-live="polite">
          <p>From the first cells to this breath.</p>
          <p>The Journey is complete. Stay with the water a little longer.</p>
        </section>
      )}
      {!closingJourney && !mapOn && zone.name === REALM_NAMES[realm] && <ZoneCard {...zone} />}
      {era && !closingJourney && !mapOn && <EraTrail at={s.sessionProgress} />}
      {mapOn && peek && (
        <WorldCard name={REALM_NAMES[peek as keyof typeof REALM_NAMES] ?? peek} songs={songsInRealm(peek).map((id) => ({ id, name: modeById(id).name, why: reasonFor(id) }))}
          current={s.modeId} onPick={(id) => pickRealm(peek, id)} onGrow={() => grow(peek)} onDive={() => pickRealm(peek)} onClose={() => peekRealm('')} />
      )}

      <footer className="g-foot">
        {interrupted ? <button className="water-action" onClick={() => void recoverAudio()}>Audio interrupted · Retry</button>
          : !st.volume ? <button className="water-action" onClick={() => onSheet('mix')}>Volume is off · Open mix</button>
          : !peek && !closingJourney && <p className={showGuide && tool === 'listen' ? 'g-hint guide' : 'g-hint'}>{hint}</p>}
        {tool !== 'listen' && <button className="water-action" onClick={() => openMap(false)}>
          Dive back
        </button>}
        <Dock playing={s.playing} timerText={minutes ? String(minutes) : ''} timerFrac={fraction}
          onPrev={() => step(-1)} onNext={() => step(1)} onTimer={() => onSheet('timer')}
          onToggle={toggle} onMix={() => onSheet('mix')} />
      </footer>

      {showGuide && <GhostGuide onDone={closeGuide} withTilt={tiltSupported()} />}
      {output && <Output onClose={() => setOutput(false)} />}
      {menu && (
        <Sheet title="Tools" onClose={() => setMenu(false)}>
          <div className="water-options">
            <button onClick={() => { setMenu(false); onSheet('mix'); }}>Mix</button>
            <button onClick={() => { setMenu(false); onSheet('timer'); }}>{timerText ? 'Timer · ' + timerText : 'Timer'}</button>
            {status.state === 'ready' && <button onClick={() => { setMenu(false); openMap(!mapOn); }}>{mapOn ? 'Close map' : 'Ocean map'}</button>}
            <button onClick={() => { setMenu(false); onSheet('library'); }}>Sounds</button>
            <button onClick={() => { setMenu(false); setShowGuide(true); }}>Gesture guide</button>
            <button onClick={() => { setMenu(false); setOutput(true); }}>Audio output</button>
            <button onClick={() => toggleFavorite(favKey)}>{st.favorites.includes(favKey) ? 'Unfavorite' : 'Favorite'}</button>
            {!era && <button onClick={() => { setMenu(false); openMap(false); void startSession('journey'); }}>Journey of life</button>}
            <button onClick={() => { setMenu(false); openMap(false); onSheet('describe'); }}>Describe a mood</button>
            {status.state === 'ready' && <button onClick={() => { setMenu(false); openMap(false); api?.inspect('hero'); }}>Find an animal</button>}
            {tiltSupported() && <button onClick={async () => {
              if (!st.tilt && tiltNeedsAsk() && await askTilt() !== 'granted') {
                setMenu(false); say('Motion access is off for this site'); return;
              }
              settings.set({ tilt: !st.tilt });
            }}>{st.tilt ? 'Turn off tilt' : 'Tilt to look around'}</button>}
            <button onClick={() => { setMenu(false); onSheet('sensors'); }}>Sound inputs</button>
            <button onClick={() => { setMenu(false); onSheet('settings'); }}>Settings</button>
            {sp && <button onClick={() => { setMenu(false); endSession(); }}>End session</button>}
          </div>
          <p className="hint">Draw notes on the water. Flick sideways for sounds or vertically for depth. Drag the glow for volume and circle it for a timer. Twist two fingers for texture. Look around with two fingers or the right mouse button. Pinch or scroll to zoom out to the ocean map.</p>
          <p className="hint">Tap a fish or a shimmer to hear its part. Drag up for louder, down to fade it out, or sideways to change pitch. Spread two fingers on it for more activity and pinch for less.</p>
        </Sheet>
      )}
    </main>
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
