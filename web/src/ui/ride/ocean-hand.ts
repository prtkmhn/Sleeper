// The hand in the one ocean. Water: you swim there. Your animal: faster or calmer. Another animal: closer and louder, or away.
// Two fingers: further out, until you see all of it. Nothing here ever jumps to another song.
import { player } from '../../audio/player';
import { getSession, play } from '../../state/session';
import { settings } from '../../state/store';
import type { OceanView } from '../../world/ocean/view';
import type { Touched } from '../../world/ride';
import { flickUp, HOLD_MS, slash, type Sample } from '../gestures';

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const OCEAN_MOVES = [
  { id: 'ocean-swim', text: 'Drag anywhere: you swim there', move: 'Drag on the water', does: 'You swim there: left, right, up, down, all the way round. Every place has its song.' },
  { id: 'ocean-pull', text: 'Pull an animal to you', move: 'Pull an animal to you', does: 'Its part gets louder, and more of its kind come. Push it away: softer, and fewer.' },
  { id: 'ocean-flow', text: 'Push your {animal} forward', move: 'Push your {animal} up or down', does: 'Up: the stream gets strong, the fish and you go faster, the music is full. Down: all of it gets calm.' },
  { id: 'ocean-far', text: 'Two fingers together: see it all', move: 'Two fingers together or apart', does: 'Out, until you see the whole ocean. Touch a place and you swim there.' },
  { id: 'ocean-sun', text: 'Pull the sun down', night: 'Lift the moon', move: 'Pull the sun or moon', does: 'The timer. When it sets, the music ends. Tap it for alarm and more.' },
  { id: 'ocean-tap', text: 'Tap the water', move: 'Tap the water or your lantern', does: 'A strand of light with everything else: pause, music, breathe, menu.' },
  { id: 'ocean-touch', text: 'Touch an animal', move: 'Touch an animal', does: 'It plays, and answers in its own way: a seal spins, a manta loops, a turtle comes to look at you.' },
  { id: 'ocean-alone', text: 'Hold an animal', move: 'Hold an animal', does: 'Its part plays alone until you let go.' },
  { id: 'ocean-gather', text: 'Hold a finger on the water', move: 'Hold a finger on the water', does: 'Everybody comes close, and the whole song swells.' },
  { id: 'ocean-leap', text: 'Flick your {animal} forward', move: 'Flick your {animal} up', does: 'One strong burst.' },
  { id: 'ocean-scatter', text: 'Swipe down fast', move: 'Swipe down fast', does: 'They dart away, and come back.' },
  { id: 'ocean-calm', text: 'Rest two fingers', move: 'Rest two fingers', does: 'Everything settles and gets softer.' },
] as const;
export type OceanMove = (typeof OCEAN_MOVES)[number]['id'];

export interface OceanActs {
  did(move: OceanMove): void;
  /** A tap on open water: the strand opens or folds. */ tap(): void;
  /** Calm to full, while a finger is on your animal; null when it lifts. */ flow(v: number | null): void;
  /** How loud each part is, 0..2. */ level(band: number): number;
  /** A finger pulls this animal: its part is so loud now. Null: it lets go. */ pull(who: number | null, band: number, level: number): void;
  /** The touch on the lantern was a move, so it is no press of the button. */ dragged(yes: boolean): void;
}

