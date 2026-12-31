import { savedMix } from '../core/mix';
import { mixFor } from '../core/mix';
import { PlayerDock } from './conductor/Dock';
import { musician } from './conductor/players';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { player } from '../audio/player';
import { WORLDS, BAND_FEEL, BANDS, type Band, type Era, JOURNEY, REALM_NAMES, bandOf, eraAt, journeyScene, realmOf, sceneFor } from '../core/garden';
import { daylightAt } from '../core/context';
import { modeById } from '../core/modes';
import { placeOf, realById } from '../core/real';
import { oceanMode } from '../core/worlds';
import { sessionById } from '../core/sessions';
import { stageFor, stagesIn, WORLD_NAME, STAGE_IDS, STAGES, STAGE_WORLDS } from '../core/stage';
import { attach } from './conductor/controls';
import { NATURE_LAYERS, type LayerName } from '../core/types';
import { PARTS, VOICES, type Voice } from '../core/voices';
import { play, endSession, getSession, heardSong, nextSong, rateNight, recoverAudio, selectMode, SLEEPY, soundingModeId, settleJourneyReturn, startSession, toggle, useSession } from '../state/session';
import { settings, toggleFavorite, useSettings } from '../state/store';
import { canRunWorld } from '../world/support';
import type { World } from '../world';
import { seaMix } from '../world/ocean/heard';
import { writtenAt } from './ocean/sound/level';
import { AgeWords } from './ocean/Age';
import { conductGesture } from './gestures';
import { condLabel, countdown, tempLabel } from './format';
import { Visual } from './Visual';
import { GhostGuide, STEPS, MORE_STEPS, CLOSE_STEPS, ZOOM_STEP, ZoneCard, type Step } from './GardenControls';
import { Dock, Line, Names } from './water/Controls';
import { palette, pour, push, sweep, want } from './water/tide';
import { resting } from '../night/rest';
import { Down } from './icons';
import { Tools, type ToolId } from './Tools';
import { Coach, DID } from './guide/Coach';
import { HowTo } from './guide/HowTo';
import { EXTRA, isNew, isPoint, touching, tour, type Stop } from './guide/lessons';
import './guide/guide.css';
import './tools.css';
import './easy.css';
import { Wonder, type WonderId } from './wonder/Wonder';
import { ANIMALS, OUTLINE } from './water/animals';
import { along } from '../core/shapes';
import { Output } from './Output';
import { OceanHud } from './ride/OceanHud';
import { RideHud } from './ride/RideHud';
import { useRideRoot, type PageId } from './ride/kit';
import { RidePages } from './ride/pages';
import { homeOf } from '../world/ride/realms';
import type { RideView } from '../world/ride';
import { isOcean, type OceanView } from '../world/ocean/view';
import type { Part } from '../dsp/entrance';
import { askTilt, startTilt, tiltNeedsAsk, tiltSupported } from './tilt';

export type GardenSheet = 'library' | 'timer' | 'mix' | 'noise' | 'sensors' | 'settings' | 'describe' | 'music' | 'feel' | 'favorites' | 'energy' | 'listen' | 'output';

const getTelemetry = () => player.telemetry;

const background = (k: Part): k is LayerName => k !== 'tone' && k !== 'sea' && !VOICES.includes(k as Voice);

const worldOk = () => typeof document !== 'undefined' && !new URLSearchParams(location.search).has('flat') &&
  // createOcean already deals with loss of WebGL. A throwaway context on
  // top of it makes the very first touch wait for a second driver startup.
  (settings.get().whole && settings.get().look === 'ride' ? typeof WebGL2RenderingContext !== 'undefined' : canRunWorld());

type Status = { state: 'loading' | 'ready' | 'flat'; text: string; f: number };
/** You have used this gesture: the water stops suggesting it. */
function did(step: Step) {
  const { tried } = settings.get();
  if (!tried.includes(step)) settings.set({ tried: [...tried, step] });
  window.dispatchEvent(new CustomEvent(DID, { detail: step }));
}

/** One world per canvas, kept across React's double mount in development. */
let shared: { canvas: HTMLCanvasElement; promise: Promise<World>; world?: World; reef: () => void; refs: number; timer: number; listen: (s: Status) => void; arrive: (realm: string) => void } | null = null;

