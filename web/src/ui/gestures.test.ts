import { expect, it } from 'vitest';
import { closeStroke, classify, drawCanStart, fingertip, pairGesture, thumbSwipe } from './gestures';

// Chromium pointer traces at 390 × 844. Single samples are x, y, milliseconds.
// Pair samples are simultaneous contact positions x1, y1, x2, y2.
const traces = {
  flick: [[302,225,19916],[266,225,19918],[231,225,19944],[195,225,19960],[159,225,19974],[123,225,19991],[88,225,20022],[52,225,20037],[52,225,20067]],
  draw: [[22,216,9850],[52,272,10033],[82,272,10284],[112,215,10518],[142,159,10753],[172,161,10997],[202,218,11245],[232,273,11478],[262,271,11726],[292,213,11971],[307,181,12149]],
  circle: [[285,422,29063],[266,477,29229],[218,509,29400],[161,505,29570],[117,467,29741],[106,410,29912],[131,358,30068],[183,333,30222],[240,344,30392],[278,387,30595],[285,422,30719]],
  hold: [[100,265,71904],[100,265,72739]],
  double: [[22,216,37835],[22,216,37897],[22,216,37958],[22,216,38021]],
  twist: [[22,216,162,216],[22,216,161,201],[22,216,159,187],[22,216,155,173],[22,216,150,160],[22,216,144,147],[22,216,136,134],[22,216,127,123],[22,216,116,113],[22,216,105,103],[22,216,93,95],[22,216,80,89],[22,216,67,83],[22,216,53,79]],
  orbit: [[22,216,132,216],[30,216,145,216],[43,216,153,216],[51,216,166,216],[64,216,174,216],[72,216,187,216],[85,216,195,216],[93,216,208,216],[106,216,216,216],[114,216,229,216],[127,216,237,216]],
};
const path = (rows: number[][]) => rows.map(([x,y,t]) => ({ x, y, t }));

it('separates a flick from a drawn melody', () => {
  expect(classify(path(traces.flick),195,422)).toEqual({kind:'swipe',dir:'left'});
  expect(classify(path(traces.draw),195,422).kind).toBe('draw');
});
it('counts loops and recognizes a stationary hold', () => {
  expect(classify(path(traces.circle),195,422)).toEqual({kind:'circle',loops:1});
  expect(classify(path(traces.hold),195,422).kind).toBe('hold');
});
it('pairs taps only when nearby in space and time', () => {
  const taps = path(traces.double);
  expect(classify(taps.slice(0,2),195,422).kind).toBe('tap');
  expect(classify(taps.slice(2),195,422,taps[1]).kind).toBe('double');
  expect(classify(taps.slice(2),195,422,{ ...taps[1], t: -500 }).kind).toBe('tap');
  expect(classify(taps.slice(2),195,422,{ ...taps[1], x: -500 }).kind).toBe('tap');
});
function replay(rows: number[][]) {
  const [a,b,c,d] = rows[0];
  for (const [x,y,u,v] of rows) {
    const angle = Math.atan2(v-y,u-x) - Math.atan2(d-b,c-a);
    const ratio = Math.hypot(v-y,u-x) / Math.hypot(d-b,c-a);
    const travel = Math.hypot(x+u-a-c,y+v-b-d)/2;
    const kind = pairGesture(angle,ratio,travel);
    if (kind) return kind;
  }
}
it('locks two contacts to rotation, zoom or translation', () => {
  expect(replay(traces.twist)).toBe('twist');
  expect(replay(traces.orbit)).toBe('orbit');
  expect(pairGesture(0,.6,25)).toBe('zoom');
});

