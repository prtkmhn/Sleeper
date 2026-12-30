// You, alive. Your body is one mesh (parts/props-rider.ts); here it gets a will of its own: you lean into a turn before your animal does,
// bend low when it is fast, look after somebody you touch, stroke the neck of the one that carries you, and sit back when everything rests.
// Hair, skirt and lantern follow the water. Worked out with springs on the page, bent in the shader, never a new mesh.
import { FLAME } from '../parts/props-rider';
import type { V3 } from '../math';
import { spring } from '../ride/helm';
import { clamp } from '../ride/sky';

/** Where the lantern hangs from its stick, and where the head turns. */
const TIP = [.505, 1.165, .138] as const, NECK = .70;
/** For the body shader of the ocean (gaits.ts), as gait `you`. act: how hard the hand strokes, how far the lantern swings along and across, how strongly the water pulls hair and cloth.
 *  turnHead: to the side, down, tilted. K: x how far hair and skirt wave, y how far they stream sideways. ph: where that wave is. wave.x: where the hand is in its stroke. */
export const YOU_VS = `
vec3 you(vec3 p){
 if(part==21.||part==28.){vec3 q=p-vec3(${TIP.join()});rot(q.xy,act.y);rot(q.zy,act.z);p=vec3(${TIP.join()})+q;float t=${TIP[1]};p.xz+=bow*t*t;return p;}
 // The stick is in your hand, not on your head: it bows with you, but it does not turn when you look aside.
 if(part==27.){float t=max(0.,p.y);p.xz+=bow*t*t;return p;}
 // The hand that rests on the neck strokes it, from the elbow on.
 float hand=smoothstep(-.02,.17,p.x)*(1.-smoothstep(-.13,-.075,p.z))*smoothstep(.160,.185,p.y)*step(p.y,.42)*act.x;p.x+=hand*(.02+.085*sin(wave.x));p.y+=hand*(.006+.034*max(0.,cos(wave.x)));p.z+=hand*.030;
 // Hair hangs from the crown: the further down, the more the water has it. So does the hem of the coat.
 float hair=(1.-smoothstep(-.150,-.085,p.x+.06*smoothstep(.70,.80,p.y)))*smoothstep(.345,.42,p.y)*step(p.y,.90),low=hair*clamp((.86-p.y)*2.2,0.,1.);
 float hem=(1.-smoothstep(-.32,-.10,p.x))*(1.-smoothstep(.12,.20,p.y));
 // A disturbance travels from the roots toward the ends. The
 // wake arriving at the coat has already passed the head.
 float w=ph+p.y*4.+p.x*7.-1.8*low;
 w+=.29*sin(ph*.38+6.*p.z);p.z+=low*(K.x*sin(w)+K.y)+hem*(K.x*.8*sin(w*1.1-.74)+K.y*.6);p.y+=low*(act.w*.13*low+K.x*.35*sin(w*.8+2.))+hem*(.02*act.w+K.x*.5*sin(w));p.x-=low*act.w*.10*low;
 // Respiration is independent of hair speed and leaves the seat fixed.
 float breath=sin(wave.y)-.13*sin(2.*wave.y);
 p.x+=.008*breath*exp(-pow(abs((p.y-.51)/.12),2.));
 p.y+=.009*breath*smoothstep(.34,.62,p.y);
 float up=max(smoothstep(.63,.74,p.y),hair*.65);if(up>0.){vec3 q=p-vec3(-.005,${NECK.toFixed(2)},0.);rot(q.xz,turnHead.x*up);rot(q.xy,-turnHead.y*up);rot(q.zy,turnHead.z*up);p=q+vec3(-.005,${NECK.toFixed(2)},0.);}
 float h=max(0.,p.y);p.xz+=bow*h*h;p.y-=dot(bow,bow)*h*h*h*.6;return p;}`;

export interface Rides {
  /** -1..1: what the hand asks for, and how the animal lies in the turn by now. */ ask: number; lies: number;
  /** Metres a second, 0..1 how fast that is, 0..1 how full the stream is, how steeply it climbs. */ speed: number; fast: number; full: number; climb: number; push: number;
  /** 0..1: everything rests; 0..1: no big movements. */ rest: number; still: number;
  /** Somebody you look after, seen from where you sit: to the side (radians, right is plus) and down. Null: you look ahead. */ look: readonly [number, number] | null;
  /** Radians a second your way turns. */ turn: number;
}
type Spring = [number, number];

export class Rider {
  /** What the shader is told. */
  readonly wear = { K: [0, 0, 1, 0], act: [0, 0, 0, 0], turnHead: [0, 0, 0], wave: [0, .3, 1, 0], ph: 0, bow: [0, 0] };
  /** How you sit, on top of how your animal lies: turned to the side, tipped, leaning. */
  yaw = 0; nod = 0; roll = 0;
  private lean: Spring = [0, 0]; private low: Spring = [0, 0]; private head: [Spring, Spring] = [[0, 0], [0, 0]]; private lamp: [Spring, Spring] = [[0, 0], [0, 0]]; private side: Spring = [0, 0];
  private time = 0; private hand = 0; private strokes = 0; private next = 5; private glance = 0; private glanced = 8; private had = 0;

