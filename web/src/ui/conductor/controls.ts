import { feedback } from './light';
import { stageFor } from '../../core/stage';
import { player } from '../../audio/player';
import { PARTS } from '../../core/voices';
import { ENDING_MS, getSession, play, setVolume } from '../../state/session';
import { settings } from '../../state/store';
import { noteFishParts } from '../fish';
import { conductGesture, flick, turnsAround, HOLD_MS, type Sample } from '../gestures';
import { musician, tags, type Ensemble } from './players';

const clamp=(x:number,min=0,max=1)=>Math.max(min,Math.min(max,x));
interface Actions {
  tools():void; step(dir:1|-1):void; map():void; back?():void; peek?(id:string):void; dive(id:string):void;
  update():void;
}

export function attach(el:HTMLCanvasElement, root:HTMLElement, world:Ensemble|null, initialMap:boolean, actions:Actions) {
  const light=feedback(el,world);
  let map=initialMap, peeked='';
  function preview(p:Sample){
    const id=world?.mapHit?.(...norm(p))??'';
    if(id===peeked)return;
    peeked=id;
    if(actions.peek) actions.peek(id);
    else world?.mapHover?.(id);
  }
  // The sea turns with a mouse at any speed; the cursor says what is under it.
  const cursor=(name:string)=>{ if(el.style.cursor!==name) el.style.cursor=name; };
  cursor('grab');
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
    scale=clamp(value,.85,1.15);
    command({kind:'tempo',scale});
    actions.update();
    light.flash('tempo',Math.round((stageFor(mode)?.tempo.start ?? getSession().params.tempo)*scale));
  }
  const accent=(x=0,y=0)=>{
    command({kind:'accent',x,y});
    light.flash('accent',0,x,y);
    world?.stir?.(x,y,.75);
    const hit=world?.touch?.(x,y,'tap') as unknown as {kind:Extract<Parameters<typeof player.conduct>[0],{kind:'accent'}>['material'];strength:number}|null;
    if(hit && hit.kind!=='water') command({kind:'accent',x,y,material:hit.kind,strength:hit.strength});
    world?.touch?.(x,y,'release');
  };
  function select(i:number) {
    clearTimeout(focusTimer);
    world?.hold?.(i);
    if(i<0 || (!light.reduced && (world?.groupScreen?.(i)?.r??0)<.2 && !world?.groups[i]?.school && (world?.groups[i]?.visible??1)===1)) world?.focus?.(i);
    labels?.show(i);
  }
  function brightness(i:number) {
    if(muted.has(i)) return 0;
    if(solo>=0 && i!==solo) return .6;
    return 1+(levels.get(i)??0);
  }
  function partAction(i:number,kind:'solo'|'cue'|'mute'|'swell',amount=0,way?:readonly [number,number]) {
    if(!world?.groups[i]) return;
    const {part}=musician(world,i);
    labels?.show(i);
    if(kind!=='solo'||solo!==i) light.flash(kind,clamp(amount,-1,1),i);
    if(kind==='cue') {
      command({kind,part});
      world.perform?.(i);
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
        if(way && muted.has(i)) world.mute?.(i,true,way); else world.mute?.(i,muted.has(i));
        amount=muted.has(i)?-1:levels.get(i)??0;
        actions.update();
      } else {
        amount=clamp(amount,-1,1);
        levels.set(i,amount);
        if(!world.dim)actions.update();
        if(muted.has(i)) return;
      }
      command({kind:'swell',part,amount});
      world.dim?.(i,brightness(i));
    }
  }

  // Every stroke owns the group that was under its first contact, even as it swims away.
  const contacts=new Map<number,Sample>();
  let path:Sample[]=[], hit=-1, held=false, master=0, dragging=false;
  const drawn:Sample[]=[];
  let echoes=player.telemetry.echoes, distance=0, sounded=0;
  let right=false, completed=0, looking=false, mouse=false;
  let tapped:Sample|undefined;
  // The animal the mouse last pointed at: a press still takes it if it has just swum out from under a resting mouse.
  let pointed:{i:number;p:Sample}|undefined;
  const heading=():readonly [number,number]|undefined=>flick(path);
  function baton(final:boolean) {
    const xs=path.map(q=>q.x),ys=path.map(q=>q.y);
    const turns=Math.abs(turnsAround(path,(Math.min(...xs)+Math.max(...xs))/2,(Math.min(...ys)+Math.max(...ys))/2));
    if((!final && turns<completed+.9) || (mouse && turns<1.7)) return;
    completed=turns;
    tempo(1100*turns/Math.max(1,path[path.length-1].t-path[0].t));
  }
  let pair:{span:number;y:number;volume:boolean}|undefined;
  // The groups in hand, how lively the hand is, and where it last sounded.
  let gathered:number[]=[], zest=0, zestAt=0, played=0;
  function collect(i:number,p:Sample) {
    const now=world?.gather?.(gathered.includes(i)||gathered.length>3?gathered:[...gathered,i],...norm(p))??[];
    if(now.length>gathered.length) { labels?.show(i); light.flash('cue',0,i); }
    gathered=now;
  }
  function letGo() {
    if(!gathered.length) return;
    world?.release?.();
    for(const i of gathered) if(!muted.has(i)) command({kind:'swell',part:musician(world!,i).part,amount:levels.get(i)??0});
    gathered=[]; zest=0;
  }
  /** A moving hand makes its animals play up, and they answer each beat with a note at its height. */
  function lead(t:number,beat:boolean) {
    if(!gathered.length || !path.length) return;
    const p=path[path.length-1];
    if(t-zestAt>90) {
      zest*=Math.exp(-(t-zestAt)/700); zestAt=t;
      for(const i of gathered) if(!muted.has(i)) command({kind:'swell',part:musician(world!,i).part,amount:clamp((levels.get(i)??0)+.1+.6*zest,-1,1)});
    }
    if(beat && zest>.12) {
      const i=gathered[played++%gathered.length], [x,y]=norm(p);
      command({kind:'lead',part:musician(world!,i).part,x,y,strength:zest});
      world?.stir?.(x,y,.3);
    }
  }
  const norm=(p:Sample)=>[2*p.x/el.clientWidth-1,1-2*p.y/el.clientHeight] as const;
  const point=(e:PointerEvent)=>({x:e.clientX,y:e.clientY,t:e.timeStamp});
  function geometry() {
    const [a,b]=contacts.values();
    return {span:Math.hypot(a.x-b.x,a.y-b.y),y:(a.y+b.y)/2};
  }
  function cancel() {
    clearTimeout(timer);
    if(held && solo>=0) partAction(solo,'solo');
    letGo();
    if(looking) world?.grip?.(false);
    path=[]; contacts.clear(); pair=undefined; held=false; dragging=false; looking=false;
    cursor('grab');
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
    path=[p]; completed=0; looking=false; mouse=e.pointerType==='mouse';
    right=e.button===2;
    if(right) return;
    if(map) return;
    hit=world?.groupAt?.(...norm(p))??-1;
    if(hit<0 && mouse && pointed && p.t-pointed.p.t<1500 && Math.hypot(p.x-pointed.p.x,p.y-pointed.p.y)<30) hit=pointed.i;
    pointed=undefined;
    if(muted.has(hit)) hit=-1;
    const s=getSession();
    if(!s.playing && !s.starting) void play(mode,true);
    cursor('grabbing');
    timer=window.setTimeout(()=>{
      held=true;
      if(hit>=0) partAction(hit,'solo');
      else { path.push({...p,t:p.t+300}); light.flash('accent',0,...norm(p)); cursor('crosshair'); }
    },hit>=0?HOLD_MS:mouse?420:300);
  }
  function move(e:PointerEvent) {
    const p=point(e);
    if(!contacts.has(e.pointerId)) {
      if(map && e.pointerType==='mouse')preview(p);
      if(!contacts.size && e.pointerType==='mouse' && !map){
        const over=world?.groupAt?.(...norm(p))??-1;
        world?.hover?.(over);
        pointed=over>=0?{i:over,p}:undefined;
        if(over>=0) labels?.show(over);
        else world?.lead?.(-1,...norm(p));
        cursor(over>=0?'pointer':'grab');
      }
      return;
    }
    contacts.set(e.pointerId,p);
    if(map && !pair){preview(p);return;}
    if(pair) {
      const g=geometry(), travel=pair.y-g.y;
      const kind=conductGesture({target:'pair',spread:g.span-pair.span,travel,zoomable:true});
      if(!pair.volume && kind==='map') {
        const z=clamp((map?1:0)+(g.span-pair.span)/140,-.6,1);
        world?.zoom?.(z);
        if(z>=.94){cancel();actions.map();}
        else if(map && z<.35){cancel();actions.back?.();}
        return;
      }
      if(kind==='volume') pair.volume=true;
      if(pair.volume) volume(master+travel/300);
      return;
    }
    if(right) { volume(master+(path[0].y-p.y)/300); return; }
    // Keep the start and recent samples without letting a long stroke grow indefinitely.
    if(path.length>=1024) path=path.filter((_,i)=>i%2===0);
    const prev=path[path.length-1];
    path.push(p);
    if(hit<0 && !looking && !held && mouse && Math.hypot(path[0].x-p.x,path[0].y-p.y)>=5) {
      looking=true; world?.grip?.(true); clearTimeout(timer);
    }
    if(hit<0){
      const dx=prev.x-p.x,dy=prev.y-p.y,ds=Math.hypot(dx,dy);
      const [x,y]=norm(p);
      if(held){
        distance+=ds;
        const school=world?.groups.findIndex(g=>g.school)??-1;
        world?.lead?.(school,x,y);
        if(distance>=21 && p.t-sounded>=48){
          if(p.t-sounded>6000) drawn.length=0;
          distance=0;sounded=p.t;
          player.pluck(x,y);drawn.push(p);
          world?.stir?.(x,y,.46);
        }
      }else if(ds>0){
        const speed=ds/Math.max(1,p.t-prev.t);
        if(path.length%4===0) world?.stir?.(x,y,speed>.7?1:.22);
        if(looking || (speed<.38 && conductGesture({target:'water',path})==='look')){
          const factor=2.3/Math.min(680,el.clientWidth);
          if(!looking) world?.grip?.(true);
          world?.drag?.((looking?dx:path[0].x-p.x)*factor,(looking?dy:path[0].y-p.y)*factor*.55);
          looking=true;
        }
      }
    }
    if(Math.hypot(path[0].x-p.x,path[0].y-p.y)>=12) clearTimeout(timer);
    if(hit<0 && path.length%6===0 && conductGesture({target:'water',path})==='tempo') baton(false);
    if(hit>=0 && (dragging || Math.hypot(path[0].x-p.x,path[0].y-p.y)>=7)) {
      // The whole group comes to the hand, and so does any other group it passes over.
      if(!dragging) { dragging=true; world?.hover?.(-1); collect(hit,p); }
      const speed=Math.hypot(prev.x-p.x,prev.y-p.y)/Math.max(4,p.t-prev.t);
      zest+=(clamp(speed/1.3)-zest)*.12;
      const over=world?.groupAt?.(...norm(p))??-1;
      collect(over>=0 && !muted.has(over)?over:hit,p);
    }
  }
  function up(e:PointerEvent) {
    if(!contacts.has(e.pointerId)) return;
    const p=point(e), a=path[0];
    if(pair && !pair.volume)world?.zoom?.(map?1:0);
    if(held && hit<0 && path.length===2) actions.tools();
    if(dragging && !held) {
      path.push(p);
      const way=heading();
      // A quick throw, or one that ends at the edge, sends it away. A longer lead just lets it go.
      const [x,y]=norm(p);
      if(way && (p.t-a.t<520 || Math.abs(x)>.93 || Math.abs(y)>.93)) {
        const thrown=gathered.length?gathered:[hit];
        letGo();
        for(const i of thrown) partAction(i,'mute',0,way);
      }
    }
    if(held || pair || dragging || right) { cancel(); return; }
    path.push(p);
    const kind=conductGesture({target:hit>=0?'player':'water',path});
    if(map) {
      const id=world?.mapHit?.(...norm(p));
      if(id && Math.hypot(a.x-p.x,a.y-p.y)<12) actions.dive(id);
    } else if(hit>=0) {
      const way=heading();
      if(way) partAction(hit,'mute',0,way);
      else if(kind==='cue') partAction(hit,kind);
    } else if(kind==='accent') {
      const again=tapped && p.t-tapped.t<360 && Math.hypot(tapped.x-p.x,tapped.y-p.y)<26;
      tapped=again?undefined:p;
      if(again) world?.swimTo?.(...norm(p));
      else accent(...norm(p));
    }
    else if(kind==='sweep' && !looking && !mouse) actions.step(a.x>p.x?1:-1);
    else if(kind==='tempo') baton(true);
    cancel();
  }
  const leave=()=>{ world?.hover?.(-1); };
  const lost=(e:PointerEvent)=>{ if(contacts.has(e.pointerId)) cancel(); };
  const wheel=(e:WheelEvent)=>{
    if(map || e.ctrlKey || !e.deltaY) return;
    e.preventDefault();
    const turn=clamp(e.deltaY*(e.deltaMode?16:1)/1200,-.1,.1);
    if(e.shiftKey) { volume(settings.get().volume-turn); return; }
    const over=world?.groupAt?.(...norm(point(e as unknown as PointerEvent)))??-1;
    if(over>=0 && !muted.has(over)) partAction(over,'swell',(levels.get(over)??0)-turn);
    else if(world?.stroke) world.stroke(-turn*4);
    else volume(settings.get().volume-turn);
  };
  el.addEventListener('wheel',wheel,{passive:false});
  el.addEventListener('pointerdown',down);
  el.addEventListener('pointermove',move);
  el.addEventListener('pointerup',up);
  el.addEventListener('pointercancel',lost);
  el.addEventListener('lostpointercapture',lost);
  el.addEventListener('pointerleave',leave);
  window.addEventListener('blur',cancel);

  // When the timer runs out the band goes home one by one: rhythm first, the long notes last.
  const leaving=new Map<number,number>();
  function farewell() {
    const since=getSession().endingAt;
    if(!world) return;
    if(!since) {
      if(leaving.size && getSession().playing) {
        for(const i of leaving.keys()) {
          muted.delete(i); world.mute?.(i,false);
          command({kind:'swell',part:musician(world,i).part,amount:levels.get(i)??0});
        }
        leaving.clear(); actions.update();
      }
      return;
    }
    if(solo>=0) partAction(solo,'solo');
    const k=(Date.now()-since)/ENDING_MS;
    const late={pulse:0,arp:1,bells:2,bass:3,pad:4} as Record<string,number>;
    const order=world.groups.map((_,i)=>i).sort((a,b)=>(late[musician(world!,a).part]??2)-(late[musician(world!,b).part]??2));
    order.forEach((i,n)=>{
      const begin=.04+.74*n/Math.max(1,order.length);
      if(k<begin || (muted.has(i) && !leaving.has(i))) return;
      if(!leaving.has(i)) {
        leaving.set(i,k); muted.add(i);
        world!.mute?.(i,true,[n%2?1:-1,.12]);
        actions.update();
      }
      command({kind:'swell',part:musician(world!,i).part,amount:Math.max(-1,(1+(levels.get(i)??0))*(1-(k-begin)/.2)-1)});
    });
  }
  let raf=0, beats=0, pulse=0, livesAt=0, groups='';
  let joining=player.telemetry.joining;
  const hits=[...player.telemetry.hits];
  function frame(t:number) {
    raf=requestAnimationFrame(frame);
    light.draw(t,pair?[]:path,solo,gathered);
    lead(t,beats!==player.telemetry.beats && getSession().playing);
    if(!world) return;
    const tel=player.telemetry, playing=getSession().playing;
    if(echoes!==tel.echoes){
      echoes=tel.echoes;
      const q=drawn[tel.echoAt];
      if(q){light.flash('accent',0,...norm(q));world.stir?.(...norm(q),.5);}
    }
    pulse=beats!==tel.beats?1:pulse*.92;
    beats=tel.beats;
    world.setLevel?.(playing?tel.breath:.3,playing?pulse:0);
    if(playing && joining!==tel.joining) {
      joining=tel.joining;
      if(joining) labels?.joining(joining);
    }
    world.cues?.(playing?tel.joining:undefined,playing?tel.waiting:undefined);
    if(t-livesAt>300) {
      livesAt=t;
      farewell();
      if(playing) player.setLives(world.lives?.()??{});
      const next=world.groups.map(g=>g.id+g.voice).join(',');
      if(next!==groups) { groups=next; noteFishParts(world.groups); actions.update(); }
    }
    PARTS.forEach((part,k)=>{
      if(playing && tel.hits[k]>hits[k]) world.note?.(part);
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
      peeked='';map=on;
    },
    mode, directMute:!!world?.mute, directDim:!!world?.dim,
    partAction, muted, leaving, levels, accent, volume, tempo, get scale(){return scale;}, get solo(){return solo;},
    dispose(){
      cancel(); clearTimeout(focusTimer);
      if(solo>=0) command({kind:'solo',part:null});
      world?.hold?.(-1); world?.focus?.(-1); leave();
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
