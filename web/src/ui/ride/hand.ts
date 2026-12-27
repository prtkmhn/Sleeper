// The hand on the ride. Every move of a finger means one thing, does it at once in the picture, and tells the same engine.
import { player } from '../../audio/player';
import { getSession, play } from '../../state/session';
import { settings } from '../../state/store';
import type { RideView, Touched } from '../../world/ride';
import { flickUp, HOLD_MS, slash, thumbSwipe, type Sample } from '../gestures';

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
/** Everything a finger can do here, in the order it is offered. `text`: the hint. `does`: for the page that explains it.
 *  {animal}: the one you ride. {ground}: what lies below you. */
export const MOVES = [
  { id: 'ride-touch', text: 'Touch the {animal}', move: 'Touch the {animal}', does: 'That part of the music rises. Head: deep. Tail: bright.' },
  { id: 'ride-line', text: 'Lift the line', move: 'Lift the line', does: 'Up is fuller and brighter. Down is calm.' },
  { id: 'ride-steer', text: 'Slide the {animal} to one side', move: 'Slide the {animal} left or right', does: 'You steer. Swim into the ring that comes, and the next song begins.' },
  { id: 'ride-calf', text: 'Touch an animal that swims by', move: 'Touch an animal that swims by', does: 'It joins you and adds its note. Three make a chord. Touch it again to say goodbye.' },
  { id: 'ride-lift', text: 'Lift the {animal} up, or push it down', move: 'Lift or lower the {animal}', does: 'High is full and bright. Down low is calm.' },
  { id: 'ride-sun', text: 'Pull the sun down', night: 'Lift the moon', move: 'Pull the sun or moon', does: 'The timer. When it sets, the music ends. Tap it for alarm and more.' },
  { id: 'ride-menu', text: 'Touch your lantern', move: 'Touch your lantern', does: 'Everything else: music, mix, breathe, let go, tools.' },
  { id: 'ride-cloud', text: 'Touch {ground}', move: 'Touch {ground}', does: 'Somebody shoots out, and the melody swells.' },
  { id: 'ride-swipe', text: 'Swipe for the next song', move: 'Swipe left or right', does: 'The next song. You lean into the turn.' },
  { id: 'ride-hold', text: 'Hold a finger on the {animal}', move: 'Hold the {animal}', does: 'That part plays alone until you let go.' },
  { id: 'ride-draw', text: 'Draw slowly above you', move: 'Draw above you', does: 'The music follows your finger: low is deep, high is bright.' },
  { id: 'ride-leap', text: 'Flick the {animal} up', move: 'Flick the {animal} up', does: 'One long leap, with you on its back.' },
  { id: 'ride-gather', text: 'Rest a finger above you', move: 'Hold a finger above you', does: 'Everybody comes close. The whole song swells.' },
  { id: 'ride-scatter', text: 'Swipe down past the {animal}', move: 'Swipe down', does: 'They dart away, and come back.' },
  { id: 'ride-zoom', text: 'Two fingers: closer or further', move: 'Two fingers apart or together', does: 'Closer, or further away.' },
  { id: 'ride-calm', text: 'Rest two fingers', move: 'Rest two fingers', does: 'Everything settles and gets softer.' },
] as const;
/** A move in the words of the place you are in. */
export const say = (text: string, at: { name: string; ground: string }) => text.replace('{animal}', at.name).replace('{ground}', at.ground);
export type Move = (typeof MOVES)[number]['id'];

interface Acts { step(dir: 1 | -1): void; did(move: Move): void; height(v: number | null): void; /** Where you steer, -1..1; null when the finger lifts. */ steer?(v: number | null): void; /** The touch on the lantern was a move, so it is no press of the button. */ dragged(yes: boolean): void }

