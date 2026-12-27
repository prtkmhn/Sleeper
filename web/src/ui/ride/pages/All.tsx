import { memo, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { player } from '../../../audio/player';
import { keepFeedback, keepNotes, nameOf, readFeedback, readNotes, withReview, type Vote } from '../../../core/auditions';
import { OCEAN_SONGS, stageFor } from '../../../core/stage';
import { autoPick, startAuto, useSession } from '../../../state/session';
import { settings, useSettings } from '../../../state/store';
import { catalogue, Listen, saveVotes, type Catalogue, type Status } from '../../music/listen';
import { clock, minutes, pick, type Filter, type Item } from '../../music/pieces';
import { savedStages } from '../../sounds';
import { Glyph, type GlyphName } from '../glyphs';
import { Door, Page, Pill, Pills, Switch, usePause, useRide, type Act, type Box, type FullPage, type Scene } from '../kit';
import { flat } from '../strand';
import { ask, itemsOf, linesOf } from './music';
import './music.css';

/** The small wave of a recording: high where many notes sound, quick when the song is quick. */
const Wave = memo(({ shape, tempo }: { shape: number[]; tempo: number }) => {
  const at = (x: number) => { const v = x * (shape.length - 1), i = Math.min(shape.length - 2, Math.floor(v)); return shape[i] + (shape[i + 1] - shape[i]) * (v - i); };
  const n = 60, d = Array.from({ length: n + 1 }, (_, i) => { const u = i / n; return `${i ? 'L' : 'M'}${(1 + u * 60).toFixed(1)} ${(13 + 10.5 * at(u) * Math.min(1, u * 6, (1 - u) * 6) * Math.sin(u * tempo * .42)).toFixed(1)}`; }).join('');
  return <svg className="piece-wave" viewBox="0 0 62 26" aria-hidden="true"><path d={d} /></svg>;
});

/** The time, as it runs. */
function Time({ listen, item }: { listen: Listen; item: Item }) {
  const [time, setTime] = useState(0);
  useEffect(() => { const { audio } = listen, tell = () => setTime(listen.status === 'loading' ? 0 : Math.floor(audio.currentTime)); tell(); audio.addEventListener('timeupdate', tell); return () => audio.removeEventListener('timeupdate', tell); }, [listen, item]);
  return <>{clock(time)} of {clock(item.seconds)}</>;
}

interface Hand { tap(i: Item): void; vote(i: Item, v: Vote): void; step(by: number): void; loop(): void; note(i: Item, text: string): void }
const Sign = ({ icon, word, name, on, solid, onClick }: { icon: GlyphName; word: string; name?: string; on?: boolean; solid?: boolean; onClick(): void }) =>
  <button type="button" className="piece-sign" aria-label={name ?? word} aria-pressed={on} onClick={onClick}><Glyph name={icon} size={24} solid={solid} /><i aria-hidden="true">{word}</i></button>;
/** What you can do with the piece that is open. */
function Tools({ item, vote, loop, hand }: { item: Item; vote?: Vote; loop: boolean; hand: Hand }) {
  const [writes, setWrites] = useState(false), [text, setText] = useState('');
  return <div className="piece-tools">
    <Sign icon="skip-back" word="Before" name="Previous piece" onClick={() => hand.step(-1)} />
    <Sign icon="skip-forward" word="Next" name="Next piece" onClick={() => hand.step(1)} />
    <Sign icon="repeat" word="Repeat" on={loop} onClick={hand.loop} />
    {item.solo && <Sign icon="heart" word="Love" name={`Love ${item.title}`} on={vote === 'Love'} solid={vote === 'Love'} onClick={() => hand.vote(item, 'Love')} />}
    <Sign icon="smile" word="Like" name={`Like ${item.title}`} on={vote === 'Like'} onClick={() => hand.vote(item, 'Like')} />
    <Sign icon="frown" word="Never" name={`Never play ${item.title}`} on={vote === 'Pass'} onClick={() => hand.vote(item, 'Pass')} />
    <Sign icon="pencil" word="Say" name="Write what you think of it" on={writes} onClick={() => setWrites(!writes)} />
    {writes && <form onSubmit={(e) => { e.preventDefault(); if (text.trim()) { hand.note(item, text.trim()); setText(''); setWrites(false); } }}>
      <input className="page-field" aria-label={`What do you think of ${item.title}?`} placeholder="What do you think?" value={text} maxLength={600} enterKeyHint="done" autoComplete="off" autoFocus onChange={(e) => setText(e.target.value)} />
      <button type="submit" className="piece-keep" aria-label="Keep it" disabled={!text.trim()}><Glyph name="check" size={26} /></button>
    </form>}
  </div>;
}

/** One recording. Only the one that is open changes while it plays. */
export const Piece = memo(({ item, shape, on, status, vote, loop, listen, hand }: { item: Item; shape: number[]; on: boolean; status?: Status; vote?: Vote; loop: boolean; listen: Listen; hand: Hand }) => {
  const busy = on && (status === 'playing' || status === 'loading'), by = item.by.replace(/^.* by /, '');
  return <li className="piece" data-on={on || undefined} data-never={vote === 'Pass' || undefined} aria-current={on || undefined}>
    <button type="button" className="piece-play" aria-label={`${busy ? 'Pause' : 'Play'} ${item.title}, ${item.by}, ${clock(item.seconds)}`} onClick={() => hand.tap(item)}>
      <span className="piece-orb"><Glyph name={busy ? 'pause' : 'play'} size={21} /></span>
      <span className="piece-name">{item.title}<small role={on ? 'status' : undefined}>{on && status === 'loading' ? 'One moment' : on && status === 'error' ? 'It could not be played. Tap to try again.' : on ? <Time listen={listen} item={item} /> : `${clock(item.seconds)}, ${by}`}</small></span>
      <Wave shape={shape} tempo={stageFor(item.song)!.tempo.start} />
    </button>
    <button type="button" className="piece-heart" aria-label={`Love ${item.title}`} aria-pressed={vote === 'Love'} onClick={() => hand.vote(item, 'Love')}><Glyph name="heart" size={25} solid={vote === 'Love'} /></button>
    {on && <Tools item={item} vote={vote} loop={loop} hand={hand} />}
  </li>;
});
const HEIGHT = ['High', 'Middle', 'Low'];
/** One animal alone, at its three heights. */
export function Animal({ who, song, items, open, status, votes, loop, listen, hand }: { who: string; song: string; items: Item[]; open?: Item; status: Status; votes: ReturnType<typeof readFeedback>; loop: boolean; listen: Listen; hand: Hand }) {
  const on = items.find((i) => i.id === open?.id), busy = status === 'playing' || status === 'loading';
  return <li className="piece animal" data-on={!!on || undefined} aria-current={!!on || undefined}>
    <span className="piece-name">{who}<small role={on ? 'status' : undefined}>{!on ? song : status === 'loading' ? 'One moment' : status === 'error' ? 'It could not be played. Tap to try again.' : <Time listen={listen} item={on} />}</small></span>
    <span className="piece-high">{items.map((i) => { const h = HEIGHT.find((w) => i.id.endsWith(':' + w.toLowerCase()))!; return <button key={i.id} type="button" className="tab" aria-pressed={on === i} aria-label={`${on === i && busy ? 'Pause' : 'Play'} ${i.title}`} onClick={() => hand.tap(i)}>{h}</button>; })}</span>
    {on && <Tools item={on} vote={votes.get(on.id)?.vote} loop={loop} hand={hand} />}
  </li>;
}

/** So many lines are there at first; more come as you go down. */
const SOME = 18;
const SAID: Record<Vote, string> = { Love: 'You will hear it more often.', Like: 'It stays.', Pass: 'It never plays again.' };

/** What a page with recordings needs: the list, what you think of each, and the one that plays alone while your song waits. */
export function usePieces(first: Partial<Filter> = {}) {
  const { say } = useRide(), { volume, whole } = useSettings(), { playing, endingAt, alarmFiredDay, onBreak } = useSession();
  const [all, setAll] = useState<Catalogue>(), [failed, setFailed] = useState(false), [filter, setFilter] = useState<Filter>({ song: '', maker: '', loved: false, ...first });
  const [votes, setVotes] = useState(readFeedback), [unsaved, setUnsaved] = useState(false), [loop, setLoop] = useState(false), [many, setMany] = useState(SOME), [ways, setWays] = useState(false);
  const [, changed] = useState(0), [listen] = useState(() => new Listen(() => changed((n) => n + 1)));
  const { item, status } = listen, busy = status === 'playing' || status === 'loading', list = useRef<HTMLDivElement>(null), end = useRef<HTMLLIElement>(null);

  useEffect(() => { let here = true; catalogue(whole ? OCEAN_SONGS : undefined).then((c) => { if (here) setAll(c); }, () => { if (here) setFailed(true); }); return () => { here = false; listen.close(); }; }, [listen, whole]);
  useEffect(() => { listen.audio.volume = volume; }, [listen, volume]);
  useEffect(() => { listen.audio.loop = loop; }, [listen, loop, status]);
  // A timer, a break or the alarm of the app goes first.
  useEffect(() => () => { if (listen.item) listen.stop(); }, [listen, playing, endingAt, alarmFiredDay, onBreak]);
  // The app's own music follows your votes, once you are back in it.
  useEffect(() => () => player.beds.judge(), []);
  const kept = useRef(true), mine = useRef(votes); mine.current = votes;
  /** Read again each time: another page may have changed them since. */
  const change = useCallback((id: string, v?: Vote) => { const next = withReview(kept.current ? readFeedback() : mine.current, id, v); kept.current = keepFeedback(next); setUnsaved(!kept.current); setVotes(next); }, []);
  useEffect(() => { if (status === 'playing' && item) change(item.id); }, [status, item, change]);

  const shown = useMemo(() => all && pick(all.songs, filter, votes), [all, filter, votes]), lines = useMemo(() => shown ? linesOf(shown) : [], [shown]);
  const every = useMemo(() => all ? linesOf(all.songs).flatMap(itemsOf) : [], [all]), found = useMemo(() => lines.flatMap(itemsOf), [lines]), tapes = found.filter((i) => i.url);
  useEffect(() => {
    const el = end.current;
    if (!el || many >= lines.length) return;
    const eye = new IntersectionObserver(([e]) => { if (e.isIntersecting) setMany((n) => n + 24); }, { root: list.current, rootMargin: '600px' });
    eye.observe(el); return () => eye.disconnect();
  }, [many, lines.length, ways]);
  const show = (f: Partial<Filter>) => { setFilter((old) => ({ ...old, ...f })); setMany(SOME); list.current?.scrollTo({ top: 0 }); };

  const now = useRef({ found, item, votes }); now.current = { found, item, votes };
  const hand = useMemo<Hand>(() => ({
    tap: (i) => { if (listen.item?.id === i.id) listen.toggle(); else listen.play(i, now.current.found); },
    vote: (i, v) => { const off = now.current.votes.get(i.id)?.vote === v; change(i.id, v); if (i.url && (v !== 'Love' || !off)) say(off ? 'Taken back.' : SAID[v]); },
    step: (by) => { listen.step(by); }, loop: () => setLoop((v) => !v),
    note: (i, text) => { say(keepNotes([...readNotes(), { at: Date.now(), about: nameOf(i.id), text }]) ? 'Kept.' : 'This device cannot keep it.'); },
  }), [listen, change, say]);

  // The keys of the old page: space, the arrows, N, P and L.
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const on = e.target as HTMLElement, k = e.key.toLowerCase(), { item: i } = now.current;
      if (e.ctrlKey || e.metaKey || e.altKey || !i || document.documentElement.hasAttribute('data-sheet') || on.matches?.('input,select,[role=slider]') || (k === ' ' && on.closest?.('button'))) return;
      if (k === ' ') listen.toggle(); else if (k === 'arrowright' || k === 'arrowleft') listen.seek(listen.audio.currentTime + (k === 'arrowright' ? 10 : -10));
      else if (k === 'n') listen.step(1); else if (k === 'p') listen.step(-1); else if (k === 'l') hand.vote(i, 'Love'); else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key);
  }, [listen, hand]);

  return { all, failed, filter, show, votes, setVotes, unsaved, loop, many, ways, setWays, listen, item, status, busy, list, end, lines, every, tapes, volume, hand };
}

