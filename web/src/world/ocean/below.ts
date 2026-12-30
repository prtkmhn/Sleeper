import { spring } from '../ride/helm';
import { inView } from './performance';
import { medusa } from './medusa';
// Everything below the shelf and far out: the canyon and its walls, the deep with its four gardens, the ice, the fire.
// The deep is made to fall asleep in: slow, blue and dim. Nothing in it is bright, nothing in it ever flashes.
import type { V3 } from '../math';
import { compile, type GL, type Paint, use, type Value } from '../ride/gl';
import { COMMON } from '../ride/realm';
import { jelly, realm as DEEP, SORTS } from '../ride/realms/deep';
import { clamp, ease, mix, palette, type Palette } from '../ride/sky';
import type { Trail } from '../ride/spray';
import { dice, type Ground, isles, type Stand } from './ground';
import { UP, wayTo } from './layers';
import { VISTAS } from './vista';
import { AIR, endless, RING, type ringsOf, SEA } from './water';

// ---- light

const pal = (top: V3, hor: V3, lit: V3, shade: V3, sunc: V3 = lit.map((v) => v * .72) as V3): Palette => ({ top, hor, lit, shade, sunc });
/** The water of each song of the deep: a light of its own. */
const NIGHT: Record<string, Palette> = {
  sleep: pal([.036, .104, .214], [.038, .098, .190], [.36, .56, .84], [.012, .030, .066]),
  lullaby: pal([.070, .088, .226], [.074, .086, .204], [.52, .54, .88], [.024, .026, .072]),
  hibernation: pal([.020, .088, .150], [.022, .080, .132], [.28, .56, .68], [.007, .026, .046]),
  odyssey: pal([.046, .134, .250], [.048, .134, .238], [.42, .68, .92], [.014, .040, .082]),
};
/** Far out, over the crack in the floor: dusk above, a hearth below. */
const EMBER = pal([.046, .052, .124], [.158, .076, .086], [.52, .46, .52], [.150, .048, .028], [.34, .24, .20]);
const ICE: [number, Palette][] = [
  [0, pal([.040, .080, .190], [.030, .066, .160], [.27, .37, .58], [.024, .040, .115], [.32, .42, .64])],
  [.30, pal([.36, .42, .68], [.150, .240, .480], [.70, .72, .92], [.090, .110, .310], [.88, .74, .86])],
  [.62, pal([.56, .78, .93], [.150, .385, .620], [.82, .92, 1], [.105, .190, .430], [.90, .95, 1])],
  [1, pal([.62, .86, .97], [.165, .435, .665], [.86, .96, 1], [.110, .215, .470], [.90, .98, 1])],
];
const blend = (a: Palette, b: Palette, t: number): Palette => t <= 0 ? a : t >= 1 ? b : Object.fromEntries((Object.keys(a) as (keyof Palette)[]).map((n) => [n, a[n].map((v, i) => mix(v, b[n][i], t))])) as unknown as Palette;
const DEEPS = Object.keys(NIGHT);

/** What the shaders are told of the place you are in (`realm`): the depth your light is meant for, and how much of all this is the deep, the ice and the fire, 0..1. */
export const realmOf = (x: number, y: number, z: number, ground?: Ground): [number, number, number, number] => {
  const [ice, fire] = ground?.islands(x, z) ?? isles(x, z), deep = ground?.world && (ground.home === 'reef' || ground.home === 'kelp') ? 0 : ease(clamp((-9 - y) / 21));
  return [mix(-1.2, Math.min(-1.2, y + 2), deep), deep, ice * (1 - deep), fire * deep];
};
/** The light where you are: that of the shelf (`shelf`) as far as you are up there. `light`: 0 the time is up .. 1. */
export function tones(shelf: Palette, light: number, x: number, z: number, [, deep, ice, fire]: readonly number[], world = ''): Palette {
  if (VISTAS[world]) return palette(light, VISTAS[world].stops);
  const P = blend(shelf, palette(light, ICE), ice);
  if (deep <= 0) return P;
  // The nearest garden gives most of the light; between two of them it is neither.
  const w = DEEPS.map((id) => Math.exp(-((Math.hypot(...wayTo(id, x, z)) / 26) ** 2)) + 1e-4);
  let D = NIGHT[DEEPS[0]], sum = w[0]; for (let i = 1; i < w.length; i++) { sum += w[i]; D = blend(D, NIGHT[DEEPS[i]], w[i] / sum); }
  D = blend(D, EMBER, fire);
  const dim = mix(.70, 1, ease(light / .3)); D = Object.fromEntries(Object.entries(D).map(([k, v]) => [k, v.map((q: number) => q * dim)])) as unknown as Palette;
  return blend(P, D, deep);
}

