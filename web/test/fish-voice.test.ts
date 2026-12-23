import { expect, it } from 'vitest';
import { STAGES } from '../src/core/stage';
import { modeById } from '../src/core/modes';
import { computeSoundParams } from '../src/core/context';
import { LullEngine } from '../src/dsp/engine';
import { FishVoice } from '../src/dsp/fish-voice';
import { StageNote } from '../src/dsp/stage-note';
import { scoreFor } from '../src/dsp/score';

const sr = 16000;
it('keeps the placed drum in key an octave below the held note',()=>{
  const n=new StageNote(sr);
  n.start({},'beat',69,.1,0,false,.3,0,1,0,true);
  expect(n['increment']*sr/(2*Math.PI)).toBeCloseTo(220,5);
});
it('maps every part of every stage monotonically across at least 18 semitones in key', () => {
  for (const stage of Object.values(STAGES)) {
    const { root, scale, instruments, order } = scoreFor(stage);
    for (const part of order) {
      const voice = new FishVoice(sr, root, scale, part === 'bass', instruments[part]!);
      const steps = Array.from({length: 101}, (_, i) => {
        voice.move(0, i / 50 - 1, 1);
        return voice.target;
      });
      expect(steps.every((v,i) => v <= 76 && (!i || v >= steps[i-1]) && scale.includes((v-root+120)%12))).toBe(true);
      expect(steps.at(-1)! - steps[0]).toBeGreaterThanOrEqual(18);
    }
  }
});

it('keeps the bass voice within a decibel across a full vertical drag', () => {
  const { root, scale } = scoreFor(STAGES.sleep);
  const voice = new FishVoice(sr, root, scale, true, 'strings');
  function energy(y: number) {
    voice.move(0, y, 1);
    let power = 0;
    for (let i = 0; i < sr; i++) {
      voice.tick();
      if (i >= sr / 2) power += voice.left ** 2 + voice.right ** 2;
    }
    return power;
  }
  const bottom = energy(-1), top = energy(1);
  expect(Math.abs(10 * Math.log10(top / bottom))).toBeLessThan(1);
});

it('glides without a phase reset, with brighter upper partials and smooth pan', () => {
  const voice = new FishVoice(sr, 48, [0,2,4,7,9], false, 'piano');
  function measure(x: number, y: number) {
    voice.move(x,y,1);
    let change = 0, l = 0, r = 0, first = 0, second = 0, cos1 = 0, cos2 = 0;
    for (let i=0; i<sr*.5; i++) {
      const midi = voice.midi;
      voice.tick();
      change = Math.max(change,Math.abs(voice.midi-midi));
      if(i < sr*.3) continue;
      l += voice.left**2; r += voice.right**2;
      const period = 2*Math.PI*440 * 2**((voice.target-69)/12) / sr;
      const sample = voice.left + voice.right;
      first += sample * Math.sin(i*period);
      second += sample * Math.sin(2*i*period);
      cos1 += sample * Math.cos(i*period);
      cos2 += sample * Math.cos(2*i*period);
    }
    return {midi:voice.midi, change, pan:10*Math.log10(r/l), brightness:Math.hypot(second,cos2)/Math.hypot(first,cos1)};
  }
  const low=measure(-1,-1), high=measure(1,1);
  expect(high.midi-low.midi).toBeGreaterThan(18);
  expect(high.change).toBeLessThan(.06);
  expect(high.brightness).toBeGreaterThan(low.brightness*2);
  expect(low.pan).toBeLessThan(-8);
  expect(high.pan).toBeGreaterThan(8);
  expect(voice.held).toBe(true);
  voice.release({pitch:1,pan:1});
  for(let i=0;i<3*sr;i++) voice.tick();
  expect(voice.left).toBe(0);
  expect(voice.right).toBe(0);
  expect(voice.placed).toBe(true);
  expect(voice.voice(57)).toBe(voice.target);
});

for (const recording of [false,true]) {
  const setup = () => {
    const e=new LullEngine(sr,7), m=modeById('focus');
    e.setMode(m,computeSoundParams(m,{hour:12}));
    if(recording)e.setBed({tempo:84,wait:0,cues:[{zero:0,from:0,to:60,beat:null,notes:[[7,11,2]]}]});
    e.play();
    const render=(samples:number)=>{
      const l=new Float32Array(samples), r=new Float32Array(samples);
      const input=recording?new Float32Array(samples).fill(.01):undefined;
      e.process(l,r,samples,input,input);
      return l;
    };
    render(sr*.4);
    const seat=e.band!.seats[0];
    return {e,seat,render,part:seat.part};
  };
  it('responds in the output, lifts the selected seat, saves and clears its pitch and pan, recording='+recording,()=>{
    const {e,seat,render,part}=setup(), reference=setup();
    const move=(x:number,y:number)=>e.conduct({kind:'lead',part,x,y,strength:1});
    const starts=e.telemetry.notes;
    for(let n=0;n<1000;n++)move(-.8,-1);
    expect(e.telemetry.notes-starts).toBe(1);
    const actual=render(sr*.15), neutral=reference.render(sr*.15);
    expect(actual.some((v,i)=>Math.abs(v-neutral[i])>.001)).toBe(true);
    expect(20*Math.log10(seat.gain/reference.seat.gain)).toBeGreaterThan(4);
    expect(seat.guide.left**2).toBeGreaterThan(seat.guide.right**2);
    const low=seat.guide.midi;
    move(.8,1); render(sr*.4);
    expect(seat.guide.midi-low).toBeGreaterThan(18);
    expect(seat.guide.pan).toBeGreaterThan(.5);
    e.setParts({[part]:{pitch:1,pan:.8}});
    e.conduct({kind:'endLead',part});
    render(sr*.25);
    expect(seat.guide.held).toBe(false);
    expect(seat.guide.placed).toBe(true);
    expect(seat.rate).toBeCloseTo(1,3);
    const high=seat.guide.target;
    move(-.8,-1);render(sr*.1);
    e.conduct({kind:'endLead',part});
    render(sr*.5);
    expect(seat.guide.target).toBe(high);
    expect(seat.guide.pan).toBeGreaterThan(.5);
    e.setParts({});render(sr*.4);
    expect(seat.guide.placed).toBe(false);
    expect(Math.abs(seat.guide.pan)).toBeLessThan(.001);
  });
  it('answers a tap on a silent part exactly once, then ends the solo, recording='+recording,()=>{
    const {e,render}=setup();
    const seat=e.band!.seats.find(s=>!s.joined)!;
    const before=e.telemetry.notes;
    e.conduct({kind:'feature',part:seat.part});
    expect(e.telemetry.notes-before).toBe(1);
    expect(e.telemetry.featured).toBe(seat.part);
    render(sr*7);
    expect(e.telemetry.featured).toBeUndefined();
  });
  it('lifts a stationary hold even before the finger moves, recording='+recording,()=>{
    const {e,seat,render,part}=setup(), reference=setup();
    e.conduct({kind:'solo',part});
    render(sr*.15);reference.render(sr*.15);
    expect(20*Math.log10(seat.gain/reference.seat.gain)).toBeGreaterThan(4);
    e.conduct({kind:'solo',part:null});
    render(sr*.6);reference.render(sr*.6);
    expect(seat.gain/reference.seat.gain).toBeLessThan(1.5);
  });
}
