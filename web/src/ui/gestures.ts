// Reading a finger's path on the water: tap, hold, swipe, loops around a point, or a slow stir.

/** Signed angle swept by a path around a centre, in turns. */
export function turnsAround(pts: { x: number; y: number }[], cx: number, cy: number): number {
  let sum = 0;
  for (let i = 1; i < pts.length; i++) {
    const a0 = Math.atan2(pts[i - 1].y - cy, pts[i - 1].x - cx), a1 = Math.atan2(pts[i].y - cy, pts[i].x - cx);
    let d = a1 - a0;
    if (d > Math.PI) d -= 2 * Math.PI; else if (d < -Math.PI) d += 2 * Math.PI;
    sum += d;
  }
  return sum / (2 * Math.PI);
}

const FLICK_WINDOW_MS = 520;
const DRAW_GRACE_MS = 120;

export type Gesture =
  | { kind: 'tap' } | { kind: 'hold' } | { kind: 'swipe'; dir: 'up' | 'down' | 'left' | 'right' }
  | { kind: 'circle'; loops: number } | { kind: 'stir' };

/** Reads one finger's path: a tap, a quick swipe, loops around a point, or a slow stir. */
export function readGesture(pts: { x: number; y: number; t: number }[], cx: number, cy: number, r: number): Gesture {
  const a = pts[0], b = pts[pts.length - 1], dx = b.x - a.x, dy = b.y - a.y, dist = Math.hypot(dx, dy), dt = b.t - a.t;
  let len = 0;
  for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  if (len < 12 && dt < 450) return { kind: 'tap' };
  if (len < 12) return { kind: 'hold' };
  const turns = turnsAround(pts, cx, cy);
  const near = pts.every((p) => Math.hypot(p.x - cx, p.y - cy) < r * 3.2);
  if (near && Math.abs(turns) >= 0.8) return { kind: 'circle', loops: Math.max(1, Math.round(Math.abs(turns))) };
  // A slow straight line is a melody too.
  if (dist > 60 && len < dist * 1.6 && dt < FLICK_WINDOW_MS) {
    if (Math.abs(dy) > Math.abs(dx) * 1.2) return { kind: 'swipe', dir: dy > 0 ? 'down' : 'up' };
    if (Math.abs(dx) > Math.abs(dy) * 1.2) return { kind: 'swipe', dir: dx > 0 ? 'right' : 'left' };
  }
  return { kind: 'stir' };
}

export interface Sample { x: number; y: number; t: number }
export function classify(path: Sample[], cx: number, cy: number, previous?: Sample) {
  const g = readGesture(path, cx, cy, 64);
  const p = path[path.length - 1];
  if (g.kind === 'tap' && previous && p.t - previous.t < 340 &&
      Math.hypot(p.x - previous.x, p.y - previous.y) < 36) return { kind: 'double' } as const;
  return g.kind === 'stir' ? { kind: 'draw' } as const : g;
}

export function pairGesture(angle: number, ratio: number, travel: number) {
  if (Math.abs(angle) > 0.19 && Math.abs(angle) > Math.abs(Math.log(ratio))) return 'twist';
  if (Math.abs(Math.log(ratio)) > 0.13) return 'zoom';
  if (travel > 14) return 'orbit';
  return undefined;
}

/** A short pause lets flicks finish silently. Keep waiting on a fast, straight path. */
export function drawCanStart(path: Sample[]): boolean {
  const first = path[0], last = path[path.length - 1];
  const time = last.t - first.t;
  if (time < DRAW_GRACE_MS) return false;
  if (time >= FLICK_WINDOW_MS) return true;
  const dx = Math.abs(last.x - first.x), dy = Math.abs(last.y - first.y);
  const distance = Math.hypot(dx, dy);
  if (distance < time * 0.3 || Math.max(dx, dy) <= Math.min(dx, dy) * 1.2) return true;
  let length = 0;
  for (let i = 1; i < path.length; i++) {
    length += Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y);
  }
  return length >= distance * 1.6;
}

export const HOLD_MS = 480;
export type Stroke =
  | { target: 'player' | 'water'; path: Sample[] }
  | { target: 'pair'; spread: number; travel: number; zoomable?:boolean }
  | { target: 'mood' };