/** `el` is all of the picture; the lantern is a button on top of it. `zoom`: -1 close, 0 as ever, 1 all of the ocean. */
export function oceanHand(el: HTMLElement, lamp: HTMLElement | null, ride: OceanView, zoom: (to?: number) => number, acts: OceanActs): () => void {
  const contacts = new Map<number, Sample>();
  let path: Sample[] = [], at: Touched | undefined, doing: '' | 'swim' | 'flow' | 'pull' | 'alone' | 'done' = '', timer = 0, from = 0, flow = .5, onLamp = false, wakes = false, sounded = 0, tapped: Sample | undefined;
  let pair: { span: number; reach: number; moved: boolean; done: boolean } | undefined;
  const point = (e: PointerEvent): Sample => ({ x: e.clientX, y: e.clientY, t: e.timeStamp });
  const norm = (p: Sample) => [2 * p.x / el.clientWidth - 1, 1 - 2 * p.y / el.clientHeight] as const;
  const strand = (band: number, amount: number, more: { for?: number; after?: number; hold?: boolean; alone?: boolean; x?: number } = {}) => player.conduct({ kind: 'strand', band, amount, ...more });
  const buzz = (ms: number) => { navigator.vibrate?.(ms); };
  const span = () => { const [a, b] = [...contacts.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  const unit = () => Math.min(el.clientWidth, el.clientHeight);

  function end() {
    clearTimeout(timer);
    if (doing === 'swim') { ride.lead(null); ride.finger(null); strand(0, 0, { hold: true }); }
    if (doing === 'alone') strand(0, 0, { hold: true });
    if (doing === 'flow') { settings.set({ tide: flow }); acts.flow(null); ride.lead(null); }
    if (doing === 'pull' && at) { ride.lure(ride.bandOf(at.who!), 0); acts.pull(null, 0, 0); }
    doing = ''; at = undefined; path = [];
  }
  /** Where the finger leads, seen from where it came down: a thumb's length is all the way. */
  function swim(p: Sample) {
    const k = unit() * .30; ride.lead({ x: clamp((p.x - path[0].x) / k, -1, 1), y: clamp((path[0].y - p.y) / k, -1, 1) }); ride.finger(...norm(p));
    if (p.t - sounded < 60) return;
    // The music goes with you: down is deep, up is bright.
    sounded = p.t; const [x] = norm(p); strand(Math.round(clamp(.5 + (path[0].y - p.y) / k * .5) * 3), .7, { hold: true, x });
  }
  function stream(p: Sample) {
    flow = clamp(from + (path[0].y - p.y) / (el.clientHeight * .26)); ride.height(flow); player.setTide(flow); acts.flow(flow);
    ride.lead({ x: clamp((p.x - path[0].x) / (unit() * .34), -1, 1), y: 0 });
  }
  /** Towards you is down to where you sit, in the lower middle, also for one that swims right beside you. */
  function pull(p: Sample) {
    const X = (1 + ride.lantern.x) * el.clientWidth / 2 - path[0].x, Y = Math.max(el.clientHeight * .95 - path[0].y, el.clientHeight * .25), l = Math.hypot(X, Y);
    const by = ((p.x - path[0].x) * X + (p.y - path[0].y) * Y) / l / (unit() * .38), band = ride.bandOf(at!.who!); if (band < 0) return;
    ride.lure(band, clamp(by * 1.4, -1, 1)); acts.pull(at!.who!, band, clamp(from + by * 1.3, 0, 2));
  }

  function down(e: PointerEvent) {
    if (e.button !== 0 || contacts.size >= 2) return;
    const p = point(e); (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); contacts.set(e.pointerId, p);
    if (contacts.size === 2) {
      end(); acts.dragged(true); pair = { span: span(), reach: zoom(), moved: false, done: false };
      timer = window.setTimeout(() => { if (!pair || pair.moved) return; pair.done = true; player.conduct({ kind: 'hush' }); ride.settle(); buzz(10); acts.did('ocean-calm'); }, 420);
      return;
    }
    path = [p]; onLamp = e.currentTarget === lamp; if (onLamp) acts.dragged(false);
    const [x, y] = norm(p), s = getSession();
    at = onLamp ? { on: 'whale', band: 0 } : ride.pick(x, y);
    // The first touch only wakes the music, and it does so as the finger lifts: before that a phone lets no sound begin.
    if (!onLamp && !s.playing && !s.starting) { doing = 'done'; wakes = true; return; }
    // It answers as the finger lands, before anyone knows what the finger will do.
    if (at.on === 'whale' && !onLamp) { ride.touched(at, x, y); strand(at.band, 1, { for: 1.6, x }); buzz(8); }
    else if (at.on === 'calf') { ride.touched(at, x, y, .7); buzz(6); }
    timer = window.setTimeout(() => {
      if (!at || doing || onLamp) return;
      if (at.on === 'whale' || at.on === 'calf') { doing = 'alone'; strand(at.band, 1, { hold: true, alone: true, x }); ride.touched(at, x, y, 1.2); buzz(20); acts.did('ocean-alone'); }
      else { doing = 'done'; ride.gather(); buzz(14); acts.did('ocean-gather'); for (let b = 0; b < 4; b++) strand(b, .8, { after: b * .45, for: 4.5 - b * .45 }); }
    }, HOLD_MS);
  }
  function move(e: PointerEvent) {
    if (!contacts.has(e.pointerId)) return;
    const p = point(e); contacts.set(e.pointerId, p);
    if (pair) {
      if (contacts.size < 2 || pair.done) return;
      const wide = span() - pair.span; if (Math.abs(wide) > 14 && !pair.moved) { pair.moved = true; acts.did('ocean-far'); }
      if (pair.moved) zoom(pair.reach - wide / (.55 * unit()));
      return;
    }
    if (!at || !path.length || doing === 'done') return;
    if (path.length < 600) path.push(p); else path[path.length - 1] = p;
    const far = Math.hypot(p.x - path[0].x, p.y - path[0].y);
    if (far > 12) { clearTimeout(timer); if (onLamp) acts.dragged(true); }
    if (doing === 'alone' && far > 26) { doing = ''; strand(0, 0, { hold: true }); }
    if (!doing && far > 12) {
      if (at.on === 'whale') { doing = 'flow'; from = flow = settings.get().tide; acts.did('ocean-flow'); }
      else if (at.on === 'calf' && at.who !== undefined && ride.bandOf(at.who) >= 0) { doing = 'pull'; from = acts.level(ride.bandOf(at.who)); acts.did('ocean-pull'); }
      else { doing = 'swim'; acts.did('ocean-swim'); }
      buzz(5);
    }
    if (doing === 'swim') swim(p); else if (doing === 'flow') stream(p); else if (doing === 'pull') pull(p);
  }
  function up(e: PointerEvent) {
    if (!contacts.delete(e.pointerId)) return;
    if (pair) { if (!contacts.size) { clearTimeout(timer); pair = undefined; } return; }
    if (wakes) { wakes = false; end(); const s = getSession(); if (!s.playing && !s.starting) void play(s.modeId, true); return; }
    const p = point(e), first = path[0], where = at, was = doing, whole = [...path, p], had = settings.get().tide;
    if (was === 'flow') stream(p);
    const quick = !!first && p.t - first.t < 260;
    // A flick is one burst, not a new setting.
    if (was === 'flow' && quick && flickUp(whole)) { flow = had; ride.height(had); player.setTide(had); end(); ride.breach(); acts.did('ocean-leap'); for (let b = 0; b < 4; b++) strand(b, 1.1, { after: b * .16, for: 1.4 }); return; }
    end();
    if (!first || !where) return;
    if (was === 'swim' && quick && p.y > first.y && slash(whole)) { ride.scatter(); buzz(10); acts.did('ocean-scatter'); strand(3, 1, { for: .5 }); strand(2, .8, { after: .35, for: .6 }); return; }
    if (was || onLamp || Math.hypot(p.x - first.x, p.y - first.y) >= 24 || p.t - first.t > HOLD_MS) return;
    const [x, y] = norm(first), again = tapped && p.t - tapped.t < 360 && Math.hypot(tapped.x - p.x, tapped.y - p.y) < 34; tapped = again ? undefined : p;
    if (where.on === 'calf') { ride.join(where); buzz(16); acts.did('ocean-touch'); }
    // Twice on your animal: right up to it, and back.
    else if (where.on === 'whale') { if (again) { zoom(zoom() < -.4 ? 0 : -1); acts.did('ocean-far'); } }
    else { ride.touched(where, x, y); strand(where.band, .7, { for: 1.2, x }); buzz(6); acts.did('ocean-tap'); acts.tap(); }
  }
  const cancel = () => { contacts.clear(); pair = undefined; wakes = false; end(); };
  const wheel = (e: WheelEvent) => { if (!e.deltaY) return; e.preventDefault(); zoom(zoom() + clamp(e.deltaY * (e.deltaMode ? 16 : 1), -160, 160) / 900); };
  const on = [el, lamp].filter((x): x is HTMLElement => !!x), moves = { pointerdown: down, pointermove: move, pointerup: up, pointercancel: cancel } as const;
  for (const x of on) for (const [name, run] of Object.entries(moves)) x.addEventListener(name, run as EventListener);
  el.addEventListener('wheel', wheel, { passive: false }); window.addEventListener('blur', cancel);
  return () => {
    cancel();
    for (const x of on) for (const [name, run] of Object.entries(moves)) x.removeEventListener(name, run as EventListener);
    el.removeEventListener('wheel', wheel); window.removeEventListener('blur', cancel);
  };
}

/** Names of places that lie too close together for a thumb move apart, up and down, evenly to both sides. */
export function apart<P extends { x: number; y: number }>(at: P[], wide: number, high: number): P[] {
  const all = at.map((p) => ({ ...p })).sort((a, b) => a.y - b.y);
  for (let k = 0; k < 24; k++) { let still = true; for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) { const a = all[i], b = all[j], more = high - (b.y - a.y); if (more > high * .01 && Math.abs(a.x - b.x) < wide) { a.y -= more / 2; b.y += more / 2; still = false; } } if (still) break; }
  return all;
}
