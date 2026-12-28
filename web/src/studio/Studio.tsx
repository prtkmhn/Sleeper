import { Comparisons } from './Comparisons';
import { useState, type CSSProperties } from 'react';
import { OCEAN_SONGS, stageFor } from '../core/stage';
import { oceanMode, worldSongs } from '../core/worlds';
import { modeById } from '../core/modes';
import { CAST, KIND } from '../world/ocean/kinds';
import { INSTRUMENTS, skyWorld } from '../world/ocean/ensemble';
import './studio.css';
import openings from './openings.csv?raw';

// Rebuild this report with node --import tsx scripts/live-voices.ts 15 > src/studio/openings.csv
const [columns,...rows] = openings.trim().split('\n').map(row=>row.split(','));
const starts = new Map(rows.map(row=>[row[0],row]));

function Arrow() { return <svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12"><path d="M1 11 11 1 M2 1h9v9" fill="none" stroke="currentColor" strokeWidth="1.4"/></svg>; }
const seaId = new URLSearchParams(location.search).get('sea') ?? '';
const songs = worldSongs().flatMap(group => group.songs);
const groups = ['All', 'Water', 'Sky', 'Deep'] as const;
const deep = new Set(['sleep','lullaby','hibernation','odyssey','fire']);
const waters = (id: string) => skyWorld(id) ? 'Sky' : deep.has(id) ? 'Deep' : 'Water';
const exercises = [
  ['music','Music','Swipe through several songs. The last title should settle and start once.'],
  ['sound','Animals','Move one player. Hold to hear that part alone, then release to restore your mix.'],
  ['nature','Nature','Compare rain, wind and stream separately with noise off. Listen for hiss and repeated edges.'],
  ['noise','Noise','Compare the colours without changing the volume. Start low.'],
  ['timer','Sunset','Set a timer. Change worlds and confirm the countdown continues.'],
  ['settings','Accessibility','Check text size, names and motion preferences. Return to the sea and reopen.'],
];

export default function Studio() {
  const [group, filter] = useState<typeof groups[number]>('All');
  const [id, choose] = useState(OCEAN_SONGS.includes(seaId) ? seaId : 'lullaby');
  const [song, select] = useState(songs[0].id);
  const mode = oceanMode(modeById(song)), o = mode.orchestra;
  const instruments = new Set(['strings', o.melody]);
  if (mode.layers.arp > 0) instruments.add(o.arp);
  if (o.sparkle !== 'none') instruments.add(o.sparkle);
  const stage = stageFor(id)!;
  const sea = '/?ocean&mode='+id;
  const colors = stage.look.palette;
  return <main className="studio" style={{'--sea':colors[1],'--glint':colors[2]} as CSSProperties}>
    <header><i>Lull</i><span>Studio · Preview</span></header>
    <section>
      <small>01　/　Worlds</small>
      <h1>{stage.name}</h1>
      <p>{stage.line}</p>
      <a className="swim" href={sea}>Swim here <span><Arrow/></span></a>
      <a href={sea+'&measure'}>Measure this swim</a>
      <nav aria-label="Filter worlds">{groups.map(g=><button key={g} aria-pressed={group===g} onClick={()=>{
        filter(g);
        if(g!=='All' && waters(id)!==g) choose(OCEAN_SONGS.find(i=>waters(i)===g)!);
      }}>{g}</button>)}</nav>
      <div className="studio-places">{OCEAN_SONGS.filter(i=>group==='All'||waters(i)===group).map(i=>{
        const w=stageFor(i)!;
        return <button key={i} aria-pressed={i===id} onClick={()=>choose(i)}>
          <span style={{background:'linear-gradient(170deg,'+w.look.palette.slice(0,3).reverse().join(',')+')'}}/>{w.name}
        </button>
      })}</div>
    </section>
    <section><small>02　/　{stage.name}</small><h2>Meet the players</h2>
      <p>Choose a companion for a closer look. Drag sideways to turn it and use the speed control to study its stroke.</p>
      {CAST[id].map((c,n)=><a className="entry" key={n} href={sea+'&inspect='+n}><strong>{KIND[c.kind].name}</strong><span>{INSTRUMENTS[n]}　<Arrow/></span></a>)}
    </section>
    <section><small>03　/　Listening room</small><h2>Hear what changes</h2>
      <p>Switch between the original, solo, mute and focus at the same point in the song. The live example uses its own piano. Lullaby uses experimental separation with audible quality concerns.</p>
      <a className="entry" href="/listen/"><strong>Compare the prototypes</strong><span>2 excerpts　<Arrow/></span></a>
      <p>These are comparison clips. The ocean preserves the stereo recordings and adjusts the accompaniment.</p>
      <label htmlFor="score">Explore the 85 live arrangements</label>
      <select id="score" value={song} onChange={e=>select(e.target.value)}>
        {worldSongs().map(g=><optgroup key={g.world} label={g.name}>{g.songs.map(i=><option key={i.id} value={i.id}>{i.name}</option>)}</optgroup>)}
      </select>
      <p>The counts show notes started by the score in a 15-second test. A player can rest during the opening. Added companions play separately.</p>
      {CAST[id].map((c,n)=>{
        const count = starts.get(song)?.[columns.indexOf(c.voice)];
        return <div key={n} className="entry"><strong>{INSTRUMENTS[n]}</strong>
          <span>{!instruments.has(c.voice) ? 'Added companion' : count === undefined ? 'In the score' : count === '0' ? 'Rests at first' : count + (count === '1' ? ' note' : ' notes')}</span></div>;
      })}
    </section>
    <Comparisons />
    <section><small>06　/　Review in {stage.name}</small><h2>Try it on your phone</h2>
      {exercises.map(([page,label,task])=><a key={page} className="entry exercise" href={sea+'&review='+page}><strong>{label}　<Arrow/></strong><span>{task}</span></a>)}
    </section>
    <footer>Preview only · Selecting a world opens it in Lull and updates your last visit on this device.</footer>
  </main>;
}
