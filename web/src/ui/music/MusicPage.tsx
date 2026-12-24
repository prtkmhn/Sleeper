import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { loadBank } from '../../audio/bank';
import { player } from '../../audio/player';
import { feedbackJson, keepFeedback, readFeedback, VOTES, withReview, type Vote } from '../../core/auditions';
import { STAGES } from '../../core/stage';
import type { SampleBank } from '../../dsp/sampler';
import { useSession } from '../../state/session';
import { useSettings } from '../../state/store';
import { Close, FACE, Pause, Play } from '../icons';
import { Slide } from '../water/Slide';
import { clock, minutes, pick, SOLO_SECONDS, songs, type Filter, type Item, type Song } from './pieces';
import { wav } from './solo';
import './music.css';

const RATE = 24000;
let bank: Promise<SampleBank> | undefined;
/** The app's own instruments; without them the engine plays its built-in ones. */
const samples = () => bank ??= (async () => {
  const all: SampleBank = {};
  try { await loadBank(new OfflineAudioContext(1, 1, RATE), part => Object.assign(all, part)); } catch { bank = undefined; }
  return all;
})();

async function render({ song, solo }: Item): Promise<string> {
  const instruments = await samples();
  const worker = new Worker(new URL('./solo-worker.ts', import.meta.url), { type: 'module' });
  try {
    return URL.createObjectURL(new Blob([await new Promise<ArrayBuffer>((done, fail) => {
      worker.onmessage = e => done(e.data);
      worker.onerror = fail;
      worker.postMessage({ song, ...solo, seconds: SOLO_SECONDS, rate: RATE, bank: instruments });
    })], { type: 'audio/wav' }));
  } finally { worker.terminate(); }
}

type Status = 'loading' | 'playing' | 'paused' | 'error';

/** One <audio> element plays everything, so only one piece is ever open and seeking is instant. */
class Listen {
  readonly audio = new Audio();
  item?: Item;
  status: Status = 'paused';
  private queue: Item[] = [];
  private made?: string;
  private turn = 0;
  /** Silence is playing while an animal is being made. */
  private waiting = false;
  constructor(private changed: () => void) {
    this.audio.onended = () => { if (!this.waiting && !this.step(1)) this.say('paused'); };
    this.audio.onpause = () => { if (this.status === 'playing' && !this.audio.ended) this.say('paused'); };
    this.audio.onplaying = () => { if (!this.waiting) this.say('playing'); };
    this.audio.onerror = () => { if (this.item && !this.waiting) this.say('error'); };
  }
  private say(status: Status) {
    this.status = status;
    // The song of the app is silent while a piece plays, and comes back after it.
    player.duck(status === 'playing' || status === 'loading');
    this.changed();
  }
  play(item: Item, queue: Item[]) { this.queue = queue; void this.open(item); }
  private async open(item: Item) {
    const turn = ++this.turn, { audio } = this;
    this.item = item;
    this.waiting = !!item.solo;
    this.say('loading');
    this.forget();
    if (item.solo) {
      // A phone lets sound start only inside the tap: hold the element open with silence while the animal is made.
      this.made = URL.createObjectURL(new Blob([wav(new Float32Array(RATE), new Float32Array(RATE), RATE)], { type: 'audio/wav' }));
      audio.src = this.made;
      void audio.play().catch(() => {});
      let url: string;
      try { url = await render(item); } catch { if (turn === this.turn) { this.waiting = false; audio.pause(); this.say('error'); } return; }
      if (turn !== this.turn) { URL.revokeObjectURL(url); return; }
      this.forget();
      this.waiting = false;
      audio.src = this.made = url;
    } else audio.src = item.url!;
    audio.play().catch((e: Error) => { if (turn === this.turn && e.name !== 'AbortError') this.say('error'); });
  }
  private forget() { if (this.made) URL.revokeObjectURL(this.made); this.made = undefined; }
  toggle() {
    if (!this.item) return;
    if (this.status === 'playing') this.audio.pause();
    else if (this.status === 'loading') this.stop();
    else if (this.status === 'error' || !this.audio.src) void this.open(this.item);
    else void this.audio.play().catch(() => this.say('error'));
  }
  /** Quiet now; a piece still being made is dropped. */
  stop() {
    this.turn++;
    const dropped = this.waiting;
    this.waiting = false;
    this.audio.pause();
    if (dropped) this.audio.removeAttribute('src');
    if (this.item) this.say('paused');
  }
  step(by: number): boolean {
    const next = this.queue[this.queue.findIndex(i => i.id === this.item?.id) + by];
    if (next) void this.open(next);
    return !!next;
  }
  seek(s: number) { if (!this.waiting && this.audio.duration) this.audio.currentTime = Math.max(0, Math.min(this.audio.duration - .05, s)); }
  close() { this.stop(); this.item = undefined; this.audio.removeAttribute('src'); this.audio.load(); this.forget(); }
}

