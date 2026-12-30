// The four worlds of the sky, each a country of its own. Ocean: a long swell in gold light, stone arches to fly through, whales far out.
// Wake: a low sun between banks of cloud, and islands in the mist. Move: white towers and the valleys between them. Skipping: a still lagoon with
// round stones to step on. Here is their light, what stands in them and where; how their sky and their sea are painted is in above.ts.
import type { V3 } from '../math';
import { type GL, type Paint, use, type Value } from '../ride/gl';
import { COMMON } from '../ride/realm';
import { clamp, ease, mix, type Palette } from '../ride/sky';
import type { Body, Need } from '../ride/workshop';
import { type AirProp, ARCH } from '../parts/props-air';
import type { Pillar } from './drive';
import { dice } from './ground';
import { CLOUDS, UP } from './layers';
import type { Passage } from './passage';

const pal = (top: V3, hor: V3, lit: V3, shade: V3, sunc: V3): Palette => ({ top, hor, lit, shade, sunc });
interface Sky {
  /** Its number in the shaders. */ shape: number;
  /** The light at a height of the day, as everywhere: 0 night .. 1 noon. */ stops: [number, Palette][];
  /** How high its sun stands, in degrees: when the time is up, and when there is plenty of it. How large it is, against the usual. */ sun: readonly [number, number]; disc: number;
  /** What stands in its sea. */ things: readonly AirProp[];
  /** How strongly the water mirrors it, 0..1. */ mirror: number;
}
export const SKIES: Record<string, Sky> = {
  ocean: { shape: 1, sun: [6, 23], disc: 1.25, things: ['sea-arch', 'sea-stack'], mirror: 0, stops: [
    [0, pal([.008, .020, .066], [.070, .120, .240], [.27, .36, .56], [.026, .050, .125], [.38, .46, .62])],
    [.30, pal([.050, .085, .250], [.80, .360, .270], [.90, .52, .42], [.110, .130, .310], [1, .46, .22])],
    [.60, pal([.075, .230, .500], [1, .620, .340], [1, .780, .560], [.180, .250, .500], [1, .620, .260])],
    [1, pal([.110, .360, .640], [1, .820, .560], [1, .950, .830], [.260, .390, .640], [1, .780, .400])],
  ] },
  skipping: { shape: 2, sun: [7, 27], disc: 1.1, things: ['step-stone', 'slim-rock'], mirror: .86, stops: [
    [0, pal([.014, .040, .070], [.080, .160, .215], [.28, .40, .50], [.030, .070, .105], [.42, .50, .58])],
    [.30, pal([.120, .200, .290], [.82, .520, .420], [.90, .64, .54], [.150, .200, .290], [1, .58, .38])],
    [.60, pal([.280, .560, .600], [1, .820, .620], [1, .900, .740], [.290, .440, .500], [1, .800, .520])],
    [1, pal([.400, .740, .740], [.930, .930, .830], [1, .985, .920], [.420, .640, .660], [1, .930, .740])],
  ] },
  wake: { shape: 3, sun: [3.2, 11], disc: 1.7, things: ['tree-isle'], mirror: .62, stops: [
    [0, pal([.022, .022, .070], [.120, .115, .230], [.32, .33, .52], [.044, .044, .115], [.42, .42, .58])],
    [.30, pal([.150, .125, .310], [.76, .380, .400], [.88, .56, .58], [.190, .150, .330], [1, .50, .36])],
    [.60, pal([.260, .320, .660], [.90, .620, .560], [1, .800, .740], [.310, .290, .560], [1, .600, .380])],
    [1, pal([.310, .460, .840], [.880, .740, .690], [1, .915, .860], [.400, .400, .690], [1, .720, .480])],
  ] },
  move: { shape: 4, sun: [12, 30], disc: 1, things: [], mirror: 0, stops: [
    [0, pal([.006, .018, .070], [.060, .120, .255], [.28, .38, .60], [.026, .050, .130], [.38, .48, .66])],
    [.30, pal([.040, .100, .310], [.62, .420, .460], [.86, .62, .62], [.120, .160, .380], [1, .560, .380])],
    [.60, pal([.030, .200, .600], [.680, .800, .900], [1, .940, .880], [.300, .400, .700], [1, .860, .640])],
    [1, pal([.040, .270, .720], [.640, .850, .960], [1, 1, .985], [.420, .540, .820], [1, .950, .820])],
  ] },
};
/** How high the sun stands there; in Wake it goes on rising, very slowly, for as long as you stay. */
export const sunOver = (world: string, height: number, here: number): number => { const s = SKIES[world]?.sun; return s ? mix(s[0], s[1], height) + (world === 'wake' ? 3.5 * morning(here) : 0) : mix(13.1, 31, height); };
/** 0 when you come, 1 after ten minutes. */
export const morning = (here: number) => ease(clamp(here / 600));

