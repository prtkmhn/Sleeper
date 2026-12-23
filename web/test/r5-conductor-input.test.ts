import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { attach } from '../src/ui/conductor/controls';
import type { Ensemble } from '../src/ui/conductor/players';

const { conduct, volume, flash, setPart, pluck } = vi.hoisted(()=>({ conduct:vi.fn(), volume:vi.fn(), flash:vi.fn(), setPart:vi.fn(), pluck:vi.fn() }));
vi.mock('../src/audio/player',()=>({player:{conduct,pluck,telemetry:{hits:[]}}}));
vi.mock('../src/state/session',()=>({getSession:()=>({modeId:'sleep',playing:true}),setPart,setVolume:volume}));
vi.mock('../src/state/store',()=>({settings:{get:()=>({volume:.5})}}));
vi.mock('../src/ui/conductor/light',()=>({feedback:()=>({flash,clear:vi.fn()})}));

function setup() {
  const world = {
    stage:'sleep', groups:[{id:'spermWhale',voice:'bells',part:'bass'},{id:'angler',voice:'bells'}],
    groupAt:vi.fn((x:number):number=>x<0?0:-1), focus:vi.fn(), hold:vi.fn(), hover:vi.fn(), hero:vi.fn(), attend:vi.fn(), mute:vi.fn(), dim:vi.fn(), lead:vi.fn(), touch:vi.fn(),
    gather:vi.fn((groups:number[])=>groups), release:vi.fn(),
    groupScreen:vi.fn((i:number)=>({x:i?.5:-.5,y:0,r:.1}))
  };
  const canvas=Object.assign(new EventTarget(),{clientWidth:390,clientHeight:844,style:{},setPointerCapture:vi.fn()});
  const actions={map:vi.fn(),dive:vi.fn(),tools:vi.fn(),update:vi.fn(),step:vi.fn()};
  const control=attach(canvas as unknown as HTMLCanvasElement,{replaceChildren:vi.fn()} as unknown as HTMLElement,world as unknown as Ensemble,false,actions);
  const send=(event:string,x=90,y=400,id=1,button=0,at?:number,pointerType='touch')=>{
    const e=Object.assign(new Event(event),{clientX:x,clientY:y,pointerId:id,button,pointerType});
    if(at!==undefined) Object.defineProperty(e,'timeStamp',{value:at});
    return canvas.dispatchEvent(e);
  };
  return {control,send,world,actions};
}
beforeEach(()=>{
  vi.useFakeTimers();
  vi.stubGlobal('requestAnimationFrame',vi.fn());
  vi.stubGlobal('cancelAnimationFrame',vi.fn());
  vi.stubGlobal('window',Object.assign(new EventTarget(),{setTimeout}));
});
afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals();vi.clearAllMocks()});

