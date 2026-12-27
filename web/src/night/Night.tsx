// The night in the background. It draws nothing: it writes down when music played, listens for snoring while it plays, turns the sound
// with your head, holds the screen while you swim, goes on with songs that are to be kept, and says good morning.
import { useEffect, useRef } from 'react';
import { player } from '../audio/player';
import { getSession, selectMode, setTimer, SLEEPY, soundingModeId, useSession } from '../state/session';
import { settings, useSettings } from '../state/store';
import { holdFor, screen } from './awake';
import { can, followHead, onPhoneNews } from './bridge';
import { counted, hush, listen, uncover, useListening } from './listen';
import { book, mayAsk, noted, plan, planFor, useBook } from './nights';
import { goOn, resume } from './offline';

/** Opens a page of the ocean from anywhere (ui/Garden.tsx). */
export const openPage = (page: string): void => { window.dispatchEvent(new CustomEvent('lull-page', { detail: page })); };
const DARK = ['data-asleep', 'data-dusk'], asleep = () => DARK.some((a) => document.documentElement.hasAttribute(a));

/** Writes a note every minute and at the end, so a page that dies in the night is remembered too. */
function useNotes(playing: boolean, song: string) {
  useEffect(() => {
    if (!playing) return;
    let from = Date.now();
    const write = () => {
      const at = Date.now(), minutes = (at - from) / 60e3, { timerKind, timerMinutes } = getSession(); if (minutes < .2) return; from = at;
      const notes = noted(book.get().notes, { at, minutes, song, timer: timerKind === 'fixed' ? timerMinutes : 0, ...counted() });
      if (notes !== book.get().notes) book.set({ notes });
    };
    const t = window.setInterval(write, 60e3); addEventListener('pagehide', write);
    return () => { clearInterval(t); removeEventListener('pagehide', write); write(); };
  }, [playing, song]);
}

/** The microphone is open only while music plays, and closes as soon as the timer has ended. */
function useSnore(on: boolean, playing: boolean, ending: boolean) {
  const now = useListening(), want = on && playing && !ending;
  useEffect(() => { if (!want) return; void listen(); return hush; }, [want]);
  useEffect(() => { if (!playing) uncover(); }, [playing]);
  // An iPhone lets nobody begin to listen from behind the lock screen. It tries again when you look.
  useEffect(() => {
    if (!want || now !== 'later') return;
    const again = () => { if (!document.hidden) void listen(); };
    document.addEventListener('visibilitychange', again); return () => document.removeEventListener('visibilitychange', again);
  }, [want, now]);
}

function useHead(on: boolean, playing: boolean) {
  useEffect(() => {
    if (!can.head || !on || !playing) return;
    onPhoneNews({ head: (angle) => player.setTurn(angle) }); void followHead(true);
    return () => { onPhoneNews({ head: () => {} }); void followHead(false); player.setTurn(0); };
  }, [on, playing]);
}

function useScreen(on: boolean, ocean: boolean, playing: boolean, ending: boolean, song: string) {
  const now = useRef({ on, ocean, ending, sleepy: false }), look = useRef(() => {}); now.current = { on, ocean, ending, sleepy: playing && SLEEPY.has(song) };
  useEffect(() => {
    const hold = screen(); let touched = Date.now(), t = 0;
    const see = look.current = () => {
      const left = holdFor({ ...now.current, visible: !document.hidden, asleep: asleep(), still: (Date.now() - touched) / 1000 });
      clearTimeout(t); hold(left > 0); if (left > 0) t = window.setTimeout(see, left * 1000 + 200);
    };
    const touch = () => { touched = Date.now(); see(); }, back = () => { if (!document.hidden) touched = Date.now(); see(); };
    const dark = new MutationObserver(see); dark.observe(document.documentElement, { attributes: true, attributeFilter: DARK });
    // At the end of a touch: a browser gives the screen only to a finger that has let go, and a long swim counts to its end.
    for (const n of ['pointerup', 'keydown']) addEventListener(n, touch, true); document.addEventListener('visibilitychange', back); see();
    return () => { dark.disconnect(); clearTimeout(t); for (const n of ['pointerup', 'keydown']) removeEventListener(n, touch, true); document.removeEventListener('visibilitychange', back); hold(false); };
  }, []);
  useEffect(() => { look.current(); }, [on, ocean, playing, ending, song]);
}

/** The first time you look in the morning it asks how you slept. In the evening the song you chose for tonight is ready. */
function useMorning(ocean: boolean) {
  useEffect(() => {
    if (!ocean) return;
    const look = () => {
      if (document.hidden || asleep() || !settings.get().onboarded || document.querySelector('dialog[open]')) return;
      const now = Date.now(), b = book.get(), tonight = planFor(b.plan, now);
      if (mayAsk(b, now)) openPage('morning');
      else if (tonight && !getSession().playing && !getSession().starting) { plan(null); selectMode(tonight.song); setTimer('fixed', tonight.minutes); }
    };
    // Let the sea come up first. A sleeping one is woken by a touch, and then it is morning.
    const soon = () => { clearTimeout(t); t = window.setTimeout(look, 900); }; let t = 0; soon();
    const woken = new MutationObserver(() => { if (!asleep()) soon(); }); woken.observe(document.documentElement, { attributes: true, attributeFilter: DARK });
    document.addEventListener('visibilitychange', soon);
    return () => { clearTimeout(t); woken.disconnect(); document.removeEventListener('visibilitychange', soon); };
  }, [ocean]);
}

/** Songs that are to be kept: a while after the start, so they never hold up the one you want to hear. */
function useKeeping() {
  useEffect(() => {
    if (can.inside || book.get().keep === 'none') return;
    const t = window.setTimeout(() => void resume(), 12e3); addEventListener('online', goOn);
    return () => { clearTimeout(t); removeEventListener('online', goOn); };
  }, []);
}

export function Night(): null {
  const s = useSession(), st = useSettings(), b = useBook(), song = soundingModeId(), ocean = st.look === 'ride' && st.whole, ending = !!s.endingAt;
  useNotes(s.playing, song); useSnore(b.snore, s.playing, ending); useHead(b.head, s.playing);
  useScreen(b.stay, ocean, s.playing, ending, song); useMorning(ocean); useKeeping();
  return null;
}