/** What a touch stirs up here, or your animal in passing: blue sparks in the deep, warm ones at the fire, white ones under the ice. On the shelf there is something of its own. */
export const stirOf = ([, deep, ice, fire]: readonly number[]): Trail | undefined => deep > .5 ? fire > .5 ? { bit: 'spark', c: [.95, .42, .12], size: .036, life: 3.4, rise: .16 } : { ...DEEP.trail!, rise: .03 } : ice > .5 ? { bit: 'spark', c: [.62, .80, .95], size: .030, life: 3, rise: .02 } : undefined;

// ---- where there is room

/** Keeps you out of the ice: below the floes, and along its walls, never against them. */
export function slide(g: Ground, d: { x: number; y: number; z: number; way: number; /** How the water by the wall moves you now, east, south and round: it grows and fades, so you never tremble along a wall. */ shove?: V3 }, size: number, dt: number, aside = 0): void {
  const m = d.shove ??= [0, 0, 0], soft = 1 - Math.exp(-dt * 7);
  if (d.y > UP + .3 || g.roof(d.x, d.z) > 50) { m[0] = m[1] = m[2] = 0; return; }
  const s = Math.sin(d.way), c = Math.cos(d.way), body = .9 + size * .22, X = d.x + c * aside, Z = d.z + s * aside, solid = (x: number, z: number) => { const r = g.roof(x, z), l = g.land(x, z); return clamp((d.y + .5 - r) / 1.2 + .5) + clamp((l + .2 - d.y) / 1.2) + clamp((2.2 - (r - l)) / 1.2) > .5; };
  // It feels what is solid at its own depth all round itself: close by it is kept off, further out it turns along the wall in good time.
  let px = 0, pz = 0, left = 0, right = 0;
  for (const [far, much] of [[body, 1], [body * 2, .45], [body * 3.4, .16]]) for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6, ahead = Math.cos(a), beside = Math.sin(a); if (far > body * 3 && ahead < .4) continue;
    if (!solid(X + (s * ahead + c * beside) * far, Z + (s * beside - c * ahead) * far)) continue;
    px -= (s * ahead + c * beside) * much; pz -= (s * beside - c * ahead) * much; if (ahead > -.3) { const n = much * (.4 + .6 * Math.max(0, ahead)); if (beside > .01) right += n; else if (beside < -.01) left += n; }
  }
  const l = Math.hypot(px, pz), push = l > .05 ? Math.min(1, l * .5) * 5.5 / l : 0, round = left + right > .1 ? (left > right ? 1 : -1) * Math.min(1, Math.abs(left - right) * .8 + .15) * 1.1 : 0;
  m[0] += (px * push - m[0]) * soft; m[1] += (pz * push - m[1]) * soft; m[2] += (round - m[2]) * soft; d.x += m[0] * dt; d.z += m[1] * dt; d.way += m[2] * dt;
  const top = g.roof(d.x, d.z) - .5 - size * .16; if (d.y > top) d.y = Math.max(top, d.y - Math.max(.6, (d.y - top) * 4) * dt);
}
/** How much of the way from you back to the eye is open water, 0..1. `aside, up, back`: the eye, in metres from you, as you look. `wide`: how much room it wants beside it. `from`: how far aside you are yourself. */
export function open(g: Ground, d: { x: number; z: number; way: number }, y: number, aside: number, up: number, back: number, wide = .5, from = 0): number {
  const s = Math.sin(d.way), c = Math.cos(d.way), free = (f: number, off: number) => { const a = from + (aside - from) * f + off, b = back * f, x = d.x + c * a - s * b, z = d.z + s * a + c * b, h = y + up * f; return g.aboveLand(x,z,h-.3) && h < g.roof(x, z) - .4; };
  const pillar = (f: number) => { const a = from + (aside - from) * f, b = back * f, h = y + up * f, n = Math.min(.35, wide); return [-n, 0, n].every((off) => g.clear(d.x + c * (a + off) - s * b, h, d.z + s * (a + off) + c * b)); };
  const all = (f: number) => pillar(f) && free(f, 0) && (f < .4 || free(f, wide) && free(f, -wide));
  for (let i = 3; i <= 12; i++) if (!all(i / 12)) { let a = (i - 1) / 12, b = i / 12; for (let k = 0; k < 3; k++) { const m = (a + b) / 2; if (all(m)) a = m; else b = m; } return a; }
  return 1;
}
/** The eye behind you among walls: it comes nearer, or looks from higher up or further down, in time and never with a jump, so that nothing solid is where it is or between it and you. */
export class Eye {
  /** How near it is, 1 as far as it likes, and how much higher it looks from, radians. */
  tight = 1; rise = 0;
  /** Metres it always keeps from you, so that it never ends up inside the animal: where rock leaves it less, it goes over you instead. */
  static least(size: number) { return clamp(.60 * size + .85, 2.2, 3.8); }
  private over = 0;
  private near: [number, number] = [1, 0]; private pull = 1;
  step(dt: number, g: Ground, d: { x: number; z: number; way: number; speed?: number; rate?: number }, y: number, dist: number, lift: number, free: boolean, from = 0, least = 0): void {
    let near = 1, best = 0;
    if (!free) { near = this.room(g, d, y, dist, lift, from); if (near < .85) for (const r of [.35, -.3, .75]) { const n = this.room(g, d, y, dist, lift + r, from); if (n > near + .12) { near = n; best = r; } } }
    this.rise += (best - this.rise) * Math.min(1, dt * 2.2);
    // Now it looks from where it really is, on the way there.
    if (!free && Math.abs(best - this.rise) > .05) near = Math.min(near, this.room(g, d, y, dist, lift + this.rise, from));
    // It gives way in good time and comes back slowly, and it never starts or stops all at once.
    this.near[0] = this.tight; const inward = near < this.tight; spring(this.near, near, inward ? 4.6 : 1.1, dt); this.tight = clamp(this.near[0], Math.max(.3, Math.min(1, least / Math.max(.1, dist))));
    this.dt = dt;
  }
  private dt = .016;
  /** Where it is, `aside, up, back` from you, if the way there is not open: as far as it is. Something thin may pass between you for a moment; the eye itself is never inside anything. */
  held(g: Ground, d: { x: number; z: number; way: number }, y: number, at: V3, from = 0, least = 0): V3 {
    const f = open(g, d, y, at[0], at[1], at[2], .5, from); this.pull += (f - this.pull) * (1 - Math.exp(-this.dt * (f < this.pull ? 5 : 2)));
    if (this.pull > .995) { this.pull = 1; if (f >= 1 && this.over < .002) return at; }
    const s = Math.sin(d.way), c = Math.cos(d.way), stands = (k: number) => { const a = from + (at[0] - from) * k, b = at[2] * k, x = d.x + c * a - s * b, z = d.z + s * a + c * b, h = y + at[1] * k; return g.aboveLand(x, z, h - .3) && h < g.roof(x, z) - .4 && g.clear(x, h, z); };
    if (this.pull > f && !stands(this.pull)) this.pull = f;
    const k = this.pull, aside = (at[0] - from) * k, far = Math.hypot(at[1], at[2]) * k, much = Math.max(far, least); if (!least) return [from + aside, at[1] * k, at[2] * k];
    // Nearer than this it would look out of the shell of whoever carries you. It rises over you instead, as far as it has to, and comes down again when there is room.
    const low = Math.atan2(at[1], at[2]), free = (a: number) => { const u = Math.sin(a) * much, b = Math.cos(a) * much, x = d.x + c * (from + aside) - s * b, z = d.z + s * (from + aside) + c * b, h = y + u; return g.aboveLand(x, z, h - .35) && h < g.roof(x, z) - .4 && h < UP - .7 && g.clear(x, h, z); };
    let want = 0; if (far < least - .02) { while (want < 1.5 - low && !free(low + want)) want += .08; if (want >= 1.5 - low) want = 0; }
    this.over += (want - this.over) * (1 - Math.exp(-this.dt * (want > this.over ? 7 : 1.6)));
    // On its way up or down there may be rock as well: then it is at once where there is none, and only if there is no such place does it come nearer than it likes.
    if ((this.over > .002 || far < least - .02) && !free(low + this.over)) {
      let to = -1; for (let i = 1; i < 20 && to < 0; i++) for (const a of [low + this.over + i * .08, low + this.over - i * .08]) if (to < 0 && a > low && a < 1.52 && free(a)) to = a;
      if (to < 0) return [from + aside, at[1] * k, at[2] * k]; this.over = to - low;
    }
    return [from + aside, Math.sin(low + this.over) * much, Math.cos(low + this.over) * much];
  }
  private room(g: Ground, d: { x: number; z: number; way: number; speed?: number; rate?: number }, y: number, dist: number, lift: number, from: number): number {
    const up = Math.sin(lift) * dist, back = Math.cos(lift) * dist; let near = 1, { x, z, way } = d;
    for (const [t, wide] of [[0, .6], [.35, .8], [.45, 1.0], [.5, 1.2]]) {
      const far = (d.speed ?? 2) * t; way += (d.rate ?? 0) * t; x += Math.sin(way) * far; z -= Math.cos(way) * far;
      near = Math.min(near, open(g, { x, z, way }, y + .3, 0, up, back, wide, from));
    }
    return near;
  }
}

