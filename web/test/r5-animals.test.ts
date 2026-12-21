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
