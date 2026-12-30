// The one ocean. Its floor, where the forest ends and the reef begins, and what stands where. Everything has a place in metres,
// x to the east and z to the south, and is worked out from it: nothing is stored, and coming back you find it as it was.
// The shaders know the same floor (GROUND), written with the same numbers, so that every foot stands on it.
import { clamp, mix } from '../ride/sky';
import { MOON } from '../parts/props-moon';
import { BED, type Home, PLACES, songAt, UP, wayTo } from './layers';
import { grows, VISTAS } from './vista';

export { type Home, PLACES, songAt, UP, wayTo };
/** Everything repeats after so many metres. */
export const ROUND = 1000;

/** Half as wide as the canyon is at its edge, and how many metres one of its walls takes to come down. */
const HALF = 38, WALL = 24, ICE = PLACES.ice, FIRE = PLACES.fire;
/** The cave in the ice: where its middle lies from the place of the song, and its gates, as directions from there. The first one looks home. */
const CAVE = [1, -17], GATES = [-.06, 2.3, 4.1].map((a) => [Math.sin(a), Math.cos(a)]);
/** The bergs that hang from the floes: metres east and south of the place of the song, how wide they are, how far they reach down, how they are turned. */
const BERGS = [[-13, -3, 5.6, 7.6, .3], [14, -5, 5, 6.4, 1.1], [12, 11, 6, 8.6, .6], [-9, 13, 4.6, 5.6, .2], [2, 22, 5.6, 7.8, .9], [-23, 9, 6.4, 8.8, .5], [24, 3, 6, 8.2, .1], [-22, -17, 6.4, 8.4, 1.2], [22, -20, 6, 7.4, .8], [-15, 27, 6, 8, .4], [19, 27, 6.4, 8.8, 1], [34, -8, 6, 7.2, .3], [-36, -4, 6.6, 8.4, .7], [36, 14, 6, 8, .5], [-1, -38, 6.4, 7.6, .2]].map(([x, z, r, d, a]) => ({ x, z, r, d, c: Math.cos(a), s: Math.sin(a) }));
const f4 = (v: number) => v.toFixed(4);
/** How much deeper the floor lies in the world of the ice than on the open map: there is room for a cathedral between it and the floes. */
const HALL = 6.6;
/** `q`: metres east and south. wood: 0 reef .. 1 forest. lane: 0 on the sand .. 1 where things grow.
 *  rift: how far into the canyon, below 0 on the shelf, 0 at its edge, 1 at the foot of its walls, more out on its floor. One canyon lies between
 *  forest and reef, and one far out where the two meet again; there the ice stands in its way on a table of rock.
 *  stairs: how far down that is, 0..1: it falls from ledge to ledge. needle: the head of a rock tower at the wall, between the places of two songs and close enough to it that nobody is caught behind it, below everything where there is none.
 *  leaves: where the forest is a roof over you. isles: how much this is the ice, and the fire.
 *  leads: 0 where the water is open between the floes, 1 under the ice; `l` metres from its middle. floes: the same, anywhere.
 *  roof: how low the ice above you hangs, more than UP where there is none: floes with open water between them, bergs that reach far down, and one that
 *  stands on the ground. vault: the ice over the ice world, which has a floor and a roof of its own: wide bays that rise and sink, and long cracks open to the light.
 *  In the one that stands on the ground is a hall with a hole to the light, and three gates lead out. Where the roof lies below the floor, it is ice through and through. */