/** How much ice or rock stands between the eye and the light, 0..1. `to`: towards the light, east, up and south. */
export function under(g: Ground, x: number, y: number, z: number, to: V3): number {
  let n = 0; for (let i = 1; i < 7; i++) { const t = (UP - y) / Math.max(.12, to[1]) * i / 6.4; const X = x + to[0] * t, Y = y + to[1] * t, Z = z + to[2] * t; if (g.roof(X, Z) < Y || g.land(X, Z) > Y) n += .5; }
  return Math.min(1, n);
}

// ---- what is drawn besides the floor and what stands on it

/** The ice above you, drawn like the floor: in rings, each twice as coarse as the one inside it. */
const roof: [string, string] = [`uniform vec3 cam;${COMMON}${SEA}uniform float asp,F,cell;uniform mat3 V;out vec3 w,n;out vec2 q;
void main(){const float R=${RING}.;int v=gl_VertexID;float u=float(gl_InstanceID),k=float(v>>1);vec2 g=vec2(k,u+float(v&1))-R,o=floor(midst/(cell*2.))*2.,m=abs(o+g-midst/cell);float e=max(abs(g.x),abs(g.y)),t=smoothstep(.62,.90,max(m.x,m.y)/R);
 g-=fract(g*.5)*2.*sign(g+.001)*t;g=mix(g,floor(g*.5+.5)*2.,step(R-.5,e));q=(o+g)*cell;float h=min(roof(q),UP+2.),s=max(.22,cell*.5);n=vec3(h-min(roof(q+vec2(s,0.)),UP+2.),s,h-min(roof(q+vec2(0.,s)),UP+2.));
 n.xz=inward(n.xz);vec2 p=inward(q-at);w=vec3(p.x,h,p.y);gl_Position=show(V*(w-cam),F,asp);}`,
`in vec3 w,n;in vec2 q;out vec4 o;uniform vec3 cam;uniform vec4 hole;${COMMON}${AIR}
vec4 side(vec3 p,float s,float e,float f){vec4 a=nz(p.xz*s);return f>.99?a:mix(mix(nz(p.xy*s),nz(p.zy*s+.37),e),a,f);}
void main(){vec2 c_=abs(q-hole.xy);if(max(c_.x,c_.y)<hole.z||w.y>UP+.1)discard;vec3 g=-normalize(n),v=w-cam;float far=length(v);v/=far;vec3 G=vec3(abroad(g.xz),g.y).xzy,p=vec3(q.x,w.y,q.y);
 float f=smoothstep(.62,.90,-G.y),e=smoothstep(.38,.62,abs(G.x)/(abs(G.x)+abs(G.z)+.001)),near=exp(-max(0.,far-6.)*.05),deep=max(0.,UP-w.y);vec4 a=side(p,.031,e,f),b=side(p,.113,e,f),c=side(p,.367,e,f),d=side(p,1.273,e,f);
 // The sides are fluted from top to bottom, where meltwater ran, with old layers across; from below it is spooned out into soft hollows.
 float x=mix(p.x,p.z,e),flute=mix(nz(vec2(x*.173,w.y*.013+.3)).b*.6+nz(vec2(x*.419,w.y*.031)).r*.4,b.b*.55+c.b*.45,f),layer=nz(vec2(w.y*.083+.03*a.r+.02*a.g,.7)).r,rib=smoothstep(.28,.62,flute);
 // Where it is thin, at its edges and next to open water, it lets the day through: white and green there, blue where it is thick, darkest at the foot.
 float lead=min(abs(L0(q*.011+.7).r-.5),abs(L0(q*.009+.13).g-.5)+.012),open=smoothstep(.10,.02,lead),snow_=smoothstep(.42,.62,nz(q*.019+.6).r*.6+nz(q*.061).g*.4),thin=mix(exp(-deep*.24)*(.75+.35*rib),(.26+.60*open)*(1.-.45*snow_)*exp(-max(0.,deep-1.)*.30),f);
 vec3 al=mix(vec3(.050,.225,.360),vec3(.13,.47,.62),clamp(thin*1.5+.35*(rib-.5)+.4*(layer-.5)*(1.-f),0.,1.));al=mix(al,vec3(.62,.90,.95),smoothstep(.42,1.05,thin+.16*(rib-.5)));al=mix(al,vec3(.26,.27,.60),smoothstep(.50,.72,a.b*.7+.3*layer)*.26*(1.-thin));al*=.80+.36*mix(rib,.5+.5*(rib-.5),f);
 // White veins of old air, few and long.
 float vein=smoothstep(.055,.0,abs(a.r-.5+.16*(c.r-.5)+.10*(b.g-.5)))*smoothstep(.46,.60,a.g);al=mix(al,vec3(.74,.90,.96),vein*.20*near);
 vec3 along=normalize(vec3(-G.z,0.,G.x)+1e-4),up_=cross(along,G);G=normalize(G+along*((flute-.45)*1.1*(1.-f)+(c.r-.5)*.5+(d.r-.5)*.35*near)+up_*((c.g-.5)*.4+(d.g-.5)*.35*near));g=vec3(inward(G.xz),G.y).xzy;
 float up=.5+.5*g.y,rim=pow(clamp(1.-abs(dot(g,v)),0.,1.),2.2),s=max(0.,dot(v,sun)),df=max(0.,dot(g,normalize(sun+vec3(0.,.8,.3)))),high=exp(-deep*.13);vec3 light=mix(top,lit,.55);
 vec3 col=al*(mix(shade*1.7+hor*.35,light,.25+.55*up)*(.55+.45*high)+light*df*.55*high)+al*light*thin*(.55+.8*open)+light*rim*mix(.12,.34,high)*(.5+.5*rib)+(sunc*.6+light*.2)*al*pow(s,5.)*(.25+.9*thin);col=mix(vec3(dot(col,vec3(.3,.5,.2))),col,.80);
 // Slow glitter: here and there a face of it finds the light, and lets it go again.
 float star=smoothstep(.80,.97,d.a)*pow(.5+.5*sin(T*.45+d.r*40.+c.g*30.+dot(v,vec3(9.,7.,5.))),8.);col+=mix(lit,vec3(.80,.86,1.),.4)*star*near*.5*(.3+thin);
 float R=length(w.xz-song.xy),i=(R-song.z)/(.35+song.z*.1);col+=al*exp(-i*i)*song.w*.6;vec3 L=lamp-w;col+=al*vec3(1.,.62,.26)*(.2+1.6*night)*exp(-dot(L,L)*.22);o=air(col,w,cam,1.);}`];

