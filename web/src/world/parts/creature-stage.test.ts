import { gait, Habit } from './habit-clock';
import { swim, type Body } from './motion';
import { expect, it, vi } from 'vitest';
import { STAGES } from '../../core/stage';
import { lookAt, mul, perspective } from '../math';
import type { Frame } from '../frame';
import { players, stock } from '../stage/cast';
import { Creatures } from './creatures';

function ensemble(){
  const gl=new Proxy({}, {get:(_,k)=>k==='getProgramParameter'?()=>true:k==='getActiveUniform'?()=>({name:'test'}):()=>({})});
  return new Creatures(gl as WebGL2RenderingContext);
}

it('bounds free cleaner acceleration when a host crosses behind it',()=>{
  for(const hz of [30,60,120]){
    const fish:Body={pos:[0,0,0],dir:[1,0,0],roll:0,bend:0,yawRate:0,pitchRate:0,speed:2,effort:1};
    let worst=0;
    for(let i=0;i<12*hz;i++){
      const {speed,yawRate,pitchRate}=fish;
      const side=Math.sin(3*i/hz);
      swim(fish,[-8,4*side,side],4.2,1.7,3.6,1/hz,.8,1.1,true);
      worst=Math.max(worst,Math.abs(fish.speed-speed),Math.hypot(fish.yawRate-yawRate,fish.pitchRate-pitchRate));
    }
    expect(worst*hz).toBeLessThanOrEqual(6.000001);
  }
});

it('keeps five performers even if two schools exceed the old allocation',()=>{
  const a={...STAGES.study.cast[1],count:42};
  const b={...STAGES.sleep.cast[1],count:58};
  const cast=players([a,b,...STAGES.lullaby.cast,...STAGES.focus.cast]);
  const c=ensemble();
  c.populateCast(cast,[0,-10,0],7,.5);
  expect(c.groups).toHaveLength(5);
  expect(c.groups.filter(g=>g.school).map(g=>g.visible)).toEqual([42,58]);
  c.clear();
});

it.each(['focus','study','sleep','move'])('stocks passing shoals outside the %s controls',id=>{
  const stage=STAGES[id],c=ensemble();
  stock(c,stage,[0,-8,0],5,.35,{layers:{},trims:{},parts:{}});
  const view=lookAt([0,-8,45],[0,-8,0],[0,1,0]);
  const proj=perspective(1.3,.46,.1,200);
  const vp=mul(proj,view);
  const frame={time:0,cam:[0,-8,45],fwd:[0,0,-1],beat:0,view,proj} as Frame;
  for(let j=0;j<300;j++){
    frame.time+=1/30;
    c.update(1/30,frame,[]);
  }
  expect(c.groups.length).toBe(players(stage.cast).length);
  expect(c.routes().length).toBeGreaterThan(c.groups.length+6);
  expect(c.lives(vp)).toMatchObject({arrivals:1,background:expect.any(Number)});
  for(const [i] of c.groups.entries()){
    const p=c.screenOf(vp,i);
    expect(p).toBeTruthy();
    expect(c.groupAt(vp,p!.x,p!.y,390,844)).toBe(i);
  }
  c.clear();
});

it('gives each performing species a distinct stroke and a smooth independent clock',()=>{
  const ids=new Set(Object.values(STAGES).flatMap(stage=>players(stage.cast).map(a=>a.species)));
  expect([...ids].sort()).toEqual(Object.keys(gait).sort());
  expect(new Set(Object.values(gait).map(row=>row.join(','))).size).toBe(ids.size);
  let largest=0;
  for(const [i,id] of [...ids].entries()){
    const h=new Habit(gait[id],Math.imul(1777,i+1));
    let last=0;
    for(let n=1;n<=60*300;n++){
      const w=h.weight, d=h.drive, age=h.age;
      h.advance(1/60,n/60,true);
      largest=Math.max(largest,Math.abs(w-h.weight),Math.abs(d-h.drive));
      if(age<0 && h.age>=0){
        expect(n-last).toBeGreaterThanOrEqual(20*60);
        expect(n-last).toBeLessThanOrEqual(60*60);
        last=n;
      }
    }
    expect(last).toBeGreaterThanOrEqual(240*60);
  }
  expect(largest).toBeLessThan(.025);
});