/** Keeps the 3D water alive for the life of the screen. */
function useWorld(canvas: React.RefObject<HTMLCanvasElement | null>, onArrive: (realm: string) => void, ride: boolean, again: number, whole: boolean) {
  const [api, setApi] = useState<World | null>(null);
  const [reefVisible, setReefVisible] = useState(false);
  const [ok] = useState(worldOk);
  const [status, setStatus] = useState<Status>(ok ? { state: 'loading', text: 'Filling the water…', f: 0 } : { state: 'flat', text: '', f: 1 });
  const arrive = useRef(onArrive); arrive.current = onArrive;
  useEffect(() => {
    const el = canvas.current;
    if (!ok || !el) return;
    let dead = false;
    if (!shared || shared.canvas !== el) {
      const sh = { canvas: el, reef: () => {}, refs: 0, timer: 0, listen: (_s: Status) => {}, arrive: (_r: string) => {} } as NonNullable<typeof shared>;
      const open = ride ? whole ? import('../world/ocean').then((m) => m.createOcean) : import('../world/ride').then((m) => m.createRide) : import('../world').then((m) => m.createWorld);
      sh.promise = open.then((create) => create(el, {
        scene: getSessionScene(),
        oceanWorld: whole ? settings.get().oceanWorld : undefined,
        level: urlLevel(),
        mount: settings.get().mount, onMount: (mount) => settings.set({ mount }),
        progress: (text, f) => sh.listen({ state: 'loading', text, f }),
        onReefFrame: () => sh.reef(),
        onLost: () => sh.listen({ state: 'flat', text: '', f: 1 }),
        onArrive: (realm) => sh.arrive(realm),
      })).then((w) => { sh.world = w; w.setMaxFps?.(30); if (!document.hidden && !resting.on) w.start?.(); return w; }); // still water at 30, touches at 60
      shared = sh;
    }
    const sh = shared;
    sh.refs++; window.clearTimeout(sh.timer);
    sh.listen = (st) => { if (!dead) setStatus(st); };
    sh.reef = () => { if (!dead) setReefVisible(true); };
    sh.arrive = (r) => { if (!dead) arrive.current(r); };
    sh.promise.then((w) => { if (!dead) { setApi(w); setStatus({ state: 'ready', text: '', f: 1 }); if (import.meta.env.DEV) (window as unknown as { lullWorld: World }).lullWorld = w; } })
      .catch((e) => { if (import.meta.env.DEV) console.warn('world', e); if (!dead) setStatus({ state: 'flat', text: '', f: 1 }); });
    const vis = () => { const w = sh.world; if (!w) return; if (document.hidden || resting.on) w.stop?.(); else w.start?.(); };
    document.addEventListener('visibilitychange', vis);
    return () => {
      dead = true; document.removeEventListener('visibilitychange', vis);
      // Another look is another picture on a new canvas.
      setApi(null); setReefVisible(false); setStatus({ state: 'loading', text: '', f: 0 });
      sh.refs--;
      sh.timer = window.setTimeout(() => {
        if (sh.refs > 0) return;
        if (shared === sh) shared = null;
        void sh.promise.then((w) => w.destroy?.()).catch(() => {});
      }, 200);
    };
  }, [canvas, ok, ride, again, whole]);
  return { api, status, ok, reefVisible };
}

const urlLevel = (): number | null => { const v = new URLSearchParams(location.search).get('lv'); return v === null ? null : +v; };

let sceneSource: () => ReturnType<typeof sceneFor> = () => sceneFor('focus', { date: new Date(), daylight: 1 });
const getSessionScene = () => sceneSource();

function hourNow(): number { const d = new Date(); return d.getHours() + d.getMinutes() / 60; }

type Tool = 'listen' | 'map';

