import { useRef, useState } from 'react';

const studies = [
  { label: '04　/　Field recording', title: 'Rain on a window', files: ['window','shelter'], choices: ['Original','Softened'],
    note: 'The same 25 seconds at −30 LUFS. Compare the upper hiss and low rumble. This recording is only in the studio.' },
  { label: '05　/　Live arrangement', title: 'Ice Cave', files: ['ice-original','ice-focus'], choices: ['Ensemble','Piano focus'],
    note: 'A new 32-second study using Lull’s instruments. Switch between 8 and 24 seconds to hear the piano come forward while the other players make space. Both clips measure about −20 LUFS.' },
];

export function Comparisons() {
  const active = useRef<HTMLAudioElement | null>(null);
  return studies.map(study => <Comparison key={study.title} study={study} onPlay={el=>{
    if (active.current !== el) active.current?.pause();
    active.current = el;
  }}/>);
}

function Comparison({study,onPlay}: {study: typeof studies[number]; onPlay(el: HTMLAudioElement): void}) {
  const player = useRef<HTMLAudioElement>(null);
  const [choice, setChoice] = useState(0);
  const [failed, setFailed] = useState(false);
  function change(next: number) {
    const el = player.current;
    if (!el || next === choice) return;
    const position = el.ended ? 0 : el.currentTime;
    const resume = !el.paused;
    el.pause();
    setFailed(false);
    setChoice(next);
    el.src = '/field/' + study.files[next] + '.m4a';
    el.currentTime = position;
    if (resume) void el.play().catch(e => { if (e.name !== 'AbortError') setFailed(true); });
  }
  return <section>
    <small>{study.label}</small><h2>{study.title}</h2>
    <p>{study.note}</p>
    <nav aria-label={study.title+' comparison'}>
      {study.choices.map((name,i)=><button key={name} aria-pressed={choice===i} onClick={()=>change(i)}>{name}</button>)}
    </nav>
    <audio controls preload="none" aria-label={study.title} ref={player} src={'/field/'+study.files[0]+'.m4a'}
      onPlay={e=>onPlay(e.currentTarget)} onPlaying={()=>setFailed(false)} onError={()=>setFailed(true)} />
    {failed && <p role="alert">Audio unavailable. Try again with a connection.</p>}
    {study.files[0] === 'window' && <footer>Recorded by cori in 2008 · <a href="/field/CREDITS.md">Source and edits</a></footer>}
  </section>;
}