/** How much of the light over the sea has come in between after `t` metres, by the world. */
export const VEIL = `float veiled(float t){return 1.-exp(cloudShape==1.?-t*.0017-t*t*.0000022:cloudShape==2.?-t*.0026-t*t*.000004:cloudShape==3.?-t*.0034-t*t*.000008:cloudShape==4.?-t*.0036-t*t*.000004:-t*.0058-t*t*.000006);}
`;
const thing: [string, string] = [`layout(location=0) in vec3 P;layout(location=1) in vec3 Q;layout(location=2) in vec2 U;layout(location=3) in vec3 X;layout(location=4) in vec4 A;layout(location=5) in vec4 B;
uniform mat3 V;uniform vec3 cam;uniform float asp,F,mirror;out vec3 n,w,sx;out float grown;out mat3 ax;invariant gl_Position;
void main(){float c=cos(B.x),s=sin(B.x);ax=mat3(c,0.,-s,0.,1.,0.,s,0.,c);w=ax*P*A.w+A.xyz;n=ax*Q;sx=X;grown=B.w;vec3 e=w;if(mirror>0.)e.y=${(2 * UP).toFixed(1)}-e.y;vec3 v=V*(e-cam);gl_Position=vec4(v.x*F/asp,v.y*F,-v.z-.2,-v.z);
 // The picture in the water lies in the skin of the water: just before it, and what is nearer is before what is farther.
 if(mirror>0.){float z=max(.2,-v.z),k=max(.2,z*(cam.y-${UP.toFixed(1)})/max(.01,cam.y-e.y));gl_Position.z=(1.-.2*(1.012/k+.01/z))*z;}}`,
`in vec3 n,w,sx;in float grown;in mat3 ax;out vec4 o;uniform vec3 cam;uniform vec2 at,face;uniform float mirror,cloudShape;uniform sampler2D skin,bump;${COMMON}${VEIL}
void main(){float h=w.y-${UP.toFixed(1)};if(h<0.)discard;vec3 e=cam-w;float t=length(e);e/=t;vec4 a=texture(skin,sx.xy),b=texture(bump,sx.xy);vec3 al=a.rgb*(.68+.46*a.rgb),d=(b.rgb-.5)/.42*.78,g=normalize(n);float ao=b.a,thin=1.-a.a;d.z*=sx.z;g=normalize(g+ax*d);
 // Close by the stone has a grain in metres.
 vec2 p=vec2(face.x*w.x-face.y*w.z,face.y*w.x+face.x*w.z)+at;vec3 m=abs(normalize(n));m/=m.x+m.y+m.z;vec4 k=nz(p*.09)*m.y+nz(vec2(p.x,w.y)*.09)*m.z+nz(vec2(p.y,w.y)*.09)*m.x,j=nz(p*.37)*m.y+nz(vec2(p.x,w.y)*.37)*m.z+nz(vec2(p.y,w.y)*.37)*m.x;float near=smoothstep(130.,20.,t);
 al*=1.+near*(.42*(k.b-.52)+.34*(j.r-.5));g=normalize(g+near*.55*vec3(j.r-.5,j.g-.5,k.r-.5));
 vec3 L=normalize(sun+vec3(-.42,.62,.60));float df=smoothstep(-.20,1.,dot(g,L)),up=.5+.5*g.y,away=max(0.,dot(-e,sun));
 vec3 c=al*((mix(shade,top,.30)*(.60+.55*up)+lit*.16)*mix(.38,1.,ao)+mix(sunc,lit,.40)*df*1.18*mix(.55,1.,ao)+lit*.20*(1.-up));if(cloudShape==1.)c*=vec3(1.16,1.02,.88);
 c+=(sunc*.55+al*sunc*thin*1.6)*pow(1.-max(0.,dot(g,e)),2.6)*(.12+.88*pow(away,4.));
 // The sea keeps its foot wet; in the long swell it is white there.
 float s=nz(p*.045+T*.006).r,q=h+(s-.5)*(cloudShape==1.?3.2:.5);c*=mix(vec3(.52,.58,.62),vec3(1.),smoothstep(.0,cloudShape==1.?2.6:.55,q));if(cloudShape==1.)c=mix(c,lit*.86+shade*.12,.85*smoothstep(1.5,.2,h+2.2*(s-.5)+.7*sin(T*.62+p.y*.1))*(.7+.3*smoothstep(.34,.60,nz(p*.21-T*.01).g)));
 // At dawn they stand before the light: blue-violet, with a warm seam.
 if(cloudShape==3.)c=mix(c,mix(shade,top,.25)*(.42+.55*dot(al,vec3(.3,.5,.2)))*(.75+.35*up)+mix(sunc,lit,.3)*(pow(1.-max(0.,dot(g,e)),2.)*.30+.22*df)*(.3+.7*away),.80);
 vec3 L2=lamp-w;c+=al*vec3(1.,.62,.26)*night*exp(-dot(L2,L2)*.02)*.4;
 float f=veiled(t);if(cloudShape==3.)f=1.-(1.-f)*(1.-(1.-exp(-t*.020))*exp(-max(0.,h+3.*(nz(p*.013+T*.0011).r-.5))*.36)*.90);c=mix(c,hor+sunc*(pow(away,5.)*.17+pow(away,40.)*.16),f);
 float A=grown*(mirror>0.?mirror*(.80+.45*(nz(vec2(p.x*.05+p.y*.02,p.y*.30-p.x*.1)+T*.004).r-.5))*mix(.55,1.,pow(1.-abs(e.y),2.))*(1.-.35*f):1.);o=vec4(c*A,A);}`];
