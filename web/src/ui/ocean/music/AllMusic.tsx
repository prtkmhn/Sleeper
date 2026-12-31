import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { OCEAN_SONGS, stageFor } from '../../../core/stage';
import { modeById } from '../../../core/modes';
import { REAL, realSongs } from '../../../core/real';
import { heardSong, isNever, setNever, useSession } from '../../../state/session';
import { useSettings } from '../../../state/store';
import { saveVotes, type Listen } from '../../music/listen';
import { clock, minutes, type Item } from '../../music/pieces';
import { Glyph } from '../../ride/glyphs';
import { guess, useRide, useUnit } from '../../ride/kit';
import { Animal, Piece, usePieces } from '../../ride/pages/All';
import { Bow, Sheet } from '../kit';
import { SongRow } from './SongRow';
import { ownSongs, worldSongs, type SongLine } from './more-songs';

/** What you hear now, how far it is, and the way through it. */
function Now({ listen, item, busy }: { listen: Listen; item: Item; busy: boolean }) {
  const [at, setAt] = useState(0), pulled = useRef<number | null>(null), [pull, setPull] = useState<number | null>(null), wide = Math.round(Math.min(300 * useUnit(), guess().x1 - 130));
  useEffect(() => { const { audio } = listen, tell = () => setAt(listen.status === 'loading' ? 0 : audio.currentTime); tell(); audio.addEventListener('timeupdate', tell); return () => audio.removeEventListener('timeupdate', tell); }, [listen, item]);
  const now = pull ?? Math.min(1, at / item.seconds);
  return <div className="now-plays"><button type="button" aria-label={`${busy ? 'Pause' : 'Play'} ${item.title}`} onClick={() => listen.toggle()}><Glyph name={busy ? 'pause' : 'play'} size={32} /></button>
    <Bow name="Place in the piece" value={now} wide={wide} says={`${clock(now * item.seconds)} of ${clock(item.seconds)}`} onChange={(v) => { pulled.current = v; setPull(v); }} onDone={() => { if (pulled.current !== null) listen.seek(pulled.current * item.seconds); pulled.current = null; setPull(null); }} /></div>;
}
/** The recordings of a page, as many as fit and more as you go down. */
function Pieces({ of }: { of: ReturnType<typeof usePieces> }) {
  const { all, failed, votes, loop, many, listen, item, status, end, lines, hand } = of;
  return <>{!all && <p className="page-note" role="status">{failed ? 'The list could not be loaded. Come back when you are online.' : 'One moment'}</p>}
    <ul className="piece-list">{lines.slice(0, many).map((l) => 'item' in l
      ? <Piece key={l.item.id} item={l.item} shape={all!.shapes.get(l.item.id)!} on={item?.id === l.item.id} status={item?.id === l.item.id ? status : undefined} vote={votes.get(l.item.id)?.vote} loop={item?.id === l.item.id && loop} listen={listen} hand={hand} />
      : <Animal key={l.items[0].id} {...l} open={item} status={status} votes={votes} loop={loop} listen={listen} hand={hand} />)}{many < lines.length && <li ref={end} className="piece" aria-hidden="true" />}</ul></>;
}
const WHO = [['', 'Everything', 'All'], ['person', 'Made by people', 'People'], ['chatgpt', 'Made by ChatGPT', 'ChatGPT'], ['animal', 'One animal alone', 'Animals']] as const;