/** Specks that belong to the water and not to you: snow that falls, embers that rise, glitter under the ice, and the small lights that sleep
 *  above the silt until a touch or somebody large goes by. `box`: how wide and how high the cloud of them is, metres a second downwards, their size.
 *  `how`: how brightly they burn by themselves, how much they come and go, how much they wake, and how many of them keep to the ground. */
const speck: [string, string] = [`uniform vec3 cam;${COMMON}${SEA}uniform mat3 V;uniform float asp,F,px;uniform vec4 box,how;uniform vec3 c0,c1,sat;out float v;out vec3 c;float h(float n){return fract(sin(n*78.233)*43758.5453);}
void main(){float i=float(gl_VertexID),B=box.x,H=box.y,fall=T*box.z*(.6+.8*h(i+3.));vec2 k=mod(vec2(h(i),h(i+.7))*B+vec2(.5*sin(T*.11+i*2.),.5*cos(T*.09+i))-at,B)-B*.5,z=inward(k)+vec2(0.,-B*.18);float low=step(h(i+4.4),how.w),y,e=1.;
 if(low>.5){float g=max(land(abroad(z)+at),-90.),r=fract(h(i+.4)-fall/H);y=g+.05+(box.z<0.?H*r:1.4*h(i+.4)*h(i+.5));e=box.z<0.?smoothstep(0.,.06,r)*pow(1.-r,1.5):1.;z+=(box.z<0.?r:.2)*vec2(1.1*sin(T*.23+i*3.+r*5.),.9*cos(T*.19+i+r*4.));}
 else y=mod(h(i+.4)*H-fall-cam.y,H)-H*.5+cam.y;
 vec3 p=vec3(z.x,y+.10*sin(T*.21+i*2.),z.y);if(p.y>UP-.1)e=0.;
 float R=length(p.xz-song.xy),q=(R-song.z)/(.55+.16*song.z);vec3 d_=p-sat;float wake=1.3*exp(-q*q)*song.w+.9*exp(-dot(d_,d_)*.22)*min(1.,.3+flow),slow=.5+.5*sin(T*(.16+.24*h(i+2.))+i*2.4);slow=mix(1.,slow*slow*slow,how.y);
 vec3 E=V*(p-cam);float d=max(.3,-E.z);v=(how.x*slow+how.z*wake)*(.4+.6*h(i+5.))*e*exp(-max(0.,d-3.6)*.045)*smoothstep(.7,2.2,d)*smoothstep(B*.62,B*.45,d);c=mix(c0,c1,h(i+6.));
 gl_Position=show(E,F,asp);float r=box.w*(.6+.8*h(i+9.))*(1.+.5*min(1.,how.z*wake))*F/d*px*.5;gl_PointSize=clamp(r*2.,2.2,px*.04);v*=min(1.,r*2./2.2+.2);}`,
`in float v;in vec3 c;uniform vec4 how;out vec4 o;void main(){float d=length(gl_PointCoord-.5)*2.,g=max(0.,1.-d);if(d>1.||v<.01)discard;o=vec4((c*g*g*.75+mix(c,vec3(1.),.3)*exp(-d*d*20.)*.6)*v,0);}`];