// 0 is the geographical atlas. For a ride, repeat just one habitat.
// The same discriminator is sent to every water program.
/** A world of the shelf that you chose lies so much deeper than on the open map: room for arches and tall forests between its floor and the light. */
export const SUNK = 4.5;
const BASIN: Record<Home, number> = { reef: 1, kelp: 2, deep: 3, ice: 4, fire: 5, sky: 6 };
export const groundSource = (declaration: string) => `${declaration}
const float UP=${UP.toFixed(2)},BED=${BED.toFixed(2)},SUNK=${SUNK.toFixed(2)};
#define L0(u) textureLod(N,u,0.)
float wood(vec2 q){if(basin>0.)return (abs(basin-2.)<.5)?1.:0.;return smoothstep(-.42,.42,-1.5*sin(q.x*.012566371)+1.4*(L0(q*.004+.1).r-.5));}
float rift(vec2 q){
 if(basin>0.){
  if((abs(basin-3.)<.5)||(abs(basin-5.)<.5))return 1.28+.16*(L0(q*.006).r-.5);
  return (abs(basin-4.)<.5)?-1.:-.55+.30*smoothstep(.54,.91,L0(q*.006+.34).r);
 }float m=floor(q.x*.004+.5),x=q.x-250.*m;vec2 a=L0(q*.013+.4).rg;float d=${HALF.toFixed(1)}+5.*sin(q.y*.025132741-1.37)-abs(x-8.*sin(q.y*.075398224+.603))+9.*(a.r-.5)+3.6*(L0(q*.037+.17).b-.4);
 if(mod(m,2.)>.5){float z=q.y${ICE.z < 0 ? '+' + -ICE.z : '-' + ICE.z}.;z-=250.*floor(z*.004+.5);d=min(d,length(vec2(x,z))-33.+8.*(a.g-.5));}return d*${(1 / WALL).toFixed(8)};}
float stairs(float u,float j){return .05*clamp(u,0.,1.)+.27*smoothstep(.02,.23,u)+.30*smoothstep(.36+j,.58+j,u)+.27*smoothstep(.72-j*.6,.94,u)+.11*smoothstep(.45,1.30,u);}
float lane(vec2 q){vec2 o=.07*(L0(q*.015).rg-.5);float u=rift(q);return max(smoothstep(.026,.110,abs(L0(q*.008+vec2(.37,.11)).r-.5)+.06*(L0(q*.031+.55).g-.5))*(1.-smoothstep(.62,.76,L0(q*.005+vec2(.71,.23)+o).g)),smoothstep(-.42,-.08,u)*(1.-smoothstep(.04,.2,u)));}
float leaves(vec2 q){float k=wood(q);return k>0.?k*(1.-smoothstep(-.25,.15,rift(q))):0.;}
vec2 isles(vec2 q){if(basin>0.)return vec2((abs(basin-4.)<.5)?1.:0.,(abs(basin-5.)<.5)?1.:0.);vec2 a=q-vec2(${ICE.x}.,${ICE.z}.),b=q-vec2(${FIRE.x}.,${FIRE.z}.);a-=vec2(500.,250.)*floor(a*vec2(.002,.004)+.5);b-=vec2(500.,250.)*floor(b*vec2(.002,.004)+.5);return 1.-smoothstep(vec2(40.,24.),vec2(58.,46.),vec2(length(a),length(b)));}
float low(vec2 q){float a=L0(q*.004+vec2(.13,.62)+.05*(L0(q*.015).gr-.5)).r;return -3.1+2.1*smoothstep(.55,.78,a)-6.5*smoothstep(.40,.22,a)+.5*(L0(q*.011+.21).r-.5);}
float needle(vec2 q,float u){vec2 k=floor(q*.04),o=q-25.*(k+.5);vec3 r=L0(k*.275+.37).rgb;o-=13.*(r.rg-.5);float d=length(o)+2.6*(L0(q*.071+.2).r-.5)+1.2*(L0(q*.167+.5).b-.4);return mix(-27.,-6.5,smoothstep(.26,.56,r.b))-.10*d*d-6.*max(0.,d-3.)-34.*(smoothstep(.84,.28,u)+smoothstep(.70,1.10,u)+smoothstep(-.1,.7,-cos(q.y*.100530965)));}
float land(vec2 q){float k=wood(q),s=lane(q),sunk_=basin>.5&&basin<2.5?SUNK:0.,r=.34*L0(q*.022).r+.05*L0(q*.120+.4).g+s*(.20+.95*L0(q*.031+.2).b+.5*L0(q*.071+.6).b),f=.40*L0(q*.021).r+s*(1.4*smoothstep(.42,.78,L0(q*.043+.2).b)+.32*L0(q*.127).b),h=(sunk_>0.?-3.1+.45*(low(q)+3.1+mix(r,f,k)):low(q)+mix(r,f,k))-sunk_,u=rift(q),i=isles(q).x;h=mix(h,-3.4+.9*L0(q*.027+.3).r+1.1*L0(q*.049+.1).b+.3*L0(q*.127).b-(basin>3.5&&basin<4.5?${f4(HALL)}:0.),i);
 if(u<=0.)return h;h=mix(h,BED+3.4*(L0(q*.010+.3).r-.5)+1.5*L0(q*.034+.1).b+.30*L0(q*.093+.4).g,stairs(u,.24*(L0(q*.007+.6).r-.5)));return u<.28||u>1.2?h:max(h,needle(q,u)-50.*isles(q).y);}
float leads(vec2 q,float l){return smoothstep(.024,.054,min(abs(L0(q*.011+.7).r-.5),abs(L0(q*.009+.13).g-.5)+.012)+.020*(L0(q*.047+.31).b-.4))*smoothstep(5.0,7.4,l+4.*(L0(q*.047+.31).b-.4))*smoothstep(-.5,.5,49.-l+18.*(L0(q*.015+.45).g-.5));}
float floes(vec2 q){if(basin>0.&&(basin<4.||basin>4.))return 0.;if(basin>3.5&&basin<4.5)return leads(q,20.);vec2 p=q-vec2(${ICE.x}.,${ICE.z}.);p-=vec2(500.,250.)*floor(p*vec2(.002,.004)+.5);float l=length(p);return l>60.?0.:leads(q,l);}
float vault(vec2 q){return mix(UP+1.2,UP-.35-1.1*L0(q*.047+.31).b-.4*L0(q*.103+.6).b-3.*smoothstep(.44,.74,L0(q*.019+.45).r),leads(q,20.));}
float roof(vec2 q){if(basin>0.&&(basin<4.||basin>4.))return 99.;if(basin>0.)return vault(q);vec2 p=q-vec2(${ICE.x}.,${ICE.z}.);p-=vec2(500.,250.)*floor(p*vec2(.002,.004)+.5);float l=length(p);if(l>60.)return 99.;
 float a=L0(q*.017+.2).g-.5,b=L0(q*.047+.31).b,c=L0(q*.103+.6).b,h=mix(UP+1.2,UP-.35-1.1*b-.4*c,leads(q,l)),s,t;vec2 o;
 ${BERGS.map((B) => `o=p-vec2(${f4(B.x)},${f4(B.z)});if(dot(o,o)<90.){o=abs(vec2(o.x*${f4(B.c)}+o.y*${f4(B.s)},o.y*${f4(B.c)}-o.x*${f4(B.s)}));s=max(max(o.x,o.y),(o.x+o.y)*.7071)+2.4*(b-.4)+3.*a;t=clamp(1.-s*${f4(1 / B.r)},0.,1.);h=min(h,UP+.2-${f4(B.d)}*(.68*smoothstep(0.,.20,t)+.32*t)+.6*(c-.4)*smoothstep(0.,.1,t));}`).join('\n ')}
 p-=vec2(${f4(CAVE[0])},${f4(CAVE[1])});l=length(p);if(l>24.)return h;s=l+4.*a;float free=max(8.6-s,s-11.6);${GATES.map(([s, c]) => `if(p.x*${f4(s)}+p.y*${f4(c)}>0.)free=max(free,7.0-abs(p.x*${f4(c)}-p.y*${f4(s)}+5.*a));`).join('')}
 t=clamp(free*.16,0.,1.);h=mix(UP+1.2,h,smoothstep(1.2,2.6,l+2.*(b-.4)));return min(h,-4.8+(9.4+1.6*b)*sqrt(t*(2.-t))+.5*c*t+max(0.,free-6.25)*1.3);}
`;