it('holds the contracted part, dims its neighbour and releases on capture loss',()=>{
  const {world,send,control}=setup();
  send('pointerdown');vi.advanceTimersByTime(510);
  expect(conduct).toHaveBeenCalledWith({kind:'solo',part:'bass'});
  expect(world.hold).toHaveBeenCalledWith(0);
  expect(world.dim).toHaveBeenCalledWith(1,.6);
  send('lostpointercapture');
  expect(conduct).toHaveBeenLastCalledWith({kind:'solo',part:null});
  expect(world.hero).toHaveBeenNthCalledWith(1,0);
  expect(world.hero).toHaveBeenLastCalledWith(-1);
  expect(world.dim).toHaveBeenLastCalledWith(1,1);
  control.dispose();
});
it('cancels the solo deadline when a second contact arrives; volume belongs to the device',()=>{
  const {send,actions,control}=setup();
  send('pointerdown');send('pointerdown',210,400,2);
  send('pointermove',90,350);send('pointermove',210,350,2);
  send('pointermove',330,350,2);vi.advanceTimersByTime(600);
  send('pointerup');send('pointerup',330,350,2);
  expect(volume).not.toHaveBeenCalled();
  expect(actions.map).not.toHaveBeenCalled();
  expect(conduct).not.toHaveBeenCalled();
  control.dispose();
});
it('taps an animal into the middle for a solo, with no camera move',()=>{
  const {send,world,control}=setup();
  send('pointerdown');send('pointerup');
  expect(conduct).toHaveBeenLastCalledWith({kind:'feature',part:'bass'});
  expect(world.hero).toHaveBeenLastCalledWith(0);
  expect(world.focus).not.toHaveBeenCalled();
  control.dispose();
});
it('calls animals over with a slow hand and leaves the music alone',()=>{
  const {send,world,actions,control}=setup();
  send('pointermove',300,400,1,0,900,'mouse');
  send('pointerdown',300,400,1,0,1000);send('pointermove',330,410,1,0,1500);send('pointerup',360,420,1,0,2200);
  expect(world.attend).toHaveBeenCalledTimes(2);
  expect(conduct).not.toHaveBeenCalled();
  expect(actions.step).not.toHaveBeenCalled();
  control.dispose();
});
it.each(['touch','mouse'])('keeps a quick %s drag on its fish and permits song swipes from water',(kind)=>{
  const {send,world,actions,control}=setup();
  send('pointerdown',90,400,1,0,1000,kind);send('pointermove',180,402,1,0,1060,kind);send('pointerup',290,404,1,0,1140,kind);
  expect(actions.step).not.toHaveBeenCalled();
  expect(conduct).toHaveBeenCalledWith(expect.objectContaining({kind:'lead',part:'bass'}));
  expect(conduct).toHaveBeenLastCalledWith({kind:'endLead',part:'bass'});
  expect(setPart).toHaveBeenCalledTimes(1);
  send('pointerdown',330,400,1,0,2000,kind);send('pointermove',200,402,1,0,2060,kind);send('pointerup',100,404,1,0,2140,kind);
  expect(actions.step).toHaveBeenLastCalledWith(1);
  expect(world.mute).not.toHaveBeenCalled();
  control.dispose();
});
it('mutes and recalls without triggering a sweep',()=>{
  const {send,world,actions,control}=setup();
  send('pointerdown',90,600,1,0,1000,'mouse');send('pointerup',90,300,1,0,1080,'mouse');
  expect(actions.step).not.toHaveBeenCalled();
  expect(world.mute).toHaveBeenCalledWith(0,true,[0,1]);
  expect(conduct).toHaveBeenLastCalledWith({kind:'swell',part:'bass',amount:-1});
  control.partAction(0,'mute');
  expect(world.mute).toHaveBeenLastCalledWith(0,false);
  expect(conduct).toHaveBeenLastCalledWith({kind:'swell',part:'bass',amount:0});
  control.dispose();
});
it('ignores the right button',()=>{
  const {send,world,control}=setup();
  send('pointerdown',90,400,1,2);send('pointermove',90,310);
  vi.advanceTimersByTime(510);send('pointerup');
  expect(volume).not.toHaveBeenCalled();
  expect(conduct).not.toHaveBeenCalled();
  expect(world.focus).not.toHaveBeenCalled();
  control.dispose();
});
it('a dragged group plays from the first move, saves once and lingers on release',()=>{
  const {send,control,world}=setup();
  send('pointerdown',90,400,1,0,1000);send('pointermove',90,340,1,0,1300);send('pointermove',220,276,1,0,1700);send('pointerup',220,276,1,0,2100);
  // The halo clears the thumb, the pitch follows the raw contact.
  expect(world.gather).toHaveBeenLastCalledWith([0],2*220/390-1,1-2*(276-46)/844);
  expect(world.release).toHaveBeenCalledWith(true);
  expect(conduct.mock.calls.map(([c])=>c.kind)).toEqual(['lead','lead','endLead']);
  expect(setPart).toHaveBeenCalledTimes(1);
  expect(setPart).toHaveBeenCalledWith('bass',{pitch:(1-2*276/844)/.78,pan:(2*220/390-1)/.86});
  expect(world.mute).not.toHaveBeenCalled();
  control.dispose();
});
it('never silences an animal by a thumb that slips',()=>{
  const {send,control,world,actions}=setup();
  send('pointerdown',90,400,1,0,1000);send('pointermove',92,330,1,0,1050);send('pointerup',94,220,1,0,1110);
  send('pointerdown',90,400,1,0,2000);send('pointermove',120,440,1,0,2700);send('pointermove',160,560,1,0,2760);send('pointerup',190,680,1,0,2800);
  expect(world.mute).not.toHaveBeenCalled();
  expect(conduct.mock.calls.every(([c])=>['lead','endLead'].includes(c.kind))).toBe(true);
  expect(setPart).toHaveBeenCalledTimes(2);
  expect(actions.step).not.toHaveBeenCalled();
  control.dispose();
});
it('takes a tap that rolls, and holds the animal still from the first touch',()=>{
  const {send,control,world}=setup();
  send('pointerdown',90,400,1,0,1000);
  expect(world.groupAt).toHaveBeenLastCalledWith(2*90/390-1,1-2*400/844,32);
  expect(world.hover).toHaveBeenLastCalledWith(0);
  send('pointermove',100,411,1,0,1100);send('pointerup',101,413,1,0,1160);
  expect(conduct).toHaveBeenLastCalledWith({kind:'feature',part:'bass'});
  expect(world.hover).toHaveBeenLastCalledWith(-1);
  control.dispose();
});
it('brings the nearest animal to a thumb that rests on open water, and opens nothing',()=>{
  const {send,control,world,actions}=setup();
  send('pointerdown',300,500,1,0,1000);vi.advanceTimersByTime(700);
  expect(world.gather.mock.calls[0][0]).toEqual([1]);
  send('pointerup',300,500,1,0,2600);
  expect(world.release).toHaveBeenCalledTimes(1);
  expect(actions.tools).not.toHaveBeenCalled();
  control.dispose();
});
it('a thumb that slides over open water takes the first animal it comes to',()=>{
  const {send,world,actions}=setup();
  send('pointerdown',330,500,1,0,0);
  for(let i=1;i<=12;i++) send('pointermove',330-6*i,500,1,0,i*60);
  expect(world.gather).not.toHaveBeenCalled();
  for(let i=13;i<=30;i++) send('pointermove',330-6*i,500,1,0,i*60);
  expect(world.gather.mock.calls[0][0]).toEqual([0]);
  send('pointerup',150,500,1,0,1860);
  expect(world.release).toHaveBeenCalled();
  expect(actions.step).not.toHaveBeenCalled();
});
it('thrown any way by a mouse, a player leaves that way with its level kept',()=>{
  const {send,control,world}=setup();
  send('pointerdown',90,400,1,0,1000,'mouse');send('pointermove',90,340,1,0,1050,'mouse');send('pointerup',90,220,1,0,1110,'mouse');
  expect(world.mute).toHaveBeenLastCalledWith(0,true,[0,1]);
  expect(control.levels.get(0)??0).toBe(0);
  control.dispose();
});

