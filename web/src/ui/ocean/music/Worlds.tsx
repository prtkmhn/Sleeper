import { useMemo, useState } from 'react';
import { forgetSong } from '../../../state/compose';
import { autoPick, heardSong, startAuto, useSession } from '../../../state/session';
import { stageFor } from '../../../core/stage';
import { settings, useSettings } from '../../../state/store';
import { useRide } from '../../ride/kit';
import { Sheet, Word } from '../kit';
import { SongRow } from './SongRow';
import { guestSongs } from '../../../core/guests';
import { oldSongs, realSongs } from '../../../core/real';
import { worldSongs } from './more-songs';
import { AddSong, OwnTools } from './AddSong';
import { yours } from './lists';
import { useOwnFiles } from '../../../state/own-songs';

/** More songs: a new one from your words, the long journey, what the day wants, and then the songs of every world. */
export function Worlds() {
  const { go, tool, song, close, say } = useRide(), s = useSession(), { auto } = useSettings(), worlds = useMemo(worldSongs, []), [, setGone] = useState(0), files = useOwnFiles(), mine = yours(), day = autoPick(s), now = heardSong(s);
  // The first touch plays it, so you can listen around; the second one takes you back into the water with it.
  const play = (id: string) => { if (id === now && s.playing) close(); else song(id); };
  return <Sheet title="More songs" door="music" scroll more={[{ label: 'All music', onClick: () => go('all') }, { label: 'Loved', onClick: () => go('loved') }]}>
    <div className="song-ways">
      <Word onClick={() => go('words')} small="Say what you wish for">A new song from your words</Word>
      <Word onClick={() => go('mood')} small="Four faces, or a few words">How do you feel?</Word>
      <Word on={auto} onClick={() => { if (auto) settings.set({ auto: false }); else { startAuto(); say(`${day.why}: ${stageFor(day.mode)?.name ?? 'the song'} for now.`); } }} small={auto ? `On. Now: ${stageFor(day.mode)?.name ?? ''}` : 'It picks for the hour and the weather'}>Let the day choose</Word>
      <Word onClick={() => tool('journey')} small="One long song, from the first cells to you">Journey of Life</Word>
    </div>
    <section className="song-world" aria-label="Yours"><h3 className="ocean-part">Yours</h3><ul>{mine.map((x) => <SongRow key={x.id} song={x} now={s.modeId} onSong={play} {...(!files.some((f) => f.id === x.id) && { onForget: (id: string) => { forgetSong(id); setGone((n) => n + 1); say(`${x.name} is gone.`); } })}><OwnTools id={x.id} /></SongRow>)}</ul><AddSong /></section>
    {[...realSongs(), ...guestSongs(), ...worlds, ...oldSongs()].map((w) => <section key={w.world} className="song-world" aria-label={w.name}><h3 className="ocean-part">{w.name}</h3><ul>{w.songs.map((x) => <SongRow key={x.id} song={x} now={now} onSong={play} />)}</ul></section>)}
  </Sheet>;
}
