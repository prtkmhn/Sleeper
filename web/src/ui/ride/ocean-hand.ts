// The hand in the one ocean. Water: you swim there. Your animal: faster or calmer. Another animal: closer and louder, away and softer; held still for a second and led to
// another one, and the two play together; thrown off to the side, and it swims free; tapped in a rhythm, and it learns it. A thing of the sea
// (rain, waves, melody): up is more of it, down is less. Two fingers: further out, until you see all of it.
// Nothing here ever jumps to another song, and everything moves with the first millimetre of the finger, before anyone knows what it will be.
import { player } from '../../audio/player';
import { getSession, play } from '../../state/session';
import { settings } from '../../state/store';
import type { OceanView, Thing } from '../../world/ocean/view';
import type { Touched } from '../../world/ride';
import { flickUp, HOLD_MS, slash, type Sample } from '../gestures';

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
/** The first three are shown to everybody, one at a time. The others whisper, one on a visit. */
export const OCEAN_MOVES = [
  { id: 'ocean-swim', text: 'Drag to swim', move: 'Drag on the water', does: 'Steer in any direction. Lift your finger to glide on in the same sea.' },
  { id: 'ocean-pull', text: 'Slide an animal up', move: 'Slide an animal up or down', does: 'Up brings it closer and louder. Down takes it farther away and softer.' },
  { id: 'ocean-flow', text: 'Slide your {animal} up or down', move: 'Slide your {animal} up or down', does: 'Up: the stream gets strong, the fish and you go faster, the music is full. Down: all of it gets calm.' },
  { id: 'ocean-tap', text: 'Touch the light', move: 'Touch the light, or tap the water', does: 'Five words rise: pause, music, sound, time, calm. Everything else stands behind them.' },
  { id: 'ocean-touch', text: 'Touch an animal', move: 'Touch an animal', does: 'It plays, and answers in its own way: a seal spins, a manta loops, a turtle comes to look at you.' },
  { id: 'ocean-far', text: 'Two fingers together: see it all', move: 'Two fingers together or apart', does: 'Out, until you see the whole ocean. Touch a place and you swim there.' },
  { id: 'ocean-sun', text: 'Pull the sun down', night: 'Lift the moon', move: 'Pull the sun or moon', does: 'The timer. When it sets, the music ends. Tap it for alarm and more.' },
  { id: 'ocean-thing', text: 'Lift the rain or the waves', move: 'Pull the rain, the wind, the waves', does: 'Up is louder and closer. Down is softer and farther away.' },
  { id: 'ocean-pair', text: 'Hold, then lead to another', move: 'Hold for a second, then lead to another', does: 'They circle each other and play together.' },
  { id: 'ocean-teach', text: 'Tap a rhythm on an animal', move: 'Tap a rhythm on an animal', does: 'Three taps or more: it learns them, and plays them back.' },
  { id: 'ocean-alone', text: 'Hold an animal', move: 'Hold an animal', does: 'Its part plays alone until you let go.' },
  { id: 'ocean-gather', text: 'Hold a finger on the water', move: 'Hold a finger on the water', does: 'Everybody comes close, and the whole song swells.' },
  { id: 'ocean-leap', text: 'Flick your {animal} forward', move: 'Flick your {animal} up', does: 'One strong burst.' },
  { id: 'ocean-free', text: 'Hold, then toss to the side', move: 'Throw an animal off to the side', does: 'It swims free. You can call it back.' },
  { id: 'ocean-scatter', text: 'Swipe down fast', move: 'Swipe down fast', does: 'They dart away, and come back.' },
  { id: 'ocean-calm', text: 'Rest two fingers', move: 'Rest two fingers', does: 'Everything settles and gets softer.' },
] as const;
export type OceanMove = (typeof OCEAN_MOVES)[number]['id'];

