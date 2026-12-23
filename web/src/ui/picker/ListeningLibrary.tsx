import { useEffect, useMemo, useRef, useState } from 'react';
import { Preview, type Status } from '../../audio/preview';
import { engines, feedbackJson, imported, readFeedback, recordings, STORAGE, withReview, type Track } from '../../core/auditions';
import { useSession } from '../../state/session';
import { useSettings } from '../../state/store';
import { Pause, Play } from '../icons';
import { Sheet } from '../Sheet';
import { Slide } from '../water/Slide';
import './listening.css';

const clock = (s: number) => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');

function Scrub({ preview, volume }: { preview: Preview; volume: number }) {
  const [time, setTime] = useState(preview.time);
  const duration = preview.duration;
  useEffect(() => {
    setTime(preview.time);
    if (preview.status !== 'playing') return;
    const timer = window.setInterval(() => setTime(preview.time), 250);
    return () => clearInterval(timer);
  }, [preview, preview.status]);
  if (!duration || !Number.isFinite(duration)) return null;
  return <div className="listen-seek">
    <span>{clock(time)}</span>
    <Slide name="Seek preview" value={time} max={duration} step={.5} onChange={v => {
      preview.seek(v, volume);
      setTime(preview.time);
    }} />
    <span>{clock(duration)}</span>
  </div>;
}

// Timers, pauses and alarms take precedence over an audition.
function SessionGuard({ preview }: { preview: Preview }) {
  const { playing, endingAt, alarmFiredDay, onBreak } = useSession();
  useEffect(() => {
    const pause = () => { if (preview.track) preview.pause(); };
    const hide = () => { if (document.hidden) pause(); };
    document.addEventListener('visibilitychange', hide);
    window.addEventListener('pagehide', pause);
    return () => {
      document.removeEventListener('visibilitychange', hide);
      window.removeEventListener('pagehide', pause);
      pause();
    };
  }, [preview, playing, endingAt, alarmFiredDay, onBreak]);
  return null;
}

function download(json: string) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
  link.download = 'lull-feedback.json';
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}