/** Breath and white water of a whale: soft, and gone after a few seconds. */
const spume: [string, string] = [`uniform mat3 V;uniform vec3 cam;uniform float asp,F;uniform vec4 puffs[8];uniform vec2 kinds[8];out vec2 q;out float u,wide;out vec3 r;
void main(){vec4 k=puffs[gl_InstanceID];vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.,S=kinds[gl_InstanceID];q=c;u=k.w;wide=S.y;float g=1.-exp(-u*5.5);vec2 Z=S.y>.5?S.x*vec2(.7+1.1*u,.55*sin(min(1.,u*1.5)*2.6)+.12):S.x*vec2(.16+.26*u,.25+.75*g);vec3 w=k.xyz+vec3(S.y>.5?0.:S.x*.35*u,Z.y*.92,0.);r=w-cam;vec3 v=V*r+vec3(c*Z,0.);gl_Position=u<0.||u>1.?vec4(2.,2.,2.,1.):vec4(v.x*F/asp,v.y*F,-v.z-.2,-v.z);}`,
`in vec2 q;in float u,wide;in vec3 r;out vec4 o;uniform float cloudShape;${COMMON}${VEIL}
void main(){float y=q.y*.5+.5,n=nz(q*vec2(.11,.09)+vec2(u*.05,-u*.16)).r*.6+nz(q*vec2(.23,.21)-vec2(0.,u*.3)).g*.4,A;
 if(wide>.5)A=smoothstep(1.,.25,length(vec2(q.x,q.y*.5-.5))+(n-.5)*1.3)*smoothstep(1.,.45,u);else{float w=.16+.74*pow(y,1.4);A=smoothstep(w,w*.10,abs(q.x)+(n-.5)*.7*y)*smoothstep(1.,.5,y+(.5-n)*.8)*smoothstep(0.,.10,y)*smoothstep(1.,.35,u)*.8;}
 float d=max(dot(normalize(r),sun),0.);vec3 c=lit*.86+sunc*pow(d,5.)*.35;c=mix(c,hor,veiled(length(r))*.8);o=vec4(min(c,1.05),1.)*A;}`];
export const ALOFT: Record<string, [string, string]> = { thing, spume };

