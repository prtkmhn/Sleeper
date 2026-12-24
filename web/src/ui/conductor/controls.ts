import { everyFrame } from '../../world/pace';
import { feedback } from './light';
import { stageFor } from '../../core/stage';
import { player } from '../../audio/player';
import type { Part } from '../../core/types';
import { PARTS, toCell } from '../../core/voices';
import { aim, rowsUnder } from '../../world/parts/places';
import { ENDING_MS, freePart, getSession, play, setPart, setVolume, soundingModeId } from '../../state/session';
import { settings } from '../../state/store';
import type { Step } from '../GardenControls';
import { noteFishParts } from '../fish';
import { closeStroke, conductGesture, fingertip, flick, flickUp, HOLD_MS, REACH, slash, thumbSwipe, type Sample } from '../gestures';
import { musician, tags, type Ensemble } from './players';

/** Past here, at either side of the glass, a led animal swims free. */
const FREE=.88;
/** The small life sings one phrase at a time. */
const PHRASE_MS=1500;
const clamp=(x:number,min=0,max=1)=>Math.max(min,Math.min(max,x));
interface Actions {
  tools():void; step(dir:1|-1):void; map():void; back?():void; peek?(id:string):void; dive(id:string):void;
  proximity?(near:boolean):void; update():void; did?(step:Step):void;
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
  const cursor=(name:string)=>{ if(el.style.cursor!==name) el.style.cursor=name; };
  /** Version 2 of the touch, chosen in Settings. */
  const lively=()=>settings.get().touch===2;
  const labels=world && tags(root,world,performance.now());
  const muted=new Set<number>(), levels=new Map<number,number>();
  let solo=-1, scale=1, timer=0;
  // The animal playing in front, since when, and whether its solo has been heard yet.
  let star=-1, starAt=0, heard=false;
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
  let sang=-Infinity;
  const silent=(part:Part)=>settings.get().trims?.[soundingModeId()]?.[part]===0 || [...muted].some(i=>world?.groups[i]?.voice===part);
  /** A tap on the water and what lives in it. True if an animal answered: it sings a few notes of its own part. */
  const accent=(x=0,y=0)=>{
    command({kind:'accent',x,y});
    light.flash('accent',0,x,y);
    world?.stir?.(x,y,.75);
    world?.lights?.touch(x,y);
    const hit=world?.touch?.(x,y,'tap') as unknown as {kind:Extract<Parameters<typeof player.conduct>[0],{kind:'accent'}>['material'];strength:number;part?:Part}|null;
    // A part that was sent away or turned off keeps quiet, and quick taps never pile phrases on each other: the animal still lights up.
    const part=hit?.part, now=performance.now();
    if(part && now-sang>=PHRASE_MS && !silent(part)) { sang=now; command({kind:'cue',part}); }
    else if(hit && hit.kind!=='water') command({kind:'accent',x,y,material:hit.kind,strength:hit.strength});
    world?.touch?.(x,y,'release');
    return Boolean(hit?.part);
  };
  /** One animal swims to the middle into a soft light. -1 lets it flow on. */
  function feature(i:number) {
    star=i; starAt=performance.now(); heard=false;
    world?.hero?.(i);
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
      actions.did?.((world.close??-1)>=0?'feature':'tap');
      command({kind:'feature',part});
      feature(i);
    } else if(kind==='solo') {
      if(solo!==i)actions.did?.('solo');
      solo=solo===i?-1:i;
      command({kind,part:solo<0?null:part});
      world.hold?.(solo);
      feature(solo);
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
  let path:Sample[]=[], hit=-1, held=false, dragging=false;
  let echoes=player.telemetry.echoes, distance=0, sounded=0;
  let mouse=false, close=-1, partner=-1;
  let replay:Sample[]=[], replayAt=0, echoesUntil=0;
  const back=root.ownerDocument?.createElement('button');
  if(back){
    back.className='sea-back';back.hidden=true;back.textContent='‹';
    back.setAttribute('aria-label','Back to wide view');
    root.after(back);
  }
  function wide(){if((world?.close??-1)>=0)actions.did?.('back');tapped=undefined;world?.focus(-1);actions.proximity?.(false);if(back)back.hidden=true;}
  if(back)back.onclick=wide;
  function tune(i:number,keep:boolean){
    if(!world?.groups[i])return;
    const start=path.findIndex(q=>Math.hypot(q.x-path[0].x,q.y-path[0].y)>10);
    if(start<0)return;
    replay=path.slice(Math.max(0,start-1));replayAt=performance.now();
    const line=replay.map(q=>({at:(q.t-replay[0].t)/1000,y:clamp(norm(q)[1],-1,1)}));
    actions.did?.(keep?'tune':'waterLine');
    command({kind:'tune',part:musician(world,i).part,line,keep});
    if(!keep)world.attend?.(...norm(path[path.length-1]));
  }
  let tapped:Sample|undefined;
  // The animal the mouse last pointed at: a press still takes it if it has just swum out from under a resting mouse.
  let pointed:{i:number;p:Sample}|undefined;
  const heading=():readonly [number,number]|undefined=>flick(path);
  /** The point that leads: the mouse itself, or the light above a thumb. */
  const tip=(p:Sample,t=p.t)=>{
    if(mouse||!path.length) return p;
    if(!dragging) return fingertip(path[0],p,t);
    // Keep the light just clear of the thumb, without losing the top or
    // bottom of the range on a small screen or drifting while stationary.
    const h=el.clientHeight;
    return {...p,y:clamp(p.y-Math.min(46,h*.075,Math.max(0,p.y*.4)),.08*h,.9*h)};
  };
  /** A thumb starts to lead once its stroke is clearly not a swipe. */
  const leads=(p:Sample)=>{
    const far=Math.hypot(path[0].x-p.x,path[0].y-p.y), dt=p.t-path[0].t;
    if(mouse || held) return far>=7;
    // A quick stroke straight up may still become a flick. It leads only once it is clear that it is not.
    const up=path[0].y-p.y;
    if(hit>=0 && dt<390 && up>dt*.45 && up>1.45*Math.abs(p.x-path[0].x)) return false;
    if(hit>=0) return far>=18 && (world?.close===undefined || !(dt<520 && Math.abs(p.x-path[0].x)>Math.max(.3*dt,1.3*Math.abs(p.y-path[0].y))));
    // Do not pick up a passing fish in the middle of a song swipe.
    if(dt<520 && Math.abs(p.x-path[0].x)>Math.max(.27*dt,Math.abs(p.y-path[0].y))) return false;
    const a=path.find(q=>p.t-q.t<=80)??path[0];
    return far>=12 && (dt>520 || dt>160 && Math.hypot(p.x-a.x,p.y-a.y)<.6*Math.max(16,p.t-a.t));
  };
  /** Up close. Version 2 draws a tune only after a real hold, so a slow start is still a swim. */
  const reading=(finished:boolean)=>{
    const slow=lively() && !held && path.find(q=>Math.hypot(q.x-path[0].x,q.y-path[0].y)>=16);
    return slow && slow.t-path[0].t>=300 ? 'lead' : closeStroke(path,partner>=0,finished);
  };
  let pair:{span:number;y:number;done?:boolean;last?:number;zooms?:boolean;on?:number;from?:number}|undefined;
  /** Two fingers resting on the water, or pressing it down: everyone settles. */
  function calm() {
    if(!pair || pair.done || map) return;
    pair.done=true;
    const [a,b]=contacts.values(), [x,y]=norm({x:(a.x+b.x)/2,y:(a.y+b.y)/2,t:0});
    command({kind:'hush'});
    world?.settle?.();
    light.flash('accent',0,x,y);
    actions.did?.('hush');
  }
  // The groups in hand.
  let gathered:number[]=[];
  function collect(i:number,p:Sample) {
    const now=world?.gather?.([i],...norm(p))??[];
    if(now.length>gathered.length) { labels?.show(i); light.flash('cue',0,i); }
    gathered=now;
  }
  /** Everyone who plays, the nearest first. */
  function nearest(p:Sample) {
    const [x,y]=norm(p), w=el.clientWidth, h=el.clientHeight;
    return (world?.groups??[]).flatMap((_,i)=>{
      const g=muted.has(i)?null:world?.groupScreen?.(i);
      return g?[{i,d:Math.hypot((g.x-x)*w,(g.y-y)*h)}]:[];
    }).sort((a,b)=>a.d-b.d).map(n=>n.i);
  }
  /** A thumb that stays on open water calls everyone. The nearest comes first in line. */
  function call(p:Sample) {
    gathered=world?.gather?.(nearest(p),...norm(p))??[];
    if(!gathered.length) return;
    light.flash('cue',0,gathered[0]);
    command({kind:'gather'});
    actions.did?.('gather');
  }
  /** The animal right under the light, other than the one you lead. */
  function onto(p:Sample) {
    if(close>=0) return -1;
    const [x,y]=norm(tip(p));
    let best=-1, near=46;
    world?.groups.forEach((_,i)=>{
      if(i===hit || muted.has(i)) return;
      const g=world.groupScreen?.(i), d=g?Math.hypot((g.x-x)*el.clientWidth/2,(g.y-y)*el.clientHeight/2):near;
      if(d<near){near=d;best=i;}
    });
    return best;
  }
  /** A quick stroke through open water: every group it crosses darts apart. */
  function scatter() {
    const a=path[0], b=path[path.length-1], dx=b.x-a.x, dy=b.y-a.y, w=el.clientWidth, h=el.clientHeight;
    let any=false;
    world?.groups.forEach((_,i)=>{
      const g=muted.has(i)?null:world.groupScreen?.(i);
      if(!g) return;
      const x=(1+g.x)*w/2-a.x, y=(1-g.y)*h/2-a.y, u=clamp((x*dx+y*dy)/(dx*dx+dy*dy));
      if(Math.hypot(x-u*dx,y-u*dy)>Math.max(40,Math.min(90,g.r*w/2))) return;
      any=true;
      world.scatter?.(i);
      command({kind:'scatter',part:musician(world,i).part});
    });
    if(any) { navigator.vibrate?.(10); actions.did?.('scatter'); }
    return any;
  }
  let leading:{part:Part;x:number;y:number;free:boolean}|undefined, mate=-1;
  function lead(p:Sample) {
    if(!world?.groups[hit]) return;
    if(!dragging) {
      if(solo>=0) partAction(solo,'solo');
      if(star>=0) feature(-1);
      dragging=true;
      world.hover?.(-1);
    }
    if(close<0)collect(hit,tip(p));
    const part=leading?.part??musician(world,hit).part;
    const [nx,ny]=norm(tip(p)), {x,y}=aim(nx,ny,world.rows??rowsUnder(.44)), free=Math.abs(norm(p)[0])>FREE;
    if(close>=0 && !lively())world.guide?.(x,y);
    const other=onto(p);
    if(other!==mate) { mate=other; if(mate>=0) { labels?.show(mate); light.flash('cue',0,mate); } }
    if(leading?.x===x && leading.y===y && leading.free===free) return;
    leading={part,x,y,free};
    command({kind:'lead',part,x,y,strength:1});
  }
  function letGo(save=false) {
    if(leading) {
      const {part,x,y,free}=leading;
      leading=undefined;
      if(save && getSession().modeId===mode) {
        if(free) freePart(part); else setPart(part,toCell(x,y));
        actions.did?.(free?'free':'lead');
      }
      command({kind:'endLead',part});
    }
    if(gathered.length) world?.release?.(save);
    gathered=[]; mate=-1;
  }
  /** Hover and open-water movement only draw the animals' attention. */
  function attend(p:Sample) {
    const [x,y]=norm(p);
    world?.attend?.(x,y);
    world?.lead?.(-1,x,y);
    if(mouse) world?.look?.(x*.07,y*.045);
  }
  const norm=(p:Sample)=>[2*p.x/el.clientWidth-1,1-2*p.y/el.clientHeight] as const;
  const point=(e:PointerEvent)=>({x:e.clientX,y:e.clientY,t:e.timeStamp});
  function geometry() {
    const [a,b]=contacts.values();
    return {span:Math.hypot(a.x-b.x,a.y-b.y),y:(a.y+b.y)/2};
  }
  const middle=()=>{ const [a,b]=contacts.values(); return norm({x:(a.x+b.x)/2,y:(a.y+b.y)/2,t:0}); };
  /** Two fingers as on any phone: apart is closer, together is wider. Never the map by accident. */
  function zoomBy(g:{span:number;y:number}) {
    if(!pair) return;
    const spread=g.span-pair.span;
    if(map) {
      if(spread<64) return;
      const id=world?.mapHit?.(...middle());
      cancel();
      if(id) actions.dive(id); else actions.back?.();
      return;
    }
    if(close>=0) {
      if(spread<-52 && g.span<pair.span*.74) { cancel(); wide(); }
      else world?.nearer?.(clamp((spread-20)/150));
      return;
    }
    if(!pair.zooms) {
      if(Math.abs(spread)<16 || Math.abs(spread)<Math.abs(g.y-pair.y)*1.2) return;
      pair.zooms=true; pair.last=g.span;
    }
    // On an animal it is the animal you want closer.
    const i=pair.on??-1;
    if(spread>96 && i>=0 && !muted.has(i) && world?.close!==undefined) {
      world.reach?.(pair.from??0);
      cancel(); actions.did?.('closer'); partAction(i,'cue'); world.focus(i);
      return;
    }
    if(!world?.reach) return;
    if(Math.abs(spread)>30) actions.did?.(spread>0?'closer':'wide');
    world.reach(world.reach()+(pair.last!-g.span)/(.42*Math.min(el.clientWidth,el.clientHeight)));
    pair.last=g.span;
  }
  function cancel() {
    if(close>=0) world?.nearer?.(0);
    clearTimeout(timer);
    if(held && solo>=0) partAction(solo,'solo');
    letGo();
    if(!mouse || close>=0) world?.hover?.(-1);
    path=[]; contacts.clear(); pair=undefined; held=false; dragging=false;
    cursor('');
  }
  function down(e:PointerEvent) {
    if(contacts.size>=2 || e.button!==0) return;
    // The other finger of a pinch is on the song names: neither a drag here nor a new song there.
    if(lively() && !contacts.size && e.isPrimary===false) { window.dispatchEvent(new Event('lull-pinch')); return; }
    const p=point(e);
    el.setPointerCapture(e.pointerId);
    contacts.set(e.pointerId,p);
    if(contacts.size===2) {
      clearTimeout(timer);
      if(held && solo>=0) partAction(solo,'solo');
      letGo();
      held=dragging=false;
      world?.hover?.(-1);
      pair=geometry();
      if(lively() && !map && close<0) { pair.on=world?.groupAt?.(...middle(),REACH.thumb)??-1; pair.from=world?.reach?.()??0; }
      timer=window.setTimeout(calm,420);
      return;
    }
    distance=0;
    path=[p]; mouse=e.pointerType==='mouse';
    if(map) { preview(p); return; }
    close=world?.close??-1;
    partner=-1;
    if(close>=0 && world && world.groups.length>1){
      const i=(close+1)%world.groups.length, q=world.groupScreen(i),[x,y]=norm(p);
      if(q && Math.hypot((x-q.x)*el.clientWidth/2,(y-q.y)*el.clientHeight/2)<54)partner=i;
    }
    hit=close>=0 ? close : world?.groupAt?.(...norm(p),mouse?REACH.mouse:REACH.thumb)??-1;
    if(hit<0 && mouse && pointed && p.t-pointed.p.t<1500 && Math.hypot(p.x-pointed.p.x,p.y-pointed.p.y)<30) hit=pointed.i;
    pointed=undefined;
    if(muted.has(hit)) hit=-1;
    // It waits under the thumb, so there is time to take it.
    if(hit>=0 && (!mouse || close>=0)) { world?.hover?.(hit); labels?.show(hit); }
    // It lights up under the finger, and open water draws them over, before anyone knows what the finger will do.
    if(lively()) { if(hit>=0) world?.greet?.(hit,false); else if(!mouse) attend(p); }
    const s=getSession();
    if(!s.playing && !s.starting) void play(mode,true);
    timer=window.setTimeout(()=>{
      held=true;
      if(hit>=0) { partAction(hit,'solo'); if(close>=0 && lively()) world?.nearer?.(1); }
      else {
        path.push({...p,t:p.t+300}); light.flash('accent',0,...norm(p)); cursor('crosshair');
        // From here a line is a melody. Only a thumb that goes on resting calls the animals.
        if(!mouse) timer=window.setTimeout(()=>call(p),350);
      }
    },hit>=0?HOLD_MS:mouse?420:300);
  }
  function move(e:PointerEvent) {
    const p=point(e);
    if(!contacts.has(e.pointerId)) {
      if(map && e.pointerType==='mouse')preview(p);
      if(!contacts.size && e.pointerType==='mouse' && !map){
        mouse=true;
        if((world?.close??-1)>=0)return;
        attend(p);
        const over=world?.groupAt?.(...norm(p))??-1;
        world?.hover?.(over);
        pointed=over>=0?{i:over,p}:undefined;
        if(over>=0) labels?.show(over);
        cursor(over>=0?'pointer':'');
      }
      return;
    }
    contacts.set(e.pointerId,p);
    if(map && !pair){preview(p);return;}
    if(pair) {
      const g=geometry(), squeezed=Math.abs(g.span-pair.span), down=g.y-pair.y;
      if(squeezed>14 || Math.abs(down)>14) clearTimeout(timer);
      if(down>48 && squeezed<30) calm();
      // Two fingers that rested first may still zoom.
      if(lively()) { zoomBy(g); return; }
      if(pair.done) return;
      if(close>=0){if(pair.span-g.span>38){cancel();wide();}return;}
      const spread=g.span-pair.span, pinched=conductGesture({target:'pair',spread,travel:pair.y-g.y,zoomable:true})==='map';
      // Fingers together: more of the reef. Apart: back in. From the seat, apart opens the map.
      if(!map && world?.reach && (pair.zooms || pinched && (spread<0 || world.reach()>0))) {
        if(!pair.zooms) { pair.zooms=true; pair.last=g.span; actions.did?.('wide'); }
        world.reach(world.reach()+(pair.last!-g.span)/(.42*Math.min(el.clientWidth,el.clientHeight)));
        pair.last=g.span;
      } else if(pinched) {
        const z=clamp((map?1:0)+(g.span-pair.span)/140,-.6,1);
        world?.zoom?.(z);
        if(z>=.94){cancel();actions.did?.('map');actions.map();}
        else if(map && z<.35){cancel();actions.back?.();}
      }
      return;
    }
    // Keep the start and recent samples without letting a long stroke grow indefinitely.
    if(path.length>=1024) path=path.filter((_,i)=>i%2===0);
    const prev=path[path.length-1];
    path.push(p);
    if(close>=0){
      if(Math.hypot(path[0].x-p.x,path[0].y-p.y)>=16)clearTimeout(timer);
      if(!held && (dragging || reading(false)==='lead'))lead(p);
      return;
    }
    // A thumb that slides over open water takes the first animal it comes to.
    if(hit<0 && !mouse && !held && leads(p)){
      const over=world?.groupAt?.(...norm(tip(p)),REACH.thumb)??-1;
      if(over>=0 && !muted.has(over)) hit=over;
    }
    if(hit<0){
      const dx=prev.x-p.x,dy=prev.y-p.y,ds=Math.hypot(dx,dy);
      const at=tip(p), [x,y]=norm(at);
      if(held){
        distance+=ds;
        if(!gathered.length) world?.lead?.(world.groups.findIndex(g=>g.school),x,y);
        if(distance>=21 && p.t-sounded>=48){
          distance=0;sounded=p.t;
          player.pluck(x,y);
          world?.stir?.(x,y,.46);
        }
      }else if(ds>0){
        const speed=ds/Math.max(1,p.t-prev.t);
        if(path.length%4===0) world?.stir?.(x,y,speed>.7?1:.22);
        attend(at);
      }
    }
    if(Math.hypot(path[0].x-p.x,path[0].y-p.y)>=(hit>=0&&!mouse?18:12)) clearTimeout(timer);
    // The body follows at once. Its note waits until this is surely no swipe or flick.
    if(hit>=0 && !mouse && !dragging && !held && lively() && Math.hypot(path[0].x-p.x,path[0].y-p.y)>=8) collect(hit,tip(p));
    if(hit>=0 && (dragging || leads(p))) lead(p);
  }
  function up(e:PointerEvent) {
    if(!contacts.has(e.pointerId)) return;
    const p=point(e), a=path[0];
    if(pair && close<0 && !lively())world?.zoom?.(map?1:0);
    if(close>=0 && world && !map){
      path.push(p);
      // A finger that rested into the solo and then drew has drawn a tune.
      const drew=path.some(q=>Math.hypot(q.x-a.x,q.y-a.y)>=24);
      if(pair || held && !drew){cancel();return;}
      if(solo>=0)partAction(solo,'solo');
      const i=close, part=musician(world,i).part, read=held?'tune':reading(true);
      // A slow circle looks like a lead until it closes.
      const kind=dragging && read!=='choir'?'lead':read;
      if(dragging && kind==='choir')letGo();
      if(kind!=='wait' && kind!=='feature')actions.did?.(kind);
      if(kind==='feature'){
        // The first tap already sounds. A second one right after it goes back.
        if(tapped && p.t-tapped.t<320 && Math.hypot(p.x-tapped.x,p.y-tapped.y)<36)wide();
        else {tapped=p;partAction(i,'cue');if(lively())world.greet?.(i,true);}
      }else if(kind==='lead'){lead(p);letGo(true);}
      else if(kind==='tune')tune(i,true);
      else if(kind==='next')world.focus((i+(a.x>p.x?1:-1)+world.groups.length)%world.groups.length);
      else if(kind==='duet'){
        command({kind,part,other:musician(world,partner).part});world.playPose?.('duet');
      }else if(kind==='trick'){command({kind,part});world.perform?.(i);}
      else if(kind==='choir'){command({kind,part});world.playPose?.('choir');echoesUntil=performance.now()+5000;}
      cancel();return;
    }
    if(world?.close!==undefined && held && hit<0 && !pair && !mouse)tune(gathered[0]??nearest(a)[0],false);
    if(held && hit<0 && path.length===2 && mouse) actions.tools();
    // A fast sideways thumb stroke can start on a swimmer.
    const quick=!map && !held && !pair && !dragging && (!mouse && world?.close!==undefined || hit<0) && (mouse
      ? p.t-a.t<520 && Math.abs(p.x-a.x)>1.6*Math.abs(p.y-a.y) && conductGesture({target:'water',path:[...path,p]})==='sweep'
      : thumbSwipe([...path,p]));
    if(quick) { cancel(); actions.step(a.x>p.x?1:-1); return; }
    if(!map && !held && !pair) {
      if(!mouse && hit>=0 && flickUp([...path,p])) {
        const i=hit;
        cancel(); command({kind:'trick',part:musician(world!,i).part}); world!.perform?.(i); actions.did?.('trick');
        return;
      }
      if(hit<0 && slash([...path,p])) { path.push(p); scatter(); cancel(); return; }
    }
    // A thumb rolls a little as it taps.
    if(!mouse && !map && !held && !pair && !dragging && hit>=0 && p.t-a.t<HOLD_MS && Math.hypot(p.x-a.x,p.y-a.y)<22) {
      const i=hit;
      cancel(); partAction(i,'cue'); if(world?.close!==undefined)world.focus(i);
      return;
    }
    // Only a mouse throws an animal away. A thumb that slips just lets it go.
    if(dragging && !held && mouse) {
      path.push(p);
      const way=heading();
      // A quick throw, or one that ends at the edge, sends it away. A longer lead just lets it go.
      const [x,y]=norm(p);
      if(way && Math.abs(way[1])>Math.abs(way[0]) && (p.t-a.t<520 || Math.abs(x)>.93 || Math.abs(y)>.93)) {
        const thrown=gathered.length?gathered:[hit];
        letGo();
        for(const i of thrown) partAction(i,'mute',0,way);
      }
    }
    if(dragging && leading && !pair) {
      lead(p);
      const other=leading.free?-1:mate, i=hit;
      letGo(true);
      if(other>=0 && world) {
        command({kind:'duet',part:musician(world,i).part,other:musician(world,other).part});
        world.pair?.(i,other);
        actions.did?.('pair');
      }
    }
    if(held || pair || dragging) { cancel(); return; }
    path.push(p);
    const kind=conductGesture({target:hit>=0?'player':'water',path});
    if(map) {
      const id=world?.mapHit?.(...norm(p));
      if(id && Math.hypot(a.x-p.x,a.y-p.y)<12) { navigator.vibrate?.(8); actions.dive(id); }
      else if(!mouse) { peeked=''; actions.peek?.(''); }
    } else if(hit>=0) {
      const way=mouse?heading():undefined;
      if(way) partAction(hit,'mute',0,way);
      else if(kind==='cue') partAction(hit,kind);
    } else if(kind==='accent') {
      const again=tapped && p.t-tapped.t<360 && Math.hypot(tapped.x-p.x,tapped.y-p.y)<26;
      tapped=again?undefined:p;
      if(again) { world?.swimTo?.(...norm(p)); actions.did?.('swim'); }
      // A second tap on an animal is for the animal too.
      else if(accent(...norm(p))) tapped=undefined;
    }
    cancel();
  }
  const leave=()=>{ world?.hover?.(-1); if(mouse) world?.look?.(0,0); };
  const lost=(e:PointerEvent)=>{ if(contacts.has(e.pointerId)) cancel(); };
  let out=0, outAt=0;
  const wheel=(e:WheelEvent)=>{
    if(map || !e.deltaY) return;
    e.preventDefault();
    const by=e.deltaY*(e.deltaMode?16:1), at=world?.reach?.()??0;
    // A trackpad pinch and the wheel both zoom. From the seat the wheel still swims in, and back again once you have swum.
    if((world?.close??-1)>=0) {
      // One stray notch does not end the visit.
      out=by<0 || e.timeStamp-outAt>400?Math.max(0,by):out+by; outAt=e.timeStamp;
      if(by>0) { if(!lively() || out*(e.ctrlKey?6:1)>=140) { out=0; wide(); } return; }
    }
    else if(world?.reach && (e.ctrlKey || at>0 || by>0 && !world.roaming)) {
      const to=at+clamp(by*(e.ctrlKey?6:1),-160,160)/900;
      // The plain wheel stops at the seat: from there it swims in.
      world.reach(e.ctrlKey || at<0 ? to : Math.max(0,to));
      actions.did?.('wide');
      return;
    }
    if(e.ctrlKey) return;
    world?.stroke?.(-4*clamp(e.deltaY*(e.deltaMode?16:1)/1200,-.1,.1));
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
  let beats=0, drawnAt=0, pulse=0, livesAt=0, groups='';
  let joining=player.telemetry.joining;
  const hits=[...player.telemetry.hits];
  function frame(t:number) {
    const steps=Math.min(6,(t-drawnAt)/16.7); drawnAt=t;
    const last=path[path.length-1];
    const playingLine=replay.length && t-replayAt<replay[replay.length-1].t-replay[0].t+450;
    if(playingLine && !last && (world?.close??-1)>=0){
      const q=replay.find(q=>q.t-replay[0].t>=t-replayAt)??replay[replay.length-1];
      world?.guide?.(...norm(q));
    }
    const hideBack=map || (world?.close??-1)<0;
    if(back && back.hidden!==hideBack){back.hidden=hideBack;actions.proximity?.(!hideBack);}
    if(last && close>=0)world?.hover?.(hit);
    if(last && close>=0 && !pair && !map && lively()){
      // Just above the thumb, so you see what you lead.
      const rise=mouse?0:clamp((t-path[0].t)/260);
      world?.guide?.(...norm({...last,y:Math.max(.08*el.clientHeight,last.y-62*rise)}));
    }
    root.classList.toggle('harmony',t<echoesUntil && (world?.close??-1)>=0);
    light.draw(t,pair?[]:playingLine && !last?replay:mouse?path:path.slice(-90).map(p=>tip(p,p===last?t:p.t)),gathered,
      !pair && last && hit>=0 ? {i:hit, aim:leading && {...leading,rows:world?.rows??rowsUnder(.44)}} : undefined);
    if(!world) return;
    // The light keeps rising over a resting thumb, and the animals with it.
    if(!mouse && !dragging && gathered.length && last) world.gather?.(gathered,...norm(tip(last,t)));
    const tel=player.telemetry, playing=getSession().playing;
    if(echoes!==tel.echoes){
      echoes=tel.echoes;
      const q=tel.echoPoint;
      if(q){light.flash('accent',0,...q);world.stir?.(...q,.5);}
    }
    pulse=beats!==tel.beats?1:pulse*.92**steps;
    beats=tel.beats;
    world.setLevel?.(playing?tel.breath:.3,playing?pulse:0);
    if(playing && joining!==tel.joining) {
      joining=tel.joining;
      if(joining) labels?.joining(joining);
    }
    // The sea fills, brightens and moves with the song.
    world.song?.(playing?tel.full??.5:.3,playing?tel.section:undefined,playing?tel.rise??0:0,tel.peaks??0);
    if(star>=0 && solo<0) {
      const on=tel.featured===musician(world,star).part;
      heard||=on;
      if(heard?!on:t-starAt>12000) feature(-1);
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
    if(!map) labels?.draw(t,el.clientWidth,el.clientHeight,muted,!mouse && contacts.size?gathered[0]??hit:-1,solo);
  }
  everyFrame.add(frame);
  return {
    setMap(on:boolean) {
      if(map===on) return;
      cancel();
      if(solo>=0) partAction(solo,'solo');
      feature(-1);
      leave();
      light.clear();
      if(on)wide();
      root.hidden=on;
      peeked='';map=on;
    },
    mode, directMute:!!world?.mute, directDim:!!world?.dim,
    partAction, muted, leaving, levels, accent, volume, tempo, get scale(){return scale;}, get solo(){return solo;},
    dispose(){
      cancel();
      if(solo>=0) command({kind:'solo',part:null});
      world?.hold?.(-1); feature(-1); leave();
      world?.groups.forEach((_,i)=>{ world.dim?.(i,1); world.mute?.(i,false); });
      light.clear();
      back?.remove();actions.proximity?.(false);
      root.replaceChildren(); everyFrame.delete(frame);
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
