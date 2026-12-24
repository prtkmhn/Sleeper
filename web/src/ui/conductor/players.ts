import type { World } from '../../world';
import type { Part } from '../../core/types';
import { stageFor } from '../../core/stage';
import { animalName } from '../fish';

export type Ensemble = World & {
  mute?(i: number, on: boolean, way?: readonly [number, number]): void;
  dim?(i: number, amount: number): void;
};

const SAID: Record<string,string> = { piano:'felt piano', synth:'soft pad', beat:'soft beat', bells:'melody' };

export function musician(world: World, i: number) {
  const g = world.groups[i] as World['groups'][number] & {
    species?: string; part?: Part; instrument?: string; label?: string; role?: string;
  };
  const part = g.part ?? g.voice;
  const species = g.species ?? g.id;
  // Every era of the Journey has its own animals for the same players.
  const cast = world.stage ? stageFor(world.stage)?.cast.find(c => c.species === species && c.part === part) : stageFor('journey')?.cast.find(c => c.part === part);
  const name = animalName(species);
  const instrument = g.instrument ?? cast?.instrument ?? part;
  const sound = instrument === 'strings' && part === 'bass' ? 'low strings' : SAID[instrument] ?? instrument;
  return { i, part, scenery:g.role === 'scenery', label:g.label?.includes('·') ? g.label.replace(/\w+$/,w=>SAID[w]??w) :
    (g.label || name.charAt(0).toUpperCase()+name.slice(1))+' · '+sound };
}

export function tags(root: HTMLElement, world: World, start: number) {
  const until = new Map<number,number>();
  let ring:HTMLElement|undefined;
  const nodes: HTMLSpanElement[] = [];
  return {
    show(i:number) { until.set(i,performance.now()+3200); },
    joining(part:Part) {
      if(document.documentElement.hasAttribute('data-easy')) return;
      world.groups.forEach((_,i)=>{
        if(musician(world,i).part===part) until.set(i,performance.now()+3200);
      });
    },
    /** `touched` is under a thumb: its name goes above it. The one with the solo keeps its name lit. */
    draw(t:number,w:number,h:number,muted:Set<number>,touched=-1,solo=-1) {
      const close=world.close??-1, marked=close>=0?close:touched;
      const body=marked>=0 && world.outline?.(marked);

      if(!ring){ring=document.createElement('i');ring.className='wake-ring';root.append(ring);}
      ring.hidden=!body;
      if(body){
        const {x,y,rx,ry,angle}=body;
        ring.style.opacity=touched>=0?'1':'.46';
        ring.style.width=2*rx+'px';ring.style.height=2*ry+'px';
        ring.style.transform='translate3d('+(x-rx)+'px,'+(y-ry)+'px,0) rotate('+angle+'rad)';
      }
      // In the simple look a name shows only when its animal is touched or sings alone.
      const quiet = document.documentElement.hasAttribute('data-easy');
      const rest = quiet || root.parentElement?.dataset.still!==undefined ? '0' : '.5';
      const rows:{x:number;y:number;width:number}[] = [];
      const zone=root.parentElement?.querySelector('.zone.era'), line=zone && +getComputedStyle(zone).opacity>.04 && zone.querySelector('blockquote')?.getBoundingClientRect();
      const groups=world.groups, tip=!!document.querySelector('.g-foot > :is(.g-hint:not(:empty),.water-action)');
      for (let i=0; i<Math.max(nodes.length,groups.length); i++) {
        const visible = groups[i] && !muted.has(i) && (close<0 || i===close || i===(close+1)%groups.length);
        const bright = i===solo || i===close || i===touched || !quiet && t-start<8000 || (until.get(i) ?? 0)>t;
        const p = visible && body && marked===i ? {x:2*body.x/w-1,y:1-2*body.y/h,r:body.ry/w} : visible && world.groupScreen?.(i);
        let el = nodes[i];
        if (!p || Math.abs(p.x)>1 || Math.abs(p.y)>1 || musician(world,i).scenery) {
          if (el) { el.classList.remove('caught');el.style.opacity='0'; }
          continue;
        }
        if (!el) {
          el = nodes[i] = document.createElement('span');
          el.className='player-tag';
          root.append(el);
        }
        el.classList.toggle('caught',i===touched);
        const name=musician(world,i).label, label=i===solo?name+' solo':name;
        if (el.textContent!==label) el.textContent=label;
        const width=el.offsetWidth;
        const x=Math.max(10,Math.min(w-width-10,(1+p.x)*w/2-width/2));
        const top=h<540?96:170, bottom=h-(h<540?170:264)-(root.parentElement?.dataset.asking?96:0)-(root.parentElement?.dataset.coach!==undefined?168:tip?62:6); // clear of the song's name, the tip and the water
        const gap=body && i===marked ? Math.min(132,16+Math.hypot(body.rx*Math.sin(body.angle),body.ry*Math.cos(body.angle)))
          : close>=0 ? 52 : Math.max(26,Math.min(90,p.r*Math.min(w,h)*.4));
        const desired=Math.min(bottom,Math.max(top,(1-p.y)*h/2+(i===touched && close<0 || close>=0 && i!==close?-gap-32:gap)));
        const candidates=[desired,...rows.flatMap(r=>[r.y+34,r.y-34])];
        const slot=candidates.sort((a,b)=>Math.abs(a-desired)-Math.abs(b-desired))
          .find(v=>v>=top && v<=bottom && !(line && v>line.top-24 && v<line.bottom+4) && !rows.some(r=>Math.abs(v-r.y)<33 && x<r.x+r.width+6 && x+width+6>r.x));
        const y=slot??(i===touched?desired:undefined);
        if(y===undefined) { el.style.opacity='0'; continue; }
        rows.push({x,y,width});
        el.style.transform='translate3d('+Math.round(x)+'px,'+Math.round(y)+'px,0)';
        el.style.opacity=bright?'1':rest;
        // A thread of light runs from the name to its animal, when there is water between them.
        const to=(1-p.y)*h/2-y, over=to>13;
        el.classList.toggle('over',over);
        el.style.setProperty('--thread',Math.max(0,Math.min(60,(over?to-24:-to)-(close>=0?gap-10:p.r*Math.min(w,h)*.16))).toFixed(0)+'px');
        el.style.setProperty('--at',Math.max(6,Math.min(width-6,(1+p.x)*w/2-x)).toFixed(0)+'px');
      }
    },
  };
}
