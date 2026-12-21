import {expect,it} from 'vitest';
import {conductGesture} from '../src/ui/gestures';

const trace=(dx:number,dy:number,t:number)=>[{x:30,y:80,t:0},{x:30+dx,y:80+dy,t}];
it.each([
  [2,1,140,'cue','accent'],[0,3,510,'solo','tools'],[80,1,132,'mute','sweep'],
  [80,1,470,'none','sweep'],[3,87,110,'swell','none'],[34,34,240,'none','none'],
] as const)('locks the target for %i %i %i',(x,y,t,player,water)=>{
  const path=trace(x,y,t);
  expect(conductGesture({target:'player',path})).toBe(player);
  expect(conductGesture({target:'water',path})).toBe(water);
});
it('requires a full gesture away from the screen centre',()=>{
  const path=Array.from({length:33},(_,i)=>({x:111+66*Math.cos(i*Math.PI/16),y:222+55*Math.sin(i*Math.PI/16),t:i*32}));
  expect(conductGesture({target:'water',path})).toBe('tempo');
  expect(conductGesture({target:'water',path:path.slice(0,17)})).toBe('none');
  expect(conductGesture({target:'player',path})).toBe('none');
});
it('distinguishes parallel motion, expansion, contraction and explicit mood entry',()=>{
  expect(conductGesture({target:'pair',spread:6,travel:55})).toBe('volume');
  expect(conductGesture({target:'pair',spread:55,travel:12})).toBe('map');
  expect(conductGesture({target:'pair',spread:-55,travel:12})).toBe('none');
  expect(conductGesture({target:'mood'})).toBe('describe');
});