it('keeps staged motion independent of beat spikes across a complete habit',()=>{
  const view=lookAt([0,-8,45],[0,-8,0],[0,1,0]);
  const proj=perspective(1.3,.46,.1,200);
  function trace(sound:boolean){
    const c=ensemble();
    stock(c,STAGES.sleep,[0,-8,0],5,.35,{layers:{},trims:{},parts:{}});
    const frame={time:0,cam:[0,-8,45],fwd:[0,0,-1],beat:0,view,proj} as Frame;
    const track:number[]=[];
    const whale=c['pods'][0].leader;
    let speed=0, turn=0, maxSpeedStep=0, maxTurnStep=0, hanging=false;
    for(let j=0;j<75*60;j++){
      frame.time+=1/60;
      frame.beat=sound && j%30===0 ? 1 : 0;
      c.update(1/60,frame,[]);
      track.push(...whale.pos,...whale.dir,whale.tilt);
      if(whale.tilt>1) hanging=true;
      if(j){
        maxSpeedStep=Math.max(maxSpeedStep,Math.abs(speed-whale.speed));
        maxTurnStep=Math.max(maxTurnStep,Math.abs(turn-whale.yawRate));
      }
      speed=whale.speed; turn=whale.yawRate;
    }
    c.clear();
    expect(hanging).toBe(true);
    expect(maxSpeedStep).toBeLessThan(.5);
    expect(maxTurnStep).toBeLessThan(.1);
    return track;
  }
  expect(trace(true)).toEqual(trace(false));
});

it('picks the visible body on a narrow phone and ignores empty water and muted groups',()=>{
  const c=ensemble();
  stock(c,STAGES.study,[0,-8,0],5,.35,{layers:{},trims:{},parts:{}});
  const view=lookAt([0,-8,45],[0,-8,0],[0,1,0]), proj=perspective(1.3,320/568,.1,200);
  const vp=mul(proj,view);
  const frame={time:0,cam:[0,-8,45],fwd:[0,0,-1],beat:0,view,proj} as Frame;
  for(let j=0;j<60;j++) c.update(1/60,frame,[]);
  const forms=c['formations'];
  for(const f of forms)f.visible=0;
  for(const i of [0,1]){
    const f=forms[i];
    f.visible=1;f.positions[0]=[0,-8,i===0?-10:15];f.alpha[0]=1;
  }
  expect(c.groupAt(vp,0,0,320,568,32)).toBe(1);
  c.mute(1,true);
  expect(c.groupAt(vp,0,0,320,568,32)).toBe(0);
  expect(c.groupAt(vp,0,.8,320,568,32)).toBe(-1);
  c.clear();
});

it('swims higher and remains near the last height without retaining a hand',()=>{
  const c=ensemble();
  stock(c,STAGES.focus,[0,-8,0],5,.35,{layers:{},trims:{},parts:{}});
  const view=lookAt([0,-8,45],[0,-8,0],[0,1,0]), proj=perspective(1.3,320/568,.1,200);
  const vp=mul(proj,view);
  const frame={time:0,cam:[0,-8,45],fwd:[0,0,-1],beat:0,view,proj} as Frame;
  const tick=(n:number)=>{for(let j=0;j<n;j++){frame.time+=1/60;c.update(1/60,frame,[]);}};
  tick(80);
  c.gather([0],[0,-19,16]);tick(120);
  const low=c.screenOf(vp,0)!.y;
  c.gather([0],[0,3,16]);tick(120);
  const high=c.screenOf(vp,0)!.y;
  expect(high-low).toBeGreaterThan(.6);
  c.release(true);tick(120);
  expect(c.handAt).toBeNull();
  expect(Math.abs(c.screenOf(vp,0)!.y-high)).toBeLessThan(.18);
  tick(165);
  expect(c['settling'].size).toBe(0);
  c.clear();
});

it.each(Object.keys(STAGES))('brings a singing animal closer and lets the others lean toward it, without hurry, in %s',id=>{
  const view=lookAt([0,-8,45],[0,-8,0],[0,1,0]), proj=perspective(1.3,.46,.1,200);
  // Beside the same song with the leaning switched off: where an animal is on its lap moves it by more than the leaning does.
  const watched=3000, swimFor=(sings:boolean)=>{
    const stage=STAGES[id], c=ensemble();
    stock(c,stage,[0,-8,0],5,.35,{layers:{},trims:{},parts:{}});
    const frame={time:0,cam:[0,-8,45],fwd:[0,0,-1],beat:0,view,proj} as Frame;
    (c as unknown as {nextMeet:number}).nextMeet=Infinity; // the leaning alone: meeting someone moves an animal more
    const n=c.groups.length, voice=stage.cast.find(a=>a.role==='hero')!.part, star=c.groups.findIndex(g=>g.voice===voice);
    let near=0, apart=0, fastest=0, last:number[][]=[];
    for(let k=0;k<600+watched;k++){
      frame.time+=1/30;
      if(sings && k>=300 && k%30===0) c.note(voice);
      c.update(1/30,frame,[]);
      const at=c.groups.map((_,i)=>[...(c as unknown as {leaderOf(i:number):{pos:number[]}}).leaderOf(i).pos]);
      if(k>=300 && last.length) for(let i=0;i<n;i++) fastest=Math.max(fastest,30*Math.hypot(...at[i].map((v,a)=>v-last[i][a])));
      last=at;
      if(k<600) continue;
      near+=Math.hypot(...at[star].map((v,a)=>v-frame.cam[a]));
      for(let i=0;i<n;i++) if(i!==star) apart+=Math.hypot(...at[i].map((v,a)=>v-at[star][a]))/(n-1);
    }
    c.clear();
    return {near:near/watched,apart:apart/watched,fastest};
  };
  const sung=swimFor(true), quiet=swimFor(false);
  const still=vi.spyOn(Creatures.prototype as unknown as {listening():number[]},'listening').mockReturnValue([0,0,0]);
  const flat=swimFor(true); still.mockRestore();
  // The blue whale is so big and slow that it only comes a hair closer.
  expect(sung.near,id).toBeLessThan(flat.near*(id==='odyssey'?1:.99));
  expect(sung.fastest,id).toBeLessThan(Math.max(6,quiet.fastest*1.3));
},60_000);