export const GROUND = groundSource('const float basin=0.;');
const step = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const stairs = (u: number, j: number) => .05 * clamp(u) + .27 * step(.02, .23, u) + .30 * step(.36 + j, .58 + j, u) + .27 * step(.72 - j * .6, .94, u) + .11 * step(.45, 1.30, u);
/** How much this is the ice, and the fire, 0..1. */
export const isles = (x: number, z: number): [number, number] => [1 - step(40, 58, Math.hypot(...wayTo('ice', x, z))), 1 - step(24, 46, Math.hypot(...wayTo('fire', x, z)))];
/** The same grain the shaders read, and the same floor. */
export class Ground {
  /** Undefined on the open map. */
  home!: Home; basin = 0; private world_ = '';
  get world() { return this.world_; }
  set world(id: string) { this.world_ = id; this.home = PLACES[id]?.home; this.basin = BASIN[this.home] ?? 0; }
  // The terrain height field cannot represent a hollow arch. Keep nearby
  // lintels and supports in local coordinates for the camera's sight line.
  readonly arches: Stand[] = [];
  /** The crescents of the moon garden: you swim through the hollow, never through the stone. */
  readonly moons: Stand[] = [];
  readonly columns: { x: number; z: number; r: number; top: number }[] = [];
  clear(x: number, y: number, z: number): boolean {
    for (const p of this.columns) {
      if (y < p.top && (x - p.x) ** 2 + (z - p.z) ** 2 < p.r ** 2) return false;
    }
    for (const p of this.moons) {
      const dx = (x - p.x) / p.s, dz = (z - p.z) / p.s, c = Math.cos(p.a), s = Math.sin(p.a);
      if (Math.abs(s * dx + c * dz) < .12 && crescent(c * dx - s * dz, (y - p.y) / p.s) < .03) return false;
    }
    for (const p of this.arches) {
      const dx = (x - p.x) / p.s, dz = (z - p.z) / p.s;
      const c = Math.cos(p.a), s = Math.sin(p.a);
      const across = Math.abs(c * dx - s * dz), through = Math.abs(s * dx + c * dz);
      const height = (y - p.y) / p.s;
      // The two legs are round, the lintel over them is not.
      if (height < .77 && (height > .41 ? through < .21 && across < .67 : Math.hypot(across - .465, through) < .215)) return false;
    }
    return true;
  }
  islands(x: number, z: number): [number, number] {
    return this.world ? [Number(this.home === 'ice'), Number(this.home === 'fire')] : isles(x, z);
  }
  constructor(private a: Float32Array, private n = 256) {}
  /** As a texture that repeats: `c` 0 and 1 soft clouds, 2 round puffs. */
  grain(u: number, v: number, c: number): number {
    const { a, n } = this, x = u * n - .5, y = v * n - .5, i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, m = n - 1, X = i & m, Y = (j & m) * n, X1 = (i + 1) & m, Y1 = ((j + 1) & m) * n;
    return (a[(Y + X) * 4 + c] * (1 - f) + a[(Y + X1) * 4 + c] * f) * (1 - g) + (a[(Y1 + X) * 4 + c] * (1 - f) + a[(Y1 + X1) * 4 + c] * f) * g;
  }
  wood(x: number, z: number): number { if (this.world) return Number(this.home === 'kelp'); return step(-.42, .42, -1.5 * Math.sin(x * .012566371) + 1.4 * (this.grain(x * .004 + .1, z * .004 + .1, 0) - .5)); }
  rift(x: number, z: number): number {
    if (this.world) {
      if (this.home === 'deep' || this.home === 'fire') return 1.28 + .16 * (this.grain(x * .006, z * .006, 0) - .5);
      // A world of the shelf has soft hollows, and no canyon to be smeared down.
      return this.home === 'ice' ? -1 : -.55 + .30 * step(.54, .91, this.grain(x * .006 + .34, z * .006 + .34, 0));
    }
    const m = Math.floor(x * .004 + .5), X = x - 250 * m, at = (f: number, o: number, c: number) => this.grain(x * f + o, z * f + o, c);
    let d = HALF + 5 * Math.sin(z * .025132741 - 1.37) - Math.abs(X - 8 * Math.sin(z * .075398224 + .603)) + 9 * (at(.013, .4, 0) - .5) + 3.6 * (at(.037, .17, 2) - .4);
    if (m & 1) { const Z = z - ICE.z; d = Math.min(d, Math.hypot(X, Z - 250 * Math.floor(Z * .004 + .5)) - 33 + 8 * (at(.013, .4, 1) - .5)); }
    return d / WALL;
  }
  leaves(x: number, z: number): number { return this.wood(x, z) * (1 - step(-.25, .15, this.rift(x, z))); }
  lane(x: number, z: number): number {
    const u = this.rift(x, z), o = .07 * (this.grain(x * .015, z * .015, 0) - .5), p = .07 * (this.grain(x * .015, z * .015, 1) - .5);
    return Math.max(step(.026, .110, Math.abs(this.grain(x * .008 + .37, z * .008 + .11, 0) - .5) + .06 * (this.grain(x * .031 + .55, z * .031 + .55, 1) - .5)) * (1 - step(.62, .76, this.grain(x * .005 + .71 + o, z * .005 + .23 + p, 1))), step(-.42, -.08, u) * (1 - step(.04, .2, u)));
  }
  low(x: number, z: number): number { const a = this.grain(x * .004 + .13 + .05 * (this.grain(x * .015, z * .015, 1) - .5), z * .004 + .62 + .05 * (this.grain(x * .015, z * .015, 0) - .5), 0); return -3.1 + 2.1 * step(.55, .78, a) - 6.5 * step(.40, .22, a) + .5 * (this.grain(x * .011 + .21, z * .011 + .21, 0) - .5); }
  /** Keep camera clearance checks cheap in the deep. Grain channels
   * have a maximum of one, so silt tops out at BED + 2.6. Even at
   * u=1.20 the last stair mixes in less than half a metre of shelf. */
  aboveLand(x: number, z: number, height: number): boolean {
    if (height > BED + 3.5 && (this.home === 'deep' || this.home === 'fire') && this.rift(x,z) > 1.2) return true;
    return height > this.land(x,z);
  }
  private bed(x: number,z: number) {
    return BED + 3.4*(this.grain(x*.010+.3,z*.010+.3,0)-.5) + 1.5*this.grain(x*.034+.1,z*.034+.1,2) + .30*this.grain(x*.093+.4,z*.093+.4,1);
  }
  land(x: number, z: number): number {
    const u = this.rift(x,z);
    if (u >= 1.3) return this.bed(x,z);
    const island = this.world ? undefined : isles(x,z);
    let h = 0;
    const ice = island ? island[0] : Number(this.home === 'ice');
    if (ice < 1) {
      const k = this.wood(x,z), s = this.lane(x,z);
      const r = k===1 ? 0 : .34*this.grain(x*.022,z*.022,0)+.05*this.grain(x*.120+.4,z*.120+.4,1)
        +s*(.20+.95*this.grain(x*.031+.2,z*.031+.2,2)+.5*this.grain(x*.071+.6,z*.071+.6,2));
      const f = !k ? 0 : .40*this.grain(x*.021,z*.021,0)
        +s*(1.4*step(.42,.78,this.grain(x*.043+.2,z*.043+.2,2))+.32*this.grain(x*.127,z*.127,2));
      h=this.low(x,z)+mix(r,f,k); if(this.basin===1||this.basin===2) h=-3.1+.45*(h+3.1)-SUNK; // Long gentle ground: a garden, not a ravine.
    }
    if (ice) h=mix(h,-3.4+.9*this.grain(x*.027+.3,z*.027+.3,0)+1.1*this.grain(x*.049+.1,z*.049+.1,2)+.3*this.grain(x*.127,z*.127,2)-(this.world?HALL:0),ice);
    if (u<=0) return h;
    const y = mix(h,this.bed(x,z),stairs(u,.24*(this.grain(x*.007+.6,z*.007+.6,0)-.5)));
    return u<.28 || u>1.2 ? y : Math.max(y,this.needle(x,z,u)-50*(island ? island[1] : Number(this.home==='fire')));
  }
  needle(x: number, z: number, u: number): number {
    const i = Math.floor(x * .04), j = Math.floor(z * .04), at = (c: number) => this.grain(i * .275 + .37, j * .275 + .37, c);
    const d = Math.hypot(x - 25 * (i + .5) - 13 * (at(0) - .5), z - 25 * (j + .5) - 13 * (at(1) - .5)) + 2.6 * (this.grain(x * .071 + .2, z * .071 + .2, 0) - .5) + 1.2 * (this.grain(x * .167 + .5, z * .167 + .5, 2) - .4);
    return mix(-27, -6.5, step(.26, .56, at(2))) - .10 * d * d - 6 * Math.max(0, d - 3) - 34 * (step(.84, .28, u) + step(.70, 1.10, u) + step(-.1, .7, -Math.cos(z * .100530965)));
  }
  leads(x: number, z: number, l: number): number { const at = (f: number, o: number, c: number) => this.grain(x * f + o, z * f + o, c), b = at(.047, .31, 2) - .4; return step(.024, .054, Math.min(Math.abs(at(.011, .7, 0) - .5), Math.abs(at(.009, .13, 1) - .5) + .012) + .020 * b) * step(5.0, 7.4, l + 4 * b) * step(-.5, .5, 49 - l + 18 * (at(.015, .45, 1) - .5)); }
  roof(x: number, z: number): number {
    if (this.world && this.home !== 'ice') return 99;
    if (this.world) return mix(UP + 1.2, UP - .35 - 1.1 * this.grain(x * .047 + .31, z * .047 + .31, 2) - .4 * this.grain(x * .103 + .6, z * .103 + .6, 2) - 3 * step(.44, .74, this.grain(x * .019 + .45, z * .019 + .45, 0)), this.leads(x, z, 20));
    const [X, Z] = wayTo('ice', x, z).map((v) => -v), l = Math.hypot(X, Z); if (l > 60) return 99;
    const at = (f: number, o: number, c: number) => this.grain(x * f + o, z * f + o, c), a = at(.017, .2, 1) - .5, b = at(.047, .31, 2), c = at(.103, .6, 2);
    let h = mix(UP + 1.2, UP - .35 - 1.1 * b - .4 * c, this.leads(x, z, l));
    for (const B of BERGS) {
      const dx = X - B.x, dz = Z - B.z; if (dx * dx + dz * dz >= 90) continue;
      const u = Math.abs(dx * B.c + dz * B.s), v = Math.abs(dz * B.c - dx * B.s), t = clamp(1 - (Math.max(u, v, (u + v) * .7071) + 2.4 * (b - .4) + 3 * a) / B.r);
      h = Math.min(h, UP + .2 - B.d * (.68 * step(0, .20, t) + .32 * t) + .6 * (c - .4) * step(0, .1, t));
    }
    const px = X - CAVE[0], pz = Z - CAVE[1], d = Math.hypot(px, pz); if (d > 24) return h;
    const r = d + 4 * a; let free = Math.max(8.6 - r, r - 11.6); for (const [s, c] of GATES) if (px * s + pz * c > 0) free = Math.max(free, 7.0 - Math.abs(px * c - pz * s + 5 * a));
    const t = clamp(free * .16); h = mix(UP + 1.2, h, step(1.2, 2.6, d + 2 * (b - .4)));
    return Math.min(h, -4.8 + (9.4 + 1.6 * b) * Math.sqrt(t * (2 - t)) + .5 * c * t + Math.max(0, free - 6.25) * 1.3);
  }
}