/** Every recording in the app. Each plays alone while your song waits. */
export function All() {
  const { sheet, go } = useRide(), song = usePause(), { all, failed, filter, show, votes, setVotes, unsaved, loop, many, ways, setWays, listen, item, status, busy, list, end, lines, every, tapes, volume, hand } = usePieces();

  // The line is the piece you hear: where the light stands you are, and you can pull it.
  const at = (box: Box) => { const y = box.y0 + 4 + Math.max(44, 42 * box.u) + 16 * box.u, x0 = 30 * box.u, x1 = box.x1 - 30 * box.u; return { y, x0, x1 }; }, far = () => { const { audio, item: i } = listen; return i && listen.status !== 'loading' ? Math.min(1, audio.currentTime / (audio.duration || i.seconds)) : 0; };
  const pulled = useRef<number | null>(null), slider = useRef<HTMLDivElement>(null);
  const scene = (t: number, box: Box): Scene => {
    const { y, x0, x1 } = at(box), k = pulled.current ?? far(), w = box.x1 < box.w ? box.x1 - 20 * box.u : box.w, go = busy ? 5 : 4;
    const wave = (u: number) => { const x = u * (w + 32) - 16; return !item ? 4 * box.u * Math.sin(u * 18 + t * 1.2) : go * box.u * Math.sin(x * .07 / box.u - t * (busy ? 3 : 0)) * Math.max(0, Math.min(1, (x0 + k * (x1 - x0) - x) / (24 * box.u))); };
    return { lines: [{ p: flat(w, y, wave, 180), look: { plain: true, size: box.u } }], grips: item ? [[x0 + k * (x1 - x0), y, 10 * box.u]] : [] };
  };
  const pull = (box: Box) => {
    const { x0, x1 } = at(box), to = (e: PointerEvent) => { pulled.current = Math.max(0, Math.min(1, (e.clientX - x0) / (x1 - x0))); };
    const drop = () => { if (pulled.current === null || !item) return; listen.seek(pulled.current * item.seconds); pulled.current = null; };
    return { onPointerDown: (e: PointerEvent<HTMLElement>) => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); to(e); }, onPointerMove: (e: PointerEvent) => { if (pulled.current !== null) to(e); }, onPointerUp: drop, onPointerCancel: () => { pulled.current = null; } };
  };
  useEffect(() => {
    if (!item) return;
    const { audio } = listen, tell = () => { const s = Math.floor(audio.currentTime); slider.current?.setAttribute('aria-valuenow', String(s)); slider.current?.setAttribute('aria-valuetext', `${clock(s)} of ${clock(item.seconds)}`); };
    tell(); audio.addEventListener('timeupdate', tell); return () => audio.removeEventListener('timeupdate', tell);
  }, [listen, item, ways]);

  const main: Act = item ? { icon: busy ? 'pause' : 'play', label: busy ? 'Pause' : 'Play', name: `${busy ? 'Pause' : 'Play'} ${item.title}`, onClick: () => listen.toggle() } : song;
  if (ways) return <Ways main={main} back={() => { if (!unsaved) setVotes(readFeedback()); setWays(false); }} save={votes.size ? () => saveVotes(votes, every) : undefined} open={(page) => { listen.stop(); sheet(page); }} words={() => { ask({ words: true }); go('mood'); }} />;

  return <Page title="All music" scene={scene} live={busy} main={main} right={{ icon: 'heart', label: 'Loved', name: 'Only what you love', on: filter.loved, solid: filter.loved, onClick: () => show({ loved: !filter.loved }) }}>{(box) => {
    const { y, x0, x1 } = at(box);
    return <>
      <div className="music-pills" style={{ top: box.y0 - 4 * box.u }}><Pills label="Show">
        <Pill on={!filter.maker && !filter.loved} onClick={() => show({ maker: '', loved: false })}>All</Pill>
        <Pill on={filter.maker === 'person'} name="Made by people" onClick={() => show({ maker: 'person' })}>People</Pill>
        <Pill on={filter.maker === 'chatgpt'} name="Made by ChatGPT" onClick={() => show({ maker: 'chatgpt' })}>ChatGPT</Pill>
        <Pill on={filter.loved} name="Only what you love" onClick={() => show({ loved: !filter.loved })}>Loved</Pill>
        <Pill on={filter.maker === 'animal'} name="One animal alone" onClick={() => show({ maker: 'animal' })}>Animals</Pill>
      </Pills></div>
      {item && <div ref={slider} className="piece-seek" role="slider" tabIndex={0} aria-label="Place in the piece" aria-valuemin={0} aria-valuemax={Math.round(item.seconds)} style={{ left: x0 - 14 * box.u, width: x1 - x0 + 28 * box.u, top: y - 22 }} {...pull(box)}
        onKeyDown={(e) => { const by = { ArrowRight: 5, ArrowUp: 5, ArrowLeft: -5, ArrowDown: -5, PageUp: 20, PageDown: -20, Home: -1e4, End: 1e4 }[e.key]; if (by) { e.preventDefault(); listen.seek(listen.audio.currentTime + by); } }} />}
      <div ref={list} className="pieces" tabIndex={-1} style={{ top: y + 16 * box.u } as CSSProperties}>
        <div className="pieces-head">
          <label className="tab piece-song"><span className="picker-sr-only">Song</span><select value={filter.song} onChange={(e) => show({ song: e.target.value })}><option value="">Every song</option>{all?.songs.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select><Glyph name="chevron-down" size={20} /></label>
          <button type="button" className="tab" onClick={() => setWays(true)}>More ways</button>
        </div>
        {!volume && <p className="page-note" role="status">The volume is at zero.</p>}
        {unsaved && <p className="page-note" role="alert">This device does not keep votes. Save them under More ways before you leave.</p>}
        {!all && <p className="page-note" role="status">{failed ? 'The list could not be loaded. Come back when you are online.' : 'One moment'}</p>}
        {all && !lines.length && <p className="page-note" role="status">{filter.loved ? 'Nothing loved here yet. Tap a heart beside a piece.' : 'Nothing here. Tap All to see everything.'}</p>}
        <ul>{lines.slice(0, many).map((l) => 'item' in l
          ? <Piece key={l.item.id} item={l.item} shape={all!.shapes.get(l.item.id)!} on={item?.id === l.item.id} status={item?.id === l.item.id ? status : undefined} vote={votes.get(l.item.id)?.vote} loop={item?.id === l.item.id && loop} listen={listen} hand={hand} />
          : <Animal key={l.items[0].id} {...l} open={item} status={status} votes={votes} loop={loop} listen={listen} hand={hand} />)}
          {many < lines.length && <li ref={end} className="piece" aria-hidden="true" />}
        </ul>
        {tapes.length > 0 && many >= lines.length && <p className="page-note pieces-count">{tapes.length} {tapes.length === 1 ? 'recording' : 'recordings'}, {Math.floor(minutes(tapes) / 60) > 0 && `${Math.floor(minutes(tapes) / 60)} h `}{minutes(tapes) % 60} min. {tapes.filter((i) => votes.get(i.id)?.heard).length} heard.</p>}
      </div>
    </>;
  }}</Page>;
}