function Scrub({ listen, item }: { listen: Listen; item: Item }) {
  const [time, setTime] = useState(0);
  useEffect(() => {
    const { audio } = listen, tell = () => setTime(listen.status === 'loading' ? 0 : audio.currentTime);
    tell();
    for (const e of ['timeupdate', 'seeking', 'emptied']) audio.addEventListener(e, tell);
    return () => { for (const e of ['timeupdate', 'seeking', 'emptied']) audio.removeEventListener(e, tell); };
  }, [listen, item]);
  return <div className="music-seek">
    <span>{clock(time)}</span>
    <Slide name="Place in the piece" value={Math.min(time, item.seconds)} max={item.seconds} step={.5} onChange={v => { listen.seek(v); setTime(v); }} />
    <span>{clock(item.seconds)}</span>
  </div>;
}

const Skip = ({ back }: { back?: boolean }) => <svg viewBox="0 0 24 24" width="26" height="26" fill="currentColor" aria-hidden="true"
  style={back ? { transform: 'scaleX(-1)' } : undefined}><path d="M5 6.2c0-1 1-1.5 1.8-1l8 5.8c.7.5.7 1.500 0 2l-8 5.800c-.8.5-1.800 0-1.800-1z" /><rect x="17" y="5" width="2.400" height="14" rx="1.200" /></svg>;

const MAKERS: [Filter['maker'], string][] = [['', 'Everything'], ['person', 'By a person'], ['chatgpt', 'By ChatGPT'], ['animal', 'Animals alone']];