/** How far a point in the plane of the crescent is from its stone, below 0 inside it. */
export const crescent = (x: number, y: number) => Math.max(Math.hypot(x - MOON.x, y - MOON.y) - MOON.r, MOON.hole.r - Math.hypot(x - MOON.hole.x, y - MOON.hole.y));

/** Something that stands on the floor, planted many times. */
export interface Kind {
  id: string; home: Home;
  /** The body it has, when another kind has the same one. */
  as?: string;
  /** One in every square of so many metres at the most. 1000 / cell must be whole. */
  cell: number;
  size: readonly [number, number];
  /** Only where `lane` lies between these. */
  on: readonly [number, number];
  /** It grows in patches: how much of the sea has it, 0..1, and how wide a patch is, in metres. */
  much: number; wide: number;
  tip?: number; sink?: number; sway?: number; face?: number; paint?: number;
  /** How thick it is, of its size, if you swim around it. */
  thick?: number;
  /** It carries lamps: how high up in it, of its size, and how brightly they light what is round it. */
  lamp?: readonly [number, number];
  /** How much it takes on the colours of a shore, 0..1 (vistas/shore.ts). 1 unless told. */
  stain?: number;
  /** Only in the gardens of these songs (vista.ts). */
  only?: readonly string[];
  /** It stands taller than this in the deep hollows only, or only above them: lowest and highest floor. */
  floor?: readonly [number, number];
  /** It needs level ground so many metres round it: it steps aside for you, and its foot must not hang over the brink then. */
  level?: number;
  /** It grows out of the steep walls of the canyon, and leans out over them. */
  wall?: boolean;
  /** It hangs from the ice above. */
  hang?: boolean;
  /** The gardens it belongs to: near these songs it grows thickly, elsewhere it is rare. */
  by?: readonly string[];
  /** And always here: near the place of a song, so many metres east and south of it, this large, turned like this. */
  here?: readonly (readonly [song: string, east: number, south: number, size: number, turn: number])[];
}
/** How many of a kind differ from stretch to stretch: a garden of fans, then tables like stairs, then open sand with one great tower. */
export const KINDS: Kind[] = [
  { id: 'arch', home: 'reef', cell: 50, size: [14, 18], on: [0, 1], much: .55, wide: 120, face: .5, tip: 0, sink: .03, paint: 620 },
  { id: 'pinnacle', home: 'reef', cell: 12.5, size: [4.2, 9.5], on: [.35, 1], much: .42, wide: 70, tip: .1, sink: .05, paint: 560, thick: .26 },
  { id: 'garden', home: 'reef', cell: 2.5, size: [1.6, 3.4], on: [.35, 1], much: .72, wide: 26, tip: .12, sink: .02 },
  { id: 'boulder', home: 'reef', cell: 6.25, size: [1.8, 4.6], on: [.3, 1], much: .55, wide: 40, tip: .15, sink: .03, paint: 480, thick: .34 },
  { id: 'table', home: 'reef', cell: 3.125, size: [1.4, 3.6], on: [.3, 1], much: .34, wide: 34, tip: .12, sink: .04, paint: 400 },
  { id: 'mound', home: 'reef', cell: 4, size: [1, 2.8], on: [.2, 1], much: .4, wide: 30, tip: .15, sink: .05, paint: 400 },
  { id: 'staghorn', home: 'reef', cell: 2, size: [1, 2.2], on: [.25, 1], much: .36, wide: 24, tip: .15, sink: .03, paint: 340 },
  { id: 'brain', home: 'reef', cell: 4, size: [.7, 2.1], on: [.1, .9], much: .4, wide: 36, tip: .2, sink: .06 },
  { id: 'fan', home: 'reef', cell: 2.5, size: [1.1, 2.6], on: [.3, 1], much: .3, wide: 28, tip: .15, sink: .02, sway: .16, paint: 300 },
  { id: 'leather', home: 'reef', cell: 3.125, size: [.8, 1.6], on: [.2, 1], much: .3, wide: 25, tip: .15, sink: .03, sway: .1, paint: 340 },
  { id: 'sponge', home: 'reef', cell: 3.125, size: [.9, 1.8], on: [.3, 1], much: .28, wide: 27, tip: .12, sink: .02, sway: .035, paint: 320 },
  { id: 'anemone', home: 'reef', cell: 2.5, size: [.6, 1.2], on: [.05, .7], much: .26, wide: 20, tip: .1, sink: .06, sway: .2, paint: 260 },
  { id: 'rubble', home: 'reef', cell: 4, size: [.8, 1.8], on: [0, .6], much: .5, wide: 30, tip: .1, sink: .01, paint: 300 },
  { id: 'kelp-boulder', home: 'kelp', cell: 6.25, size: [.9, 4], on: [.1, 1], much: .6, wide: 40, tip: .22, sink: .16, paint: 460, thick: .34 },
  { id: 'kelp-ledge', home: 'kelp', cell: 8, size: [1, 4.6], on: [.2, 1], much: .5, wide: 50, tip: .16, sink: .12, paint: 460 },
  { id: 'kelp-stones', home: 'kelp', cell: 4, size: [.8, 2.1], on: [0, 1], much: .6, wide: 24, tip: .06, sink: .05, paint: 360 },
  { id: 'kelp-urchins', home: 'kelp', cell: 4, size: [.5, 1], on: [0, .8], much: .34, wide: 22, tip: .1, sink: .02, paint: 300 },
  { id: 'kelp-anemones', home: 'kelp', cell: 4, size: [.45, 1], on: [.1, 1], much: .32, wide: 26, tip: .12, sink: .06 },
  // Out on the sand: a tuft of grass here, a head of coral or a stone with its own small life there, so that no water is empty.
  { id: 'bommie', as: 'mound', home: 'reef', cell: 12.5, size: [1.6, 3.4], on: [0, .4], much: .95, wide: 60, tip: .12, sink: .05, paint: 400, thick: .4 },
  { id: 'grass', home: 'reef', cell: 2, size: [.35, .85], on: [0, .5], much: .42, wide: 14, tip: .12, sink: .02, sway: .30, paint: 160 },
  // Over the edge and down the walls.
  { id: 'fan-wall', as: 'fan', home: 'reef', wall: true, cell: 2.5, size: [1.4, 3.4], on: [0, 1], much: .62, wide: 22, sink: .03, sway: .12, paint: 300, floor: [-30, -3.5] },
  { id: 'table-wall', as: 'table', home: 'reef', wall: true, cell: 4, size: [1.6, 3.8], on: [0, 1], much: .5, wide: 30, tip: 0, sink: .1, paint: 400, floor: [-24, -4] },
  { id: 'sponge-wall', as: 'sponge', home: 'reef', wall: true, cell: 3.125, size: [.9, 2.1], on: [0, 1], much: .45, wide: 20, sink: .04, sway: .03, paint: 320, floor: [-42, -4] },
  { id: 'leather-wall', as: 'leather', home: 'reef', wall: true, cell: 3.125, size: [.9, 1.8], on: [0, 1], much: .4, wide: 24, sink: .04, sway: .1, paint: 340, floor: [-28, -4] },
  { id: 'weed-wall', as: 'weed-fall', home: 'kelp', wall: true, cell: 2, size: [1.8, 4.4], on: [0, 1], much: .7, wide: 22, sink: .02, paint: 260, floor: [-22, -2.5] },
  { id: 'ledge-wall', as: 'kelp-ledge', home: 'kelp', wall: true, cell: 5, size: [1.6, 4.2], on: [0, 1], much: .5, wide: 30, tip: .1, sink: .2, paint: 460, floor: [-24, -4] },
  { id: 'anemone-wall', as: 'kelp-anemones', home: 'kelp', wall: true, cell: 3.125, size: [.7, 1.5], on: [0, 1], much: .5, wide: 20, sink: .06, floor: [-32, -4] },
  // The deep: everywhere old lava and rock, and round each song a garden of its own.
  { id: 'deep-arch', home: 'deep', cell: 62.5, size: [9, 15], on: [0, 1], much: .95, wide: 120, face: 1, tip: .05, sink: .06, paint: 520, by: ['odyssey', 'hibernation'], here: [['odyssey', 3, -31, 17, .15], ['hibernation', -2, -20, 13, -.3], ['sleep', -4, 22, 14, 2.9]] },
  { id: 'deep-spire', home: 'deep', cell: 12.5, size: [7, 19], on: [0, 1], much: .8, wide: 40, tip: .05, sink: .06, paint: 620, thick: .16, by: ['odyssey', 'hibernation'], here: [['odyssey', -18, -14, 17, 1], ['odyssey', 17, -16, 21, 2.2], ['odyssey', -19, 14, 15, .3], ['odyssey', 20, 13, 13, 4], ['hibernation', -9, -17, 15, 1.8], ['hibernation', 11, 13, 17, .6]] },
  { id: 'deep-crag', home: 'deep', cell: 12.5, size: [3, 10], on: [0, 1], much: .8, wide: 44, tip: .12, sink: .10, paint: 560, thick: .36 },
  { id: 'deep-pillow', home: 'deep', cell: 6.25, size: [1.4, 5], on: [0, 1], much: .75, wide: 30, tip: .14, sink: .12, paint: 440 },
  { id: 'whale-bones', home: 'deep', cell: 31.25, size: [13, 17], on: [0, 1], much: .5, wide: 90, tip: .05, sink: .02, paint: 420, by: ['sleep', 'odyssey'], here: [['sleep', 5, -13, 17, .5], ['odyssey', -6, -15, 19, -.7], ['odyssey', 8, 16, 16, 2.3]] },
  { id: 'deep-vase', home: 'deep', cell: 3.125, size: [1.3, 4], on: [0, 1], much: .8, wide: 26, tip: .14, sink: .03, sway: .02, paint: 420, by: ['sleep'] },
  { id: 'deep-lily', home: 'deep', cell: 2.5, size: [1.3, 3.2], on: [0, 1], much: .66, wide: 24, tip: .12, sink: .01, sway: .16, paint: 380, by: ['sleep', 'odyssey'] },
  { id: 'deep-gum', home: 'deep', cell: 4, size: [1.5, 4.6], on: [0, 1], much: .8, wide: 24, tip: .12, sink: .02, sway: .05, paint: 420, by: ['lullaby'] },
  { id: 'deep-pen', home: 'deep', cell: 2.5, size: [1.1, 3], on: [0, 1], much: .74, wide: 20, tip: .12, sink: .02, sway: .15, paint: 380, by: ['lullaby'] },
  { id: 'deep-bamboo', home: 'deep', cell: 2.5, size: [2.4, 6.4], on: [0, 1], much: .8, wide: 26, tip: .12, sink: .01, sway: .10, paint: 260, by: ['hibernation'] },
  { id: 'deep-whips', home: 'deep', cell: 2, size: [1.6, 4.2], on: [0, 1], much: .7, wide: 20, tip: .10, sink: .02, sway: .22, paint: 200, by: ['hibernation', 'odyssey'] },
  { id: 'deep-bells', home: 'deep', cell: 2.5, size: [1.5, 4], on: [0, 1], much: .8, wide: 24, tip: .12, sink: .02, sway: .12, paint: 260, by: ['hibernation'], here: [['hibernation', -5, -7, 6, .4], ['hibernation', 4, -9, 5.2, 2.2], ['hibernation', 6, 4, 5.6, 4], ['hibernation', -6, 5, 5, 1.2]] },
  { id: 'rest-gum', as: 'deep-gum', home: 'deep', cell: 6.25, size: [1.8, 3.8], on: [0, 1], much: .45, wide: 30, tip: .10, sink: .02, sway: .04, paint: 420, by: ['hibernation'] },
  { id: 'great-lily', as: 'deep-lily', home: 'deep', cell: 5, size: [3.6, 7], on: [0, 1], much: .8, wide: 34, tip: .10, sink: .01, sway: .12, paint: 380, by: ['odyssey'], here: [['odyssey', -5, -8, 7.4, .3], ['odyssey', 5, -9, 6.4, 1.9], ['odyssey', 6, 5, 7, 3], ['odyssey', -6, 5, 6.2, 5]] },
  { id: 'great-vase', as: 'deep-vase', home: 'deep', cell: 6.25, size: [2.6, 5.4], on: [0, 1], much: .7, wide: 30, tip: .10, sink: .03, sway: .01, paint: 420, by: ['odyssey'] },
  // The moon garden of Lullaby (parts/props-moon.ts).
  { id: 'moon-gate', only: ['lullaby'], home: 'deep', cell: 125, size: [15, 23], on: [0, 1], much: .8, wide: 120, tip: 0, sink: .12, paint: 760, lamp: [.60, 2.2] },
  { id: 'lantern-tree', only: ['lullaby'], home: 'deep', cell: 25, size: [7, 15], on: [0, 1], much: .8, wide: 60, tip: .04, sink: .05, sway: .035, paint: 700, thick: .07, lamp: [.52, 2.6], here: [['lullaby', -9, -15, 13, .4], ['lullaby', 13, -24, 15, 2.2], ['lullaby', 9, 12, 12, 4]] },
  { id: 'great-shell', only: ['lullaby'], home: 'deep', cell: 62.5, size: [4, 9], on: [0, 1], much: .7, wide: 90, tip: .05, sink: .09, paint: 700, thick: .36, lamp: [.24, 1.2], here: [['lullaby', 8.5, -12, 7, .35]] },
  { id: 'sleep-stones', only: ['lullaby'], home: 'deep', cell: 8, size: [1.4, 4.6], on: [0, 1], much: .6, wide: 34, tip: .10, sink: .10, paint: 460, thick: .36 },
  { id: 'night-bells', only: ['lullaby'], home: 'deep', cell: 2.5, size: [1.1, 2.9], on: [0, 1], much: .60, wide: 22, tip: .10, sink: .02, sway: .13, paint: 240 },
  { id: 'moon-reeds', only: ['lullaby'], home: 'deep', cell: 2, size: [1, 2.8], on: [0, 1], much: .62, wide: 18, tip: .10, sink: .02, sway: .24, paint: 160 },
  // Sleep: almost nothing, and somebody very large (parts/props-dream.ts).
  { id: 'sleep-giant', only: ['sleep'], home: 'deep', cell: 125, size: [22, 28], on: [0, 1], much: .1, wide: 120, tip: 0, sink: .02, paint: 900, lamp: [.20, 1.1] },
  { id: 'sleep-pearl', only: ['sleep'], home: 'deep', cell: 62.5, size: [3, 8], on: [0, 1], much: .5, wide: 90, tip: .05, sink: .12, paint: 420, thick: .42, lamp: [.45, 2.6] },
  { id: 'sleep-rocks', as: 'sleep-stones', only: ['sleep'], home: 'deep', cell: 12.5, size: [1.4, 4.6], on: [0, 1], much: .45, wide: 40, tip: .10, sink: .16, paint: 460, thick: .36 },
  { id: 'sleep-reeds', as: 'moon-reeds', only: ['sleep'], home: 'deep', cell: 3.125, size: [1, 2.4], on: [0, 1], much: .34, wide: 26, tip: .10, sink: .02, sway: .24, paint: 160 },
  // Hibernation: bamboo and garlands, close and cosy.
  { id: 'night-bower', only: ['hibernation'], home: 'deep', cell: 125, size: [15, 19], on: [0, 1], much: .1, wide: 60, tip: 0, sink: .03, paint: 420, lamp: [.55, 1.0] },
  { id: 'night-bamboo', only: ['hibernation'], home: 'deep', cell: 6.25, size: [6, 13], on: [0, 1], much: .72, wide: 34, tip: .05, sink: .02, sway: .05, paint: 300, thick: .04, lamp: [.4, .34], here: [['hibernation', -9, -13, 12, .4], ['hibernation', 9, -18, 13, 2], ['hibernation', 11, 9, 11, 4]] },
  { id: 'night-garland', as: 'night-bells', only: ['hibernation'], home: 'deep', cell: 2.5, size: [1.1, 3], on: [0, 1], much: .6, wide: 22, tip: .10, sink: .02, sway: .13, paint: 240 },
  { id: 'night-reeds', as: 'moon-reeds', only: ['hibernation'], home: 'deep', cell: 2.5, size: [1, 2.6], on: [0, 1], much: .5, wide: 18, tip: .10, sink: .02, sway: .24, paint: 160 },
  // Odyssey: a voyage among the stars.
  { id: 'great-ring', only: ['odyssey'], home: 'deep', cell: 125, size: [18, 24], on: [0, 1], much: .1, wide: 120, tip: 0, sink: .02, paint: 420, lamp: [.55, 2.4] },
  { id: 'great-spiral', only: ['odyssey'], home: 'deep', cell: 25, size: [8, 17], on: [0, 1], much: .62, wide: 60, tip: .04, sink: .02, sway: .02, paint: 420, thick: .05, lamp: [.7, 2] },
  { id: 'great-reeds', as: 'moon-reeds', only: ['odyssey'], home: 'deep', cell: 3.125, size: [1, 2.6], on: [0, 1], much: .42, wide: 22, tip: .10, sink: .02, sway: .24, paint: 160 },
  // The shores: what stands in the worlds of the reef and the forest that have a light of their own (parts/props-coral.ts, vistas/).
  { id: 'coral-arch', only: ['uplift'], home: 'reef', cell: 125, size: [10, 14], on: [0, 1], much: .5, wide: 120, tip: 0, sink: .03, paint: 760 },
  { id: 'coral-terrace', only: ['uplift', 'focus'], home: 'reef', cell: 12.5, size: [2.4, 8.4], on: [0, 1], much: .5, wide: 44, tip: .05, sink: .03, paint: 700, thick: .30 },
  { id: 'coral-fan', only: ['uplift', 'focus', 'deeperfocus'], home: 'reef', cell: 8, size: [1.2, 5], on: [0, 1], much: .4, wide: 30, tip: .06, sink: .02, sway: .05, paint: 520 },
  { id: 'coral-bush', only: ['uplift', 'recovery'], home: 'reef', cell: 3.125, size: [.7, 2.2], on: [0, 1], much: .6, wide: 24, tip: .12, sink: .03, paint: 260 },
  { id: 'coral-leather', only: ['uplift', 'recovery'], home: 'reef', cell: 6.25, size: [1.1, 8.2], on: [0, 1], much: .5, wide: 30, tip: .07, sink: .03, sway: .03, paint: 560 },
  { id: 'shore-grass', as: 'moon-reeds', only: ['uplift', 'recovery'], home: 'reef', cell: 2, size: [.7, 2], on: [0, 1], much: .80, wide: 22, tip: .10, sink: .02, sway: .26, paint: 160 },
  { id: 'shore-shell', as: 'great-shell', only: ['recovery'], home: 'reef', cell: 125, size: [3, 8.4], on: [0, 1], much: .5, wide: 90, tip: .05, sink: .09, paint: 700, thick: .36, stain: .35 },
  { id: 'coral-needle', only: ['deeperfocus'], home: 'reef', cell: 31.25, size: [8, 16], on: [0, 1], much: .5, wide: 60, tip: .02, sink: .05, paint: 640, thick: .15 },
  { id: 'coral-wall', only: ['deeperfocus'], home: 'reef', cell: 125, size: [18, 27], on: [0, 1], much: .5, wide: 90, tip: 0, sink: .06, paint: 900 },
  { id: 'kelp-pillar', as: 'coral-pillar', only: ['relax', 'study', 'rain'], home: 'kelp', cell: 25, size: [9, 17], on: [0, 1], much: .5, wide: 60, tip: .02, sink: .02, sway: .02, paint: 640, thick: .07 },
  { id: 'moss-arch', as: 'coral-arch', only: ['nature'], home: 'kelp', cell: 125, size: [10, 14], on: [0, 1], much: .5, wide: 120, tip: 0, sink: .03, paint: 760 },
  { id: 'moss-stones', as: 'sleep-stones', only: ['relax', 'study', 'rain', 'nature'], home: 'kelp', cell: 6.25, size: [1, 4.4], on: [0, 1], much: .55, wide: 30, tip: .10, sink: .12, paint: 460, thick: .36 },
  { id: 'moss-fern', as: 'moon-reeds', only: ['relax', 'study', 'rain', 'nature'], home: 'kelp', cell: 2, size: [.7, 2], on: [0, 1], much: .60, wide: 18, tip: .10, sink: .02, sway: .24, paint: 160 },
  { id: 'rain-bells', as: 'night-bells', only: ['relax', 'rain'], home: 'kelp', cell: 3.125, size: [.9, 2.7], on: [0, 1], much: .62, wide: 22, tip: .10, sink: .02, sway: .13, paint: 240, stain: .4, lamp: [.60, .55] },
  { id: 'gum-wall', as: 'deep-gum', home: 'deep', wall: true, cell: 4, size: [1.2, 2.8], on: [0, 1], much: .5, wide: 26, sink: .03, sway: .04, paint: 420, floor: [-46, -16] },
  { id: 'whips-wall', as: 'deep-whips', home: 'deep', wall: true, cell: 3.125, size: [1.2, 2.6], on: [0, 1], much: .5, wide: 26, sink: .03, sway: .18, paint: 200, floor: [-46, -20] },
  // Under the ice.
  { id: 'ice-arch', home: 'ice', cell: 31.25, size: [9, 12], on: [0, 1], much: .5, wide: 60, tip: .03, sink: .06, paint: 620, here: [['ice', 21, -9, 11, .4], ['ice', 8, 3, 10.5, -.9], ['ice', -14, 8, 11, 1.2]] },
  { id: 'ice-blocks', home: 'ice', cell: 8, size: [1.4, 4.4], on: [0, 1], much: .6, wide: 30, tip: .2, sink: .12, paint: 460, thick: .36 },
  { id: 'ice-shards', home: 'ice', cell: 4, size: [.8, 2.4], on: [0, 1], much: .5, wide: 20, tip: .16, sink: .10, paint: 360 },
  { id: 'ice-teeth', as: 'ice-shards', home: 'ice', hang: true, cell: 4, size: [.8, 2.6], on: [0, 1], much: .62, wide: 20, sink: .08, paint: 360 },
  { id: 'ice-lily', as: 'deep-lily', home: 'ice', cell: 3.125, size: [.7, 1.5], on: [0, 1], much: .45, wide: 20, tip: .14, sink: .01, sway: .18, paint: 380 },
  { id: 'ice-gum', as: 'deep-gum', home: 'ice', cell: 4, size: [.6, 1.4], on: [0, 1], much: .4, wide: 18, tip: .14, sink: .02, sway: .05, paint: 420 },
  // The cathedral of the ice (parts/props-dream.ts).
  { id: 'ice-column', only: ['ice'], home: 'ice', cell: 20, size: [15.5, 18.5], on: [0, 1], much: .8, wide: 90, tip: .02, sink: .05, paint: 760, thick: .10 },
  { id: 'ice-gate', as: 'ice-arch', only: ['ice'], home: 'ice', cell: 125, size: [13, 17], on: [0, 1], much: .1, wide: 60, tip: 0, sink: .06, paint: 760 },
  { id: 'ice-reeds', as: 'moon-reeds', only: ['ice'], home: 'ice', cell: 3.125, size: [.9, 2.2], on: [0, 1], much: .4, wide: 18, tip: .10, sink: .02, sway: .24, paint: 160 },
  { id: 'ice-crown', only: ['ice'], home: 'ice', hang: true, cell: 8, size: [2.6, 6.4], on: [0, 1], much: .75, wide: 40, sink: .05, paint: 420 },
  // Round the fire.
  { id: 'fire-gate', only: ['fire'], home: 'fire', cell: 125, size: [15, 20], on: [0, 1], much: .1, wide: 60, tip: 0, sink: .06, paint: 760, lamp: [.16, 2.4] },
  { id: 'fire-stack', as: 'fire-chimney', only: ['fire'], home: 'fire', cell: 20, size: [12, 22], on: [0, 1], much: .75, wide: 70, tip: .04, sink: .05, paint: 700, thick: .2, lamp: [.95, 2.2] },
  { id: 'fire-reeds', as: 'deep-whips', only: ['fire'], home: 'fire', cell: 3.125, size: [1.2, 3], on: [0, 1], much: .45, wide: 24, tip: .10, sink: .02, sway: .2, paint: 200 },
  { id: 'fire-chimney', home: 'fire', cell: 12.5, size: [6, 14], on: [0, 1], much: .9, wide: 60, tip: .05, sink: .05, paint: 640, thick: .2, here: [['fire', -3.5, -14, 13, .4], ['fire', 4.5, -18, 10, 2.1], ['fire', 1.2, -25, 15, 4], ['fire', -9, 4, 12, 1.2], ['fire', 10, 1, 9, 5], ['fire', 3, 15, 13, 2.8], ['fire', -6, 19, 9, 3.6]] },
  { id: 'fire-pillow', home: 'fire', cell: 5, size: [1.5, 5], on: [0, 1], much: .85, wide: 30, tip: .14, sink: .12, paint: 440 },
  { id: 'fire-worms', home: 'fire', by: ['fire'], cell: 3.125, size: [1.2, 3.2], on: [0, 1], much: .7, wide: 18, tip: .12, sink: .03, sway: .06, paint: 220 },
  { id: 'fire-gum', as: 'deep-gum', home: 'fire', cell: 5, size: [.9, 1.8], on: [0, 1], much: .35, wide: 24, tip: .12, sink: .02, sway: .05, paint: 420 },
];
/** Arches to swim through that are built like the great stone one: their legs and lintels are in the way in the same places. */
export const ARCHES: readonly string[] = ['coral-arch', 'moss-arch'];
/** The great plants, and the foot each of them stands on. */
export const PLANT: Kind = { id: 'kelp-holdfast', home: 'kelp', cell: 2.5, size: [.75, 1.3], on: [.22, 1], much: .8, wide: 34, tip: .06, sink: .08, floor: [-6.5 - SUNK, 0], level: 2 };