it.each(Object.keys(STAGES))('answers a tap anywhere on the small life of %s, with a part of that song',id=>{
  const stage=STAGES[id],c=ensemble();
  stock(c,stage,[0,-8,0],5,.35,{layers:{},trims:{},parts:{}});
  const view=lookAt([0,-8,45],[0,-8,0],[0,1,0]),proj=perspective(1.3,.46,.1,200),vp=mul(proj,view);
  const frame={time:0,cam:[0,-8,45],fwd:[0,0,-1],beat:0,view,proj} as Frame;
  for(let j=0;j<60;j++){ frame.time+=1/30; c.update(1/30,frame,[]); }
  const own=stage.cast.map(a=>a.part), inside=c as unknown as {controlCount:number;cast:{voice:string}[];formations:{visible:number;alpha:number[];positions:[number,number,number][]}[];flash:number[]};
  let tapped=0;
  inside.formations.forEach((form,i)=>{
    if(i<inside.controlCount) return;
    expect(own).toContain(inside.cast[i].voice);
    for(let k=0;k<form.visible;k++){
      if(form.alpha[k]<.2) continue;
      const [x,y,z]=form.positions[k],w=vp[3]*x+vp[7]*y+vp[11]*z+vp[15];
      const nx=(vp[0]*x+vp[4]*y+vp[8]*z+vp[12])/w,ny=(vp[1]*x+vp[5]*y+vp[9]*z+vp[13])/w;
      if(w<1 || Math.abs(nx)>1 || Math.abs(ny)>1) continue;
      inside.flash.fill(0);
      const hit=c.poke(vp,nx+16/195,ny-16/422,390,844);
      if(!hit) continue; // A hidden pack is not drawn.
      tapped++;
      expect(own).toContain(hit.part);
      expect(Math.max(...inside.flash.slice(inside.controlCount))).toBe(1);
      return;
    }
  });
  expect(tapped).toBeGreaterThan(1);
  c.clear();
});

it.each(Object.keys(STAGES).filter(id=>id!=='ocean'))('gives the animals of %s company: they meet, come close, and never tear along',id=>{
  const view=lookAt([0,-8,45],[0,-8,0],[0,1,0]), proj=perspective(1.3,.46,.1,200), c=ensemble();
  stock(c,STAGES[id],[0,-8,0],5,.35,{layers:{},trims:{},parts:{}});
  const frame={time:0,cam:[0,-8,45],fwd:[0,0,-1],beat:0,view,proj} as Frame;
  type P={pos:number[]}; const inner=c as unknown as {bond?:{a:number;b:number};leaderOf(i:number):P;lengthOf(i:number):number};
  const far=(p:number[],q:number[])=>Math.hypot(...p.map((v,a)=>v-q[a]));
  let met=0, close=0, fastest=0, bond:unknown, last:number[][]=[];
  for(let k=0;k<100*30;k++){
    frame.time+=1/30; c.update(1/30,frame,[]);
    const at=c.groups.map((_,i)=>[...inner.leaderOf(i).pos]), b=inner.bond;
    if(b){
      if(b!==bond){ met++; bond=b; }
      if(far(at[b.a],at[b.b])<(inner.lengthOf(b.a)+inner.lengthOf(b.b))*.75+3) close++;
    }
    if(k>300) at.forEach((p,i)=>{ fastest=Math.max(fastest,30*far(p,last[i])); });
    last=at;
  }
  c.clear();
  expect(met,id).toBeGreaterThanOrEqual(STAGES[id].world==='abyss'?2:3); // bedtime songs take their time
  expect(close/30,id).toBeGreaterThan(10);
  expect(fastest,id).toBeLessThan(16);
},60_000);