/** The other ways to come to a song, one on each line. */
function Ways({ main, back, open, words, save }: { main: Act; back(): void; open(page: FullPage): void; words(): void; save?(): void }) {
  const { say } = useRide(), session = useSession(), { auto, favorites } = useSettings(), day = autoPick(session), n = savedStages(favorites).length;
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key !== 'Escape' || document.documentElement.hasAttribute('data-sheet')) return; e.preventDefault(); e.stopPropagation(); back(); };
    window.addEventListener('keydown', key, true); return () => window.removeEventListener('keydown', key, true);
  });
  return <Page title="More ways" scroll main={main} left={{ icon: 'chevron-left', label: 'Back', onClick: back }}>
    <Switch icon="sun" on={auto} small={`Now: ${stageFor(day.mode)?.name ?? ''}`} onChange={(on) => { if (on) { startAuto(); say(`${day.why}: ${stageFor(day.mode)?.name ?? 'the song'} for now.`); } else settings.set({ auto: false }); }}>Let the day choose</Switch>
    <Door icon="pencil" small="A mood, a length, a guided session" onClick={words}>Ask in your words</Door>
    <Door icon="heart" small={n ? `${n} ${n === 1 ? 'song' : 'songs'}` : 'Songs you gave a heart'} onClick={() => open('favorites')}>Your favorites</Door>
    <Door icon="sparkles" small="What fits your day, hour by hour" onClick={() => open('energy')}>Energy</Door>
    <Door icon="headphones" small="Compare songs, play your files" onClick={() => open('listen')}>Listening library</Door>
    <Door icon="smile" small="Tell and share what you like" onClick={() => open('feel')}>How is it?</Door>
    {save && <Door icon="download" small="As a file on this device" end={<span />} onClick={save}>Save your votes</Door>}
  </Page>;
}