export interface OceanActs {
  /** A vertical mixer shows the locked subject even before it moves. */
  only?(id: string | number | null): void;
  preview?(subject: { who: number; band: number; level: number; to?: number } | { id: string; level: number } | null): void;
  did(move: OceanMove): void;
  /** A tap on open water: the five words come, or go. */ tap(): void;
  /** Calm to full, while a finger is on your animal; null when it lifts. */ flow(v: number | null): void;
  /** How loud each part is, 0..2. */ level(band: number): number;
  /** A finger pulls this animal: its part is so loud now. `to`: it is over another one, and will find it when the finger lifts. Null: it lets go. */
  pull(who: number | null, band: number, level: number, to?: number): void;
  /** The touch on the light was a move, so it is no press of the button. */ dragged(yes: boolean): void;
  /** Two animals have found each other. */ paired?(a: number, b: number): void;
  /** An animal swims off for good. */ freed?(who: number, band: number): void;
  /** It has learned so many taps. */ taught?(who: number, band: number, taps: number): void;
  /** A finger pulls a thing of the sea to 0..2; null: it lets go. */ thing?(id: string | null, level: number): void;
}

/** One quick throw to the side: the last moment counts, and it has to carry the animal off the glass. */
export function thrown(path: readonly Sample[], wide: number): boolean {
  const a = path[0], b = path[path.length - 1]; if (!a || !b) return false;
  let c = b; for (let i = path.length - 1; i >= 0 && b.t - path[i].t < 90; i--) c = path[i];
  const dt = b.t - c.t, vx = (b.x - c.x) / dt, vy = (b.y - c.y) / dt, dx = b.x - a.x;
  if (!(dt > 8) || Math.sign(vx) !== Math.sign(dx) || Math.abs(dx) < wide * .15) return false;
  const lands = b.x + vx * 320; return Math.abs(vx) > wide * .0019 && Math.abs(vx) > 2 * Math.abs(vy) && Math.abs(dx) > 1.6 * Math.abs(b.y - a.y) && (lands < 0 || lands > wide);
}
/** Taps closer together than this belong to one rhythm; this long after the last one the animal answers. */
const BEAT = 1100, ENOUGH = 850;
/** So near (points) has one animal to come to another, and so long a finger may rest there when it came from above. */
const NEAR = 34, STAYS = 380;

