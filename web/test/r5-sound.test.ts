import { expect, it } from 'vitest';
import { STAGES,STAGE_IDS } from '../src/core/stage';
import { modeById } from '../src/core/modes';
import { computeSoundParams } from '../src/core/context';
import { LullEngine } from '../src/dsp/engine';
import { tempoAt, breathAt, subdivision } from '../src/dsp/score';
import type { Part } from '../src/core/types';
import { testBank } from '../src/dsp/testbank';

const sr=16000;
const bank=testBank();
function engine(id:string) {
  const e=new LullEngine(sr);
  const m=modeById(id);
  e.setBank(bank);
  e.setMode(m,computeSoundParams(m,{hour:10}));
  e.play();
  return e;
}
function rms(e:LullEngine,part:Part,sec:number) {
  const s=e.band!.seats.find(a=>a.part===part)!;
  s.energy=0;
  const l=new Float32Array(Math.round(sec*sr));
  e.process(l,new Float32Array(l.length),l.length);
  return Math.sqrt(s.energy/l.length);
}

for(const id of STAGE_IDS) it(id+' uses the contract cast and tuning',()=>{
  const {score}=engine(id).band!, s=STAGES[id];
  expect(score.instruments).toEqual(Object.fromEntries(s.cast.map(c=>[c.part,c.instrument])));
  expect(score.bpm).toBe(s.tempo.start);
  expect(['C','Db','D','Eb','E','F','Gb','G','Ab','A','Bb','B'][score.root%12]).toBe(s.key);
  expect(score.scale.length).toBe(s.scale.includes('pentatonic') ? 5 : 7);
});
it('restricts flute to Nature including defaults',()=>{
  for(const id of STAGE_IDS) {
    expect(Object.values(engine(id).band!.score.instruments).includes('flute')).toBe(id==='nature');
    expect(Object.values(modeById(id).orchestra ?? {}).includes('flute')).toBe(id==='nature');
  }
});
it('world changes cannot alter a stage or its PCM',()=>{
  const a=engine('study'),b=engine('study');
  const score=a.band!.score;
  a.setWorld({lead:'flute'} as Parameters<LullEngine['setWorld']>[0]);
  expect(a.band!.score).toEqual(score);
  expect(rms(a,'pulse',3)).toBe(rms(b,'pulse',3));
});
it('interpolates tempo and obeys stage and gesture limits',()=>{
  expect([0,1350,2700,3600].map(t=>tempoAt(STAGES.sleep,t))).toEqual([52,48,44,44]);
  expect([0,600,1200,1800].map(t=>tempoAt(STAGES.deeperfocus,t))).toEqual([80,92,104,104]);
  expect(tempoAt(STAGES.move,0,0.1,91)).toBe(90);
  expect(tempoAt(STAGES.move,0,3,150)).toBe(176);
  expect(tempoAt(STAGES.move,0,3)).toBe(150);
  expect(subdivision(STAGES.study,0)).toBeCloseTo(0.62);
  expect([0,4,10].map(t=>breathAt(STAGES.recovery,t))).toEqual([0,1,0]);
});
for(const id of ['sleep','study','focus']) it(id+' joins in order measured on dry buses',()=>{
  const e=engine(id), seen=new Set<Part>(), cues=new Set<Part>();
  for(let i=0;i<(STAGES[id].intro.seconds+1)*20;i++){
    rms(e,e.band!.score.order[0],0.05);
    for(const s of e.band!.seats) if(s.energy>1e-6) seen.add(s.part);
    if(e.telemetry.joining) cues.add(e.telemetry.joining);
  }
  expect([...seen]).toEqual(STAGES[id].intro.order);
  expect([...cues]).toEqual([...seen]);
});

function pair(){
  const a=engine('hibernation'),b=engine('hibernation');
  expect(rms(a,'pad',1)).toBe(rms(b,'pad',1));
  return {a,ratio:(t=0.1)=>rms(a,'pad',t)/rms(b,'pad',t)};
}
it('solo ducks others to one fifth and releases',()=>{
  const {a,ratio}=pair();
  a.conduct({kind:'solo',part:'bells'});
  expect(ratio()).toBeLessThan(0.65);
  ratio();
  expect(ratio()).toBeCloseTo(0.2,2);
  a.conduct({kind:'solo',part:null});ratio(0.2);
  expect(ratio()).toBeCloseTo(1,2);
});
it('swell mutes, restores, doubles',()=>{
  const {a,ratio}=pair();
  for(const amount of [-1,0,1]){
    a.conduct({kind:'swell',part:'pad',amount});ratio(0.15);
    expect(ratio()).toBeCloseTo(1+amount,2);
  }
});
it('hush fades over two seconds and swell brings it back',()=>{
  const {a,ratio}=pair();
  a.conduct({kind:'hush'});
  ratio(0.95);expect(ratio()).toBeCloseTo(0.5,1);
  ratio(0.95);expect(ratio()).toBeLessThan(0.002);
  a.conduct({kind:'swell',part:'pad',amount:0});ratio(0.2);
  expect(ratio()).toBeCloseTo(1,2);
});
it('tempo shifts audible pulse between identical runs',()=>{
  const a=engine('study'),b=engine('study');
  expect(rms(a,'pulse',0.32)).toBe(rms(b,'pulse',0.32));
  a.conduct({kind:'tempo',scale:1.25});
  rms(a,'pulse',0.13);rms(b,'pulse',0.13);
  expect(rms(a,'pulse',0.025)).toBeGreaterThan(rms(b,'pulse',0.025)*2);
  expect(a.band!.bpm).toBe(97.5);
});
for(const kind of ['cue','accent'] as const) it(kind+' sounds within 100 ms with the requested note count',()=>{
  const e=engine('study');
  expect(rms(e,'bells',0.2)).toBe(0);
  e.conduct(kind==='cue' ? {kind,part:'bells'} : {kind,x:0.75,y:0.5});
  expect(rms(e,'bells',0.09)).toBeGreaterThan(0.01);
  rms(e,'bells',0.5);
  expect(e.telemetry.hits[0]).toBe(kind==='cue' ? 3 : 1);
});