it('keeps the mute and tempo settings across a map visit',()=>{
  const {control}=setup();
  control.partAction(0,'mute');
  control.tempo(.9);
  control.setMap(true);
  control.setMap(false);
  expect(control.muted.has(0)).toBe(true);
  expect(control.scale).toBe(.9);
  control.dispose();
});

it('restores each level on solo release and keeps muted edits silent until recall',()=>{
  const {control,world}=setup();
  control.partAction(0,'swell',-.4);
  control.partAction(1,'solo');
  control.partAction(1,'solo');
  expect(world.dim).toHaveBeenCalledWith(0,.6);
  control.partAction(0,'mute');
  control.partAction(0,'swell',.2);
  expect(conduct).toHaveBeenLastCalledWith({kind:'swell',part:'bass',amount:-1});
  control.partAction(0,'mute');
  expect(conduct).toHaveBeenLastCalledWith({kind:'swell',part:'bass',amount:.2});
  control.dispose();
});

it('still takes the animal the mouse pointed at when it has just swum on', () => {
  const {send,control,world}=setup();
  world.groupAt.mockReturnValueOnce(0).mockReturnValue(-1);
  send('pointermove',100,300,1,0,1000,'mouse'); send('pointerdown',104,302,1,0,1300,'mouse');
  send('pointermove',140,302,1,0,1340,'mouse'); send('pointermove',180,302,1,0,1380,'mouse');
  expect(world.gather).toHaveBeenCalled();
  control.dispose();
});