/** `el` is all of the picture. The lantern is a button on top of it: a tap opens the menu, any other move started there is a move on the whale. */
export function hold(el: HTMLElement, lamp: HTMLElement | null, ride: RideView, zoom: (to?: number) => number, acts: Acts) {
  const contacts = new Map<number, Sample>();
  let path: Sample[] = [], at: Touched | undefined, doing: '' | 'lift' | 'steer' | 'draw' | 'alone' | 'done' = '', timer = 0, from = 0, onLamp = false, wakes = false;
  let pair: { span: number; reach: number; moved: boolean; done: boolean } | undefined, tapped: Sample | undefined, sounded = 0;
  const norm = (p: Sample) => [2 * p.x / el.clientWidth - 1, 1 - 2 * p.y / el.clientHeight] as const;
  const point = (e: PointerEvent): Sample => ({ x: e.clientX, y: e.clientY, t: e.timeStamp });
  const strand = (band: number, amount: number, more: { for?: number; after?: number; hold?: boolean; alone?: boolean; x?: number } = {}) => player.conduct({ kind: 'strand', band, amount, ...more });
  const buzz = (ms: number) => { navigator.vibrate?.(ms); };
  const span = () => { const [a, b] = [...contacts.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  const tide = () => settings.get().tide;

  function end() {
    clearTimeout(timer);
    if (doing === 'draw') ride.finger(null);
    if (doing === 'draw' || doing === 'alone') strand(0, 0, { hold: true });
    if (doing === 'steer') { ride.steer(null); acts.steer?.(null); }
    if (doing === 'lift') { settings.set({ tide: lifted }); acts.height(null); }
    doing = ''; at = undefined; path = [];
  }
  let lifted = .5;
  function lift(p: Sample) {
    lifted = clamp(from + (path[0].y - p.y) / (el.clientHeight * .34));
    ride.height(lifted); player.setTide(lifted); acts.height(lifted);
  }
  function steer(p: Sample) { const v = clamp((p.x - path[0].x) / (el.clientWidth * .34), -1, 1); ride.steer(v); acts.steer?.(v); }
  function line(p: Sample) {
    const [x, y] = norm(p);
    ride.finger(x, y);
    // Low on the glass is deep, high is bright. Between two parts, both.
    if (p.t - sounded < 40) return;
    sounded = p.t;
    strand(Math.round(clamp((y + .55) / 1.2) * 3), 1.1, { hold: true, x });
  }

  function down(e: PointerEvent) {
    if (e.button !== 0 || contacts.size >= 2) return;
    const p = point(e);
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    contacts.set(e.pointerId, p);
    if (contacts.size === 2) {
      end(); acts.dragged(true);
      pair = { span: span(), reach: zoom(), moved: false, done: false };
      timer = window.setTimeout(() => {
        if (!pair || pair.moved) return;
        pair.done = true; player.conduct({ kind: 'hush' }); ride.settle(); buzz(10); acts.did('ride-calm');
      }, 420);
      return;
    }
    path = [p]; from = tide(); lifted = from; onLamp = e.currentTarget === lamp;
    if (onLamp) acts.dragged(false);
    const [x, y] = norm(p);
    at = onLamp ? { on: 'whale', band: 0 } : ride.pick(x, y);
    const s = getSession();
    // The music begins as the finger lifts: before that some phones let no sound start.
    wakes = !onLamp && !s.playing && !s.starting;
    // It answers as the finger lands, before anyone knows what the finger will do.
    if (onLamp) buzz(5);
    else if (at.on === 'whale') { ride.touched(at, x, y); strand(at.band, 1, { for: 1.6, x }); buzz(8); }
    else if (at.on === 'calf') { ride.touched(at, x, y, .7); buzz(6); }
    timer = window.setTimeout(() => {
      if (!at || doing || onLamp) return;
      if (at.on === 'whale') { doing = 'alone'; strand(at.band, 1, { hold: true, alone: true, x }); ride.touched(at, x, y, 1.2); buzz(20); acts.did('ride-hold'); }
      else if (at.on !== 'calf') {
        doing = 'done'; ride.gather(); buzz(14); acts.did('ride-gather');
        for (let b = 0; b < 4; b++) strand(b, .8, { after: b * .45, for: 4.5 - b * .45 });
      }
    }, HOLD_MS);
  }

  function move(e: PointerEvent) {
    if (!contacts.has(e.pointerId)) return;
    const p = point(e);
    contacts.set(e.pointerId, p);
    if (pair) {
      if (contacts.size < 2 || pair.done) return;
      const wide = span() - pair.span;
      if (Math.abs(wide) > 14 && !pair.moved) { pair.moved = true; acts.did('ride-zoom'); }
      if (pair.moved) zoom(pair.reach - wide / (.42 * Math.min(el.clientWidth, el.clientHeight)));
      return;
    }
    if (!at || !path.length || doing === 'done') return;
    if (path.length < 600) path.push(p); else path[path.length - 1] = p;
    const dx = p.x - path[0].x, dy = p.y - path[0].y, far = Math.hypot(dx, dy), dt = p.t - path[0].t;
    if (far > 12) { clearTimeout(timer); if (onLamp) acts.dragged(true); }
    if (doing === 'lift') { lift(p); return; }
    if (doing === 'steer') { steer(p); return; }
    if (doing === 'draw') { line(p); return; }
    // Held first and then pulled: you meant to steer or to lift.
    if (doing === 'alone' && far > 26) { doing = ''; strand(0, 0, { hold: true }); }
    if (doing === 'alone' || far < 14) return;
    const across = Math.abs(dx) > 1.2 * Math.abs(dy);
    if (at.on === 'whale') {
      // A quick stroke may still be a flick or a swipe; one that takes its time lifts her.
      if (!across && (dt > 190 || -dy < dt * .45)) { doing = 'lift'; path = [{ ...path[0] }, p]; lift(p); buzz(6); acts.did('ride-lift'); }
      else if (across && (dt > 260 || Math.abs(dx) < dt * .40)) { doing = 'steer'; path = [{ ...path[0] }, p]; steer(p); buzz(6); acts.did('ride-steer'); }
      return;
    }
    if (dt > 260 || far < dt * .22) { doing = 'draw'; acts.did('ride-draw'); path.forEach((q) => ride.finger(...norm(q))); line(p); }
  }

  function up(e: PointerEvent) {
    if (!contacts.delete(e.pointerId)) return;
    if (wakes) { wakes = false; const s = getSession(); if (!s.playing && !s.starting) void play(s.modeId, true); }
    if (pair) { if (!contacts.size) { clearTimeout(timer); pair = undefined; } return; }
    const p = point(e), first = path[0], where = at, was = doing, whole = [...path, p];
    if (was === 'lift') lift(p);
    end();
    if (!first || !where || was) return;
    const [x, y] = norm(first), far = Math.hypot(p.x - first.x, p.y - first.y);
    if (far >= 24) {
      if (thumbSwipe(whole)) { const dir = first.x > p.x ? 1 : -1; ride.bank(dir); buzz(8); acts.did('ride-swipe'); acts.step(dir); return; }
      if (where.on === 'whale' && flickUp(whole)) { ride.breach(); acts.did('ride-leap'); for (let b = 0; b < 4; b++) strand(b, 1.1, { after: .5 + b * .28, for: 1.5 }); return; }
      if (slash(whole) && p.y > first.y) { ride.scatter(); buzz(10); acts.did('ride-scatter'); strand(3, 1, { for: .5 }); strand(2, .8, { after: .35, for: .6 }); return; }
      return;
    }
    if (onLamp) return;
    if (p.t - first.t > HOLD_MS) return;
    const again = tapped && p.t - tapped.t < 360 && Math.hypot(tapped.x - p.x, tapped.y - p.y) < 34;
    tapped = again ? undefined : p;
    // Twice on the whale: right up to her, and back.
    if (again && where.on === 'whale') { zoom(zoom() < -.4 ? 0 : -1); acts.did('ride-zoom'); return; }
    if (where.on === 'whale') { acts.did('ride-touch'); return; }
    if (where.on === 'calf') { const joined = ride.join(where); buzz(joined ? 16 : 6); if (joined) acts.did('ride-calf'); }
    else { ride.touched(where, x, y); buzz(8); strand(where.band, .7, { for: 1.2, x }); acts.did('ride-cloud'); }
  }
  const cancel = () => { contacts.clear(); pair = undefined; wakes = false; end(); };
  const wheel = (e: WheelEvent) => { if (!e.deltaY) return; e.preventDefault(); zoom(zoom() + clamp(e.deltaY * (e.deltaMode ? 16 : 1), -160, 160) / 700); };
  const on = [el, lamp].filter((x): x is HTMLElement => !!x), moves = { pointerdown: down, pointermove: move, pointerup: up, pointercancel: cancel } as const;
  for (const x of on) for (const [name, run] of Object.entries(moves)) x.addEventListener(name, run as EventListener);
  el.addEventListener('wheel', wheel, { passive: false }); window.addEventListener('blur', cancel);
  return () => {
    cancel();
    for (const x of on) for (const [name, run] of Object.entries(moves)) x.removeEventListener(name, run as EventListener);
    el.removeEventListener('wheel', wheel); window.removeEventListener('blur', cancel);
  };
}
