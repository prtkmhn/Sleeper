import { useEffect, useState } from 'react';

/** The whole instrument, in the order it is taught. The water suggests the first one you have not used yet. */
export const STEPS = [
  { id:'tap', cls:'tap', text:'Tap an animal' },
  { id:'lead', cls:'draw', text:'Lead it to a light' },
  { id:'tide', cls:'side', text:'Slide the tide' },
  { id:'swipe', cls:'flick', text:'Swipe to change songs' },
] as const;
/** What else the water can do, whispered one at a time once the basics are known. */
export const MORE_STEPS = [
  {id:'gather',text:'Hold the water to call everyone'},
  {id:'wide',text:'Pinch to see more of the sea'},
  {id:'trick',text:'Flick an animal up'},
  {id:'pair',text:'Lead one animal to another'},
  {id:'scatter',text:'Swipe down through a shoal'},
  {id:'hush',text:'Press two fingers to calm the sea'},
  {id:'free',text:'Lead it off the side to set it free'},
  {id:'waterLine',text:'Rest, then draw'},
  {id:'map',text:'Spread two fingers for the ocean map'},
  {id:'swim',text:'Tap the water twice to swim there'},
] as const;
/** Version 2: the fingers zoom, and the map has its own button. */
export const ZOOM_STEP = {id:'closer',text:'Spread to go closer'} as const;
export const CLOSE_STEPS = [
  {id:'feature',text:'Tap for a phrase'},
  {id:'solo',text:'Hold to solo'},
  {id:'lead',text:'Drag to play'},
  {id:'trick',text:'Flick up for tricks'},
  {id:'choir',text:'Circle for harmony'},
  {id:'duet',text:'Tap their partner'},
  {id:'tune',text:'Rest, then draw'},
  {id:'next',text:'Swipe between animals'},
  {id:'back',text:'Pinch to return'},
] as const;
export type Step = (typeof STEPS | typeof MORE_STEPS | typeof CLOSE_STEPS)[number]['id'] | typeof ZOOM_STEP.id;

export function GhostGuide({ onDone }: { onDone: () => void }) {
  const steps = STEPS;
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = window.setTimeout(() => (i + 1 < steps.length ? setI(i + 1) : onDone()), 2450);
    return () => window.clearTimeout(t);
  }, [i, steps.length, onDone]);
  const s = steps[i];
  return (
    <div className="ghost" onClick={() => (i + 1 < steps.length ? setI(i + 1) : onDone())} role="dialog" aria-label="How to use the water">
      <div className={`ghost-stage g-${s.cls}`} key={i}>
        {s.cls === 'draw' && <svg className="g-path" viewBox="0 0 200 200"><path d="M30 120 C 60 60, 90 160, 120 90 S 170 70, 180 110" /></svg>}
        <i className="g-finger"><b /></i>
      </div>
      <p className="ghost-text" key={`t${i}`}>{s.text}</p>
      <div className="ghost-dots">{steps.map((_, k) => <b key={k} className={k === i ? 'on' : ''} />)}</div>
      <button className="glass" onClick={(e) => { e.stopPropagation(); onDone(); }}>Got it</button>
    </div>
  );
}
// ---------------------------------------------------------------- the name card

export function ZoneCard({ name, feel, line, stamp }: { name: string; feel: string; line?: string; stamp: number }) {
  if (!stamp) return null;
  return (
    <div className={`zone ${line ? 'era' : ''}`} key={stamp} aria-live="polite">
      <i />
      <h2>{name}</h2>
      <p>{feel}</p>
      {line && <blockquote>{line}</blockquote>}
    </div>
  );
}

/** A world picked on the ocean map: every song that lives there and why, and a way to grow another from them. */
export function WorldCard({ name, songs, current, onPick, onGrow, onDive, onClose }: {
  name: string; songs: { id: string; name: string; why: string }[]; current: string;
  onPick: (id: string) => void; onGrow: () => void; onDive: () => void; onClose: () => void;
}) {
  return (
    <section className="world-card" aria-label={`${name}: ${songs.length} soundscapes`}>
      <header>
        <h2>{name}</h2>
        <p>{songs.length} soundscapes live here</p>
        <button type="button" className="wc-x" aria-label="Close" onClick={onClose}>×</button>
      </header>
      <ol>
        {songs.map((s) => (
          <li key={s.id}>
            <button type="button" className={s.id === current ? 'on' : ''} onClick={() => onPick(s.id)}>
              <b>{s.name}</b><span>{s.why}</span>
            </button>
          </li>
        ))}
      </ol>
      <footer>
        <button type="button" onClick={onGrow}>Grow another from these</button>
        <button type="button" className="go" onClick={onDive}>Dive in</button>
      </footer>
    </section>
  );
}