  /** The hand comes down on its neck now. */
  stroke(seconds = 3.4): void { this.strokes = Math.max(this.strokes, seconds); }

  step(dt: number, o: Rides): void {
    const t = this.time += dt, { wear } = this, k = o.still;
    // The turn begins in the shoulders: they go where the finger goes, the animal follows.
    spring(this.lean, clamp(.62 * o.ask + .38 * o.lies, -1, 1), 9, dt);
    // Fast: low over its neck. At rest: back, upright, the face up a little.
    const low = clamp(.10 + .75 * o.fast + .40 * o.full * o.full + .25 * clamp((o.speed - 3) / 4) - .35 * o.climb) * (1 - o.rest) - .55 * o.rest; spring(this.low, low, 3.2, dt);
    // Now and then the hand strokes the neck: not while it is a wild ride.
    if ((this.next -= dt) < 0) { this.next = 13 + 12 * Math.abs(Math.sin(t * 7.7)); if (o.fast < .75 && Math.abs(o.ask) < .3) this.stroke(); }
    this.strokes = Math.max(0, this.strokes - dt); this.hand += ((this.strokes > 0 ? 1 : 0) - this.hand) * Math.min(1, dt * 3.2);
    // You look where you go, after whoever you touched, down at your animal while you stroke it, and sometimes just around.
    if ((this.glanced -= dt) < 0) { this.glance = this.glance ? 0 : (Math.sin(t * 3.1) > 0 ? 1 : -1) * (.35 + .4 * Math.abs(Math.sin(t))); this.glanced = this.glance ? 2.2 : 6 + 7 * Math.abs(Math.sin(t * 5.3)); }
    // In a sharp turn the eyes go back to the way for most of it.
    const yaw = o.look ? clamp(o.look[0], -1.25, 1.25) * (1 - .7 * Math.abs(o.ask)) + .4 * o.ask : .62 * o.ask + this.glance * (1 - Math.abs(o.ask)) * k, nod = o.look ? clamp(o.look[1], -.62, .5) : .42 * this.hand - .20 * o.rest - .35 * o.climb + .10 * this.low[0];
    spring(this.head[0], yaw, o.look ? 7 : 4.5, dt); spring(this.head[1], nod, 5, dt);
    // The lantern swings by itself: it stays behind when you speed up and flies out in a turn.
    const faster = clamp((o.speed - this.had) / Math.max(dt, .004), -6, 6); this.had = o.speed;
    const swing = (s: Spring, goal: number) => { const n = Math.max(1, Math.ceil(dt / .02)), h = dt / n; for (let i = 0; i < n; i++) { s[1] += (-19 * (s[0] - goal) - 1.5 * s[1]) * h; s[0] = clamp(s[0] + s[1] * h, -.9, .9); } };
    swing(this.lamp[0], -.045 * faster - .035 * o.speed * k - this.nod * .8 + .05 * Math.sin(t * 1.1) * k); swing(this.lamp[1], -.16 * o.turn * Math.min(3, o.speed) - this.roll * .9 + .04 * Math.sin(t * .83) * k);
    spring(this.side, clamp(-.5 * o.turn, -1, 1), 4, dt);
    const lean = this.lean[0], down = this.low[0];
    this.yaw = .20 * lean + .05 * Math.sin(t * .31) * k; this.nod = -.13 * down + .02 * Math.sin(t * .9) * k - .02 * o.push; this.roll = -.34 * lean + .02 * Math.sin(t * .47) * k;
    wear.bow[0] = .30 * Math.max(0, down) - .10 * Math.max(0, -down) + .030 * o.push * o.full - .16 * o.climb; wear.bow[1] = -.17 * -lean;
    const water = clamp(o.speed / 5); wear.K[0] = (.010 + .022 * water + .012 * o.full) * (.4 + .6 * k); wear.K[1] = .13 * this.side[0]; wear.act[0] = this.hand; wear.act[1] = this.lamp[0][0]; wear.act[2] = this.lamp[1][0]; wear.act[3] = water;
    wear.turnHead[0] = this.head[0][0] - this.yaw * .6; wear.turnHead[1] = this.head[1][0]; wear.turnHead[2] = .18 * lean;
    wear.wave[1] = (wear.wave[1] + dt * (1.13 - .32 * o.rest + .065 * Math.sin(.18 * t))) % (Math.PI * 2);
    wear.ph = (wear.ph + dt * (2.0 + 1.1 * o.speed)) % (Math.PI * 200); wear.wave[0] = (wear.wave[0] + dt * 3.1) % (Math.PI * 2);
  }
  /** Where the flame is now, where you hold it: the light on your animal comes from there. */
  flame(): V3 {
    const { act, bow } = this.wear, turn = (a: number, b: number, w: number): [number, number] => [Math.cos(w) * a - Math.sin(w) * b, Math.sin(w) * a + Math.cos(w) * b];
    let x = FLAME[0] - TIP[0], y = FLAME[1] - TIP[1], z = FLAME[2] - TIP[2]; [x, y] = turn(x, y, act[1]); [z, y] = turn(z, y, act[2]);
    return [TIP[0] + x + bow[0] * TIP[1] ** 2, TIP[1] + y, TIP[2] + z + bow[1] * TIP[1] ** 2];
  }
}