export function conductGesture(input: Stroke) {
  if (input.target === 'mood') return 'describe';
  if (input.target === 'pair') {
    if ((input.spread>0 || input.zoomable) && Math.abs(input.spread) > 30 && Math.abs(input.spread) > Math.abs(input.travel)*1.45) return 'map';
    if (Math.abs(input.travel)>14 && Math.abs(input.spread)<Math.abs(input.travel)) return 'volume';
    return 'none';
  }
  const {path,target}=input;
  if (path.length<2) return 'none';
  const a=path[0], b=path[path.length-1], dt=b.t-a.t;
  const x=Math.abs(b.x-a.x), y=Math.abs(b.y-a.y);
  let length=0, left=a.x, right=a.x, top=a.y, bottom=a.y;
  for(let i=1;i<path.length;i++) {
    const p=path[i];
    left=Math.min(left,p.x); right=Math.max(right,p.x);
    top=Math.min(top,p.y); bottom=Math.max(bottom,p.y);
    length+=Math.hypot(p.x-path[i-1].x,p.y-path[i-1].y);
  }
  const w=right-left,h=bottom-top;
  if (Math.hypot(w,h)<12) {
    if(dt>=HOLD_MS) return target==='player'?'solo':'tools';
    return target==='player'?'cue':'accent';
  }
  const straight=x>55 && x>1.6*y && length<1.32*x;
  if(target==='player') {
    if(straight && dt<420 && x>dt*.38) return 'mute';
    return y>=12 && y>1.3*x ? 'swell':'none';
  }
  if(Math.min(w,h)>42 && Math.max(w,h)<2.4*Math.min(w,h) &&
    Math.abs(turnsAround(path,(left+right)/2,(top+bottom)/2))>.82) return 'tempo';
  if(path.some((p,i)=>i>0 && p.t-a.t>=300 && Math.hypot(p.x-a.x,p.y-a.y)<12)) return 'draw';
  if(straight && dt<500 && x>dt*.16) return 'sweep';
  // Delay camera capture until there is a straight baseline. The first arc
  // of a baton circle otherwise pans the view before its turn is clear.
  const chord=Math.hypot(x,y);
  if(chord<34 || path.some(p=>Math.abs((p.x-a.x)*(b.y-a.y)-(p.y-a.y)*(b.x-a.x))>chord*2.8)) return 'none';
  return dt>=120 && length<1.38*Math.hypot(x,y) && length/dt<.38 && length>12 && Math.max(x,y)>1.15*Math.min(x,y)?'look':'none';
}

/** How far above a thumb its light floats, so the thumb never covers what it leads. */
const TIP = 78;
/** How near a tap must be, in pixels, for an animal to take it: a thumb covers about as much, a mouse points. */
export const REACH = { thumb: 32, mouse: 18 };

/** Where a thumb's light is at time t. It starts at the skin and rises clear as the stroke goes on. */
export function fingertip(start: Sample, p: Sample, t = p.t): Sample {
  const k = Math.max(0, Math.min(1, (t - start.t - 120) / 280));
  return { ...p, y: p.y - TIP * k * k * (3 - 2 * k) };
}

/** A thumb swings around its joint: its swipe is a quick arc, never a slow line. */
export function thumbSwipe(path: Sample[]): boolean {
  const a = path[0], b = path[path.length - 1], dt = b.t - a.t;
  const x = Math.abs(b.x - a.x), y = Math.abs(b.y - a.y);
  let length = 0;
  for (let i = 1; i < path.length; i++) length += Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y);
  return dt < 520 && x > 55 && x > 1.3 * y && x > dt * .3 && length < 1.45 * x;
}

/** The way a stroke was still moving when it was let go (x right, y up), if it was thrown. */
export function flick(path: Sample[]): readonly [number, number] | undefined {
  const b = path[path.length - 1], a = path.find((p) => b.t - p.t <= 110) ?? path[0];
  const from = a === b ? path[Math.max(0, path.length - 2)] : a;
  const dx = b.x - from.x, dy = b.y - from.y, far = Math.hypot(dx, dy);
  if (Math.hypot(b.x - path[0].x, b.y - path[0].y) < 55 || far < 30 || far / Math.max(16, b.t - from.t) < .75) return undefined;
  return [dx / far, -dy / far];
}

/** A quick stroke straight up: a leap. */
export function flickUp(path:Sample[]):boolean {
  const a=path[0],b=path[path.length-1],dt=b.t-a.t,x=b.x-a.x,y=b.y-a.y;
  return dt<390 && y< -55 && -y>1.45*Math.abs(x) && -y>dt*.45;
}

/** A quick, straight stroke up or down through a shoal. A sideways one always belongs to the next song. */
export function slash(path:Sample[]):boolean {
  const a=path[0],b=path[path.length-1],far=Math.hypot(b.x-a.x,b.y-a.y);
  let length=0;
  for(let i=1;i<path.length;i++)length+=Math.hypot(path[i].x-path[i-1].x,path[i].y-path[i-1].y);
  return b.t-a.t<450 && far>90 && Math.abs(b.y-a.y)>Math.abs(b.x-a.x) && far>(b.t-a.t)*.4 && length<far*1.25;
}

/** Decide before emitting a note. An unfinished arc stays uncommitted. */
export function closeStroke(path:Sample[], partner:boolean, finished:boolean) {
  const a=path[0],b=path[path.length-1],dt=b.t-a.t;
  const x=b.x-a.x,y=b.y-a.y,d=Math.hypot(x,y);
  const moved=path.find(q=>Math.hypot(q.x-a.x,q.y-a.y)>=16);
  if(!moved)return finished?(partner?'duet':'feature'):'wait';
  if(partner && x< -48 && Math.abs(y)<-x*1.6)return finished?'duet':'wait';
  if(moved.t-a.t>=300)return finished?'tune':'wait';
  const g=conductGesture({target:'water',path});
  if(g==='tempo')return finished?'choir':'wait';
  if(thumbSwipe(path))return finished?'next':'wait';
  if(flickUp(path))return finished?'trick':'wait';
  if(finished)return 'lead';
  const straight=path.every(q=>Math.abs((q.x-a.x)*y-(q.y-a.y)*x)<d*6);
  return dt>310 && straight && d>25 && (y>=0 || dt>=390)?'lead':'wait';
}