it('locks to the first group through a crossing and a return to the start',()=>{
  const {send,control,world}=setup();
  send('pointerdown',90,400);
  world.groupAt.mockReturnValue(1);
  send('pointermove',90,350); send('pointermove',240,140); send('pointermove',91,401); send('pointerup',91,401);
  expect(world.gather.mock.calls.every(([groups])=>groups.length===1 && groups[0]===0)).toBe(true);
  expect(conduct.mock.calls.every(([c])=>c.part==='bass' && c.kind!=='feature')).toBe(true);
  expect(setPart).toHaveBeenCalledTimes(1);
  control.dispose();
});
it.each(['lostpointercapture','pointercancel','second finger','blur','map','dispose'])('ends a lead on %s without saving it',(why)=>{
  const {send,control,world}=setup();
  send('pointerdown');send('pointermove',90,255);
  expect(conduct).toHaveBeenCalledWith(expect.objectContaining({kind:'lead'}));
  if(why==='second finger')send('pointerdown',200,400,2);
  else if(why==='blur')window.dispatchEvent(new Event('blur'));
  else if(why==='map')control.setMap(true);
  else if(why==='dispose')control.dispose();
  else send(why);
  send('pointerup');
  expect(world.release).toHaveBeenCalledWith(false);
  expect(conduct.mock.calls.filter(([c])=>c.kind==='endLead')).toHaveLength(1);
  expect(setPart).not.toHaveBeenCalled();
  if(why!=='dispose')control.dispose();
});
it('hands a long press from solo to lead and ends the solo before the first pitch',()=>{
  const {send,control}=setup();
  send('pointerdown');vi.advanceTimersByTime(510);
  send('pointermove',90,300);send('pointerup',90,300);
  expect(conduct.mock.calls.map(([c])=>c.kind)).toEqual(['solo','solo','lead','endLead']);
  expect(conduct.mock.calls[1][0].part).toBeNull();
  control.dispose();
});
it('keeps open water drawing independent of the gathered fish',()=>{
  const {send,control}=setup();
  send('pointerdown',330,400,1,0,0);vi.advanceTimersByTime(350);
  send('pointermove',320,310,1,0,380);send('pointermove',300,240,1,0,460);send('pointerup',300,240,1,0,500);
  expect(pluck).toHaveBeenCalledTimes(2);
  expect(conduct).not.toHaveBeenCalled();
  expect(setPart).not.toHaveBeenCalled();
  control.dispose();
});

/** The same input, with the camera already beside the first animal. */
function near() {
  const s=setup(), world=Object.assign(s.world,{close:0,perform:vi.fn(),playPose:vi.fn(),guide:vi.fn()});
  world.focus.mockImplementation((i:number)=>{world.close=i;});
  return {...s,world};
}
const kinds=()=>conduct.mock.calls.map(([c])=>c.kind);
it('up close, a tap sounds at once and a second one goes back',()=>{
  const {send,world,control}=near();
  send('pointerdown',200,400,1,0,1000);send('pointerup',200,400,1,0,1070);
  expect(kinds()).toEqual(['feature']);
  send('pointerdown',204,402,1,0,1200);send('pointerup',204,402,1,0,1260);
  expect(kinds()).toEqual(['feature']);
  expect(world.focus).toHaveBeenLastCalledWith(-1);
  control.dispose();
});
it('up close, a long rest and then a line is a tune, and a rest alone is a solo',()=>{
  const {send,control}=near();
  send('pointerdown',100,400,1,0,1000);vi.advanceTimersByTime(600);
  for(let i=1;i<=8;i++)send('pointermove',100+i*18,400-i*9,1,0,1600+i*40);
  send('pointerup',244,328,1,0,1960);
  expect(kinds()).toEqual(['solo','solo','tune']);
  conduct.mockClear();
  send('pointerdown',100,400,1,0,3000);vi.advanceTimersByTime(600);
  send('pointermove',106,404,1,0,3500);send('pointerup',106,404,1,0,3700);
  expect(kinds()).toEqual(['solo','solo']);
  control.dispose();
});
it('up close, a slow circle calls the choir and saves no lead',()=>{
  const {send,control}=near();
  send('pointerdown',260,400,1,0,1000);
  for(let i=1;i<=40;i++)send('pointermove',180+80*Math.cos(i*Math.PI/20),400+80*Math.sin(i*Math.PI/20),1,0,1000+i*70);
  send('pointerup',260,400,1,0,3810);
  expect(kinds().at(-1)).toBe('choir');
  expect(setPart).not.toHaveBeenCalled();
  control.dispose();
});
