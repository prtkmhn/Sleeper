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

it('picks cast members, solos at 20%, leads, mutes and returns',()=>{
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
  c.hold(0);expect(c.brightness(1)).toBe(.2);expect(c.brightness(0)).toBe(1);
  c.dim(0,.5);expect(c.brightness(0)).toBe(.5);
  c.hover=1;
  c.lead(0,[-5,-15,8]);tick(110);
  expect(c.groupPos(0)![0]).toBeLessThan(-4);
  c.hold(-1);c.mute(0,true);tick(150);
  expect(c.screenOf(vp,0)!.x).toBeGreaterThan(.8);
  c.mute(0,false);tick(150);
  expect(Math.abs(c.screenOf(vp,0)!.x)).toBeLessThan(.4);
  expect(c.flashOf(0)).toBeLessThan(.001);
});
