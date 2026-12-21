import type { World } from '../../world';
import type { Part } from '../../core/types';
import { stageFor } from '../../core/stage';
import { animalName } from '../fish';

export type Ensemble = World & {
  mute?(i: number, on: boolean): void;
  dim?(i: number, amount: number): void;
};

export function musician(world: World, i: number) {
  const g = world.groups[i] as World['groups'][number] & {
    species?: string; part?: Part; instrument?: string; label?: string; role?: string;
  };
  const part = g.part ?? g.voice;
  const species = g.species ?? g.id;
  const cast = stageFor(world.stage)?.cast.find(c => c.species === species && c.part === part);
  const name = animalName(species);
  const instrument = g.instrument ?? cast?.instrument ?? part;
  const sound = instrument === 'strings' && part === 'bass' ? 'low strings' : instrument;
  return { i, part, scenery:g.role === 'scenery', label:g.label?.includes('·') ? g.label :
    (g.label || name.charAt(0).toUpperCase()+name.slice(1))+' · '+sound };
}

export function tags(root: HTMLElement, world: World, start: number) {
  const until = new Map<number,number>();
  const nodes: HTMLSpanElement[] = [];
  return {
    show(i:number) { until.set(i,performance.now()+3200); },
    draw(t:number,w:number,h:number,muted:Set<number>) {
      const rows:number[] = [];
      for (let i=0; i<Math.max(nodes.length,world.groups.length); i++) {
        const visible = world.groups[i] && !muted.has(i) && (t-start<8000 || (until.get(i) ?? 0)>t);
        const p = visible && world.groupScreen(i);
        let el = nodes[i];
        if (!p || Math.abs(p.x)>1 || Math.abs(p.y)>1 || musician(world,i).scenery) {
          if (el) el.style.opacity='0';
          continue;
        }
        if (!el) {
          el = nodes[i] = document.createElement('span');
          el.className='player-tag';
          root.append(el);
        }
        const {label}=musician(world,i);
        if (el.textContent!==label) el.textContent=label;
        const x=Math.max(10,Math.min(w-el.offsetWidth-10,(1+p.x)*w/2-el.offsetWidth/2));
        const bottom=h-(h<540?108:178);
        let y=Math.min(bottom,Math.max(h<540?96:170,(1-p.y)*h/2+Math.max(26,Math.min(90,p.r*Math.min(w,h)*.4))));
        while(rows.some(v=>Math.abs(y-v)<34)) y-=34;
        rows.push(y);
        el.style.transform='translate3d('+Math.round(x)+'px,'+Math.round(y)+'px,0)';
        el.style.opacity='1';
      }
    },
  };
}
