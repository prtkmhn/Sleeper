import { useEffect, useRef, useState } from 'react';
import { stageFromSearch } from '../ui/sounds';
import { CAST, KIND } from '../world/ocean/kinds';
import { INSTRUMENTS } from '../world/ocean/ensemble';
import type { World } from '../world';
import './studio.css';

export default function Exhibit() {
  const requested = stageFromSearch(location.search)?.id;
  const id = requested && Object.hasOwnProperty.call(CAST, requested) ? requested : 'focus';
  const slot = Number(new URLSearchParams(location.search).get('inspect'));
  const band = Number.isInteger(slot) && slot >= 0 && slot <= 3 ? slot : 0;
  const animal = KIND[CAST[id][band].kind];
  const canvas = useRef<HTMLCanvasElement>(null);
  const [status, tell] = useState('Preparing the model…');
  const view = useRef({ band, angle: 1.57, speed: 1, zoom: 1, ready() { tell(''); } });
  const drag = useRef(0);
  useEffect(() => {
    let active = true, world: World | undefined;
    const visibility = () => document.hidden ? world?.stop?.() : world?.start?.();
    const start = async () => {
      const { createOcean } = await import('../world/ocean');
      if (!active || !canvas.current) return;
      world = await createOcean(canvas.current, { scene: { mode: id }, exhibit: view.current });
      if (!active) { world.destroy(); return; }
      visibility();
    };
    void start().catch(() => tell('This view needs WebGL 2.'));
    document.addEventListener('visibilitychange', visibility);
    return () => { active = false; world?.destroy(); document.removeEventListener('visibilitychange', visibility); };
  }, [id]);
  return <main className="studio exhibit">
    <header><a href={'/?studio&sea='+id}>Studio</a><span>{INSTRUMENTS[band]}</span></header>
    <h2>{animal.name}</h2>
    <canvas ref={canvas} aria-label={animal.name} onPointerDown={e=>{
      drag.current = e.clientX; e.currentTarget.setPointerCapture(e.pointerId);
    }} onPointerMove={e=>{
      if(!e.currentTarget.hasPointerCapture(e.pointerId)) return;
      view.current.angle += (e.clientX-drag.current)*.015; drag.current=e.clientX;
    }}/>
    <p role="status">{status || 'Drag to rotate'}</p>
    <nav aria-label="View angle">{['Tail','Side','Face'].map((n,i)=><button key={n} onClick={()=>{view.current.angle=i*Math.PI/2;}}>{n}</button>)}</nav>
    <label>Size<input type="range" min=".4" max="2" step=".05" defaultValue="1" onChange={e=>{view.current.zoom=e.target.valueAsNumber;}}/></label>
    <label>Speed<input type="range" min=".15" max="1.5" step=".05" defaultValue="1" onChange={e=>{view.current.speed=e.target.valueAsNumber;}}/></label>
  </main>;
}