/** Every recording in the app, each alone, while your song waits. Love, never, a word about it: all of it stands on the one that is open. */
export function AllMusic() {
  const p = usePieces(), { sheet } = useRide(), { all, filter, show, votes, unsaved, many, listen, item, busy, list, lines, every, tapes, volume } = p, open = (page: 'listen' | 'energy' | 'feel') => { listen.stop(); sheet(page); };
  return <Sheet title="All music" door="music" more={[{ label: 'Your files', onClick: () => open('listen') }, { label: 'Your day', onClick: () => open('energy') }, { label: 'How is it?', onClick: () => open('feel') }, ...(votes.size ? [{ label: 'Save votes', onClick: () => { void saveVotes(votes, every); } }] : [])]}>{(box) => <>
    <div className="all-top" style={{ top: box.y0 - 8 * box.u } as CSSProperties}>
      <div className="ocean-also" role="group" aria-label="Show">{WHO.map(([id, long, short]) => <button key={short} type="button" aria-label={long} aria-pressed={filter.maker === id && !filter.loved} onClick={() => show({ maker: id, loved: false })}>{short}</button>)}<button type="button" aria-label="Only what you love" aria-pressed={filter.loved} onClick={() => show({ loved: !filter.loved })}>Loved</button></div>
      {item ? <Now listen={listen} item={item} busy={busy} /> : <label className="all-song"><span className="picker-sr-only">Song</span><select value={filter.song} onChange={(e) => show({ song: e.target.value })}><option value="">Every song</option>{all?.songs.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select><Glyph name="chevron-down" size={20} /></label>}
    </div>
    <div ref={list} className="pieces plain" tabIndex={-1} style={{ top: box.y0 + (box.h < 480 ? 84 : 96) * Math.max(1, box.u) }}>
      {!volume && <p className="page-note" role="status">The volume is at zero.</p>}
      {unsaved && <p className="page-note" role="alert">This device does not keep votes. Touch Save votes before you leave.</p>}
      {all && !lines.length && <p className="page-note" role="status">{filter.loved ? 'Nothing loved here yet. Touch a heart beside a piece.' : 'Nothing here. Touch All to see everything.'}</p>}
      <Pieces of={p} />
      {tapes.length > 0 && many >= lines.length && <p className="page-note pieces-count">{tapes.length} {tapes.length === 1 ? 'recording' : 'recordings'}, {Math.floor(minutes(tapes) / 60) > 0 && `${Math.floor(minutes(tapes) / 60)} h `}{minutes(tapes) % 60} min. {tapes.filter((i) => votes.get(i.id)?.heard).length} heard.</p>}
    </div></>}</Sheet>;
}

/** What you gave a heart: songs, and single recordings. */
export function Loved() {
  const p = usePieces({ loved: true }), { song, close, say, title, favorite, onFavorite } = useRide(), s = useSession(), { favorites } = useSettings(), { list, lines, item, listen, busy } = p;
  // The hearts stay in their places while you are here, also the ones you take back.
  const [songs] = useState(() => { const known = new Map<string, SongLine>([...OCEAN_SONGS.map((id): SongLine => ({ id, name: stageFor(id)!.name, why: '' })), ...realSongs().flatMap((w) => w.songs), ...worldSongs().flatMap((w) => w.songs), ...ownSongs()].map((x) => [x.id, x])); return favorites.filter((k) => k.startsWith('m:')).flatMap((k) => { const x = known.get(k.slice(2)); return x ? [x] : []; }); });
  const all = [...OCEAN_SONGS, ...REAL.map((r) => r.id)], nameOf = (id: string) => stageFor(id)?.name ?? modeById(id).name, now = heardSong(s);
  const [never, setNevers] = useState(() => all.filter(isNever)), refuse = (id: string, on: boolean) => { setNever(id, on); setNevers(all.filter(isNever)); say(on ? `${nameOf(id)} never plays again.` : `${nameOf(id)} may play again.`); };
  const play = (id: string) => { listen.stop(); if (id === now && s.playing) close(); else song(id); };
  return <Sheet title="Loved" door="music" more={[{ label: favorite ? `${title} is loved` : `Love ${title}`, on: favorite, onClick: onFavorite }, ...(all.includes(now) ? [{ label: `Never play ${nameOf(now)}`, onClick: () => refuse(now, true) }] : [])]}>{(box) => <>
    {item && <div className="all-top" style={{ top: box.y0 - 10 * box.u }}><Now listen={listen} item={item} busy={busy} /></div>}
    <div ref={list} className="pieces plain" tabIndex={-1} style={{ top: box.y0 + (item ? 48 : 0) * Math.max(1, box.u) }}>
      {songs.length > 0 && <ul className="song-world">{songs.map((x) => <SongRow key={x.id} song={x} now={now} onSong={play} />)}</ul>}
      {!songs.length && !lines.length && p.all && <p className="page-note">Nothing here yet. Touch a heart, and it comes here.</p>}
      {lines.length > 0 && <><h3 className="ocean-part">Recordings</h3><Pieces of={p} /></>}
      {never.length > 0 && <><h3 className="ocean-part">Never again</h3><ul className="song-world">{never.map((id) => <li key={id} className="song-row"><button type="button" className="ocean-word" onClick={() => refuse(id, false)}><b>{nameOf(id)}</b><small>Touch it, and it may play again.</small></button></li>)}</ul></>}
    </div></>}</Sheet>;
}