/** Light that stands in the water: wide and hardly there in the deep, clear and narrow where it falls through the leads in the ice. `many`: how strong, how wide, how high it begins. */
const ray: [string, string] = [`uniform vec3 cam;${COMMON}${SEA}uniform mat3 V;uniform float asp,F;uniform vec3 many;out vec2 q;out float v;float h(float n){return fract(sin(n*37.71)*43758.5453);}
void main(){float i=float(gl_InstanceID);const float B=40.;vec3 L=normalize(sun+vec3(0.,1.15,.1));q=vec2(float(gl_VertexID&1)*2.-1.,float(gl_VertexID>>1));vec2 o_=vec2(h(i),h(i+.3))*B,k=mod(o_-at,B)-B*.5,z=inward(k)+vec2(0.,-B*.26);
 float top_=mix(UP,cam.y+13.,realm.y),wide=many.y*(.5+h(i+.6));v=many.x*(.55+.45*sin(T*(.07+.05*h(i+.9))+i*1.7))*smoothstep(B*.5,B*.36,length(k));if(realm.z>.01)v*=mix(1.,1.-floes(abroad(z)+at),realm.z);
 float y=mix(top_-many.z,top_,q.y);vec3 p=vec3(z.x,y,z.y);p.xz-=L.xz/L.y*(top_-y)*.8;vec3 e=normalize(vec3(p.z-cam.z,0.,cam.x-p.x));p+=e*q.x*wide*(1.+.05*(top_-y));float t=length(p-cam);v*=exp(-max(0.,t-3.6)*.035)*smoothstep(2.5,7.,t);gl_Position=show(V*(p-cam),F,asp);}`,
`${COMMON}uniform vec4 realm;in vec2 q;in float v;out vec4 o;void main(){float x=1.-q.x*q.x,a=x*x*smoothstep(0.,.55,q.y)*mix(1.,smoothstep(1.,.70,q.y),realm.y);o=vec4(mix(lit,vec3(.75,.88,1.),realm.z*.5)*a*v,0);}`];