it('holds the note onset through the recorded flick and admits the slow draw', () => {
  const flick = path(traces.flick);
  expect(flick.slice(1).some((_, i) => drawCanStart(flick.slice(0, i + 2)))).toBe(false);
  const draw = path(traces.draw);
  expect(drawCanStart(draw.slice(0, 1))).toBe(false);
  expect(drawCanStart(draw.slice(0, 4))).toBe(true);
});
it('takes a thumb arc as a swipe, and a slow, short or steep stroke as something else', () => {
  expect(thumbSwipe(path(traces.flick))).toBe(true);
  // A right thumb swings around its joint: the stroke bends as it goes.
  expect(thumbSwipe(path([[330,600,0],[285,570,45],[230,556,90],[170,560,140],[120,582,190]]))).toBe(true);
  expect(thumbSwipe(path(traces.draw))).toBe(false);
  expect(thumbSwipe(path([[300,600,0],[270,600,100],[256,600,180]]))).toBe(false);
  expect(thumbSwipe(path([[300,700,0],[270,640,80],[220,560,170]]))).toBe(false);
  expect(thumbSwipe(path([[200,600,0],[290,600,120],[200,600,240],[120,600,330]]))).toBe(false);
});
it('lets the light rise from under a thumb once the stroke goes on', () => {
  const [a,b,c] = path([[200,600,0],[200,600,100],[240,640,900]]);
  expect(fingertip(a,b)).toEqual(b);
  expect(fingertip(a,c)).toEqual({ ...c, y: 562 });
  const mid = fingertip(a,b,260).y;
  expect(mid).toBeLessThan(600);
  expect(mid).toBeGreaterThan(522);
});
import { conductGesture } from './gestures';

const stroke = (target:'player'|'water', points:number[][]) =>
  conductGesture({target,path:points.map(([x,y,t])=>({x,y,t}))});
it.each([
  ['cue',0,0,90], ['solo',0,0,490], ['mute',140,3,140], ['swell',2,-70,380],
] as const)('player %s', (expected,x,y,t)=>{
  expect(stroke('player',[[0,0,0],[x,y,t]])).toBe(expected);
});
it.each([
  ['accent',0,0,80], ['sweep',-140,5,200], ['look',95,3,670],
] as const)('water %s',(expected,x,y,t)=>{
  expect(stroke('water',[[0,0,0],[x,y,t]])).toBe(expected);
});
it('draws after a stationary hold',()=>{
  expect(stroke('water',[[0,0,0],[1,0,301],[45,39,520]])).toBe('draw');
});
it('reads a baton circle',()=>{
  expect(stroke('water',Array.from({length:41},(_,i)=>[60*Math.cos(i*Math.PI/20),60*Math.sin(i*Math.PI/20),24*i]))).toBe('tempo');
});
it.each([['map',65,0],['map',-75,5],['volume',1,42]] as const)('two fingers %s %d',(expected,spread,travel)=>{
  expect(conductGesture({target:'pair',spread,travel,zoomable:true})).toBe(expected);
});

it('does not turn the camera during a circular lead-in',()=>{
  const circle=Array.from({length:42},(_,i)=>[49*Math.cos(i*.15),49*Math.sin(i*.15),32*i]);
  for(let i=2;i<circle.length;i++)expect(stroke('water',circle.slice(0,i))).not.toBe('look');
});

it('keeps the arcs of a choir silent until release',()=>{
  const path=traces.circle.map(([x,y,t])=>({x,y,t}));
  path.forEach((_,i)=>expect(closeStroke(path.slice(0,i+1),false,false)).toBe('wait'));
  expect(closeStroke(path,false,true)).toBe('choir');
});
it('distinguishes rest, pull, flick and slide',()=>{
  const read=(x:number,y:number,t:number,partner=false)=>closeStroke([{x:0,y:0,t:0},{x,y,t}],partner,true);
  expect(read(-120,30,180,true)).toBe('duet');
  expect(read(-120,30,180)).toBe('next');
  expect(read(5,-100,140)).toBe('trick');
  expect(read(0,90,340)).toBe('tune');
  expect(read(0,90,180)).toBe('lead');
  expect(read(2,8,150)).toBe('feature');
});