export function GardenScreen({ onSheet }: { onSheet: (s: GardenSheet | { session: string }) => void }) {
  const s = useSession();
  const st = useSettings();
  const sRef = useRef(s); sRef.current = s;
  const canvas = useRef<HTMLCanvasElement>(null);
  const tagRoot = useRef<HTMLDivElement>(null);
  const controller = useRef<ReturnType<typeof attach>>();
  const [near,setNear]=useState(false);
  const [revision, refresh] = useState(0);
  const overlay = useRef<HTMLCanvasElement>(null);
  const [zone, setZone] = useState({ name: '', feel: '', line: '', stamp: 0 });
  const showZone = useCallback((realm: string) => {
    const ss = sRef.current;
    if (ss.journeyReturning && realm === realmOf(ss.modeId)) settleJourneyReturn();
    const era = journeyEra(ss);
    if (era && era.realm === realm) { setZone({ name: REALM_NAMES[era.realm], feel: era.when, line: era.line, stamp: Date.now() }); return; }
    setZone({ name: REALM_NAMES[realm as keyof typeof REALM_NAMES] ?? realm, feel: BAND_FEEL[bandOf(ss.modeId)], line: '', stamp: Date.now() });
  }, []);
  const [tool, setTool] = useState<Tool>('listen');
  const mapOn = tool === 'map', era = journeyEra(s);
  const closingJourney = s.journeyReturning || (era != null && s.sessionPhase === 'done');
  // The ride has one sky so far. The ocean map and the Journey of Life open in the sea they were made for.
  // A phone can take the picture away. It is drawn anew, and if that fails too the sea, with its buttons, takes over for this visit.
  const [falls, setFalls] = useState(0);
  // The one ocean shows its ages itself.
  // Back on the ride while the Journey still plays: nothing is lost, and Tools leads down to it again.
  const [above, setAbove] = useState(false), rides = st.look === 'ride' && falls < 3, ride = rides && !mapOn && (above || st.whole || !era && !closingJourney);
  useEffect(() => { if (!era && !closingJourney) setAbove(false); }, [!era && !closingJourney]);
  useLayoutEffect(() => { document.documentElement.toggleAttribute('data-ride', ride); return () => document.documentElement.removeAttribute('data-ride'); }, [ride]);
  const visualMode = ride && st.whole && !era && st.oceanWorld || s.modeId;
  useRideRoot(ride, homeOf(visualMode));
  const { api: shownWorld, status, ok, reefVisible } = useWorld(canvas, showZone, ride, falls, st.whole);
  useEffect(() => { if (ride && status.state === 'flat') setFalls((n) => ok ? n + 1 : 3); }, [ride, ok, status.state]);
  // For one moment after a change of look the picture is still the old one.
  useEffect(() => {
    const sheet = document.getElementById('first-water');
    if (!ride || !st.whole || status.state !== 'loading') {
      if (sheet) {
        sheet.style.opacity = '0';
        window.setTimeout(() => sheet.remove(), 720);
      }
      return;
    }
    // The first gesture is live even while shaders are linking. Once
    // there is a HUD it owns the gesture, never both handlers.
    const begin = () => {
      const s = getSession();
      if (!s.playing && !s.starting && !s.sessionId) void play();
    };
    if (sheet?.dataset.touched) begin();
    const pad = overlay.current;
    // Touch devices grant audio activation on pointerup. Keep handling
    // this particular gesture even if the first picture arrives mid-tap.
    const arm = (e: PointerEvent) => {
      if (!e.isPrimary || e.button !== 0) return;
      if (e.pointerType === 'mouse') { begin(); return; }
      const up = (next: PointerEvent) => {
        if (next.pointerId !== e.pointerId) return;
        window.removeEventListener('pointerup',up);
        window.removeEventListener('pointercancel',up);
        if (next.type === 'pointerup') begin();
      };
      window.addEventListener('pointerup',up);
      window.addEventListener('pointercancel',up);
    };
    pad?.addEventListener('pointerdown', arm, { passive: true });
    return () => pad?.removeEventListener('pointerdown', arm);
  }, [ride, st.whole, status.state]);
  const api = shownWorld && !!shownWorld.ride === ride ? shownWorld : null;
  useEffect(() => {
    if (status.state === 'loading') return;
    const frame = requestAnimationFrame(() => player.waterReady());
    return () => cancelAnimationFrame(frame);
  }, [status.state]);
  /** The page that stands in front of the ride. */
  const [page, setPage] = useState<PageId | null>(() => {
    const requested = new URLSearchParams(location.search).get('review');
    return ['music','sound','nature','noise','timer','settings'].includes(requested ?? '') ? requested as PageId : null;
  });
  // The tests open a page by its name.
  if (import.meta.env.DEV) (window as unknown as { lullPage: typeof setPage }).lullPage = setPage;
  const [menu, setMenu] = useState(false);
  const [output, setOutput] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const closeGuide = useCallback(() => setShowGuide(false), []);
  const [help, setHelp] = useState(false);
  const [wonder, setWonder] = useState<WonderId | null>(null);
  const [lesson, setLesson] = useState<Stop[] | null>(null);
  // Fallen asleep over the tour: it comes back on another visit, not in this one.
  const dozed = useRef(false);
  const [now, setNow] = useState(Date.now());
  const [toast,setToast] = useState('');
  const toastTimer = useRef(0);
  const tiltStop = useRef<(() => void) | null>(null);
  const eraIdx = era ? JOURNEY.indexOf(era) : -1;
  const mode = modeById(soundingModeId());
  const base = modeById(s.modeId);
  const mix = mixFor(mode.id, st);
  const date = new Date(now);
  const daylight = daylightAt(hourNow(), s.sunrise, s.sunset);
  const sceneIn = { date, daylight, weather: s.weather?.condition, tempoBpm: s.params.tempo*(controller.current?.scale??1), playing: s.playing };
  // in the Journey of Life the sea rises through the eras of life; otherwise each soundscape has its own place
  const scene = era ? journeyScene(s.sessionProgress, sceneIn) : sceneFor(visualMode, sceneIn);
  const band = era ? bandAtDepth(era.depth) : bandOf(visualMode);
  const realm = era ? era.realm : realmOf(visualMode);
  sceneSource = () => scene;
  const voices = era ? era.voices : scene.species;
  const sp = s.sessionId ? sessionById(s.sessionId) : undefined;
  const stage = stageFor(s.modeId);
  const track = realById(heardSong(s)), title = s.label ?? sp?.name ?? track?.name ?? stage?.name ?? base.name;
  // Nobody looks at a hidden page, so it does not count the seconds.
  useEffect(() => {
    const count = () => { if (!document.hidden) setNow(Date.now()); }, i = window.setInterval(count, 1000);
    document.addEventListener('visibilitychange', count); return () => { window.clearInterval(i); document.removeEventListener('visibilitychange', count); };
  }, []);

  // The controls are water too: same light, same colours, same wind.
  useEffect(() => pour(), []);
  const look = stageFor(visualMode)?.look.palette ?? [mode.palette[0], mode.palette[1], mode.palette[2], mode.palette[2]];
  useEffect(() => { palette(look[0], look[1], look[3]); push(innerWidth / 2, -260, 70); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [look.join()]);
  want.ride = ride; want.playing = s.playing; want.map = mapOn; want.easy = st.easy;

  // Feed the 3D world whenever the scene changes.
  const key = JSON.stringify(scene);
  useEffect(() => { api?.setScene?.(scene); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [api, key]);

  // Without the 3D water, still show where you are when you move.
  useEffect(() => { if (status.state === 'flat') showZone(realm); }, [realm, band, status.state, showZone]);

  // Each world gives the music its own voice.
  useEffect(() => { player.setTexture(settings.get().texture); }, []);
  const isStage = !!stageFor(mode.id);
  // Stages have separate source and family faders, applied in the worklet.
  const backgroundLevel = isStage ? .25 : st.ambience;
  useEffect(() => { player.setAmbience(backgroundLevel); }, [backgroundLevel]);
  useEffect(() => { player.setTide(st.tide); }, [st.tide]);
  // Every song has its own place on the ride, and you fly there.
  const goal = placeOf(s.modeId); useEffect(() => { api?.ride?.go(goal); }, [api, goal]);
  // On the ride one animal carries the whole song.
  useEffect(() => { player.setCarry(ride); return () => player.setCarry(false); }, [ride]);
  const natureLayer = (k: Part): k is LayerName => mode.id === 'nature' && background(k) && NATURE_LAYERS.includes(k);
  const partLevel = (k: Part) => {
    const factor = natureLayer(k) ? (st.nature[k] ?? (mode.layers[k] || 0.5)) * 2 : 1;
    return Math.min(2, factor * (savedMix(mode.id, st).trims?.[k] ?? 1));
  };
  useEffect(() => {
    const trims = { ...savedMix(mode.id, st).trims };
    // Background and sea are master sliders in addition to individual trims.
    trims.sea = Math.min(2, mix.sea * (trims.sea ?? 1));
    for (const k of PARTS) {
      if (background(k)) trims[k] = Math.min(2, mix.ambience * partLevel(k));
    }
    // Older World builds expose setMix but no per-group dim/mute forwards.
    const control=controller.current;
    if(api && control?.mode===base.id){
      api.groups.forEach(({voice},i)=>{
        const level=control.levels.get(i)??0;
        if(control.muted.has(i) && !control.directMute) trims[voice]=0;
        else if(!control.directDim && level!==0) trims[voice]=Math.min(2,(trims[voice]??1)*(1+level));
      });
    }
    // In the Journey only the players that are alive by now have an animal.
    const alive = era && Object.fromEntries(VOICES.filter(v => era.music.sings[v]).map(v => [v, 1]));
    api?.setMix?.(alive ?? { ...s.params.layers, tone: mode.tone?.level ?? 0, sea: 1 }, trims, st.parts[mode.id] ?? {});
  }, [api, s.params.layers, mode, base.id, st.oceanMix, st.trims, st.parts, mix.sea, mix.ambience, st.nature, revision, eraIdx]);
  // The one ocean shows every sound by itself.
  const heard = JSON.stringify({ noise: st.hush, color: st.hushColor, ...seaMix(mode.id, mix, savedMix(mode.id, st).trims, (n) => writtenAt(n, mode.id, st)) });
  useEffect(() => { api?.hear?.(JSON.parse(heard)); }, [api, heard]);

  // The sea sings with the music: today's animals, at this depth.
  const speciesKey = voices.join(',');
  const oceanLevel = isStage ? .5 : st.ocean;
  useEffect(() => {
    player.setOcean({ amount: oceanLevel, depth: BANDS.indexOf(band) / (BANDS.length - 1), animals: voices, stage: (st.whole && oceanMode(mode).home) || mode.id });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [band, speciesKey, oceanLevel, mode.id]);

  useEffect(() => {
    if (!st.tilt || !tiltSupported() || !api) return;
    tiltStop.current = startTilt((y, p) => api.look?.(y, p));
    return () => { tiltStop.current?.(); api.look?.(0, 0); };
  }, [st.tilt, api]);

  const say = useCallback((t: string) => {
    setToast(t); window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(''), 2600);
  }, []);

  const navigate = (id: string) => {
    setShowGuide(false);
    selectMode(id);
  };
  const step = (dir: 1 | -1) => {
    // In the sea the next song lives in the same water. The ride is one sky for all sixteen.
    if (api?.ride && isOcean(api.ride)) { setShowGuide(false); navigator.vibrate?.(6); return nextSong(dir); }
    const id = getSession().modeId, list = ride ? STAGE_IDS : stagesIn(stageFor(id)?.world ?? realmOf(id));
    if (!list.length) return;
    const i = list.indexOf(id);
    sweep(dir); navigator.vibrate?.(6);
    navigate(list[i < 0 ? 0 : (i + dir + list.length) % list.length]);
  };
  const openMap = (on: boolean) => {
    api?.zoom?.(on ? 1 : 0);
    setTool(on ? 'map' : 'listen');
  };
  // Opened while the sea was still loading: show it as soon as there is one.
  useEffect(()=>{ if(mapOn) api?.zoom?.(1); },[api]);
  useEffect(()=>{
    const map=()=>openMap(true), tools=()=>ride?setPage('more'):setMenu(true), how=()=>ride?setPage('help'):setHelp(true), any=(e:Event)=>{ if(ride) setPage((e as CustomEvent<PageId>).detail); };
    window.addEventListener('lull-map',map); window.addEventListener('lull-tools',tools); window.addEventListener('lull-help',how); window.addEventListener('lull-page',any);
    return ()=>{ window.removeEventListener('lull-map',map); window.removeEventListener('lull-tools',tools); window.removeEventListener('lull-help',how); window.removeEventListener('lull-page',any); };
  },[api,ride]);
  const peekRealm = (id:string) => api?.mapHover?.(id);
  const pickRealm = (id:string) => {
    const target = stagesIn(id)[0];
    if (!target) return;
    api?.diveInto?.(id);
    setTool('listen');
    if (era) endSession();
    if (stage?.world !== id || era) selectMode(target);
  };
  const mood = () => {
    const sheet = conductGesture({target:'mood'});
    if (sheet === 'describe') onSheet(sheet);
  };
  useEffect(() => {
    // The ride has its own hand (ui/ride/hand.ts).
    if (ride) { controller.current = undefined; return; }
    const c = attach(overlay.current!,tagRoot.current!,api,mapOn,{
      proximity:setNear, tools:()=>setMenu(true), step:(dir)=>{ did('swipe'); step(dir); }, did, map:()=>openMap(true), back:()=>openMap(false), dive:pickRealm, peek:peekRealm, update:()=>refresh(n=>n+1)
    });
    controller.current=c;
    return ()=>c.dispose();
  },[api,s.modeId,eraIdx,ride]);
  useEffect(()=>controller.current?.setMap(mapOn),[mapOn]);
  useEffect(()=>api?.lively?.(st.touch===2),[api,st.touch]);
  useEffect(()=>api?.quiet?.(st.easy),[api,st.easy]);

  // The animals you drew are at home here, in every song.
  // The timer runs, and the sea goes to sleep: darker and darker, until its stars come out in the shapes of its animals.
  const slept=useRef(false);
  useEffect(()=>{
    if(!api?.lights || ride) return;
    const run=s.timerKind==='fixed' && s.timerMinutes ? 1-(s.timerEndsAt-now)/(s.timerMinutes*60000) : 0;
    const on=st.dive && s.playing && !!s.timerEndsAt || !!s.endingAt && slept.current;
    if(on) { slept.current=run>.9 || slept.current; api.lights.sink(s.endingAt?1:Math.max(0,Math.min(1,run*1.12)),skyAnimals); }
    // It stays asleep after the music has gone, until somebody touches it.
    else if(!slept.current || s.playing) { slept.current=false; api.lights.sink(0); }
  },[api,ride,now,st.dive,s.playing,s.timerEndsAt,s.endingAt]);
  useEffect(()=>{
    const wake=()=>{ if(slept.current && !getSession().playing) { slept.current=false; api?.lights?.sink(0); } };
    window.addEventListener('pointerdown',wake); return ()=>window.removeEventListener('pointerdown',wake);
  },[api]);

  // The first visit: once the sea is there and playing, it shows itself.
  const fresh = !ride && !st.easy && isNew(st) && s.playing && !!api && !mapOn && !era && !lesson;
  useEffect(()=>{
    if(!fresh) return;
    const t=window.setInterval(()=>{ if(!dozed.current && !document.querySelector('dialog[open]')) setLesson(tour(touching())); },2600);
    return ()=>clearInterval(t);
  },[fresh]);
  const endLesson=(how:'done'|'skip'|'asleep')=>{
    if(how==='asleep') dozed.current=true; else settings.set({guided:true});
    setLesson(null);
  };
  /** Shows these on the real sea. Without one, the four old pictures have to do. */
  const teach=(stops:Stop[])=>{
    setHelp(false);
    if(mapOn) openMap(false);
    if(!api && !isPoint(stops[0])) { setShowGuide(true); return; }
    if(!s.playing && !s.starting) toggle();
    setLesson(stops);
  };
  const coaching = !!lesson && !mapOn && !era && !ride;

  // Sit still and the words fade: only the water and the band. Any move brings them back.
  // While there is a gesture left to try, there is time to read it.
  const learning = useRef(true);
  learning.current = STEPS.some(s=>!st.tried.includes(s.id));
  useEffect(()=>{
    const root=overlay.current!.parentElement!;
    let timer=0, woke=-1e9;
    const blind=(e:Event)=>{ if(performance.now()-woke<900 && (e.target as Element).closest?.('.g-foot')) { e.stopPropagation(); e.preventDefault(); } woke=-1e9; };
    window.addEventListener('click',blind,true);
    // A mouse among the animals leaves the words asleep; reaching for the title or the buttons wakes them.
    const wake=(e?:Event)=>{
      // In the simple look nothing is left to aim at, so a click anywhere wakes it.
      if(e instanceof PointerEvent && e.pointerType==='mouse' && root.dataset.still!==undefined && !(st.easy && e.type==='pointerdown')) {
        const y=e.clientY/innerHeight;
        if(y>.2 && y<.78) return;
      }
      // The touch that wakes the screen presses nothing: its click would land on a button nobody could see.
      if(st.easy && e?.type==='pointerdown' && root.dataset.still!==undefined) woke=performance.now();
      delete root.dataset.still; want.ebb=false;
      clearTimeout(timer);
      // On the ride the line and the buttons go and come by themselves (RideHud).
      if(s.playing && !mapOn && !coaching && !ride) timer=window.setTimeout(()=>{
        // Never over an open page, nor over something that waits for an answer.
        if(st.easy && document.querySelector('dialog[open], .needs-you, .wonder')) { wake(); return; }
        root.dataset.still=''; want.ebb=true;
        if(st.easy && !settings.get().tried.includes('rest')) { settings.set((n)=>({tried:[...n.tried,'rest']})); say('Tap anywhere for the buttons'); }
      },st.easy?7000:learning.current?14000:6000);
    };
    wake();
    const on=['pointermove','pointerdown','keydown','focusin'] as const;
    on.forEach(n=>window.addEventListener(n,wake));
    return ()=>{ window.removeEventListener('click',blind,true); clearTimeout(timer); delete root.dataset.still; want.ebb=false; on.forEach(n=>window.removeEventListener(n,wake)); };
  },[s.playing,mapOn,coaching,st.easy,ride]);

  // Swim with the keys: W A S D or the arrows, E up, Q down.
  const swim = useRef(new Set<string>());
  useEffect(()=>{
    const KEYS:Record<string,[number,number,number]>={
      w:[1,0,0],arrowup:[1,0,0],s:[-1,0,0],arrowdown:[-1,0,0],a:[0,-1,0],arrowleft:[0,-1,0],d:[0,1,0],arrowright:[0,1,0],e:[0,0,1],q:[0,0,-1],
    };
    const go=()=>{
      const sum=[0,0,0];
      swim.current.forEach(k=>KEYS[k].forEach((v,i)=>{sum[i]+=v;}));
      api?.travel?.(sum[0],sum[1],sum[2]);
    };
    const down=(e:KeyboardEvent)=>{
      const k=e.key.toLowerCase();
      if(!KEYS[k]||mapOn||e.altKey||e.ctrlKey||e.metaKey||document.querySelector('dialog[open],[role="dialog"]')) return;
      if((e.target as Element)?.closest('input,textarea,select,[contenteditable]')) return;
      e.preventDefault();
      if(!swim.current.has(k)) { swim.current.add(k); go(); }
    };
    const up=(e:KeyboardEvent)=>{ if(swim.current.delete(e.key.toLowerCase())) go(); };
    const stop=()=>{ if(swim.current.size) { swim.current.clear(); go(); } };
    window.addEventListener('keydown',down); window.addEventListener('keyup',up); window.addEventListener('blur',stop);
    return ()=>{ stop(); window.removeEventListener('keydown',down); window.removeEventListener('keyup',up); window.removeEventListener('blur',stop); };
  },[api,mapOn]);

  useEffect(()=>{
    const handle=(e:KeyboardEvent)=>{
      if(e.key==='Escape' && showGuide) { closeGuide(); return; }
      if(e.key==='Escape' && coaching && !document.querySelector('dialog[open]')) { endLesson('skip'); return; }
      if(e.altKey||e.ctrlKey||e.metaKey||document.querySelector('dialog[open],[role="dialog"]')) return;
      if((e.target as Element)?.closest('input,textarea,select,[contenteditable]')) return;
      const c=controller.current;
      if(mapOn) { if(e.key==='Escape') openMap(false); return; }
      if(!c) return;
      switch(e.key) {
        case ' ': if((e.target as Element)?.closest('button')||e.repeat) return; toggle(); break;
        case '[': case ',': step(-1); break;
        case ']': case '.': step(1); break;
        case '=': case '+': c.tempo(c.scale+.05); break;
        case '-': c.tempo(c.scale-.05); break;
        case 'h': api?.goHome?.(); break;
        case 'm': mood(); break;
        case 't': setMenu(true); break;
        case 'Escape': if(c.solo>=0) c.partAction(c.solo,'solo'); else api?.goHome?.(); break;
        default:return;
      }
      e.preventDefault();
    };
    window.addEventListener('keydown',handle);
    return ()=>window.removeEventListener('keydown',handle);
  });
  const timerText = s.playing && s.timerEndsAt ? countdown(s.timerEndsAt - now)
    : s.playing && s.phaseEndsAt ? countdown(s.phaseEndsAt - now)
    : s.timerKind === 'fixed' ? s.timerMinutes + 'm' : '';
  const timerLeft = s.timerEndsAt && s.timerMinutes ? (s.timerEndsAt - now) / (s.timerMinutes * 60000) : 1;
  // The morning after a sleep sound, one tap teaches tonight's music.
  const woke = st.lastSleep ? (now - st.lastSleep.at) / 3600000 : Infinity;
  const morning = !mapOn && !era && !(ride && st.whole) && /* the ocean has its own page for it (night/Morning.tsx) */ date.getHours() >= 4 && date.getHours() < 12 && woke < 14 && !(s.playing && SLEEPY.has(s.modeId));
  const favKey = sp ? `s:${sp.id}` : `m:${heardSong(s)}`;
  const list = stagesIn(stage?.world ?? realm);
  const songs = era || sp || !list.includes(base.id) ? [{ id: favKey, name: title }]
    : list.map((id) => ({ id, name: id === base.id ? title : STAGES[id]?.name ?? modeById(id).name }));
  const interrupted = !s.starting && (s.audioError || (s.playing && (player.state !== 'running' || player.stalled)));
  const hour = date.getHours();
  // Your own hour, not the sky's: Move keeps its blue day at midnight.
  const follows = ['Follows your ' + (hour < 5 ? 'night' : hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : hour < 21 ? 'evening' : 'night'),
    s.weather && `${tempLabel(s.weather.temperatureC)} ${condLabel(s.weather.condition).toLowerCase()}`, s.heartRate && `${s.heartRate} bpm`,
    s.stepsOn && s.cadence > 0 && `${Math.round(s.cadence)} steps a minute`, !s.weather && !s.heartRate && 'add weather or pulse'].filter(Boolean).join(' · ');
  const useTool = async (id: ToolId) => {
    if (id === 'favorite') { toggleFavorite(favKey); return; }
    if (id === 'tilt') {
      if (!st.tilt && tiltNeedsAsk() && await askTilt() !== 'granted') { setMenu(false); say('Motion access is off for this site'); return; }
      settings.set({ tilt: !st.tilt }); return;
    }
    setMenu(false);
    if (id === 'breathe' || id === 'letgo') { openMap(false); if (ride) setPage(id); else setWonder(id); }
    if (id === 'mix' || id === 'noise' || id === 'settings') onSheet(id);
    else if (id === 'day') onSheet('sensors');
    else if (id === 'mood') { openMap(false); mood(); }
    else if (id === 'output') setOutput(true);
    else if (id === 'map') openMap(!mapOn);
    else if (id === 'help') setHelp(true);
    else if (id === 'journey') { openMap(false); setAbove(false); if (!era) void startSession('journey'); }
    else if (id === 'end') endSession();
    else if (id === 'music' || id === 'feel') onSheet(id);
  };
  const hint = s.starting ? 'Connecting audio…' : !s.playing && !mapOn ? 'Press Play to listen' : '';
  // One thing to try at a time, until you have done it.
  const newer=st.touch===2;
  const tips=near ? CLOSE_STEPS.filter(({id})=>(!['duet','next'].includes(id) || (api?.groups.length??0)>1) && !(newer && EXTRA.includes(id)))
    : [...STEPS,...MORE_STEPS.flatMap((step):{id:Step;text:string}[]=>newer && step.id==='map'?[]:newer && step.id==='wide'?[ZOOM_STEP,step]:[step])];
  const next = !hint && !mapOn && !morning && !era && !showGuide && !lesson && s.playing ? (st.easy && !st.tips ? near ? [] : tips.slice(0, 1) : tips).find(({ id }) => !st.tried.includes(id)) : undefined;
  return (
    <main data-look={ride ? 'ride' : 'sea'} data-asking={morning || undefined} data-coach={coaching || undefined} className={`garden ${era?.realm === 'surface' ? 'journey-surface' : ''} ${status.state} ${mapOn ? 'mapview' : ''}`} style={{ ['--a' as string]: mode.palette[0], ['--b' as string]: mode.palette[1], ['--c' as string]: mode.palette[2] }}>
      {!(ride && st.whole && status.state === 'loading') && status.state !== 'ready' && (!reefVisible || status.state === 'flat') && <Visual className="bg" palette={mode.palette} telemetry={getTelemetry} bright={s.params.brightness} density={s.params.density} orb={0} />}
      {ok && <canvas key={ride ? (st.whole ? 'ocean' : 'ride') + falls : 'sea'} ref={canvas} className={`garden-gl ${status.state === 'ready' || (reefVisible && status.state === 'loading') ? 'on' : ''}`} />}
      <canvas ref={overlay} className="garden-touch" aria-label={title + ' · ' + tool}
        onContextMenu={(e) => e.preventDefault()} />

      <div ref={tagRoot} hidden={mapOn} aria-hidden="true" />
      <aside className="recalls">
        {!mapOn && api && Array.from(controller.current?.muted ?? []).filter(i=>!controller.current?.leaving.has(i)).map(i=>api.groups[i] &&
          <button className="recall" key={i} aria-label={'Recall '+musician(api,i).label}
            onClick={()=>controller.current?.partAction(i,'mute')}>
            <svg viewBox="0 0 24 24"><path d="M2 7v10l5-4q8 8 15-1-7-9-15-1Z"/><circle cx="17" cy="12" r="1"/></svg>
            <span>Bring back {musician(api,i).label.split(' · ')[0].toLowerCase()}</span>
          </button>)}
      </aside>
      {rides && !ride && <button type="button" className="ride-back" aria-label="Back to your ride" onClick={() => { if (mapOn) openMap(false); else setAbove(true); }}>‹ <span>Back</span></button>}
      {!ride && <header className="g-head">
        <p className="g-eyebrow">{st.easy && !mapOn && !era && !closingJourney ? null : !mapOn && !era && !closingJourney && stage ? <button className="world-name" title="Open the ocean map" onClick={()=>openMap(true)}>{WORLD_NAME[stage.world]}<Down /></button> : mapOn ? 'Explore' : closingJourney ? 'Journey of Life' : era ? `${eraIdx + 1} of ${JOURNEY.length} · ${era.when}` : stage ? WORLD_NAME[stage.world] : REALM_NAMES[realm]}</p>
        <h1 className="g-title">{mapOn ? 'Ocean map' : closingJourney ? 'Back to the present' : era ? REALM_NAMES[realm] : title}</h1>
        {!mapOn && !era && !closingJourney && !st.easy && <button className="now-line" aria-label={follows + '. Change'} onClick={() => onSheet('sensors')}>{follows}</button>}
        {mapOn && <p className="g-sub">Tap a world to dive</p>}
        {era && !closingJourney && !mapOn && <p className="g-sub">{s.onBreak ? 'Break · rest your eyes' : title}{timerText && s.playing ? ' · ' + timerText : ''}</p>}
      </header>}

      {st.easy && !ride && api?.lights && !mapOn && !era && !closingJourney && !near && !coaching && <nav className="g-head wonders" aria-label="In the sea">
        {(['breathe','letgo'] as const).map((id)=><button type="button" key={id} onClick={()=>setWonder(id)}>{id==='breathe'?'Breathe':'Let go'}</button>)}
      </nav>}
      <div className="g-centre" aria-live="polite">
        {!(ride && st.whole) && status.state === 'loading' && !reefVisible && <p className="g-load">{status.text}<i style={{ width: Math.round(status.f * 100) + '%' }} /></p>}
        {toast && <p key={toast} className="g-toast">{toast}</p>}
      </div>
      {closingJourney && !mapOn && (
        <section className="journey-closing" aria-live="polite">
          <p>From the first cells to this breath.</p>
          <p>The Journey is complete. Stay with the water a little longer.</p>
        </section>
      )}
      {era && !closingJourney && !mapOn && zone.name === REALM_NAMES[realm] && (ride && st.whole ? <AgeWords name={zone.name} when={zone.feel} line={zone.line} stamp={zone.stamp} /> : <ZoneCard {...zone} />)}
      {era && !closingJourney && !mapOn && !(ride && st.whole) && <EraTrail at={s.sessionProgress} />}
      {mapOn && (!api || WORLDS.length !== 4) && <nav className="stage-map" aria-label="Ocean map">
        {STAGE_WORLDS.map(w=><button key={w} onClick={()=>pickRealm(w)}
          style={{['--light' as string]:STAGES[stagesIn(w)[0]].look.palette[3]}}>{WORLD_NAME[w]}</button>)}
      </nav>}

      <footer className="g-foot">
        {interrupted ? <button className="water-action needs-you" onClick={() => void recoverAudio()}>Audio interrupted · Retry</button>
          : !st.volume ? <button className="water-action needs-you" onClick={() => onSheet('mix')}>Volume is off · Open mix</button>
          : ride ? null : coaching ? <Coach api={api} near={near} stops={lesson!} onEnd={endLesson} />
          : !closingJourney && <p key={next?.id} className={next ? 'g-hint next' : 'g-hint'} role="status">{next?.text ?? hint}</p>}
        {morning && <div className="g-morning needs-you" role="group" aria-label="How did you sleep?">
          <span>How did you sleep?</span>
          {(['Rough', 'Okay', 'Rested'] as const).map((word, i) => (
            <button className="water-action" key={word} onClick={() => { rateNight(i - 1); say('Thanks. Tonight learns from that'); }}>{word}</button>
          ))}
        </div>}
        {!mapOn && api?.roaming && <button className="water-action go-back" onClick={() => api.goHome?.()}>Swim back to the front</button>}
        {tool !== 'listen' && !rides && <button className="water-action dive-back" onClick={() => openMap(false)}>Dive back</button>}
        {!mapOn && !closingJourney && !ride && <>
          <Names key={songs.map((x) => x.id).join()} songs={songs} current={songs.length > 1 ? base.id : favKey} favorite={st.favorites.includes(favKey)}
            onPick={navigate} onStep={step} onFavorite={() => toggleFavorite(favKey)} onFeel={() => onSheet('feel')} />
          <Line value={st.tide} onPreview={value => player.setTide(value)} onChange={(tide) => {
            settings.set({ tide }); did('tide');
          }} />
        </>}
        {!ride && <Dock song={base.id} playing={s.playing || s.starting} timerText={timerText} timerLeft={timerLeft} onTimer={() => onSheet('timer')}
          onToggle={toggle} onSounds={() => onSheet('library')} onMix={() => onSheet('mix')} onTools={() => setMenu(true)} />}
      </footer>

      {!mapOn && !closingJourney && !ride && <aside className="desk" aria-label="Help">
        <button onClick={()=>setHelp(true)}>How to play</button>
      </aside>}
      {ride && api?.ride && overlay.current && isOcean(api.ride) && <OceanHud world={api as World & { ride: OceanView }} pad={overlay.current} title={title} now={now} favorite={st.favorites.includes(favKey)}
        away={!!page || !!wonder || help || menu || output} onFavorite={() => toggleFavorite(favKey)} onStep={step} onPage={setPage} onSong={navigate} />}
      {ride && api?.ride && overlay.current && !isOcean(api.ride) && <RideHud world={api as World & { ride: RideView }} pad={overlay.current} title={title} now={now} favorite={st.favorites.includes(favKey)}
        away={!!page || !!wonder || help || menu || output} onFavorite={() => toggleFavorite(favKey)} onStep={step} onPage={setPage} />}
      {ride && api?.ride && page && <RidePages open={page} onClose={() => setPage(null)} world={api as World & { ride: RideView }} ride={api.ride} kind={homeOf(visualMode)} title={title} favorite={st.favorites.includes(favKey)} onFavorite={() => toggleFavorite(favKey)}
        sheet={onSheet} tool={(id) => { if (id === 'map' || id === 'journey') setPage(null); void useTool(id); }} step={step} song={(id) => { selectMode(id); if (!getSession().playing && !getSession().starting) toggle(); }} />}
      {!ride && <PlayerDock world={api} c={controller.current} volume={st.volume} tools={()=>setMenu(true)}
        mood={mood} map={()=>openMap(!mapOn)} dive={pickRealm} />}
      {wonder && !ride && api?.lights && <Wonder id={wonder} lights={api.lights} onClose={(word)=>{ setWonder(null); if(word) say(word); }} />}
      {showGuide && <GhostGuide onDone={closeGuide} />}
      {help && !ride && <HowTo onClose={()=>setHelp(false)} onShow={teach} onTool={(id)=>{ setHelp(false); void useTool(id); }}
        tools={[...(api?.lights?['breathe' as const,'letgo' as const]:[]),'mix','noise','mood','day','tilt','output',...(status.state==='ready'?['map' as const]:[]),...(!era?['journey' as const]:[]),'music','feel','settings']} />}
      {output && <Output onClose={() => setOutput(false)} />}
      {menu && (
        <Tools ride={ride} onClose={() => setMenu(false)} onPick={(id) => void useTool(id)} favorite={st.favorites.includes(favKey)}
          map={status.state === 'ready'} journey={!era || ride} inSession={!!sp} />
      )}
    </main>
  );
}

let shown = 0;
/** The outline of the next animal, for the stars of the deep: x along with the head at +.5, y up. */
function skyAnimals(): number[][] {
  const mine = STAGES[getSession().modeId]?.cast.map((c) => OUTLINE[c.species] ?? c.species).filter((id) => ANIMALS[id]) ?? [], all = [...new Set([...mine, 'odyssey', 'uplift', 'study', 'deeperfocus'])];
  const loop = ANIMALS[all[shown++ % all.length]].body.split('|')[0].split(' ').map((v, i) => i % 2 ? .5 - +v / 1000 : +v / 1000 - .5);
  return along([[...loop, loop[0], loop[1]]], 90);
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
