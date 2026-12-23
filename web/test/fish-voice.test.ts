import { expect, it } from 'vitest';
import { STAGES } from '../src/core/stage';
import { modeById } from '../src/core/modes';
import { computeSoundParams } from '../src/core/context';
import { LullEngine } from '../src/dsp/engine';
import { FishVoice } from '../src/dsp/fish-voice';
import { StageNote } from '../src/dsp/stage-note';
import { VOICES } from '../src/dsp/animal-voice';
import { CARDS } from '../src/dsp/animal-cards';

const sr = 16000;
it('keeps the placed drum in key an octave below the held note',()=>{
  const n=new StageNote(sr);
  n.start({},'beat',69,.1,0,false,.3,0,1,0,true);
  expect(n['increment']*sr/(2*Math.PI)).toBeCloseTo(220,5);
});
const CHORD = [0, 4, 7];
const handOf = (species: string) => new FishVoice(sr, VOICES[CARDS[species].voice], CARDS[species].low, CARDS[species].high, CHORD);
it('maps every animal monotonically across at least 17 semitones, always on a note of the chord', () => {
  for (const species of Object.keys(CARDS)) {
    const voice = handOf(species);
    const steps = Array.from({ length: 101 }, (_, i) => { voice.move(0, i / 50 - 1, 1); return voice.target; });
    expect(steps.every((v, i) => v <= 76 && (!i || v >= steps[i - 1]) && CHORD.includes(v % 12)), species).toBe(true);
    expect(steps.at(-1)! - steps[0], species).toBeGreaterThanOrEqual(17);
  }
});

it('moves on to a note that fits when the music changes under a resting finger', () => {
  const voice = handOf('seal');
  voice.move(0, 0, 1);
  for (const chord of [[2, 5, 9], [0, 3, 8], [1, 6, 10]]) {
    voice.fit(chord);
    for (let i = 0; i < sr * .5; i++) voice.tick();
    expect(chord).toContain(Math.round(voice.midi) % 12);
    expect(Math.abs(voice.midi - Math.round(voice.midi))).toBeLessThan(.05);
  }
  voice.fit([]);
  expect([1, 6, 10]).toContain(voice.target % 12);
});

/** What the ear goes by: how the loudness moves, and where the sound sits between dark and bright, in short slices. */
function print(species: string) {
  const n = new StageNote(sr), { voice, low, high } = CARDS[species], size = sr / 20;
  n.start({}, 'synth', Math.round((low + high) / 2), 1, 0, false, .9, 0, .4, .07, false, VOICES[voice]);
  const x = Float64Array.from({ length: sr * 1.4 }, () => n.tick(1)), row: number[] = [];
  let peak = 0;
  for (let k = 0; k < x.length; k += size) {
    let power = 0, change = 0;
    for (let i = k + 1; i < k + size; i++) { power += x[i] ** 2; change += (x[i] - x[i - 1]) ** 2; }
    row.push(power, change);
    peak = Math.max(peak, power);
  }
  return row.map((v, i) => i % 2 ? (row[i - 1] > peak * .01 ? Math.log2(v / row[i - 1]) / 2 : -4) : 1.5 * Math.sqrt(v / peak));
}
it('gives no two animals of one song the same sound', () => {
  for (const stage of Object.values(STAGES)) for (const a of stage.cast) for (const b of stage.cast) if (a.part < b.part) {
    const p = print(a.species), q = print(b.species);
    const apart = Math.sqrt(p.reduce((s, v, i) => s + (v - q[i]) ** 2, 0) / p.length);
    expect(apart, `${stage.id}: ${a.species} ${b.species}`).toBeGreaterThan(.25);
  }
});

it('glides from low to high without a jump, with smooth pan', () => {
  const voice = new FishVoice(sr, VOICES.whale, 48, 74, [0,2,4,7,9]);
  function measure(x: number, y: number) {
    voice.move(x,y,1);
    let change = 0, l = 0, r = 0;
    for (let i=0; i<sr*.5; i++) {
      const midi = voice.midi;
      voice.tick();
      change = Math.max(change,Math.abs(voice.midi-midi));
      if(i < sr*.3) continue;
      l += voice.left**2; r += voice.right**2;
    }
    return {midi:voice.midi, change, pan:10*Math.log10(r/l)};
  }
  const low=measure(-1,-1), high=measure(1,1);
  expect(high.midi-low.midi).toBeGreaterThan(18);
  // One control step of a glide of two octaves; each step is itself a straight line.
  expect(high.change).toBeLessThan(1.2);
  expect(low.pan).toBeLessThan(-8);
  expect(high.pan).toBeGreaterThan(8);
  expect(voice.held).toBe(true);
  voice.release({pitch:1,pan:1});
  for(let i=0;i<3*sr;i++) voice.tick();
  expect(voice.left).toBe(0);
  expect(voice.right).toBe(0);
  expect(voice.placed).toBe(true);
  expect(voice.around(57)).toBe(voice.target);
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