/** One thing, where it stands: east, south, its foot, its size; how it is turned and tipped, and its own number 0..1. */
export interface Stand { x: number; z: number; y: number; s: number; a: number; t: number; id: number }
/** Dice that always fall the same: for a square, and for what is asked. */
export function dice(i: number, j: number, k: number): number {
  let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(k, 1274126177) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177); h = Math.imul(h ^ (h >>> 15), 1911520717);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const saltOf = (id: string) => { let n = 7; for (let i = 0; i < id.length; i++) n = (n * 31 + id.charCodeAt(i)) % 9973; return n; };
/** How much of a patch there is here, 0..1: soft at its edge. */
const patch = (g: Ground, k: Kind, salt: number, x: number, z: number) => {
  // A whole number of patches goes into the round, so the pattern closes.
  const f = Math.max(1, Math.round(ROUND / (k.wide * 4))) / ROUND, v = g.grain(x * f + salt * .137, z * f + salt * .291, 0), edge = .5 + (k.much - .5) * .62;
  return step(edge + .05, edge - .05, v);
};
/** 1 in the garden of one of these songs, 0 far away from all of them. */
const garden = (by: readonly string[], x: number, z: number, from: number, to: number) => Math.max(...by.map((id) => 1 - step(from, to, Math.hypot(...wayTo(id, x, z)))));
/** How much this is its home, 0..1: towards a border fewer and fewer of them, until the others take over. */
function homely(g: Ground, k: Kind, x: number, z: number): number {
  if (!grows(g.world, k)) return 0;
  const u = g.rift(x, z), [ice, fire] = g.islands(x, z), low = step(.6, .95, u);
  if (k.wall) { if (u < 0 || u > 1.1) return 0; } else if (k.home === 'deep' || k.home === 'fire' ? low <= 0 : u > .05) return 0;
  if (k.home === 'ice') return ice;
  if (k.home === 'fire') return fire * low;
  if (k.home === 'deep') return (k.wall ? 1 : low) * (1 - fire) * (k.by ? .28 + .72 * (g.world ? Number(k.by.includes(g.world)) : garden(k.by, x, z, 20, 40)) : 1);
  const w = g.wood(x, z);
  return (k.home === 'kelp' ? w : 1 - w) * (1 - ice);
}
/** What stands in one square, if anything does. */
export function standIn(g: Ground, k: Kind, i: number, j: number): Stand | undefined {
  if (VISTAS[g.world]?.planted?.includes(k.id)) return undefined;
  const n = Math.round(ROUND / k.cell), a = ((i % n) + n) % n, b = ((j % n) + n) % n, salt = saltOf(k.id), x = (i + .08 + .84 * dice(a, b, salt)) * k.cell, z = (j + .08 + .84 * dice(a, b, salt + 1)) * k.cell;
  if (homely(g, k, x, z) < .25 + .6 * dice(a, b, salt + 2)) return undefined;
  if (k.on[0] > 0 || k.on[1] < 1) { const l = g.lane(x, z); if (l < k.on[0] || l > k.on[1]) return undefined; }
  if (Math.max(patch(g, k, salt, x, z), k.by && !k.wall ? .86 * (g.world ? Number(k.by.includes(g.world)) : garden(k.by, x, z, 12, 26)) : 0) < .15 + .8 * dice(a, b, salt + 3)) return undefined;
  const big = dice(a, b, salt + 4) * dice(a, b, salt + 5), s = mix(k.size[0], k.size[1], big), id = dice(a, b, salt + 8), sink = (k.sink ?? .05) * s, round = (dice(a, b, salt + 6) - .5) * (k.face ?? 6.2832), tip = (dice(a, b, salt + 7) - .5) * 2;
  // Odyssey is entered on the previous heading. Keep its four authored
  // spires around a clear basin. A second random arch or spire here can
  // trap the trailing camera against the rider as the map closes.
  if (g.world === 'odyssey' && (k.id === 'deep-arch' || k.thick && s > 2)) {
    const [dx, dz] = wayTo(g.world, x, z);
    const radius = s * (k.thick ?? .67);
    if (dx * dx + dz * dz < (18 + radius) ** 2) return undefined;
  }
  let y = k.hang ? g.roof(x, z) : g.land(x, z);
  if (k.floor && (y < k.floor[0] || y > k.floor[1])) return undefined;
  if (k.level && [0, 1, 2, 3].some((q) => g.land(x + (q % 2 ? 0 : 1 - q) * k.level!, z + (q % 2 ? 2 - q : 0) * k.level!) < y - 1.1)) return undefined;
  if (k.hang) { if (y > UP - .8 || y - g.land(x, z) < 3 + s) return undefined; return { x, z, y: y + sink, s, a: round, t: Math.PI + tip * .2, id }; }
  const e = Math.max(.4, .16 * s), dx = (g.land(x + e, z) - g.land(x - e, z)) / (2 * e), dz = (g.land(x, z + e) - g.land(x, z - e)) / (2 * e), steep = Math.hypot(dx, dz);
  if (k.wall) {
    // It leans out and up, away from the wall. Flat ones stay level, like shelves.
    if (steep < .9) return undefined;
    return { x: x + dx / steep * sink, z: z + dz / steep * sink, y: y - sink * .3, s, a: Math.atan2(-dz, dx) + tip * .35, t: k.tip === undefined ? Math.atan(steep) * (.62 + .2 * tip) : tip * k.tip, id };
  }
  // On a slope its foot goes in deeper, so that no edge of it hangs over nothing; where it is too steep nothing stands at all.
  if (steep > .8) { if (steep > 1.7 || s > 3.2) return undefined; y -= .22 * s * (steep - .8); }
  return { x, z, y: y - sink, s, a: round, t: tip * (k.tip ?? .1), id };
}
/** The lowest ground under something large, so that it stands on all of it. */
const foot = (g: Ground, x: number, z: number, s: number) => Math.min(...[0, 1, 2, 3, 4].map((i) => g.land(x + (i ? Math.sin(i * 1.571) * s * .3 : 0), z + (i ? Math.cos(i * 1.571) * s * .3 : 0))));
/** What can be seen from here: the homes, the nearest first, and with ' wall' what grows on the walls of the canyon. From the sky the sea is one far picture, and nothing in it has to be made. */
export function homesFrom(g: Ground, x: number, y: number, z: number): string[] {
  if (y > UP + 8) return [];
  if (g.world) return g.home === 'fire' ? ['fire', 'deep'] : [g.home, g.home + ' wall'];
  const round = [0, 1, 2, 3, 4, 5].map((k) => [x + Math.sin(k * 1.047) * 42, z + Math.cos(k * 1.047) * 42]), all = round.filter(([a, b]) => g.rift(a, b) < .35).map(([a, b]) => g.wood(a, b)), wood = g.wood(x, z), u = g.rift(x, z), out: string[] = [], near = (id: string, r: number) => Math.hypot(...wayTo(id, x, z)) < r;
  const first = wood > .5 ? 'kelp' : 'reef', both = all.some((w) => first === 'kelp' ? w < .6 : w > .4) ? [first, first === 'kelp' ? 'reef' : 'kelp'] : [first], low = y < -12 && u > -.2;
  if (low) out.push(...near('fire', 34) ? ['fire'] : [], 'deep', 'deep wall', ...near('fire', 85) && !near('fire', 34) ? ['fire'] : []);
  if (near('ice', 85) && y > -24) out.push('ice');
  if (y > -26 && !near('ice', 26)) out.push(...both);
  if (u > -1.7 && y > -46) out.push(...both.map((h) => h + ' wall'));
  return out;
}
/** Whether a kind is one of those. */
export const isOf = (k: Kind, homes: readonly string[]) => homes.includes(k.wall ? k.home + ' wall' : k.home);
/** Everything of one kind around a point. */
export function around(g: Ground, k: Kind, x: number, z: number, r: number, out: Stand[] = []): Stand[] {
  out.length = 0;
  for (const [song, east, south, s, turn] of k.here ?? []) { if (g.world && song !== g.world) continue; const [dx, dz] = wayTo(song, x, z), X = x + dx + east, Z = z + dz + south; if (Math.hypot(X - x, Z - z) < r) out.push({ x: X, z: Z, y: foot(g, X, Z, s) - (k.sink ?? .05) * s, s, a: turn, t: 0, id: dice(Math.round(east), Math.round(south), 3) }); }
  for (let i = Math.floor((x - r) / k.cell); i <= (x + r) / k.cell; i++) for (let j = Math.floor((z - r) / k.cell); j <= (z + r) / k.cell; j++) { const s = standIn(g, k, i, j); if (s && Math.hypot(s.x - x, s.z - z) < r) out.push(s); }
  return out;
}
