import type { attach } from './controls';
import { musician, type Ensemble } from './players';
import { STAGE_WORLDS, WORLD_NAME } from '../../core/stage';

export function PlayerDock({world,c,volume,tools,map,mood,dive}:{
  world: Ensemble|null; c?:ReturnType<typeof attach>; volume:number; tools():void; map():void; mood():void; dive(id:string):void;
}) {
  return <nav className="player-dock" aria-label="Conduct the orchestra">
    <button onClick={tools}>Tools</button>
    <button onClick={mood}>Describe a mood</button>
    <button onClick={map}>Ocean map</button>
    {STAGE_WORLDS.map(id=><button key={id} onClick={()=>dive(id)}>Dive into {WORLD_NAME[id]}</button>)}
    <button onClick={()=>c?.accent()}>Play a note</button>
    <button onClick={()=>c?.volume(volume-.05)}>Volume down</button>
    <button onClick={()=>c?.volume(volume+.05)}>Volume up</button>
    <button onClick={()=>c?.tempo(c.scale-.05)}>Slower</button>
    <button onClick={()=>c?.tempo(c.scale+.05)}>Faster</button>
    {world?.groups.map((_,i)=>{
      const {label,scenery}=musician(world,i);
      if(scenery) return null;
      const change=(delta:number)=>c?.partAction(i,'swell',(c.levels.get(i)??0)+delta);
      return <fieldset key={i}>
        <legend>{label}</legend>
        <button onClick={()=>c?.partAction(i,'cue')}>Cue</button>
        <button aria-pressed={c?.solo===i} onClick={()=>c?.partAction(i,'solo')}>Solo</button>
        <button aria-pressed={c?.muted.has(i)} onClick={()=>c?.partAction(i,'mute')}>Mute</button>
        <button onClick={()=>change(-.2)}>Softer</button>
        <button onClick={()=>change(.2)}>Louder</button>
      </fieldset>;
    })}
  </nav>;
}
