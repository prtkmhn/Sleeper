import {expect,it} from 'vitest';
import {STAGES} from '../src/core/stage';
import {Creatures} from '../src/world/parts/creatures';

function animals(){
  const gl=new Proxy({}, {get:(_,key)=>key==='getProgramParameter'?()=>true:key==='getActiveUniform'?()=>({name:'test'}):()=>({})});
  return new Creatures(gl as WebGL2RenderingContext);
}
for(const stage of Object.values(STAGES)){
  it('builds the contracted groups for '+stage.id,()=>{
    const c=animals();
    c.populateCast(stage.cast,[0,0,0],5,1);
    const players=stage.cast.filter(p=>p.role!=='scenery');
    expect(c.groups).toHaveLength(players.length);
    for(const p of players){
      expect(c.groups.find(g=>g.id===p.species)).toMatchObject({role:p.role,visible:p.count,voice:p.part,instrument:p.instrument});
    }
    expect(c.groups.reduce((s,g)=>s+g.visible,0)).toBeLessThanOrEqual(40);
    c.clear();
  });
}

import {lookAt,mul,perspective} from '../src/world/math';
import type {Frame} from '../src/world/frame';

it('picks cast members, solos the held group, leads, mutes and returns',()=>{
  const c=animals();
  c.populateCast(STAGES.study.cast,[0,-22,0],7,1);
  const view=lookAt([0,-18,45],[0,-18,0],[0,1,0]);
  const proj=perspective(1.3,.46,.1,200),vp=mul(proj,view);
  const f={time:0,cam:[0,-18,45],fwd:[0,0,-1],beat:0,view,proj} as Frame;
  function tick(n:number){for(let j=0;j<n;j++){f.time+=1/60;c.update(1/60,f,[]);}}
  tick(60);
  for(let i=0;i<c.groups.length;i++){
    const p=c.screenOf(vp,i)!;
    expect(c.groupAt(vp,p.x,p.y,390,844)).toBe(i);
    c.note(c.groups[i].voice);expect(c.flashOf(i)).toBe(1);
  }
  c.hold(0);expect(c.brightness(1)).toBe(.42);expect(c.brightness(0)).toBe(1);
  c.dim(0,.5);expect(c.brightness(0)).toBe(.5);
  c.hover=1;
  c.lead(0,[-5,-15,8]);tick(130);
  expect(c.groupPos(0)![0]).toBeLessThan(-4);
  c.hold(-1);c.mute(0,true);tick(150);
  expect(c.screenOf(vp,0)!.x).toBeGreaterThan(.8);
  c.mute(0,false);tick(420);
  expect(Math.abs(c.screenOf(vp,0)!.x)).toBeLessThan(.4);
  expect(c.flashOf(0)).toBeLessThan(.001);
});

it('caps player groups but allows two untrimmed schools',()=>{
  const c=animals(),school={...STAGES.study.cast[1],count:128};
  c.populateCast([school,school,...STAGES.lullaby.cast,...STAGES.sleep.cast],[0,0,0],2,.5);
  expect(c.groups.filter(g=>g.school).map(g=>g.visible)).toEqual([128,128]);
  expect(c.groups.length).toBe(5);
});