/** Something that stands in the sea: `r`: how wide it is at the water; `from`: when it was first there. */
interface Thing { id: AirProp; x: number; z: number; y: number; s: number; a: number; r: number; from: number }
const WIDE: Record<AirProp, number> = { 'sea-arch': .2, 'sea-stack': .20, 'step-stone': .48, 'slim-rock': .115, 'tree-isle': .50 }, SINK: Record<AirProp, number> = { 'sea-arch': .02, 'sea-stack': .02, 'step-stone': .02, 'slim-rock': .02, 'tree-isle': .012 };
/** The middle of the hollow of an arch, of its size: that is what lies on the way. */
const HOLLOW = (ARCH.legs[0][0] + ARCH.legs[0][1] + ARCH.legs[1][0] - ARCH.legs[1][1]) / 2;
const CELL = 62.5, ROUND = 1000 / CELL, SIGHT = 270, MOST = 240;
const around = (i: number) => ((i % ROUND) + ROUND) % ROUND;

/** What stands in the sea of a sky. It belongs to its place and never to the eye: coming back you find it again. */
export class Isles {
  readonly all: Thing[] = [];
  private world = ''; private x = 1e9; private z = 1e9; private laid = -1; private time = 0;
  private readonly known = new Map<string, Thing | null>();
  private readonly data = new Float32Array(MOST * 8); private buffer?: WebGLBuffer;
  /** For the shaders of the sea: the feet that stand nearest, as the sea counts metres, and how wide they are. */
  readonly feet = new Float32Array(32);
  constructor(private gl: GL, private none: WebGLVertexArrayObject) {}