export function ListeningLibrary({ onBack, onClose }: { onBack(): void; onClose(): void }) {
  const { volume } = useSettings();
  const upload = useRef<HTMLInputElement>(null);
  const [clips, setClips] = useState<Track[]>();
  const [files, setFiles] = useState<Track[]>([]);
  const [feedback, setFeedback] = useState(readFeedback);
  const [unsaved, setUnsaved] = useState(false);
  const [source, setSource] = useState('');
  const [category, setCategory] = useState('');
  const [filter, setFilter] = useState('All');
  const [blind, setBlind] = useState(false);
  const [current, setCurrent] = useState<{ status: Status; track: Track }>();
  const [preview] = useState(() => new Preview((status, track) => {
    setCurrent({ status, track });
    if (status === 'playing' && volume > 0) setFeedback(old => withReview(old, track.id));
  }));

  useEffect(() => {
    const request = new AbortController();
    fetch(import.meta.env.BASE_URL + 'auditions/index.json', { signal: request.signal })
      .then(response => response.json()).then(recordings)
      .then(list => { if (!request.signal.aborted) setClips(list); })
      .catch(() => { if (!request.signal.aborted) setClips([]); });
    return () => { request.abort(); preview.clear(); };
  }, [preview]);

  useEffect(() => {
    if (!feedback.size) return;
    try { localStorage.setItem(STORAGE, JSON.stringify(Object.fromEntries(feedback))); }
    catch { setUnsaved(true); }
  }, [feedback]);

  const tracks = useMemo(() => {
    const list = [...files, ...(clips ?? []), ...engines];
    if (blind) for (let i = list.length - 1; i > 0; --i) {
      const j = Math.floor(Math.random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }, [files, clips, blind]);

  const visible = tracks.filter(track => {
    const entry = feedback.get(track.id);
    return (!source || track.source === source) && (!category || track.category === category) &&
      (current?.track === track || filter === 'All' || (filter === 'Unheard' ? !entry?.heard : entry?.vote === filter));
  });
  const reset = () => { preview.clear(); setCurrent(undefined); };
  const stop = current?.status === 'playing' || current?.status === 'loading';
  const heard = tracks.filter(t => feedback.get(t.id)?.heard).length;
  return <Sheet title="Listening library" onBack={onBack} backLabel="Back to Sounds" onClose={onClose}
    right={current && { label: stop ? 'Pause' : 'Play', name: stop ? 'Pause preview' : 'Play preview',
      icon: stop ? <Pause /> : <Play />, onClick: () => void preview.toggle(current.track, volume) }}>
    <SessionGuard preview={preview} />
    <div className="listen">
      <div className="listen-tools">
        <span>{heard} of {tracks.length} heard</span>
        <button className={blind ? 'word on' : 'word'} aria-pressed={blind} onClick={() => {
          reset(); setSource(''); setCategory(''); setBlind(!blind);
        }}>Blind mode</button>
      </div>
      {blind ? <p className="hint">Shuffled with names hidden. Turn off blind mode to reveal them.</p> :
        <div className="listen-filters">
          <select aria-label="Source" value={source} onChange={e => { reset(); setSource(e.target.value); setCategory(''); }}>
            <option value="">All sources</option>
            {[...new Set(tracks.map(t => t.source))].map(s => <option key={s}>{s}</option>)}
          </select>
          <select aria-label="Category" value={category} onChange={e => { reset(); setCategory(e.target.value); }}>
            <option value="">All categories</option>
            {[...new Set(tracks.filter(t => !source || t.source === source).map(t => t.category))].map(c => <option key={c}>{c}</option>)}
          </select>
        </div>}
      <div className="listen-tools" role="group" aria-label="Listening history">
        {['All', 'Unheard', 'Love', 'Pass'].map(key =>
          <button key={key} className={key === filter ? 'word on' : 'word'} aria-pressed={key === filter}
            onClick={() => { reset(); setFilter(key); }}>{key}</button>)}
      </div>
      <div className="listen-tools">
        <input hidden ref={upload} type="file" multiple accept="audio/*" onChange={e => {
          const fresh = Array.from(e.target.files ?? [], imported);
          if (!fresh.length) return;
          const merged = new Map([...fresh, ...files].map(t => [t.id, t]));
          reset(); setFiles([...merged.values()]); setCategory(''); setSource(blind ? '' : 'My files'); setFilter('All');
          e.target.value = '';
        }} />
        <button className="word" onClick={() => upload.current?.click()}>Add files</button>
        <button className="word" disabled={!feedback.size} onClick={() => download(feedbackJson(feedback, tracks))}>Export feedback</button>
      </div>
      {files.length > 0 && <p className="hint">Private files play at reduced volume and stay on this device. Add them again after leaving. Exports omit private filenames.</p>}
      {unsaved && <p role="alert">Storage unavailable. Export before closing to keep your votes.</p>}
      {!volume && <p className="hint">Volume is off in Settings.</p>}
      {!clips && <p role="status">Loading recordings…</p>}
      {clips?.length === 0 && <p role="status">Recordings unavailable. Try an engine preview or your own files.</p>}
      {!visible.length && <p className="hint">No matches. Try another filter.</p>}
      <ul>
        {visible.map(track => {
          const selected = current?.track === track;
          const title = blind ? 'Track ' + (tracks.indexOf(track) + 1) : track.title;
          const entry = feedback.get(track.id);
          const action = selected && stop ? 'Pause' : 'Play';
          return <li key={track.id} aria-current={selected}>
            <button className="listen-title" aria-label={action + ' ' + title} onClick={() => void preview.toggle(track, volume)}>
              {selected && stop ? <Pause /> : <Play />}
              <span>{title}
                <small>{!blind && track.source + ' · ' + track.category + ' · '}{entry?.heard ? 'Heard' : 'Unheard'}</small>
              </span>
            </button>
            {(['Love', 'Pass'] as const).map(vote => <button key={vote} aria-label={vote + ' ' + title}
              className={entry?.vote === vote ? 'word on' : 'word'} aria-pressed={entry?.vote === vote}
              onClick={() => setFeedback(old => withReview(old, track.id, vote))}>{vote}</button>)}
            {selected && <>
              {current.status === 'loading' && <small role="status">Preparing preview…</small>}
              {current.status === 'error' && <small role="alert">Couldn’t play this track. Try another or tap to retry.</small>}
              <Scrub preview={preview} volume={volume} />
              {!blind && <small>
                {[track.credit, track.license].filter(Boolean).join(' · ')}
                {track.sourceUrl && <> <a href={track.sourceUrl} rel="noreferrer" target="_blank">Source</a></>}
              </small>}
            </>}
          </li>;
        })}
      </ul>
    </div>
  </Sheet>;
}