it('keeps anemones fixed, breaches the waterline when asked or at a big moment, never on a note, and changes pace',()=>{
  const c=animals();
  const view=lookAt([0,0,45],[0,0,0],[0,1,0]);
  const proj=perspective(1.3,.46,.1,200);
  const f={time:0,cam:[0,0,45],fwd:[0,0,-1],beat:0,view,proj} as Frame;
  const step=(n:number)=>{for(let j=0;j<n;j++){f.time+=1/60;c.update(1/60,f,[]);}};
  c.populateCast(STAGES.focus.cast,[0,-6,0],2,.5);
  step(1);
  const garden=c.groups.findIndex(g=>g.role==='garden');
  const location=c.groupPos(garden);
  c.note('arp');step(20);
  expect(c.groupPos(garden)).toEqual(location);
  for(const stage of [STAGES.move,STAGES.skipping]){
    c.configureStage(stage);c.populateCast(stage.cast,[0,-2,0],4,.5);
    step(1);expect(c.groupPos(0)![1]).toBeLessThan(0);
    const highest=(n:number)=>{let top=-99;while(n--){step(1);top=Math.max(top,c.groupPos(0)![1]);}return top;};
    c.song(.5,'grow',0,0);
    c.note('bells');expect(highest(120)).toBeLessThan(0);
    c.perform(0);expect(highest(120)).toBeGreaterThan(0);
    // It rests between leaps, then the next big moment brings it up again.
    step(3600);expect(c.groupPos(0)![1]).toBeLessThan(0);
    c.song(.9,'big',1,1);expect(highest(360)).toBeGreaterThan(0);
  }
  const swim=(speed:number,n:number)=>{
    c.populateCast(STAGES.study.cast,[0,-22,0],2,.5);
    c.tempo(speed);step(n);return c.groupPos(0)![0];
  };
  expect(swim(1,60)).toBeCloseTo(swim(1.25,48));
});

// A wide window has no speed limit (Infinity), which once turned a tapped animal's place into NaN.
it.each([['phone',.46],['laptop',1.6]] as const)('keeps every tapped animal in the picture on a %s',(_,aspect)=>{
  const view=lookAt([0,-18,45],[0,-18,0],[0,1,0]), proj=perspective(1.1,aspect,.1,420);
  for(const stage of [STAGES.sleep,STAGES.odyssey,STAGES.study]){
    const c=animals();
    c.populateCast(stage.cast,[0,-22,0],7,1);
    const f={time:0,cam:[0,-18,45],fwd:[0,0,-1],beat:0,view,proj} as Frame;
    const tick=(n:number)=>{for(let j=0;j<n;j++){f.time+=1/30;c.update(1/30,f,[]);}};
    tick(60);
    c.groups.forEach((g,i)=>{
      if(g.role==='scenery') return;
      c.feature(i); tick(600);
      for(let k=0;k<20;k++){
        tick(15);
        const s=c.screenOf(mul(proj,view),i);
        expect(s,stage.id+' '+g.species).not.toBeNull();
        expect(Math.abs(s!.x),stage.id+' '+g.species).toBeLessThan(1);
      }
    });
    c.clear();
  }
});
it('gives every fish of a leading group its own room on a narrow phone',()=>{
  const view=lookAt([0,-18,45],[0,-18,0],[0,1,0]), proj=perspective(1.1,.46,.1,420);
  for(const [stage,species] of [[STAGES.rain,'rockfish'],[STAGES.focus,'clownfish'],[STAGES.skipping,'flyingFish'],[STAGES.uplift,'wrasse']] as const){
    const c=animals();
    c.populateCast(stage.cast,[0,-22,0],7,1);
    const f={time:0,cam:[0,-18,45],fwd:[0,0,-1],beat:0,view,proj} as Frame;
    const tick=(n:number)=>{for(let j=0;j<n;j++){f.time+=1/30;c.update(1/30,f,[]);}};
    tick(60); c.feature(c.groups.findIndex(g=>g.species===species)); tick(300);
    const pod=(c as any).pods.find((p:any)=>p.sp.id===species), fish=[pod.leader,...pod.members.map((m:any)=>m.sw)];
    expect(fish.length,species).toBeGreaterThan(2);
    let touching=0;
    for(let k=0;k<100;k++){
      tick(5);
      // Three points along each body, nearer than half a body width means they pass through each other.
      const bodies=fish.map(sw=>({own:sw.size*pod.sp.length,at:[-.3,0,.3].map(u=>sw.pos.map((v:number,q:number)=>v+sw.dir[q]*u*sw.size*pod.sp.length))}));
      if(bodies.some((a,x)=>bodies.some((b,y)=>y>x&&a.at.some(p=>b.at.some(q=>Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2])<.1*(a.own+b.own)))))) touching++;
    }
    expect(touching,stage.id+' '+species).toBeLessThan(10);
    c.clear();
  }
});
