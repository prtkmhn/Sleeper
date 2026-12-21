import { feedback } from './light';
import { stageFor } from '../../core/stage';
import { player } from '../../audio/player';
import { PARTS } from '../../core/voices';
import { getSession, play, setVolume } from '../../state/session';
import { settings } from '../../state/store';
import { noteFishParts } from '../fish';
import { conductGesture, turnsAround, HOLD_MS, type Sample } from '../gestures';
import { musician, tags, type Ensemble } from './players';

const clamp=(x:number,min=0,max=1)=>Math.max(min,Math.min(max,x));
interface Actions {
  tools():void; step(dir:1|-1):void; map():void; dive(id:string):void;
  update():void;
}

export function attach(el:HTMLCanvasElement, root:HTMLElement, world:Ensemble|null, initialMap:boolean, actions:Actions) {
  const light=feedback(el,world);
  let map=initialMap;
  const labels=world && tags(root,world,performance.now());
  const muted=new Set<number>(), levels=new Map<number,number>();
  let solo=-1, scale=1, timer=0, focusTimer=0;
  const mode=getSession().modeId;
  const command=(cmd:Parameters<typeof player.conduct>[0])=>player.conduct?.(cmd);
  function volume(v:number) {
    setVolume(clamp(v));
    light.flash('volume',clamp(v));
  }
  function tempo(value:number) {
    scale=clamp(value,.8,1.25);
    command({kind:'tempo',scale});
    light.flash('tempo',Math.round((stageFor(mode)?.tempo.start ?? getSession().params.tempo)*scale));
  }
  const accent=(x=0,y=0)=>{
    command({kind:'accent',x,y});
    light.flash('accent',0,x,y);
    world?.touch(x,y,'tap'); world?.touch(x,y,'release');
  };
  function select(i:number) {
    clearTimeout(focusTimer);
    world?.hold(i);
    if(i<0 || !light.reduced) world?.focus?.(i);
    labels?.show(i);
  }
  function brightness(i:number) {
    if(muted.has(i)) return 0;
    if(solo>=0 && i!==solo) return .2;
    return 1+(levels.get(i)??0);
  }
  function partAction(i:number,kind:'solo'|'cue'|'mute'|'swell',amount=0) {
    if(!world?.groups[i]) return;
    const {part}=musician(world,i);
    labels?.show(i);
    if(kind!=='solo'||solo!==i) light.flash(kind,clamp(amount,-1,1),i);
    if(kind==='cue') {
      command({kind,part});
      if(solo<0) {
        select(i);
        focusTimer=window.setTimeout(()=>select(-1),2200);
      }
    } else if(kind==='solo') {
      solo=solo===i?-1:i;
      command({kind,part:solo<0?null:part});
      select(solo);
      world.groups.forEach((_,j)=>world.dim?.(j,brightness(j)));
      actions.update();
    } else {
      if(kind==='mute') {
        if(muted.has(i)) muted.delete(i); else muted.add(i);
        world.mute?.(i,muted.has(i));
        amount=muted.has(i)?-1:levels.get(i)??0;
        actions.update();
      } else {
        amount=clamp(amount,-1,1);
        levels.set(i,amount);
        if(muted.has(i)) return;
      }
      command({kind:'swell',part,amount});
      world.dim?.(i,brightness(i));
    }
  }

  // Every stroke owns the group that was under its first contact, even as it swims away.
  const contacts=new Map<number,Sample>();
  let path:Sample[]=[], hit=-1, held=false, level=0, master=0, dragging=false;
  let right=false, completed=0;
  function baton(final:boolean) {
    const xs=path.map(q=>q.x),ys=path.map(q=>q.y);
    const turns=Math.abs(turnsAround(path,(Math.min(...xs)+Math.max(...xs))/2,(Math.min(...ys)+Math.max(...ys))/2));
    if(!final && turns<completed+.9) return;
    completed=turns;
    tempo(1100*turns/Math.max(1,path[path.length-1].t-path[0].t));
  }
  let pair:{span:number;y:number;volume:boolean}|undefined;
  const norm=(p:Sample)=>[2*p.x/el.clientWidth-1,1-2*p.y/el.clientHeight] as const;
  const point=(e:PointerEvent)=>({x:e.clientX,y:e.clientY,t:e.timeStamp});
  function geometry() {
    const [a,b]=contacts.values();
    return {span:Math.hypot(a.x-b.x,a.y-b.y),y:(a.y+b.y)/2};
  }
  function cancel() {
    clearTimeout(timer);
    if(held && solo>=0) partAction(solo,'solo');
    path=[]; contacts.clear(); pair=undefined; held=false; dragging=false;
  }
  function down(e:PointerEvent) {
    if(contacts.size>=2 || (e.button!==0 && e.button!==2)) return;
    const p=point(e);
    el.setPointerCapture(e.pointerId);
    contacts.set(e.pointerId,p);
    master=settings.get().volume;
    if(contacts.size===2) {
      clearTimeout(timer);
      if(held && solo>=0) partAction(solo,'solo');
      held=false;
      pair={...geometry(),volume:false};
      return;
    }
    path=[p]; completed=0;
    right=e.button===2;
    if(right) return;
    if(map) return;
    hit=world?.groupAt(...norm(p))??-1;
    if(muted.has(hit)) hit=-1;
    level=levels.get(hit)??0;
    const s=getSession();
    if(!s.playing && !s.starting) void play(mode,true);
    timer=window.setTimeout(()=>{
      held=true;
      if(hit>=0) partAction(hit,'solo');
      else actions.tools();
    },HOLD_MS);
  }
  function move(e:PointerEvent) {
    const p=point(e);
    if(!contacts.has(e.pointerId)) {
      if(!contacts.size && e.pointerType==='mouse' && !map) world?.hover(world.groupAt(...norm(p)));
      return;
    }
    contacts.set(e.pointerId,p);
    if(map || held) return;
    if(pair) {
      const g=geometry(), travel=pair.y-g.y;
      const kind=conductGesture({target:'pair',spread:g.span-pair.span,travel});
      if(!pair.volume && kind==='map') { cancel(); actions.map(); return; }
      if(kind==='volume') pair.volume=true;
      if(pair.volume) volume(master+travel/300);
      return;
    }
    if(right) { volume(master+(path[0].y-p.y)/300); return; }
    // Keep the start and recent samples without letting a long stroke grow indefinitely.
    if(path.length>=1024) path=path.filter((_,i)=>i%2===0);
    path.push(p);
    if(Math.hypot(path[0].x-p.x,path[0].y-p.y)>=12) clearTimeout(timer);
    if(hit<0 && path.length%6===0 && conductGesture({target:'water',path})==='tempo') baton(false);
    if(hit>=0 && (dragging || conductGesture({target:'player',path})==='swell')) {
      dragging=true;
      partAction(hit,'swell',level+(path[0].y-p.y)/160);
    }
  }
  function up(e:PointerEvent) {
    if(!contacts.has(e.pointerId)) return;
    const p=point(e), a=path[0];
    if(held || pair || dragging || right) { cancel(); return; }
    path.push(p);
    const kind=conductGesture({target:hit>=0?'player':'water',path});
    if(map) {
      const id=world?.mapHit(...norm(p));
      if(id && Math.hypot(a.x-p.x,a.y-p.y)<12) actions.dive(id);
    } else if(kind==='cue'||kind==='mute') partAction(hit,kind);
    else if(kind==='swell') partAction(hit,kind,level+(a.y-p.y)/160);
    else if(kind==='accent') accent(...norm(p));
    else if(kind==='sweep') actions.step(a.x>p.x?1:-1);
    else if(kind==='tempo') baton(true);
    cancel();
  }
  const leave=()=>world?.hover(-1);
  const lost=(e:PointerEvent)=>{ if(contacts.has(e.pointerId)) cancel(); };
  const wheel=(e:WheelEvent)=>{
    if(map || e.ctrlKey || !e.deltaY) return;
    e.preventDefault();
    volume(settings.get().volume-clamp(e.deltaY*(e.deltaMode?16:1)/1200,-.1,.1));
  };
  el.addEventListener('wheel',wheel,{passive:false});
  el.addEventListener('pointerdown',down);
  el.addEventListener('pointermove',move);
  el.addEventListener('pointerup',up);
  el.addEventListener('pointercancel',lost);
  el.addEventListener('lostpointercapture',lost);
  el.addEventListener('pointerleave',leave);
  window.addEventListener('blur',cancel);

  let raf=0, beats=0, pulse=0, livesAt=0, groups='';
  let joining=player.telemetry.joining;
  const hits=[...player.telemetry.hits];
  function frame(t:number) {
    raf=requestAnimationFrame(frame);
    light.draw(t,pair||dragging?[]:path,solo);
    if(!world) return;
    const tel=player.telemetry, playing=getSession().playing;
    pulse=beats!==tel.beats?1:pulse*.92;
    beats=tel.beats;
    world.setLevel(playing?tel.breath:.3,playing?pulse:0);
    if(playing && joining!==tel.joining) {
      joining=tel.joining;
      if(joining) labels?.joining(joining);
    }
    world.cues(playing?tel.joining:undefined,playing?tel.waiting:undefined);
    if(t-livesAt>300) {
      livesAt=t;
      if(playing) player.setLives(world.lives());
      const next=world.groups.map(g=>g.id+g.voice).join(',');
      if(next!==groups) { groups=next; noteFishParts(world.groups); actions.update(); }
    }
    PARTS.forEach((part,k)=>{
      if(playing && tel.hits[k]>hits[k]) world.note(part);
      hits[k]=tel.hits[k];
    });
    if(!map) labels?.draw(t,el.clientWidth,el.clientHeight,muted);
  }
  raf=requestAnimationFrame(frame);
  return {
    setMap(on:boolean) {
      if(map===on) return;
      cancel();
      if(solo>=0) partAction(solo,'solo');
      select(-1);
      leave();
      light.clear();
      root.hidden=on;
      map=on;
    },
    partAction, muted, levels, accent, volume, tempo, get scale(){return scale;}, get solo(){return solo;},
    dispose(){
      cancel(); clearTimeout(focusTimer);
      if(solo>=0) command({kind:'solo',part:null});
      world?.hold(-1); world?.focus?.(-1); leave();
      world?.groups.forEach((_,i)=>{ world.dim?.(i,1); world.mute?.(i,false); });
      light.clear();
      root.replaceChildren(); cancelAnimationFrame(raf);
      el.removeEventListener('wheel',wheel);
      el.removeEventListener('pointerdown',down);
      el.removeEventListener('pointermove',move);
      el.removeEventListener('pointerup',up);
      el.removeEventListener('pointercancel',lost);
      el.removeEventListener('lostpointercapture',lost);
      el.removeEventListener('pointerleave',leave);
      window.removeEventListener('blur',cancel);
    }
  };
}