/** `el` is all of the picture; the light at the bottom is a button on top of it. `zoom`: -1 close, 0 as ever, 1 all of the ocean. */
export function oceanHand(el: HTMLElement, lamp: HTMLElement | null, ride: OceanView, zoom: (to?: number) => number, acts: OceanActs): () => void {
  // Older ride controls use a radial pull. Both ocean surfaces use the
  // upright mixer, with a one-second solo as the only entry to a duet.
  const vertical = !!acts.preview;
  let solo = false;
  const contacts = new Map<number, Sample>();
  let path: Sample[] = [], at: Touched | undefined, doing: '' | 'swim' | 'flow' | 'pull' | 'thing' | 'alone' | 'done' = '', timer = 0, from = 0, flow = .5, onLamp = false, wakes = false, led = false, towed = false, sounded = 0, tapped: Sample | undefined;
  let pair: { span: number; reach: number; moved: boolean; done: boolean } | undefined;
  /** The one another animal is led to, since when, and those that swam beside it from the start: a shoal is not a meeting. */
  let meets: { who: number; since: number } | undefined, mates = new Set<number>(), looked = 0, thing: Thing | undefined;
  let beats: { who: number; band: number; x: number; y: number; at: number[] } | undefined, answer = 0;
  const point = (e: PointerEvent): Sample => ({ x: e.clientX, y: e.clientY, t: e.timeStamp });
  const norm = (p: { x: number; y: number }) => [2 * p.x / el.clientWidth - 1, 1 - 2 * p.y / el.clientHeight] as const;
  const strand = (band: number, amount: number, more: { for?: number; after?: number; hold?: boolean; alone?: boolean; x?: number } = {}) => player.conduct({ kind: 'strand', band, amount, ...more });
  const buzz = (ms: number) => { navigator.vibrate?.(ms); };
  const span = () => { const [a, b] = [...contacts.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  const unit = () => Math.min(el.clientWidth, el.clientHeight);

  function end() {
    clearTimeout(timer);
    if (doing === 'swim') { ride.finger(null); strand(0, 0, { hold: true }); }
    if (doing === 'alone' || solo) strand(0, 0, { hold: true });
    if (doing === 'flow') { settings.set({ tide: flow }); acts.flow(null); }
    if (at?.on === 'whale' && vertical && doing !== 'flow') acts.flow(null);
    if (at) acts.preview?.(null);
    if (solo) acts.only?.(null);
    solo = false;
    if (led) ride.lead(null);
    if (towed) ride.tow?.(at!.who!, null);
    if (doing === 'pull' && at) { ride.lure(ride.bandOf(at.who!), 0); acts.pull(null, 0, 0); }
    if (doing === 'thing') acts.thing?.(null, 0);
    doing = ''; at = undefined; path = []; led = towed = false; meets = undefined; thing = undefined;
  }
  /** Where the finger leads, seen from where it came down: a thumb's length is all the way. */
  function swim(p: Sample) {
    const k = unit() * .30; led = true; ride.lead({ x: clamp((p.x - path[0].x) / k, -1, 1), y: clamp((path[0].y - p.y) / k, -1, 1) }); if (doing !== 'swim') return;
    ride.finger(...norm(p)); if (p.t - sounded < 60) return;
    // The music goes with you: down is deep, up is bright.
    sounded = p.t; const [x] = norm(p); strand(Math.round(clamp(.5 + (path[0].y - p.y) / k * .5) * 3), .7, { hold: true, x });
  }
  function stream(p: Sample) {
    if (doing !== 'flow') return;
    flow = clamp(from + (path[0].y - p.y) / (el.clientHeight * .26)); ride.height(flow); player.setTide(flow); acts.flow(flow);
  }
  /** The animals around a point of the glass. */
  const around = (p: Sample, r: number, found: (who: number, band: number) => void) => { for (let i = 0; i < 9; i++) { const a = i * Math.PI / 4, q = ride.pick(...norm(i ? { x: p.x + Math.cos(a) * r, y: p.y + Math.sin(a) * r } : p)); if (q.on === 'calf' && q.who !== undefined && q.who !== at?.who) found(q.who, q.band); } };
  /** Once a duet is armed, onto another animal: sideways it counts at once, from above or below only when the finger stays there. So pulling closer never pairs by accident. */
  function meet(p: Sample) {
    if (!ride.pair || p.t - looked < 50) return; looked = p.t;
    let other = -1; around(p, NEAR, (who) => { if (!mates.has(who) && (other < 0 || who === meets?.who)) other = who; });
    if (other < 0) { meets = undefined; return; }
    if (meets?.who !== other) meets = { who: other, since: p.t };
    if (met(p)) ride.touched({ on: 'calf', band: ride.bandOf(other), who: other }, ...norm(p), .8);
  }
  const met = (p: Sample) => !!meets && (Math.abs(p.x - path[0].x) > .9 * Math.abs(p.y - path[0].y) || p.t - meets.since > STAYS);
  /** Towards you is down to where you sit, in the lower middle, also for one that swims right beside you. */
  function pull(p: Sample) {
    if (vertical && !solo) {
      if (doing !== 'pull') return;
      const { who, band } = at!;
      const by = (path[0].y - p.y) / (unit() * .34);
      ride.lure(band, clamp(by, -1, 1));
      acts.pull(who!, band, clamp(from + by, 0, 2));
      return;
    }
    ride.tow?.(at!.who!, ...norm(p)); towed = true; if (doing !== 'pull') return;
    const X = (1 + ride.lantern.x) * el.clientWidth / 2 - path[0].x, Y = Math.max(el.clientHeight * .95 - path[0].y, el.clientHeight * .25), l = Math.hypot(X, Y);
    const by = ((p.x - path[0].x) * X + (p.y - path[0].y) * Y) / l / (unit() * .38), band = ride.bandOf(at!.who!); if (band < 0) return;
    const had = met(p); meet(p); const now = met(p); if (now && !had) buzz(12);
    if (vertical) {
      acts.preview?.({ who: at!.who!, band, level: from, to: now ? meets!.who : undefined });
      return;
    }
    // Over another one it is a visit, not a level: its part stands again where it was.
    ride.lure(band, now ? 0 : clamp(by * 1.4, -1, 1)); acts.pull(at!.who!, band, now ? from : clamp(from + by * 1.3, 0, 2), now ? meets!.who : undefined);
  }
  /** The same vertical scale applies to every sound. */
  function heap(p: Sample) { const v = clamp(from + (vertical ? -1 : 1) * (p.y - path[0].y) / (el.clientHeight * .20), 0, 2); ride.pullThing?.(thing!.id, v); acts.thing?.(thing!.id, v); }
  const thingAt = (p: Sample) => {
    let best: Thing | undefined, least = 1; const [x, y] = norm(p), w = el.clientWidth / 2, h = el.clientHeight / 2;
    for (const t of ride.things ?? []) { const d = Math.hypot((t.x - x) * w, (t.y - y) * h) / clamp(t.r * h, 26, 64); if (t.on && d < least) { least = d; best = t; } }
    return best;
  };
  /** Nobody taps any more: three or more were a rhythm. */
  function learned() {
    clearTimeout(answer); const b = beats; beats = undefined; if (!b || b.at.length < 3) return;
    ride.teach?.(b.who, b.at.map((t) => (t - b.at[0]) / 1000)); buzz(18); acts.did('ocean-teach'); acts.taught?.(b.who, b.band, b.at.length);
  }

  function down(e: PointerEvent) {
    if (e.button !== 0 || contacts.size >= 2) return;
    if (vertical && contacts.size && (doing === 'pull' || doing === 'flow' || doing === 'thing' || solo)) return;
    const p = point(e); (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); contacts.set(e.pointerId, p);
    if (contacts.size === 2) {
      end(); wakes = false; acts.dragged(true); pair = { span: span(), reach: zoom(), moved: false, done: false };
      timer = window.setTimeout(() => { if (!pair || pair.moved) return; pair.done = true; player.conduct({ kind: 'hush' }); ride.settle(); buzz(10); acts.did('ocean-calm'); }, 420);
      return;
    }
    path = [p]; onLamp = e.currentTarget === lamp; if (onLamp) acts.dragged(false);
    const [x, y] = norm(p), s = getSession(); at = onLamp ? { on: 'cloud', band: 2 } : ride.pick(x, y);
    // An animal swims on between two taps: close to the last one and soon after it is still the same.
    if (beats && (p.t - beats.at[beats.at.length - 1] > BEAT || Math.hypot(p.x - beats.x, p.y - beats.y) > 70)) learned(); else if (beats && !onLamp) at = { on: 'calf', band: beats.band, who: beats.who };
    clearTimeout(answer);
    // The first touch wakes the music, and it does so as the finger lifts: before that a phone lets no sound begin. The picture follows it already.
    wakes = !onLamp && !s.playing && !s.starting; if (wakes || onLamp) return;
    // It answers as the finger lands, before anyone knows what the finger will do.
    if (at.on === 'whale') { ride.touched(at, x, y); strand(at.band, 1, { for: 1.6, x }); buzz(8); }
    else if (at.on === 'calf') { ride.touched(at, x, y, .7); buzz(6); if (beats) strand(at.band, .9, { for: .3, x }); }
    else {
      thing = thingAt(p);
      if (thing) ride.summon?.(thing.id);
    }
    if (vertical) {
      if (at.on === 'whale') acts.flow(settings.get().tide);
      else if (at.on === 'calf' && at.who !== undefined) acts.preview?.({ who: at.who, band: at.band, level: acts.level(at.band) });
      else if (thing) acts.preview?.({ id: thing.id, level: thing.level });
    }
    timer = window.setTimeout(() => {
      if (!at || doing || vertical && at.on === 'whale') return;
      if (vertical && thing) {
        solo = true; doing = 'alone'; acts.only?.(thing.id); buzz(20); acts.did('ocean-alone'); return;
      }
      solo = vertical && at.on === 'calf';
      if (solo) acts.only?.(at.band);
      if (at.on === 'whale' || at.on === 'calf') { doing = 'alone'; strand(at.band, 1, { hold: true, alone: true, x }); ride.touched(at, x, y, 1.2); buzz(20); acts.did('ocean-alone'); }
      else { doing = 'done'; ride.gather(); buzz(14); acts.did('ocean-gather'); for (let b = 0; b < 4; b++) strand(b, .8, { after: b * .45, for: 4.5 - b * .45 }); }
    }, vertical && (thing || at.on === 'calf') ? 1000 : HOLD_MS);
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
    const dx = p.x - path[0].x, dy = p.y - path[0].y, far = Math.hypot(dx, dy), who = at.on === 'calf' && at.who !== undefined && ride.bandOf(at.who) >= 0 ? at.who : undefined;
    if (far > 12) { clearTimeout(timer); if (onLamp) acts.dragged(true); }
    if (doing === 'alone' && far > 26) { doing = ''; if (!solo) strand(0, 0, { hold: true }); }
    if (!doing && far > (vertical && (at.on === 'whale' || who !== undefined || thing) ? 3 : 12)) {
      beats = undefined;
      if (at.on === 'whale') { doing = 'flow'; from = flow = settings.get().tide; acts.did('ocean-flow'); }
      else if (who !== undefined) { doing = 'pull'; from = acts.level(ride.bandOf(who)); acts.did('ocean-pull'); mates = new Set(); for (const r of [NEAR, 2 * NEAR]) around(path[0], r, (other) => mates.add(other)); }
      else if (thing && ride.pullThing && (vertical || Math.abs(dy) > 1.4 * Math.abs(dx))) { doing = 'thing'; from = thing.level; acts.did('ocean-thing'); }
      else { doing = 'swim'; acts.did('ocean-swim'); }
      buzz(5);
    }
    if (doing === 'alone' || far < 3) return;
    if (doing === 'thing') heap(p); else if (at.on === 'whale') stream(p); else if (who !== undefined) pull(p); else if (doing === 'swim' || !thing) swim(p);
  }
  function up(e: PointerEvent) {
    if (!contacts.delete(e.pointerId)) return;
    if (pair) { if (!contacts.size) { clearTimeout(timer); pair = undefined; } return; }
    const p = point(e), first = path[0], where = at, was = doing, whole = [...path, p], had = settings.get().tide;
    if (wakes) { wakes = false; end(); const s = getSession(); if (!s.playing && !s.starting) void play(s.modeId, true); return; }
    if (vertical && thing && !was) { end(); return; }
    if (was === 'flow') stream(p);
    const quick = !!first && p.t - first.t < 260;
    // A flick is one burst, not a new setting.
    if (was === 'flow' && quick && flickUp(whole)) { flow = had; ride.height(had); player.setTide(had); end(); ride.breach(); acts.did('ocean-leap'); for (let b = 0; b < 4; b++) strand(b, 1.1, { after: b * .16, for: 1.4 }); return; }
    if (was === 'pull' && where?.who !== undefined) {
      const who = where.who, band = ride.bandOf(who), other = met(p) ? meets?.who : undefined;
      // Thrown or led to another one, it was never a matter of loud or soft: that stands where it stood.
      if ((!vertical || solo) && ride.free && thrown(whole, el.clientWidth)) { acts.pull(who, band, from); end(); ride.free(who); buzz(14); acts.did('ocean-free'); acts.freed?.(who, band); return; }
      if ((!vertical || solo) && other !== undefined) { if (!vertical) acts.pull(who, band, from); end(); if (ride.pair?.(who, other)) { buzz(20); acts.did('ocean-pair'); acts.paired?.(who, other); } return; }
    }
    end();
    if (!first || !where) return;
    if (was === 'swim' && quick && p.y > first.y && slash(whole)) { ride.scatter(); buzz(10); acts.did('ocean-scatter'); strand(3, 1, { for: .5 }); strand(2, .8, { after: .35, for: .6 }); return; }
    if (was || onLamp || Math.hypot(p.x - first.x, p.y - first.y) >= 24 || p.t - first.t > HOLD_MS) return;
    const [x, y] = norm(first), again = tapped && p.t - tapped.t < 360 && Math.hypot(tapped.x - p.x, tapped.y - p.y) < 34; tapped = again ? undefined : p;
    if (where.on === 'calf') {
      if (beats) { beats.at.push(first.t); beats.x = p.x; beats.y = p.y; }
      else { if (where.who !== undefined) beats = { who: where.who, band: where.band, x: p.x, y: p.y, at: [first.t] }; ride.join(where); buzz(16); acts.did('ocean-touch'); }
      answer = window.setTimeout(learned, ENOUGH);
    }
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
    cancel(); clearTimeout(answer); beats = undefined;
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