/** Every piece of music in the app, to hear one by one. Opens with ?music in the address, or over the app with onClose. */
export function MusicPage({ onClose }: { onClose?(): void }) {
  const { volume } = useSettings();
  const { playing, endingAt, alarmFiredDay, onBreak } = useSession();
  const [all, setAll] = useState<Song[]>();
  const [failed, setFailed] = useState(false);
  const [filter, setFilter] = useState<Filter>({ song: '', maker: '', loved: false });
  const [votes, setVotes] = useState(readFeedback);
  const [unsaved, setUnsaved] = useState(false);
  const [loop, setLoop] = useState(false);
  const [, changed] = useState(0);
  const [listen] = useState(() => new Listen(() => changed(n => n + 1)));
  const root = useRef<HTMLDialogElement>(null), list = useRef<HTMLDivElement>(null);
  const { item, status } = listen, busy = status === 'playing' || status === 'loading';

  useEffect(() => {
    const page = root.current!, request = new AbortController(), before = document.title;
    if (!page.open) page.showModal();
    document.title = 'Lull, all the music';
    fetch(import.meta.env.BASE_URL + 'beds/beds.json', { signal: request.signal })
      .then(r => r.json()).then(d => setAll(songs(d))).catch(() => { if (!request.signal.aborted) setFailed(true); });
    return () => { request.abort(); listen.close(); document.title = before; };
  }, [listen]);
  useEffect(() => { listen.audio.volume = volume; }, [listen, volume]);
  useEffect(() => { listen.audio.loop = loop; }, [listen, loop, status]);
  // A timer, a break or the alarm of the app goes first.
  useEffect(() => () => { if (listen.item) listen.stop(); }, [listen, playing, endingAt, alarmFiredDay, onBreak]);
  useEffect(() => { if (status === 'playing' && item) setVotes(v => withReview(v, item.id)); }, [status, item]);
  useEffect(() => {
    if (!votes.size) return;
    if (!keepFeedback(votes)) setUnsaved(true);
  }, [votes]);
  // The app's own music follows your votes, once you are back in it.
  useEffect(() => () => player.beds.judge(), []);

  const shown = useMemo(() => all && pick(all, filter, votes), [all, filter, votes]);
  const every = useMemo(() => all?.flatMap(s => [...s.pieces, ...s.animals.flatMap(a => a.items)]) ?? [], [all]);
  const recordings = every.filter(i => i.url);
  const visible = shown?.flatMap(s => [...s.pieces, ...s.animals.flatMap(a => a.items)]) ?? [];
  const vote = (i: Item, v: Vote) => setVotes(old => withReview(old, i.id, v));
  const change = (f: Partial<Filter>) => { setFilter(old => ({ ...old, ...f })); list.current?.scrollTo({ top: 0 }); };
  const tap = (i: Item) => item?.id === i.id ? listen.toggle() : listen.play(i, visible);

  const save = () => {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([feedbackJson(votes, every.map(i => ({ id: i.id, title: i.title, source: i.by, category: STAGES[i.song].name })))], { type: 'application/json' }));
    link.download = 'lull-music-votes.json';
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(link.href), 10000);
  };

  const hearts = (of: Item) => <>{VOTES.map(([v, word]) => {
    const on = votes.get(of.id)?.vote === v, Icon = FACE[v];
    return <button key={v} className={'music-vote' + (on ? ' on' : '')} aria-label={`${word} ${of.title}`} aria-pressed={on} title={word} onClick={() => vote(of, v)}><Icon on={on} /></button>;
  })}</>;

  return <dialog ref={root} className="music" aria-label="All the music" onCancel={e => { e.preventDefault(); onClose?.(); }}
    onClose={e => onClose ? onClose() : e.currentTarget.showModal() /* a second Escape always closes; alone, the page stays */}
    onKeyDown={e => {
      e.stopPropagation();
      const on = e.target as HTMLElement;
      if (e.ctrlKey || e.metaKey || e.altKey || on.matches('input')) return;
      const key = e.key.toLowerCase();
      if (key === ' ' && on.closest('button')) return;
      if (key === ' ') listen.toggle();
      else if (key === 'arrowright') listen.seek(listen.audio.currentTime + 10);
      else if (key === 'arrowleft') listen.seek(listen.audio.currentTime - 10);
      else if (key === 'n') listen.step(1);
      else if (key === 'p') listen.step(-1);
      else if (key === 'l' && item) vote(item, 'Love');
      else return;
      e.preventDefault();
    }}>
    <div className="music-scroll" ref={list} tabIndex={-1}>
      <header>
        <h1>All the music</h1>
        <p>{all ? `${recordings.length} pieces in ${all.length} songs, ${Math.floor(minutes(recordings) / 60)} h ${minutes(recordings) % 60} min. ${recordings.filter(i => votes.get(i.id)?.heard).length} heard.` : failed ? 'The list of music could not be loaded. Open this page again when you are online.' : 'Loading…'}</p>
        {onClose && <button className="music-close" aria-label="Close" onClick={onClose}><Close /></button>}
      </header>
      <nav aria-label="Songs">
        <button aria-pressed={!filter.song} onClick={() => change({ song: '' })}>All songs</button>
        {all?.map(s => <button key={s.id} aria-pressed={filter.song === s.id} onClick={() => change({ song: s.id })}>{s.name}</button>)}
      </nav>
      <main>
        <div className="music-filter" role="group" aria-label="Show">
          {MAKERS.map(([m, name]) => <button key={name} aria-pressed={filter.maker === m} onClick={() => change({ maker: m })}>{name}</button>)}
          <button aria-pressed={filter.loved} onClick={() => change({ loved: !filter.loved })}>Loved</button>
          <button disabled={!votes.size} onClick={save}>Save my votes</button>
        </div>
        {!volume && <p role="status">The volume is at zero in Settings.</p>}
        {unsaved && <p role="alert">This device does not keep votes. Use “Save my votes” before you leave.</p>}
        {shown && !shown.length && <p role="status">{filter.loved ? 'Nothing loved here yet. Tap a heart beside a piece.' : 'Nothing here. Choose “All songs” or “Everything”.'}</p>}
        {shown?.map(s => <section key={s.id} aria-label={s.name} style={{ '--tint': STAGES[s.id].look.palette[3] } as CSSProperties}>
          <div className="music-song">
            <h2>{s.name}</h2>
            <p>{s.world}{s.pieces.length > 0 && `, ${s.pieces.length} pieces, ${minutes(s.pieces)} min`}</p>
            {s.pieces.length > 0 && <button className="music-all" aria-label={'Play all of ' + s.name} onClick={() => listen.play(s.pieces[0], s.pieces)}><Play />Play all</button>}
          </div>
          <ul>{s.pieces.map(i => {
            const on = item?.id === i.id, r = votes.get(i.id);
            return <li key={i.id} aria-current={on || undefined} className={r?.vote === 'Pass' ? 'passed' : undefined}>
              <button className="music-piece" aria-label={`${on && busy ? 'Pause' : 'Play'} ${i.title}, ${i.by}, ${clock(i.seconds)}`} onClick={() => tap(i)}>
                {on && busy ? <Pause /> : <Play />}<span>{i.title}<small>{i.by.replace(/^.* by /, '')}</small></span><time>{clock(i.seconds)}</time>
              </button>
              {hearts(i)}
            </li>;
          })}</ul>
          {s.animals.length > 0 && <div className="music-animals"><h3>One animal alone</h3>
            {s.animals.map(a => <p key={a.name}><span>{a.name}</span>{a.items.map(i => <button key={i.id} aria-label={`${item?.id === i.id && busy ? 'Pause' : 'Play'} ${i.title}`}
              aria-pressed={item?.id === i.id} onClick={() => tap(i)}>{capital(i.id.split(':')[3])}</button>)}</p>)}
          </div>}
        </section>)}
      </main>
    </div>
    <footer className={item ? 'on' : ''}>
      {item ? <>
        <div className="music-now"><p aria-live="polite">{item.title}<small>{status === 'loading' ? 'Getting it ready…' : status === 'error' ? 'This piece could not be played. Tap play to try again.' : item.by}</small></p>{hearts(item)}</div>
        <Scrub listen={listen} item={item} />
        <div className="music-keys">
          <button className="music-loop" aria-pressed={loop} onClick={() => setLoop(!loop)}>Repeat</button>
          <button aria-label="Previous" onClick={() => listen.step(-1)}><Skip back /></button>
          <button className="music-play" aria-label={busy ? 'Pause' : 'Play'} onClick={() => listen.toggle()}>{busy ? <Pause /> : <Play />}</button>
          <button aria-label="Next" onClick={() => listen.step(1)}><Skip /></button>
          <span />
        </div>
      </> : <p>Tap a piece to hear it.<small className="music-hint">Space plays and pauses, ← → jump 10 seconds, N next, P previous, L love.</small></p>}
    </footer>
  </dialog>;
}
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