/** Warm smoke over the chimneys, puff after puff, lit from below. `vents`: where they open, as you see it, and how tall they are. */
const VENTS = 8;
const smoke: [string, string] = [`uniform vec3 cam;${COMMON}${SEA}uniform mat3 V;uniform float asp,F,puffs;uniform vec4 vents[${VENTS}];out vec2 q;out float v,hot,id;out vec3 w;float h(float n){return fract(sin(n*37.71)*43758.5453);}
void main(){float i=float(gl_InstanceID),n=floor(i/puffs),j=i-n*puffs;vec4 a=vents[int(n)];float t=fract(j/puffs+T*.030+h(n)),r=a.w*(.030+.20*pow(t,.8)),y=a.w*(.95*t+.10*t*t);id=j+n*17.+floor(j/puffs+T*.030+h(n))*3.7;
 vec2 drift=inward(vec2(.62,.75))*t*t*a.w*.36+vec2(sin(T*.31+t*5.+n*2.),cos(T*.27+t*4.+n))*.10*a.w*t;w=a.xyz+vec3(drift.x,y,drift.y);vec2 k=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;q=k;vec3 e=V*(w-cam);hot=exp(-t*3.6);
 // It leaves the chimney as a thin tongue, and only higher up it becomes a cloud.
 e.xy+=k*r*vec2(1.,1.+2.2*hot);v=smoothstep(0.,.10,t)*(.30+.70*smoothstep(.05,.40,t))*pow(1.-t,1.4)*smoothstep(1.2,3.5,-e.z);gl_Position=show(e,F,asp);}`,
`in vec2 q;in float v,hot,id;in vec3 w;out vec4 o;uniform vec3 cam;${COMMON}${AIR}void main(){float d=dot(q,q);if(d>1.||v<.005)discard;vec2 u=q*.045+vec2(id*.173,id*.317);float n=nz(u+vec2(0.,-T*.004)).b*.62+nz(u*2.3+.3).r*.38,a=smoothstep(1.,.0,d+1.5*(.52-n))*smoothstep(1.,.55,d)*v*.66;
 vec3 c=mix(vec3(.34,.27,.29),vec3(.92,.74,.66),n)*(lit*.8+top)*(.65+.35*q.y)+vec3(.95,.36,.11)*(hot*.85+.20*max(0.,-q.y))*(.4+n);o=air(c,w,cam,a);}`];

const more = (k: string): [string, string] => { const [vs, fs] = DEEP.more![k]; return [endless(vs), fs]; };
/** The chains run through the ride's water as if it had no end; here they hang in one place. */
const LATER: Record<string, [string, string]> = { roof, speck, ray, smoke, jelly: medusa, chain: more('chain'), stem: more('stem') };

/** What the ocean hands over with every picture. */
export interface Below { com: Record<string, Value>; x: number; y: number; z: number; way: number; time: number; tier: number; tall: number; realm: readonly number[]; ground: Ground; music: readonly number[]; stands: (id: string) => readonly Stand[] }