  /** What has to be modelled for this sky. */
  needs(world: string, high: number, lite: boolean): Need[] {
    const list: Need[] = (SKIES[world]?.things ?? []).map((id) => ({ id, details: id === 'step-stone' ? [1, .5] : [1, .42], fit: { below: .7 }, wide: Math.round((id === 'step-stone' ? 420 : 760) * clamp(high / 1519 * .85, .45, 1)), most: lite ? 3e5 : 7e5 }));
    if (world === 'ocean') list.push({ id: 'humpback', details: [.2], fit: { most: lite ? 5000 : 9000, along: .8, below: .5, slim: 2.2 }, wide: 420 });
    return list;
  }
  private put(key: string, id: AirProp, x: number, z: number, s: number, a: number): void {
    let q = this.known.get(key); if (q === undefined) { q = { id, x, z, y: UP - SINK[id] * s, s, a, r: WIDE[id] * s, from: this.x > 1e8 ? -9 : this.time }; this.known.set(key, q); }
    if (q && Math.hypot(q.x - this.x_, q.z - this.z_) < SIGHT && this.all.length < MOST) this.all.push(q);
  }
  private x_ = 0; private z_ = 0;
  /** Looks round again, when you have come far enough or a new part of the way has been laid out. */
  survey(world: string, x: number, z: number, time: number, way: Passage): void {
    this.time = time; if (world !== this.world) { this.world = world; this.known.clear(); this.all.length = 0; this.x = 1e9; this.laid = -1; }
    if (!SKIES[world]?.things.length) return;
    const newest = way.latest?.index ?? -1; if (Math.hypot(x - this.x, z - this.z) < 18 && newest === this.laid) return;
    this.x_ = x; this.z_ = z; this.all.length = 0; if (this.known.size > 1500) this.known.clear();
    // Along the way first: they are what you fly to.
    way.sights.forEach((p, i, sights) => {
      const o = sights[i - 1] ?? { x, z }, n = p.index, side = n % 2 ? 1 : -1, c = Math.cos(p.angle), s = Math.sin(p.angle), d = (k: number) => dice(n, k, 77);
      const add = (k: string, id: AirProp, across: number, on: number, size: number, turn = 0) => this.put(`${world} ${n} ${k}`, id, p.x + across * c + on * s, p.z + across * s - on * c, size, turn - p.angle);
      if (world === 'ocean') {
        // You fly through the arch; the next time there is a gap between two stacks.
        if (n % 2 === 1) { const S = 68 + 8 * d(1), back = n % 4 === 1 ? 1 : -1; add('a', 'sea-arch', -back * HOLLOW * S, 0, S, back > 0 ? 0 : Math.PI); add('b', 'sea-stack', -side * (64 + 14 * d(2)), 24, 40 + 18 * d(3), 6 * d(4)); add('c', 'sea-stack', side * (66 + 10 * d(5)), -16 + 30 * d(6), 22 + 12 * d(7), 6 * d(8)); }
        else { add('a', 'sea-stack', side * (21 + 5 * d(1)), 0, 50 + 14 * d(2), 6 * d(3)); add('b', 'sea-stack', -side * (27 + 8 * d(4)), 14, 34 + 14 * d(5), 6 * d(6)); add('c', 'sea-stack', side * (33 + 4 * d(1)), 9, 24 + 8 * d(7), 6 * d(8)); }
      } else if (world === 'skipping') {
        // One stone after the other, now to the left and now to the right, as if somebody very large had walked here.
        const dx = p.x - o.x, dz = p.z - o.z, long = Math.hypot(dx, dz) || 1, count = Math.min(9, Math.floor(long / 10));
        for (let j = 0; j < count; j++) { const k = (j + .5) / count, e = (j % 2 ? 1 : -1) * (5 + 2.2 * dice(n, j, 5)) + 7 * Math.sin(k * 6.28 + n), S = 6.2 + 4.6 * dice(n, j, 6); this.put(`${world} ${n} s${j}`, 'step-stone', o.x + dx * k + e * dz / long, o.z + dz * k - e * dx / long, S, 6.28 * dice(n, j, 7)); }
        add('a', 'slim-rock', side * (19 + 5 * d(1)), 2, 32 + 9 * d(2), 6 * d(3)); add('b', 'slim-rock', side * (28 + 5 * d(4)), 9, 20 + 7 * d(5), 6 * d(6)); if (n % 3 !== 1) add('c', 'slim-rock', -side * (30 + 12 * d(7)), 20 * d(8), 24 + 12 * d(9), 6 * d(3));
      } else if (world === 'wake') {
        add('a', 'tree-isle', side * (31 + 6 * d(1)), 4, 40 + 6 * d(2), d(3) - .5); add('b', 'tree-isle', -side * (46 + 12 * d(4)), 28 * d(5), 30 + 12 * d(6), 3.1 + d(7)); add('c', 'tree-isle', side * (62 + 10 * d(8)), 26, 26 + 8 * d(9), 6 * d(1));
      }
    });
    const I = Math.floor(x / CELL), J = Math.floor(z / CELL), N = Math.ceil(SIGHT / CELL);
    for (let i = I - N; i <= I + N; i++) for (let j = J - N; j <= J + N; j++) {
      const a = around(i), b = around(j), d = (k: number) => dice(a, b, k + 11), X = (i + .15 + .7 * d(1)) * CELL, Z = (j + .15 + .7 * d(2)) * CELL, key = `${i} ${j}`;
      if (Math.hypot(X - x, Z - z) > SIGHT) continue;
      // The way itself is free: whatever the dice have put there was never there.
      if (!this.known.has(key + ' 0')) { const near = way.crowds(X, Z, world === 'ocean' ? 74 : 46, world === 'ocean' ? 56 : 30) || Math.hypot(X - x, Z - z) < 40; if (near || d(3) > (world === 'ocean' ? .42 : world === 'wake' ? .50 : .44)) { this.known.set(key + ' 0', null); continue; } }
      else if (!this.known.get(key + ' 0')) continue;
      if (world === 'ocean') { if (d(4) < .2) this.put(key + ' 0', 'sea-arch', X, Z, 44 + 26 * d(5), 6.28 * d(6)); else { this.put(key + ' 0', 'sea-stack', X, Z, 24 + 40 * d(5) * d(7), 6.28 * d(6)); if (d(8) < .5) this.put(key + ' 1', 'sea-stack', X + 15, Z - 8, 16 + 14 * d(9), 6.28 * d(5)); } }
      else if (world === 'wake') this.put(key + ' 0', 'tree-isle', X, Z, 24 + 20 * d(5), 6.28 * d(6));
      else { this.put(key + ' 0', d(4) < .55 ? 'slim-rock' : 'step-stone', X, Z, d(4) < .55 ? 18 + 18 * d(5) : 8 + 5 * d(5), 6.28 * d(6)); for (let n = 1; n < 3; n++) this.put(`${key} ${n}`, 'step-stone', X + Math.sin(n * 1.9 + a) * (8 + 3 * n), Z + Math.cos(n * 1.9 + a) * (8 + 3 * n), 4 + 6 * d(8 + n), n); }
    }
    this.x = x; this.z = z; this.laid = newest;
  }
  /** What stands so high that you have to fly round it. */
  pillars(out: Pillar[], x: number, z: number): void {
    for (const q of this.all) {
      if (Math.abs(q.x - x) + Math.abs(q.z - z) > 90 || q.id === 'step-stone') continue; const top = q.y + q.s * (q.id === 'tree-isle' ? .72 : .97); if (top < CLOUDS - 1) continue;
      if (q.id === 'sea-arch') for (const [at, r] of ARCH.legs) out.push({ x: q.x + Math.cos(q.a) * at * q.s, z: q.z - Math.sin(q.a) * at * q.s, r: r * q.s, top });
      else out.push({ x: q.x, z: q.z, r: q.s * (q.id === 'sea-stack' ? .17 : q.id === 'slim-rock' ? .11 : .28), top });
    }
  }
  /** `at`: where you are as the shaders count it. */
  stand(x: number, z: number, way: number, at: readonly [number, number]): Float32Array {
    const { feet } = this, s = Math.sin(way), c = Math.cos(way); feet.fill(0); const far = [1e9, 1e9, 1e9, 1e9, 1e9, 1e9, 1e9, 1e9];
    const foot = (X: number, Z: number, r: number) => {
      const dx = X - x, dz = Z - z, on = dx * s - dz * c, d = Math.hypot(dx, dz) - r; if (on < 8 || Math.abs(dx * c + dz * s) > .45 * on + r + 8) return;
      let i = 0; while (i < 8 && far[i] <= d) i++; if (i > 7) return; for (let j = 7; j > i; j--) far[j] = far[j - 1]; feet.copyWithin(i * 4 + 4, i * 4, 28);
      far[i] = d; feet[i * 4] = at[0] + dx; feet[i * 4 + 1] = at[1] + dz; feet[i * 4 + 2] = r; feet[i * 4 + 3] = 1;
    };
    for (const q of this.all) if (q.id === 'sea-arch') for (const [on, r] of ARCH.legs) foot(q.x + Math.cos(q.a) * on * q.s, q.z - Math.sin(q.a) * on * q.s, r * q.s); else foot(q.x, q.z, q.r);
    return feet;
  }
  /** First its picture in the water, then the thing itself. */
  draw(paint: Paint, com: Record<string, Value>, bodies: ReadonlyMap<string, Body>, x: number, z: number, way: number, cam: V3, time: number): void {
    const { gl, data } = this, sky = SKIES[this.world]; if (!sky?.things.length || !this.all.length) return;
    if (!this.buffer) { this.buffer = gl.createBuffer()!; gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer); gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW); }
    const s = Math.sin(way), c = Math.cos(way), wide = (com.asp as number) / (com.F as number);
    for (const id of sky.things) {
      const b = bodies.get(id); if (!b) continue; let near = 0, far = MOST;
      for (const q of this.all) {
        if (q.id !== id || near >= far) continue; const dx = q.x - x, dz = q.z - z, X = c * dx + s * dz, Z = c * dz - s * dx, on = cam[2] - Z, d = Math.hypot(X, on);
        if (on < -q.s * .5 || Math.abs(X - cam[0]) > Math.max(0, on) * wide * 1.08 + q.s * .62) continue;
        const seen = ease((time - Math.max(q.from, b.born)) / 5) * ease((SIGHT - Math.hypot(dx, dz)) / 45); if (seen < .01) continue;
        const i = (d < q.s * 1.7 ? near++ : --far) * 8; data[i] = X; data[i + 1] = q.y; data[i + 2] = Z; data[i + 3] = q.s; data[i + 4] = q.a + way; data[i + 5] = data[i + 6] = 0; data[i + 7] = seen;
      }
      for (const [m, first, n] of [[b.mesh, 0, near], [b.low ?? b.mesh, far, MOST - far]] as const) {
        if (n <= 0) continue; gl.bindVertexArray(m.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer); gl.bufferSubData(gl.ARRAY_BUFFER, first * 32, data, first * 8, n * 8);
        for (const l of [4, 5]) { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 4, gl.FLOAT, false, 32, first * 32 + (l - 4) * 16); gl.vertexAttribDivisor(l, 1); }
        for (const mirror of sky.mirror ? [sky.mirror, 0] : [0]) { use(gl, paint, com, b.wear, { mirror }); gl.drawElementsInstanced(gl.TRIANGLES, m.count, m.indexType, 0, n); }
        gl.disableVertexAttribArray(4); gl.disableVertexAttribArray(5);
      }
    }
  }
  free(): void { if (this.buffer) this.gl.deleteBuffer(this.buffer); }

  // ---- whales, far out in Ocean: two that go along together and breathe, and now and then one that leaps
  private readonly puffs = new Float32Array(32); private readonly kinds = new Float32Array(16);
  /** Where they are: from you as you look, how they lie, and how large. */
  whales(time: number, x: number, z: number, way: number, still: number): { C: V3; way: number; nod: number; roll: number; S: number; ph: number }[] {
    if (this.world !== 'ocean') return []; const { puffs, kinds } = this; puffs.fill(-1); const s = Math.sin(way), c = Math.cos(way), out: { C: V3; way: number; nod: number; roll: number; S: number; ph: number }[] = [];
    const view = (X: number, Z: number): [number, number] => [c * (X - x) + s * (Z - z), c * (Z - z) - s * (X - x)];
    // They keep to a stretch of sea and cross before you: a new one, once you have left the last behind.
    if (this.pod) { const [, q] = view(this.pod.x, this.pod.z); if (q > 5) this.pod = undefined; }
    const pod = this.pod ??= { x: x + s * 128 + c * 14 * (time % 2 < 1 ? 1 : -1), z: z - c * 128 + s * 14 * (time % 2 < 1 ? 1 : -1), way: way + (time % 2 < 1 ? -1.15 : 1.15), from: time, look: way };
    const run = (time - pod.from) * .9, S = 17;
    for (let i = 0; i < 2; i++) {
      const t = (time - pod.from) / 13 + i * .37, u = t - Math.floor(t), X = pod.x + Math.sin(pod.way) * (run - i * 13) - Math.cos(pod.way) * i * 8, Z = pod.z - Math.cos(pod.way) * (run - i * 13) - Math.sin(pod.way) * i * 8, [a, b] = view(X, Z), up = Math.sin(Math.PI * clamp(u / .55));
      out.push({ C: [a, UP - 3.6 + 2.9 * up, b], way: pod.way - way, nod: .20 * Math.cos(Math.PI * clamp(u / .55)) * (u < .55 ? 1 : .3), roll: 0, S: S - 3 * i, ph: time * .8 + i });
      const o = i * 4, h = view(X + Math.sin(pod.way) * S * .3, Z - Math.cos(pod.way) * S * .3); puffs[o] = h[0]; puffs[o + 1] = UP + .8; puffs[o + 2] = h[1]; puffs[o + 3] = (u - .12) * 13 / 3.4; kinds[i * 2] = 7.5 - i; kinds[i * 2 + 1] = 0;
    }
    // The leap: up on its tail, over, and down in white water. Seldom, slow and far away; with reduced motion never.
    const every = 34, t = (time - pod.from + 24) % every, dive = 5.2; if (still >= 1 && t < dive + 4) {
      const n = Math.floor((time - pod.from + 24) / every), side = n % 2 ? 1 : -1, far = pod.way + side * .4, X = pod.x - Math.cos(pod.look) * side * 24 + Math.sin(pod.look) * 22, Z = pod.z - Math.sin(pod.look) * side * 24 - Math.cos(pod.look) * 22, u = clamp(t / dive), [a, b] = view(X + Math.sin(far) * 9 * u, Z - Math.cos(far) * 9 * u);
      if (t < dive) out.push({ C: [a, UP - 10 + 19 * Math.sin(Math.PI * u), b], way: far - way, nod: mix(1.25, -.55, ease(u)), roll: side * 1.5 * ease(clamp((u - .3) / .6)), S: 17, ph: time });
      for (const [i, from, size] of [[2, .20, 9], [3, .74, 15], [4, .80, 11]] as const) { puffs[i * 4] = a + (i - 3) * 2; puffs[i * 4 + 1] = UP - .6; puffs[i * 4 + 2] = b + 1; puffs[i * 4 + 3] = (t - from * dive) / 3.2; kinds[i * 2] = size; kinds[i * 2 + 1] = 1; }
    }
    return out;
  }
  private pod?: { x: number; z: number; way: number; from: number; look: number };
  breath(paint: Paint, com: Record<string, Value>): void {
    if (this.world !== 'ocean') return; const { gl, puffs, kinds } = this; use(gl, paint, com, { puffs, kinds }); gl.bindVertexArray(this.none); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, 5);
  }
}