/** Draws all of it. Its shaders are only made when you come near for the first time. */
const jellyKinds = Object.values(SORTS);
const calmWind = [0, 0, 0], distantGrid = [5, 14];
export class Depths {
  private paint: Partial<Record<string, Paint>> = {}; private asked = new Set<string>(); private none: WebGLVertexArrayObject;
  constructor(private gl: GL) { this.none = gl.createVertexArray()!; }
  private need(...names: string[]): boolean {
    let all = true;
    for (const n of names) if (!this.paint[n]) { all = false; if (!this.asked.has(n)) { this.asked.add(n); compile<string>(this.gl, { [n]: LATER[n] }).then((p) => { this.paint[n] = p[n]; }, (e) => { if (!this.gl.isContextLost()) console.warn('ride', n, e); }); } }
    return all;
  }
  /** The shaders for everything made of glass, once they are there: the animals of glass are drawn with them too (glass.ts). */
  glassy(): Record<string, Paint> | undefined { return this.need('jelly', 'chain', 'stem') ? this.paint as Record<string, Paint> : undefined; }
  /** What is solid: the ice. */
  solid(f: Below, laid: ReturnType<typeof ringsOf>): void {
    const { gl } = this; if ((f.ground.world ? f.ground.home !== 'ice' : Math.hypot(...wayTo('ice', f.x, f.z)) > 120) || f.y < -26 || !this.need('roof')) return;
    gl.bindVertexArray(this.none);
    for (const r of laid) { use(gl, this.paint.roof!, f.com, r); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, (RING * 2 + 1) * 2, RING * 2); }
  }
  /** What the light goes through, over everything solid: jellies, chains, smoke, beams, snow, sparks, embers. */
  clear(f: Below): void {
    const { gl } = this, [, deep, ice, fire] = f.realm, many = [1, .8, .55, .35][f.tier], shore = VISTAS[f.ground.world]?.shore; if (deep < .01 && ice < .01 && !shore) return;
    const add = () => { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); }, over = () => gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA), here = [((f.x % 1000) + 1000) % 1000, ((f.z % 1000) + 1000) % 1000], s = Math.sin(f.way), c = Math.cos(f.way), view = (x: number, z: number) => [c * x + s * z, c * z - s * x];
    gl.depthMask(false); gl.bindVertexArray(this.none); add();
    // On a shore the day falls in broad shafts, and what floats in them is gold.
    if (shore) {
      const [shafts, motes] = shore.air;
      if (shafts > 0 && this.need('ray')) { use(gl, this.paint.ray!, f.com, { at: here, many: [shafts, 1.7, 15] }); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, Math.round(26 * many)); }
      if (motes > 0 && this.need('speck')) { const c = (f.com.sunc as number[]).map((v) => .25 + .7 * v); use(gl, this.paint.speck!, f.com, { px: f.tall, box: [20, 13, .02, .034], how: [motes, .6, .5, .25], c0: c, c1: shore.pearl ?? c }); gl.drawArrays(gl.POINTS, 0, Math.round(260 * many)); }
      over(); gl.depthMask(true); return;
    }
    if (this.need('ray')) { use(gl, this.paint.ray!, f.com, { at: here, many: ice > deep ? f.ground.world ? [.40 * ice, 1.7, 17] : [.16 * ice, 1.1, 13] : [.060 * deep * (1 - .7 * fire), 2.6, 26] }); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, Math.round((ice > deep ? 64 : 15) * many)); }
    if (this.need('speck')) {
      const lit = f.com.lit as number[], put = (n: number, box: number[], how: number[], c0: number[], c1: number[]) => { if (n < 1) return; use(gl, this.paint.speck!, f.com, { px: f.tall, box, how, c0, c1 }); gl.drawArrays(gl.POINTS, 0, Math.round(n * many)); };
      const pale = lit.map((v) => .22 + .8 * v);
      if (deep > .01) { put(520, [20, 14, .085, .034], [.85 * deep * (1 - .6 * fire), .25, 0, 0], pale, pale); put(520 * (1 - .8 * fire), [25, 12, .02, .085], [1.15 * deep, .92, 1.8 * deep, .6], [.10, .46, .74], [.16, .70, .60]); }
      if (fire > .01) put(460, [25, 13, -.30, .085], [2.3 * fire, .55, .8, 1], [.95, .34, .06], [1, .55, .18]);
      if (ice > .01) put(420, [20, 12, .035, .030], [.75 * ice, .97, .4, 0], [.62, .84, 1], [.76, .72, 1]);
    }
    over();
    // The nearest chimneys smoke.
    if (fire > .01 && this.need('smoke')) {
      const v = [...f.stands('fire-chimney'), ...f.stands('fire-stack')].map((q) => ({ q, d: Math.hypot(q.x - f.x, q.z - f.z) })).filter((o) => o.d < 42).sort((a, b) => a.d - b.d).slice(0, VENTS).reverse(), vents = new Float32Array(VENTS * 4), puffs = Math.round(16 * (.4 + .6 * many));
      v.forEach(({ q }, i) => { const [x, z] = view(q.x + Math.cos(q.a) * .05 * q.s - f.x, q.z - Math.sin(q.a) * .05 * q.s - f.z); vents.set([x, q.y + q.s * .95, z, q.s], i * 4); });
      if (v.length) { use(gl, this.paint.smoke!, f.com, { vents, puffs }); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, puffs * v.length); }
    }
    if (deep * (1-fire) > .01 && this.need('jelly', 'chain', 'stem')) this.living(f, view, deep * (1 - fire), many);
    gl.depthMask(true);
  }
  /** Jellies that live here, most of them in the garden of the lullaby, and long chains of light in the darkest one. Each keeps its own piece of the sea. */
  private living(f: Below, view: (x: number, z: number) => number[], shown: number, many: number): void {
    const { gl } = this, CELL = 6.25, R = 30, fine = 1.1 / f.tall, list: { d: number; draw(): void }[] = [], com = { ...f.com, wind: [0, 0, 0] }, garden = (id: string) => f.ground.world ? Number(f.ground.world === id) : 1 - ease(clamp((Math.hypot(...wayTo(id, f.x, f.z)) - 22) / 16));
    const kinds = jellyKinds, rich = .10 + .24 * garden('lullaby') - .07 * garden('sleep'), paint = this.paint as Record<string, Paint>;
    for (let i = Math.floor((f.x - R) / CELL); i <= (f.x + R) / CELL; i++) for (let j = Math.floor((f.z - R) / CELL); j <= (f.z + R) / CELL; j++) {
      const a = ((i % 160) + 160) % 160, b = ((j % 160) + 160) % 160, r = (k: number) => dice(a, b, 700 + k); if (r(0) > rich) continue;
      const t = f.time * (.035 + .02 * r(1)) + r(2) * 9, x = (i + .15 + .7 * r(3)) * CELL + 1.6 * Math.sin(t), z = (j + .15 + .7 * r(4)) * CELL + 1.6 * Math.cos(t * .8), d = Math.hypot(x - f.x, z - f.z); if (d > R || d < 3 || f.ground.rift(x, z) < .55) continue;
      const y = f.ground.land(x, z) + 2.6 + 15 * r(5) * Math.sqrt(r(6)) + .5 * Math.sin(t * 1.7), [vx, vz] = view(x - f.x, z - f.z); const cam = f.com.cam as number[], size = 1.1 + 2 * r(9) * r(10);
      if (!inView(f.com.V as number[], vx-cam[0], y-.36*size-cam[1], vz-cam[2], 1.14*size, f.com.asp as number, f.com.F as number)) continue;
      const lean = .25 * Math.sin(t * 1.3), way = r(7) * 6.28 + t * .4, M = [Math.cos(way) * Math.cos(lean), Math.sin(lean), -Math.sin(way) * Math.cos(lean), -Math.cos(way) * Math.sin(lean), Math.cos(lean), Math.sin(way) * Math.sin(lean), Math.sin(way), 0, Math.cos(way)];
      const k = kinds[r(8) < .45 ? 0 : r(8) < .8 ? 1 : 2], seed = r(11), on = .62 + .4*(f.music[1] ?? 0);
      const show = shown * ease((d-3)/4) * ease((R-d)/9) * (1-ease((vz-1)/3));
      if (show < .002) continue;
      list.push({ d: -vz, draw: () => {
        if (d < 5 && f.tier < 2) {
          jelly({ gl, paint, com, time:f.time, use:(q,v) => use(gl,q,v) }, k, { C:[vx,y,vz], M, S:size }, seed, on, fine, true, show);
          return;
        }
        use(gl,paint.jelly,com,{ wind:calmWind, C:[vx,y,vz], M, S:size, seed, on, fine, shown:show,
          ph:f.time*k.pace + seed*6.283, sort:k.sort, shape:k.shape, limbs:k.limbs, tone:k.tone, core:k.core, kind:3, grid:distantGrid });
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,30,10 + Math.ceil(k.limbs[1]/3) + (k.limbs[2] ? 4 : 0));
      } });

    }
    const chains = garden('hibernation');
    if (chains > .01) {
      const [hx, hz] = wayTo('hibernation', f.x, f.z);
      for (let i = 0; i < (f.tier > 1 ? 1 : 2); i++) {
        const t = f.time * .013 + i * 3.1, x = hx + 6 * Math.sin(t + i * 2), z = hz - 13 + i * 24 + 5 * Math.cos(t), y = f.ground.land(f.x + x, f.z + z) + 6 + i * 2.4 + Math.sin(t * 3), [vx, vz] = view(x, z), way = -f.way - t + i * 1.9, S = 1.7, M = [Math.cos(way) * S, 0, -Math.sin(way) * S, 0, S, 0, Math.sin(way) * S, 0, Math.cos(way) * S];
        const fade = ease((48-Math.hypot(vx,vz))/18);
        if (!fade) continue;
        const u = { ...com, C: [vx, y, vz], M, lift: [0, 0, 0, 0], fine, shown: chains * shown * fade * .9 };
        list.push({ d: Math.hypot(vx, vz), draw: () => {
          use(gl, paint.stem, u, { grid: [22, 8] }); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 18, 22 + 16 + 56);
          use(gl, paint.chain, u, { grid: [3, 6], run: [0, .17, 1] });
          gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 14, 3 * (25 + Math.round(190 * many)));
        } });
      }
    }
    list.sort((a, b) => b.d - a.d);
    for (let j = Math.max(0, list.length - 5); j < list.length; j++) list[j].draw();
  }
}
