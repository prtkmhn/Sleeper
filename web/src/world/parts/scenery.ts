import { Crowd, type Shape } from './crowd';
import { GardenRay } from './env-ray';
import { type Cell, inView, coarserSteps, cellSteps, moved } from './cells';
// The places you float past: rock and coral islands drifting in open water, their gardens of coral, anemones and
// kelp, glowing crystals and warm vents in the deep, and the sand of the sea floor. Built fresh for each realm.
import { type GL, type Mesh, type Program, draw, freeMesh, mesh, program } from '../gl';
import { applyCommon, type Frame, hex } from '../frame';
import { stageFor, type Stage } from '../../core/stage';
import { environmentFor, type Environment } from './env-layout';
import { NOTE_SLOTS, sceneryPlayer } from './env-notes';
import { SkippingStones } from './env-skipping';
import { SceneryTiming } from './env-timing';
import type { Part } from '../../core/types';
import { COMMON } from '../shaders/common';
import { type V3, Rand, add, cross, fbm3, mix3, norm, scale, sub } from '../math';

export interface RealmLook {
  islands: number; islandStyle: 'coral' | 'rock' | 'vent' | 'crystal' | 'dawn' | 'frond' | 'reef' | 'ice';
  kelp: number; coral: number; anemone: number; accent: string; realm: string;
  /** Ancient life (the journey's eras): Ediacaran fronds, sea lilies on their stalks. 0..1. */
  fronds?: number; crinoids?: number;
}

const MAT = { rock: 0, sand: 1, coral: 2, crystal: 3, vent: 4, fan: 5, sponge: 6, mat: 7, ice: 8, basalt: 9 } as const;

/** A growing pile of triangles with a colour and a material on every vertex. */
class Geo {
  buds: {p: V3; radius: number; tint: V3}[] = [];
  enhanced = false;
  detail = 1;
  pos: number[] = []; nrm: number[] = []; col: number[] = []; mat: number[] = []; idx: number[] = [];
  get n(): number { return this.pos.length / 3; }
  v(p: V3, n: V3, c: V3, m: number): number {
    this.pos.push(p[0], p[1], p[2]); this.nrm.push(n[0], n[1], n[2]); this.col.push(c[0], c[1], c[2]); this.mat.push(m);
    return this.n - 1;
  }
  tri(a: number, b: number, c: number): void { this.idx.push(a, b, c); }
  /** Recomputes smooth normals for vertices from `from` on. */
  smooth(from: number, fromIdx: number): void {
    // Accumulate area-weighted faces in place. Coral has hundreds of
    // thousands of small triangles, so avoid temporary arrays per face.
    const {pos:p,nrm:n,idx} = this;
    n.fill(0,from*3);
    for (let k = fromIdx; k < idx.length; k += 3) {
      const a=3*idx[k], b=3*idx[k+1], c=3*idx[k+2];
      const ux=p[b]-p[a], uy=p[b+1]-p[a+1], uz=p[b+2]-p[a+2];
      const vx=p[c]-p[a], vy=p[c+1]-p[a+1], vz=p[c+2]-p[a+2];
      const x=uy*vz-uz*vy, y=uz*vx-ux*vz, z=ux*vy-uy*vx;
      for (let j=k;j<k+3;j++) {
        const i=3*idx[j];
        n[i]+=x; n[i+1]+=y; n[i+2]+=z;
      }
    }
    for (let i=from*3;i<n.length;i+=3) {
      const length=Math.hypot(n[i],n[i+1],n[i+2]) || 1;
      n[i]/=length; n[i+1]/=length; n[i+2]/=length;
    }
  }
}

/** Unit icosphere, subdivided; shared edges reuse vertices so the surface can be smoothed after shaping. */
const spheres = new Map<number, { v: V3[]; f: [number, number, number][] }>();
function icosphere(sub: number): { v: V3[]; f: [number, number, number][] } {
  const cached = spheres.get(sub);
  if (cached) return cached;
  const t = (1 + Math.sqrt(5)) / 2;
  let v: V3[] = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map((p) => norm(p as V3));
  let f: [number, number, number][] = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  for (let s = 0; s < sub; s++) {
    const cache = new Map<string, number>();
    const mid = (a: number, b: number) => {
      const k = a < b ? `${a},${b}` : `${b},${a}`;
      let i = cache.get(k);
      if (i === undefined) { i = v.length; v.push(norm(scale(add(v[a], v[b]), 0.5))); cache.set(k, i); }
      return i;
    };
    const nf: [number, number, number][] = [];
    for (const [a, b, c] of f) { const ab = mid(a, b), bc = mid(b, c), ca = mid(c, a); nf.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]); }
    f = nf; v = [...v];
  }
  const result = { v, f };
  spheres.set(sub,result);
  return result;
}

interface Spot { p: V3; n: V3 }

const ROCK: Record<RealmLook['islandStyle'], [string, string]> = {
  coral: ['#b89c86', '#e8cfa5'], rock: ['#3e4a43', '#6f7f57'], vent: ['#352a2d', '#754435'], crystal: ['#252b3f', '#3c4566'],
  dawn: ['#14191b', '#2c3634'], frond: ['#7d6e5f', '#bfae93'], reef: ['#4f5d5c', '#93a08f'], ice: ['#6f97b8', '#d6ecf8'],
};

/** Sloping outcrops with a wide submerged foot. Only the ceiling grows downwards. */
function island(g: Geo, at: V3, R: number, style: RealmLook['islandStyle'], seed: number, ceiling = false, shelf = false, shelfScale: V3 = [1, 1, 1], weathered = false): Spot[] {
  const near = g.enhanced && at[2] > -13 && R>1.2;
  const ico = icosphere(near ? (R>3 ? 4 : 3) : R > 7 ? 3 : R > 2 ? 2 : 1);
  const base = g.n, baseIdx = g.idx.length;
  const [cA, cB] = ROCK[style].map(hex);
  const tilt = 0.28 * Math.sin(seed * 2.3);
  const rise = (style === 'vent' ? 1.22 : style === 'coral' ? 0.64 : 0.88) + 0.18 * Math.cos(seed);
  const tops: Spot[] = [];
  for (const u of ico.v) {
    const warp = weathered ? fbm3(u[2] * 1.3, u[0] * 1.3 + seed, u[1] * 1.3, 3) - 0.5 : 0;
    const lump = fbm3(u[0] * 1.7 + seed + warp * 1.9, u[1] * 1.7 + warp,
      u[2] * 1.7 + seed * 0.3 - warp * 1.7, 5);
    const rad = R * (0.58 + 0.86 * lump + warp * 0.18);
    let y = u[1] < 0 ? u[1] * 1.6 : u[1] * rise + u[0] * tilt;
    let xz = 1 - u[1] * 0.34;
    if (style === 'vent' && u[1] > 0) {
      // Worn basalt terraces under the jagged ridge, broad enough to catch light.
      y += 0.085 * Math.sin(8 * u[1] + seed) * lump;
      xz *= 0.84 + 0.22 * Math.abs(Math.cos(5 * Math.atan2(u[0], u[2]) + seed));
    }
    if (near) {
      const ridge = Math.abs(fbm3(u[0]*7,u[1]*8+seed,u[2]*7,3)-.5);
      const ledge = Math.sin(y*R*3+lump*4);
      const cut = Math.max(Math.abs(u[0]*.81+u[2]*.58),Math.abs(u[2]*.81-u[0]*.58));
      xz *= Math.min(1,.86/Math.max(.1,cut))*(1.06-.33*ridge+.036*ledge+.24*Math.min(0,y));
      y += .025*ledge;
    }
    if (shelf) {
      // A shallow crown broad enough for corals, tapering into a broken keel.
      xz *= 1.15 - Math.max(0, -u[1]) * 0.94;
      y = u[1] > 0 ? y * 0.45 : y * (0.7 + 0.52 * lump);
    }
    if (ceiling) {
      const spike = fbm3(u[0] * 3 + seed, 0, u[2] * 3, 3);
      y = u[1] * (u[1] > 0 ? 1 : 0.68 + spike * spike * 2.1);
      xz = 1.45 + u[1] * 0.48;
    }
    const p: V3 = [at[0] + u[0] * rad * xz * shelfScale[0], at[1] + y * rad * shelfScale[1], at[2] + u[2] * rad * xz * shelfScale[2]];
    const strata = 0.5 + 0.5 * Math.sin(p[1] * 2.3 + lump * 6);
    const top = Math.max(0, u[1]);
    let c = mix3(cA, cB, strata * 0.6 + top * 0.4);
    if (style === 'coral' && top > 0.6) c = mix3(c, hex('#f2e2c4'), 0.6);
    if (style === 'rock' && top > 0.55) c = mix3(c, hex('#4f7a3a'), 0.55);
    if (style === 'frond' && top > 0.5) c = mix3(c, hex('#8f8a62'), 0.5);  // the old microbial mat, like elephant skin
    if (style === 'reef' && top > 0.6) c = mix3(c, hex('#c9c2a4'), 0.4);
    if (style === 'ice' && top > 0.45) c = mix3(c, hex('#f4fbff'), 0.75);   // snow on the ice
    if (weathered) c = scale(c, 0.52 + 0.31 * top + 0.24 * Math.min(1, lump * 1.7));
    let m: number = style === 'ice' ? MAT.ice : style === 'vent' ? MAT.basalt : MAT.rock;
    if (style === 'dawn' && fbm3(p[0] * 0.9, p[1] * 0.9, p[2] * 0.9, 3) > 0.66) m = MAT.vent;
    if (style === 'dawn' && top > 0.6 && m !== MAT.vent) { m = MAT.mat; c = mix3(c, hex('#6fa89a'), 0.55); }
    g.v(p, u, c, m);
    if (u[1] > 0.55) tops.push({ p, n: u });
  }
  for (const [a, b, c] of ico.f) g.tri(base + a, base + c, base + b);
  g.smooth(base, baseIdx);
  if (near) {
    // Adjacent edges that rise above the tangent plane occlude the sky.
    const occ = new Float32Array(g.n-base);
    for(let i=baseIdx;i<g.idx.length;i++) {
      const a=g.idx[i], b=g.idx[i%3===2?i-2:i+1];
      let h=0, d=.0001;
      for(let j=0;j<3;j++) {
        const edge=g.pos[b*3+j]-g.pos[a*3+j];
        h+=edge*g.nrm[a*3+j]; d+=edge*edge;
      }
      occ[a-base]=Math.max(occ[a-base],h/Math.sqrt(d));
    }
    for(let i=base;i<g.n;i++) for(let j=0;j<3;j++) g.col[i*3+j]*=1-.8*occ[i-base];
  }
  return tops.filter((_, i) => i % 2 === 0);
}

/** Tube along a list of points, radius tapering, used for branching coral, vent chimneys and stalks. */
function tube(g: Geo, pts: V3[], r0: number, r1: number, c: V3, m: number, sides = 6): void {
  const base = g.n, baseIdx = g.idx.length;
  for (let i = 0; i < pts.length; i++) {
    const d = norm(sub(pts[Math.min(pts.length - 1, i + 1)], pts[Math.max(0, i - 1)]));
    const a = norm(cross(d, Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
    const b = cross(d, a);
    const r = r0 + (r1 - r0) * (i / (pts.length - 1));
    const end = i === pts.length - 1;
    const tint = end && m === MAT.vent ? hex('#ff6721')
      : end && m === MAT.coral ? mix3(c, [1, 0.85, 0.55], 0.48) : c;
    const p = pts[i];
    for (let j = 0; j < sides; j++) {
      const t = (j / sides) * Math.PI * 2;
      const cos = Math.cos(t), sin = Math.sin(t);
      const x=a[0]*cos+b[0]*sin, y=a[1]*cos+b[1]*sin, z=a[2]*cos+b[2]*sin;
      g.pos.push(p[0]+x*r,p[1]+y*r,p[2]+z*r);
      g.nrm.push(x,y,z);
      g.col.push(tint[0],tint[1],tint[2]);
      g.mat.push(m);
    }
  }
  for (let i = 0; i < pts.length - 1; i++) for (let j = 0; j < sides; j++) {
    const a = base + i * sides + j, b = base + i * sides + (j + 1) % sides;
    g.tri(a, b, a + sides); g.tri(b, b + sides, a + sides);
  }
  const axis=norm(sub(pts[pts.length-1],pts[pts.length-2]));
  const cap=g.enhanced && m===MAT.coral && r1<r0;
  const tip = g.v(add(pts[pts.length-1],scale(axis,cap?r1*.66:0)),axis,
    cap ? mix3(c,[1,.84,.65],.65) : c,m);
  const last = base + (pts.length - 1) * sides;
  for (let j = 0; j < sides; j++) g.tri(last + j, last + (j + 1) % sides, tip);
  g.smooth(base, baseIdx);
}

function branchCoral(g: Geo, r: Rand, p: V3, size: number, c: V3, depth = 0, dir: V3 = [0, 1, 0]): void {
  const len = size * r.range(0.5, 0.9);
  const pts: V3[] = [p];
  let cur = p, d = dir;
  for (let i = 0; i < 4; i++) {
    d = norm(add(d, [r.range(-0.25, 0.25), 0.12, r.range(-0.25, 0.25)]));
    cur = add(cur, scale(d, len / 4));
    pts.push(cur);
  }
  const rad = size * 0.083 * Math.pow(0.79, depth) * (g.enhanced ? 1.35+.2*depth : 1);
  if (g.enhanced && depth>=2 && p[2]>5 && (g.detail>=1 || rad>.071)) {
    g.buds.push({p:cur, radius:rad*1.32, tint:mix3(c,[1,.86,.64],.47)});
  }
  // Preserve the seed stream and fork locations when thinning distant twigs.
  const small = g.enhanced && depth>0 && (p[2]<2 || (g.detail<1 && (size<.95 || p[2]<6)));
  tube(g, small ? [pts[0],pts[2],pts[4]] : pts, rad, rad * (g.enhanced ? .86 : .55), mix3(c, [1, 1, 1], depth * 0.12), MAT.coral, small ? 3 : depth > 1 ? 4 : 5);
  if (depth < (g.enhanced && p[2]>5 && size>.65 ? 3 : 2)) {
    const kids = 2 + (r.next() < 0.5 ? 1 : 0);
    for (let k = 0; k < kids; k++) {
      const at = pts[2 + (k % 2)];
      const nd = norm(add(d, [r.range(-1.25, 1.25), r.range(-0.22, 0.35), r.range(-1.25, 1.25)]));
      branchCoral(g, r, at, size * 0.68, c, depth + 1, nd);
    }
  }
}

function brainCoral(g: Geo, r: Rand, p: V3, size: number, c: V3): void {
  const ico = icosphere(2), base = g.n, baseIdx = g.idx.length, k = r.range(5, 9);
  for (const u of ico.v) {
    const ridges = 0.92 + 0.08 * Math.sin(u[0] * k * 3 + Math.sin(u[2] * k * 2) * 2) * Math.cos(u[2] * k * 3);
    const y = Math.max(u[1], g.enhanced ? -.62 : -.15);
    g.v([p[0] + u[0] * size * ridges, p[1] + y * size * 0.7 * ridges, p[2] + u[2] * size * ridges], u, mix3(c, [0.95, 0.9, 0.7], 0.3), MAT.coral);
  }
  for (const [a, b, cc] of ico.f) g.tri(base + a, base + cc, base + b);
  g.smooth(base, baseIdx);
}

/** Table coral: a thin wavy plate on a short foot. Its top and its underside each keep their own light. */
function tableCoral(g: Geo, p: V3, size: number, c: V3): void {
  const n = p[2] > 5 ? 34 : 16, turn = p[0] * 3.1 + p[2] * 1.7;
  const rim = (a: number) => 1 + .07 * Math.sin(3 * a + turn) + .045 * Math.sin(7 * a - 2 * turn) + (n > 20 ? .022 * Math.sin(12 * a + 3 * turn) : 0);
  const side = (rings: [radius: number, y: number, shade: V3][], up: boolean) => {
    const base = g.n, baseIdx = g.idx.length;
    for (const [radius, y, shade] of rings) for (let j = 0; j < n; j++) {
      const a = (j / n) * Math.PI * 2, d = radius * (1 + (rim(a) - 1) * radius / size);
      g.v([p[0] + Math.cos(a) * d, p[1] + y + .05 * size * (rim(a) - 1) * radius / size, p[2] + Math.sin(a) * d], [0, up ? 1 : -1, 0], shade, MAT.coral);
    }
    for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < n; j++) {
      const a = base + i * n + j, b = base + i * n + (j + 1) % n;
      g.tri(a, b, a + n); g.tri(b, b + n, a + n);
    }
    g.smooth(base, baseIdx);
  };
  const h = .16 + .05 * size;
  // From the middle out: old dark skeleton, living tissue, pale growing edge.
  // Each season's growth leaves a faint darker ring, and the plate dips a little in the middle.
  const pale = mix3(c, [1, .9, .74], .6);
  side([[.01, h, scale(c, .7)], [size * .34, h + .004 * size, scale(c, .92)], [size * .56, h + .016 * size, scale(c, .8)],
    [size * .74, h + .03 * size, c], [size * .86, h + .038 * size, scale(c, .93)], [size * .95, h + .04 * size, mix3(c, pale, .6)], [size, h + .028 * size, pale]], true);
  // Underneath, a thin plate in its own shade that only thickens close to the foot.
  side([[size, h + .028 * size, mix3(c, [1, .9, .74], .3)], [size * .9, h + .002 * size, scale(c, .62)],
    [size * .46, h - .06 * size, scale(c, .42)], [.2 * size, h * .55 - .06 * size, scale(c, .36)], [.16, 0, scale(c, .34)]], false);
}

function fanCoral(g: Geo, r: Rand, p: V3, size: number, c: V3): void {
  const yaw = r.range(0, Math.PI), d: V3 = [Math.cos(yaw), 0, Math.sin(yaw)], n: V3 = [-d[2], 0, d[0]];
  if(g.enhanced && p[2]>0) {
    const vein=(start: V3, angle: number, level: number) => {
      const len=size*(.25-level*.027);
      const end=add(start,add(scale(d,Math.sin(angle)*len),[0,Math.cos(angle)*len,0]));
      const bend=Math.sin(5*angle+level*1.4+yaw);
      end[2]+=Math.sin(angle*3)*.045*size;
      end[0]+=bend*len*.13;
      tube(g,[start,end],len*.073,len*.037,scale(c,.59+level*.13),MAT.coral,4);
      if(level<(g.detail<1 && (p[2]<5 || size<2.2) ? 3 : 4)) for(const side of [-1,1]) vein(end,angle+side*(.46-.075*level),level+1);
    };
    for(const a of [-.78,0,.78]) vein(p,a,0);
  }
  const base = g.n, rings = g.enhanced && g.detail < .9 ? 4 : 6, seg = g.enhanced && p[2]>4 && size>2 ? 20 : 10;
  for (let i = 0; i <= rings; i++) for (let j = 0; j <= seg; j++) {
    const a = (j / seg - 0.5) * 2.4;
    const rr = (i / rings) * size * (.96+.075*Math.sin(13*a+yaw)+.036*Math.sin(23*a));
    const q = add(p, add(scale(d, Math.sin(a) * rr), [0, Math.cos(a) * rr * 0.95 + 0.05, 0]));
    const curl = Math.sin(a * 2 + i) * 0.06 * size;
    g.v(add(q, scale(n, curl)), n, c, MAT.fan);
  }
  // Slightly raised structural ribs support the reticulated tissue.
  if (size > 2.15) {
    for (let k = 0; k <= seg; k+=seg/5) {
      const rib: V3[] = [];
      for (let i=0;i<=rings;i++) {
        const off = 3*(base+i*(seg+1)+k);
        rib.push([g.pos[off],g.pos[off+1],g.pos[off+2]]);
      }
      tube(g,rib,size*.021,size*.004,mix3(c,[1,.65,.42],.38),MAT.coral,4);
    }
  }
  for (let i = 0; i < rings; i++) for (let j = 0; j < seg; j++) {
    const a = base + i * (seg + 1) + j;
    g.tri(a, a + 1, a + seg + 1); g.tri(a + 1, a + seg + 2, a + seg + 1);
  }
}

function crystal(g: Geo, r: Rand, p: V3, size: number, c: V3): void {
  for (let k = 0; k < 5; k++) {
    const tilt: V3 = norm([r.range(-0.6, 0.6), 1, r.range(-0.6, 0.6)]);
    const h = size * r.range(0.6, 1.6), w = size * r.range(0.12, 0.22);
    const a = norm(cross(tilt, [1, 0, 0])), b = cross(tilt, a);
    const base = g.n;
    const ring = (t: number, rad: number) => { for (let j = 0; j < 6; j++) { const ang = (j / 6) * Math.PI * 2; const nn = add(scale(a, Math.cos(ang)), scale(b, Math.sin(ang))); g.v(add(add(p, scale(tilt, t)), scale(nn, rad)), nn, c, MAT.crystal); } };
    ring(0, w); ring(h * 0.8, w);
    const tip = g.v(add(p, scale(tilt, h)), tilt, c, MAT.crystal);
    for (let j = 0; j < 6; j++) {
      const i0 = base + j, i1 = base + (j + 1) % 6;
      g.tri(i0, i1, i0 + 6); g.tri(i1, i1 + 6, i0 + 6); g.tri(i0 + 6, i1 + 6, tip);
    }
  }
}

/** Stromatolites: domes of living mat laid down layer on layer, the oldest buildings on Earth. */
function mound(g: Geo, r: Rand, p: V3, size: number, c: V3): void {
  const ico = icosphere(2), n = 2 + Math.floor(r.next() * 3);
  for (let k = 0; k < n; k++) {
    const base = g.n, baseIdx = g.idx.length, rad = size * (1 - k * 0.2), off: V3 = [r.range(-0.15, 0.15) * size, k * size * 0.42, r.range(-0.15, 0.15) * size];
    for (const u of ico.v) {
      const y = Math.max(u[1], -0.1) * 0.75;
      const wob = 1 + 0.08 * Math.sin(u[0] * 9 + k) * Math.cos(u[2] * 7);
      g.v([p[0] + off[0] + u[0] * rad * wob, p[1] + off[1] + y * rad, p[2] + off[2] + u[2] * rad * wob], u, mix3(c, [0.9, 0.95, 0.9], k * 0.08), MAT.mat);
    }
    for (const [a, b, cc] of ico.f) g.tri(base + a, base + cc, base + b);
    g.smooth(base, baseIdx);
  }
}

/** Dickinsonia: a flat, quilted oval lying on the sea floor, one of the first animals. Its ribs are painted into the vertex colours. */
function disc(g: Geo, r: Rand, p: V3, size: number, c: V3): void {
  const A = 36, B = 10, base = g.n, yaw = r.range(0, Math.PI), ca = Math.cos(yaw), sa = Math.sin(yaw);
  for (let i = 0; i <= A; i++) for (let j = 0; j <= B; j++) {
    const s = (i / A) * 2 - 1, t = (j / B) * 2 - 1;
    const w = Math.sqrt(Math.max(0, 1 - s * s)) * 0.68;
    const x = s * size, z = t * w * size;
    const y = 0.05 + 0.07 * size * (1 - s * s) * (1 - t * t);
    const rib = 0.72 + 0.28 * Math.cos(s * 22 + Math.abs(t) * 2.5);
    const mid = 1 - 0.35 * Math.exp(-t * t * 60);
    g.v([p[0] + x * ca - z * sa, p[1] + y, p[2] + x * sa + z * ca], [0, 1, 0], scale(c, rib * mid), MAT.sand);
  }
  for (let i = 0; i < A; i++) for (let j = 0; j < B; j++) {
    const a = base + i * (B + 1) + j;
    g.tri(a, a + B + 1, a + 1); g.tri(a + 1, a + B + 1, a + B + 2);
  }
}

/** Archaeocyath: a double-walled sponge cup, among the first reef builders. */
function cup(g: Geo, r: Rand, p: V3, size: number, c: V3): void {
  const sides = 10, rings = 5, base = g.n, h = size * r.range(0.8, 1.4), tilt: V3 = [r.range(-0.2, 0.2), 1, r.range(-0.2, 0.2)];
  for (const wall of [1, 0.78]) {
    for (let i = 0; i <= rings; i++) {
      const t = i / rings, rad = size * (0.12 + 0.36 * Math.pow(t, 0.8)) * wall;
      for (let j = 0; j < sides; j++) {
        const a = (j / sides) * Math.PI * 2, n: V3 = [Math.cos(a), 0.25, Math.sin(a)];
        g.v([p[0] + tilt[0] * h * t + Math.cos(a) * rad, p[1] + h * t * (wall === 1 ? 1 : 0.98), p[2] + tilt[2] * h * t + Math.sin(a) * rad], wall === 1 ? n : scale(n, -1), wall === 1 ? c : scale(c, 0.55), MAT.sponge);
      }
    }
  }
  const per = (rings + 1) * sides;
  for (let w = 0; w < 2; w++) for (let i = 0; i < rings; i++) for (let j = 0; j < sides; j++) {
    const a = base + w * per + i * sides + j, b = base + w * per + i * sides + (j + 1) % sides;
    g.tri(a, b, a + sides); g.tri(b, b + sides, a + sides);
  }
  // the rim joins the two walls
  for (let j = 0; j < sides; j++) {
    const o = base + rings * sides + j, o2 = base + rings * sides + (j + 1) % sides;
    g.tri(o, o + per, o2); g.tri(o2, o + per, o2 + per);
  }
}

const BED: Partial<Record<RealmLook['islandStyle'], [string, string]>> = {
  vent: ['#53342e', '#18131c'], crystal: ['#253358', '#0a1028'],
  rock: ['#879579', '#35474d'], coral: ['#e8cb9c', '#586e73'],
  dawn: ['#2b3a37', '#0d1112'], frond: ['#a89a73', '#5d5640'], reef: ['#b7b39a', '#5f6a5c'], ice: ['#eaf5fd', '#8aa9c2'],
};

// All plants and stones sample the same dunes as the mesh. The raised
// perimeter hides the edge of the plane behind overlapping reef silhouettes.
function shelfHeight(floor: Environment['floor'], bandY: number, seed: number) {
  return (x: number, z: number) => {
    if (!floor) return bandY;
    const swell = fbm3(x * 0.042 + seed, 1, z * 0.046, 3);
    const dunes = 0.67 * Math.sin(x * 0.14 + 1.8 * Math.sin(z * 0.11)) + (swell - 0.5) * 3;
    return bandY + floor[0] + dunes * floor[1];
  };
}

function bedHeight(x: number, z: number, seed: number): number {
  const swell = Math.sin(x * 0.13 + Math.sin(z * 0.08) * 2) * 0.75;
  const dune = fbm3(x * 0.038 + seed, 0, z * 0.038, 3);
  const bank = Math.max(0, Math.min(1, (Math.hypot(x, z) - 42) / 55));
  return swell + (dune - 0.5) * 6 + bank * (9 + 18 * dune);
}

function starfish(g: Geo, p: V3, radius: number, phase: number): void {
  const center = g.v(add(p, [0, 0.25 * radius, 0]), [0, 1, 0], hex('#ffc77e'), MAT.coral);
  const edge: number[] = [];
  for (let j = 0; j < 15; j++) {
    const a = j / 15 * Math.PI * 2 + phase * 6.28;
    const r = radius * (j % 3 === 0 ? 1 : 0.36);
    edge.push(g.v(add(p, [r * Math.cos(a), 0.075 + r * 0.04, r * Math.sin(a)]),
      norm([0.32 * Math.cos(a), 1, 0.32 * Math.sin(a)]), hex(j % 3 ? '#d96038' : '#fa925a'), MAT.coral));
  }
  for (let j = 0; j < edge.length; j++) g.tri(center, edge[(j + 1) % edge.length], edge[j]);
}

function urchin(g: Geo, r: Rand, p: V3, radius: number): void {
  const shell = icosphere(1);
  const base = g.n;
  for (const n of shell.v) g.v(add(p, scale(n, radius)), n, hex('#4c285e'), MAT.rock);
  for (const [a, b, c] of shell.f) g.tri(base + a, base + c, base + b);
  for (let i = 0; i < 26; i++) {
    const n = norm([r.range(-1, 1), r.range(0.07, 1), r.range(-1, 1)]);
    tube(g, [add(p, scale(n, radius * 0.77)), add(p, scale(n, radius * r.range(1.46, 2.2)))],
      radius * 0.08, radius * 0.012, hex('#905c9c'), MAT.rock, 3);
  }
}

function seabed(g: Geo, y: number, seed: number, style: RealmLook['islandStyle'], surface: boolean): void {
  const N = 96, S = 268, base = g.n, baseIdx = g.idx.length;
  const [sandC, darkC] = (surface ? ['#efddb1', '#708691'] : BED[style]) ?? ['#c9b48c', '#6f6250'];
  const sand = hex(sandC), dark = hex(darkC);
  for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) {
    const x = (i / N - 0.5) * S, z = (j / N - 0.5) * S;
    const dune = bedHeight(x, z, seed);
    const g0 = fbm3(x * 0.2, 1, z * 0.2, 2);
    g.v([x, y + dune, z], [0, 1, 0], mix3(dark, sand, 0.15 + 0.72 * g0), MAT.sand);
  }
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const a = base + i * (N + 1) + j;
    g.tri(a, a + 1, a + N + 1); g.tri(a + 1, a + N + 2, a + N + 1);
  }
  g.smooth(base, baseIdx);
}

// ---------------------------------------------------------------- swaying plants (kelp ribbons, anemone tentacles)

const STATIC_VS = `#version 300 es
${COMMON}
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNrm;
layout(location = 2) in vec3 aCol;
layout(location = 3) in float aMat;
layout(location = 4) in float aHeat;
layout(location = 5) in vec4 aColony;
layout(location = 6) in vec4 aDye;
uniform mat4 uViewProj;
out vec3 vWp; out vec3 vN; out vec3 vCol; flat out int vMat;
out float vHeat;
void main() {
  vWp = aPos; vN = aNrm; vCol = aCol; vMat = int(aMat + 0.5);
  vHeat = aHeat;
  if(aDye.r>0.) {
    float angle=aDye.w;
    mat2 turn=mat2(cos(angle),sin(angle),-sin(angle),cos(angle));
    vWp.xz=turn*vWp.xz;
    vN.xz=turn*vN.xz;
    vWp=aColony.xyz+vWp*aColony.w;
    vCol*=aDye.rgb;
  }
  gl_Position = uViewProj * vec4(vWp, 1.0);
}`;

const FAN_MASK = `
float fanMask(vec3 vWp,vec3 vN,float detail) {
    // Project onto the fan's own tangent instead of a fixed diagonal.
    vec2 q = vec2(dot(vWp.xz, vec2(vN.z,-vN.x)), vWp.y)*8.;
    q += vec2(.65*sin(q.y*.73),.48*cos(q.x*.59)) + 1.8*detail;
    if(uEngine>.5){
      // Offset secondary forks along the midrib to avoid straight crossbars.
      q*=2.25;
      // Average fine tissue before individual openings become subpixel.
      float blur=smoothstep(.45,1.8,max(length(dFdx(q)),length(dFdy(q))));
      float warp=sin(.83*q.y+sin(q.x*.45))+.46*sin(1.37*q.x+q.y);
      float stem=abs(sin(q.x+.5*warp));
      float fork=abs(sin(.83*q.x+.68*q.y+warp));
      float tissue=mix(1.-smoothstep(.14,.68,min(stem,fork+.06)),.52,blur);
      if(tissue<.14) discard;
      return tissue;
    }
    float lattice = max(smoothstep(0.78, 0.92, abs(sin(q.x + sin(q.y * 0.7)))), smoothstep(0.8, 0.95, abs(sin(q.y * 1.3))));
    if (lattice < 0.2 && fract(sin(dot(floor(q), vec2(12.9, 78.2))) * 43758.5) > 0.15) discard;
    return lattice;
}`;

const DEPTH_FS = `#version 300 es
${COMMON}
${FAN_MASK}
flat in int vMat;
in vec3 vWp;
in vec3 vN;
void main() {
  if (vMat == 5) fanMask(vWp,vN,vnoise(vWp*1.7));
}`;

const STATIC_FS = `#version 300 es
${COMMON}
${FAN_MASK}
uniform float uGlow;
uniform float uAbyss;
uniform float uShelfLight;
uniform float uKelpFloor;
uniform float uReefNoteAge;
uniform vec4 uContact;
uniform float uStageSediment; // 0 legacy, 1 stage daylight, 2 low abyssal light
uniform float uSandBreath;
in vec3 vWp; in vec3 vN; in vec3 vCol;
#ifdef FAN_PASS
const int vMat=5;
#else
flat in int vMat;
#endif
in float vHeat;
uniform highp sampler2D uRelief;

vec4 surfaceLayer(vec3 p, vec3 w, inout vec3 gradient, float gain) {
  vec4 t = vec4(0.);
  // Slightly overlap the neighbouring pixel footprints on the relief map.
  vec3 dx=dFdx(p)*1.22,dy=dFdy(p)*1.22;
  if(w.x>0.) {
    vec4 a=textureGrad(uRelief,p.zy,dx.zy,dy.zy);
    gradient.yz += gain*w.x*(a.yx-.5);
    t+=a*w.x;
  }
  if(w.y>0.) {
    vec4 a=textureGrad(uRelief,p.xz,dx.xz,dy.xz);
    gradient.xz += gain*w.y*(a.xy-.5);
    t+=a*w.y;
  }
  if(w.z>0.) {
    vec4 a=textureGrad(uRelief,p.xy,dx.xy,dy.xy);
    gradient.xy += gain*w.z*(a.xy-.5);
    t+=a*w.z;
  }
  return t;
}
void relief(vec3 p,inout vec3 n,inout vec3 alb,inout float ao) {
  vec3 w = pow(abs(n),vec3(5.));
  if(uQuality>.5) {
    if(w.x<=min(w.y,w.z)) w.x=0.;
    else if(w.y<w.z) w.y=0.;
    else w.z=0.;
  }
  w/=dot(w,vec3(1.));
  float dist=distance(p,uCam);
  vec3 g=vec3(0.);
  if(vMat==1) {
    vec4 sand=texture(uRelief,p.xz*.14);
    float phase=dot(p.xz,vec2(6.2,23.))+8.*sand.b+sin(p.x*.9+p.z);
    float fork=sin(phase)+.58*sin(phase*1.045+3.*sand.a);
    float amp=(1.-smoothstep(.6,3.,fwidth(phase)))*smoothstep(.2,.58,sand.a);
    g.z=.16*amp*fork+.06*sin(p.z*2.+sand.b);
    vec4 grit=texture(uRelief,p.xz*1.4);
    g.xz+=.35*(grit.xy-.5);
    alb=vec3(1.08,.83,.47)*clamp(.56+vCol.r,.64,1.)*(.8+.24*sand.b+.14*grit.a+.05*amp*fork);
  } else {
    // A single pore layer on narrow branches, where the larger scales
    // would be nearly constant across a polyp.
    if(vMat>1) {
      vec2 uv=vec2(p.x+.43*p.z,p.y-.72*p.z);
      vec4 pores=texture(uRelief,uv*.63,.3);
      vec2 slope=pores.xy-.5;
      vec3 grad=vec3(slope,.43*slope.x-.72*slope.y);
      n=normalize(n-(grad-n*dot(n,grad)));
      alb*=.57+.49*pores.b+.18*pores.a;
      ao*=.48+.46*pores.b;
      if(vMat==2 && uQuality<1.5) {
        // The skin of polyps: small raised cups, each with a darker mouth.
        vec4 cups=texture(uRelief,uv*2.7+.37);
        slope=(cups.xy-.5)*.8;
        grad+=vec3(slope,.43*slope.x-.72*slope.y);
        n=normalize(n-(grad-n*dot(n,grad))*.55);
        alb*=.66+.62*cups.b;
      }
      return;
    }
    bool rock=vMat==0;
    vec3 q=rock?p:p*4.;
    vec4 a=surfaceLayer(q/11.,w,g,.94);
    vec4 b=surfaceLayer(q/2.6+.321,w,g,1.24);
    vec4 c=vec4(.5);
    if(uQuality<.5 || (uQuality<1.5 && dist<38.)) {
      float fade=uQuality<.5 ? 1. : 1.-smoothstep(28.,38.,dist);
      c=mix(c,surfaceLayer(q/.6+.713,w,g,.85*fade),fade);
    }
    if(uQuality<.5 && dist<9.) c+=.5*(surfaceLayer(q/.16+.193,w,g,.48*(1.-smoothstep(5.,9.,dist)))-.5);
    float cavity=smoothstep(.32,.7,.45*a.b+.35*b.b+.2*c.b);
    ao*=.29+.71*cavity;
    if(rock) {
      float band=p.y*3.4+a.a+2.*a.b;
      float seam=smoothstep(.012,.14,abs(fract(band)-.5));
      vec3 limestone=mix(vec3(.11,.087,.066),vec3(.51,.42,.32),a.b);
      // Broken seams on the rock become a single tone in the distance.
      float strata=.6+.28*seam+.22*hash1(vec3(floor(band)));
      limestone*=mix(strata,.95,smoothstep(.10,.48,fwidth(band)));
      limestone=mix(limestone,vec3(.64,.17,.096),smoothstep(.54,.83,b.a)*(1.-max(0.,n.y)));
      limestone=mix(limestone,vec3(.71,.65,.49),smoothstep(.69,.87,a.a));
      alb=mix(limestone,vec3(.14,.19,.058),smoothstep(.23,.85,n.y)*b.a);
    }
    alb*= (.44+.75*cavity)*(.73+.5*c.a);
  }
  n=normalize(n-(g-n*dot(n,g)));
}

out vec4 outColor;
void main() {
  vec3 n = normalize(vN);
  if (!gl_FrontFacing) n = -n;
  float coverage = 1.;
  vec3 alb = vCol;
  vec3 emit = vec3(0.0);
  float detail = vnoise(vWp * 1.7);
  vec3 v = normalize(uCam - vWp);
  // Dedicated relief below replaces the legacy stone, sand and polyp noise.
#ifndef SOLID
  if (uEngine<.5 || vMat==5 || (uAbyss>.5 && vMat>1)) {
  if (vMat == 0 || vMat == 9) {
    n = normalize(n + (detail - 0.5) * vec3(0.32, 0.35, -0.27));
    alb *= 0.75 + 0.5 * detail;
    // cracks and hollows stay dark, upward faces gather a soft dusting of sediment and green
    float cavity = smoothstep(0.35, 0.6, vnoise(vWp * 0.8 + 9.0));
    alb *= 0.62 + 0.38 * cavity;
    // layered strata, bent a little, and patches of encrusting life on the faces
    float strata = sin(vWp.y * 4.5 + vnoise(vWp * 0.35) * 5.0);
    alb *= 0.9 + 0.1 * strata;
    float crust = smoothstep(0.5, 0.85, vnoise(vWp * 0.34 + 3.0)) * (1.0 - smoothstep(0.5, 0.9, n.y));
    alb = mix(alb, alb * vec3(1.4, 0.74, 0.6), crust);
    float dust = smoothstep(0.35, 0.85, n.y) * smoothstep(0.32, 0.84, detail);
    vec3 mineral = vMat == 9 ? vec3(0.43, 0.21, 0.13) : mix(vec3(0.62, 0.6, 0.5), vec3(0.3, 0.5, 0.28), cavity);
    alb = mix(alb, mineral, dust * 0.22);
    if (vMat == 9) {
      float ridge = smoothstep(0.18, 0.85, n.y) * (0.55 + 0.45 * strata);
      float seam = 1.0 - smoothstep(0.0, 0.13, abs(vnoise(vWp * 0.58) - 0.57));
      emit += vec3(0.31, 0.077, 0.027) * (vHeat * (0.4 + 2.4 * ridge) + 0.32 * ridge + seam * vHeat * 0.5);
    }
    // in the dark, tiny living specks glow on the stone
    float speck = 0.24 * step(0.997, hash1(floor(vWp * 9.0))) * (1.0 - uLight);
    emit += uAccent * speck * (0.6 + 0.6 * sin(uTime * 1.3 + hash1(floor(vWp * 9.0) + 2.0) * 40.0)) * (0.6 + 0.8 * uGlow);
  }
  else if (vMat == 1) {
    // Parallel ripples bend around the dune crests. Broad patches of shade
    // keep the sand subordinate to the silhouettes in the water above.
    float drift = vnoise(vWp * 0.095);
    float ripplePhase = dot(vWp.xz, vec2(1.4, 2.6)) + drift * 11.0;
    if (uStageSediment > 0.0) {
      float current = vnoise(vec3(vWp.x * 0.087, 0.0, vWp.z * 0.24));
      ripplePhase = dot(vWp.xz, vec2(1.16, 2.24)) + drift * 7.0 + current * 2.1;
    }
    float rip = sin(ripplePhase) * (1.0 - smoothstep(1.3, 3.0, fwidth(ripplePhase)));
    n = normalize(n + vec3(0.05, 0.0, 0.12) * rip);
    alb *= (0.81 + 0.19 * detail) * (0.88 + 0.12 * rip) * (0.32 + drift * 0.56);
    float crest = smoothstep(0.55, 1.0, rip);
    alb *= 0.96 + 0.12 * crest + 0.35 * smoothstep(0.59, 0.88, detail);
    alb += vec3(0.095, 0.075, 0.04) * uLight * drift * (0.75 + 0.45 * crest);
    float bars = 0.5 + 0.5 * sin(vWp.z * 0.29 + sin(vWp.x * 0.12) * 1.8);
    float barLight = smoothstep(1.35, 1.5, uShelfLight) * (1.0 - uKelpFloor);
    alb *= mix(1.0, 0.82 + 0.86 * smoothstep(0.28, 0.8, bars), barLight);
    float pool = smoothstep(0.27, 0.71, drift);
    float lace = caustics(vWp * 0.78, uTime);
    if (uStageSediment == 1. && uKelpFloor < .5) {
      float span = length(fwidth(vWp.xz))*.6;
      float web = stageCaustics(vWp, uTime, span);
      lace *= .77;
      emit += vec3(.64,1.,.97) * web*web * (.055+.36*pool) * uLight*uLight;
      float grains = hash1(floor(vWp*48.));
      alb *= .94+.12*grains;
    }
    alb *= 1.0 + uShelfLight * (0.24 + 0.62 * pool);
    emit += alb * uShelfLight * (0.14 + 0.44 * lace * pool) * (0.48 + uLight);
    if (uStageSediment == 1.0) {
      // Indirect light off pale sediment softens the blue water absorption.
      emit += alb * vec3(0.28, 0.25, 0.21) * (0.63 + pool * 0.37);
      if (uSandBreath > 0.0) {
        // Centre the pool on the .15 radian Recovery camera bearing.
        vec2 delta = vWp.xz - vec2(2.4, 15.8);
        float dist = abs(length(delta) - uSandBreath);
        float arc = 1.0 - smoothstep(0.075, 0.37, dist);
        float falloff = 0.58 + 0.42 * sin(atan(delta.y, delta.x) * 9.0 + uTime * 0.45);
        emit += vec3(3.4, 1.7, 0.85) * (arc * (0.32 + falloff * 0.57)
             + (1.0 - smoothstep(0.0, 0.98, dist)) * 0.13);
      }
    }
    if (uStageSediment > 1.5) emit += alb * vec3(0.41, 0.55, 0.78) * (0.17 + 0.41 * crest);
    if (uAbyss > 0.0) {
      vec2 cell = vWp.xz * 0.8;
      vec2 grain = hash2(floor(cell));
      float light = 1.0 - smoothstep(0.035, 0.21, length(fract(cell) - grain));
      emit += mix(vec3(0.04,0.52,0.72), vec3(0.45,0.14,0.86), grain.y)
            * light * smoothstep(0.32,0.68,drift) * (0.34 + 0.23*sin(grain.x*49.0 + uTime)) * uAbyss;
    }
    // Magma shows through narrow seams, leaving dark rock between the vents.
    float seam = abs(drift - 0.53);
    emit += vec3(1.15, 0.16, 0.012) * uVent * (0.15 + 0.85 * detail)
         * (0.32 * (1.0 - smoothstep(0.0, 0.085, seam)) + 1.0 - smoothstep(0.0, 0.014, seam));
  }
  else if (vMat == 2) {
    alb *= 0.8 + 0.35 * vnoise(vWp * 14.0);
    // a skin of tiny polyps: a pale ring round each dark mouth
    vec3 pc = fract(vWp * 11.0) - 0.5;
    float pr = length(pc);
    float polyp = smoothstep(0.19, 0.29, pr) * (1.0 - smoothstep(0.33, 0.45, pr));
    polyp = mix(polyp, 0.16, smoothstep(0.2, 0.65, length(fwidth(vWp * 11.0))));
    alb *= 0.85 + 0.3 * polyp - 0.25 * (1.0 - smoothstep(0.08, 0.16, pr));
    // corals glow softly in the dark, the way they do under blue light, and swell a little with the beat
    emit = alb * uAccent * (0.15 + 0.5 * uGlow) * (0.25 + 0.75 * (1.0 - uLight)) * 1.6 * (0.9 + 0.2 * uGlow);
    emit += alb * vec3(0.78, 0.21, 0.19) * uLight * (0.4 + 0.65*max(0.,n.y));
    float relay = uReefNoteAge - clamp((12.0 - vWp.z) * 0.012, 0.0, 0.35);
    float accent = smoothstep(0.0, 0.055, relay) * exp(-max(0.0, relay) * 4.5);
    emit += vec3(0.16, 0.84, 0.71) * accent * (0.21 + 0.98 * polyp);
  } else if (vMat == 3) {
    float f = pow(1.0 - abs(dot(n, normalize(uCam - vWp))), 2.0);
    emit = uAccent * (0.065 + 0.26 * f) * (0.85 + 0.3 * sin(uTime * 0.8 + vWp.y));
    float band = 0.5 + 0.5 * sin(vWp.y * 2.8 - uTime * 0.64 + vWp.x * 0.72);
    vec3 fluor = mix(vec3(0.26, 0.09, 0.88), vec3(0.015, 0.84, 0.92), band);
    emit += fluor * uStars * (0.08 + 0.46 * f + 0.14 * band * band);
    // Pale glacial facets take their colour from the ice rather than the deep water.
    emit += alb * smoothstep(0.38, 0.75, alb.r) * (0.38 + 0.48 * max(n.y, 0.0) + 0.26 * f);
    alb *= 0.4;
  } else if (vMat == 4) {
    float lip = smoothstep(0.38, 0.96, alb.r);
    float crack = smoothstep(0.55, 0.75, fbm(vWp * 0.9 + vec3(0.0, -uTime * 0.05, 0.0)));
    emit = vec3(1.0, 0.36, 0.08) * crack * (0.68 + 0.16 * sin(uTime * 0.38 + vWp.x)) * (0.9 + 0.2 * uBreath);
    float fissure = 1.0 - smoothstep(0.0, 0.085, abs(detail - 0.53));
    emit += vec3(0.94, 0.13, 0.018) * uVent * (0.065 + fissure * (0.19 + lip));
    emit += vec3(2.5, 0.69, 0.11) * uVent * lip * (0.9 + 0.18 * sin(vWp.x + uTime * 1.4));
  } else if (vMat == 5) {
    float lattice = fanMask(vWp,vN,detail);
    coverage = uEngine>.5 ? smoothstep(.02,.78,lattice) : smoothstep(.04,.42,lattice);
    alb *= .51+.34*detail+.32*lattice;
    emit = alb * (uAccent * uGlow * 0.4 * (1.0 - uLight) + vec3(0.46, 0.16, 0.24) * uLight);
  } else if (vMat == 6) {
    // sponge: a skin full of pores
    alb *= 0.55 + 0.45 * smoothstep(0.28, 0.42, vnoise(vWp * 24.0));
    // pale and a little translucent, so the reef reads even in the half-light
    emit = alb * mix(uTop, vec3(1.0), 0.35) * (0.16 + 0.22 * uGlow) * (0.6 + 0.4 * n.y);
    if (uStageSediment > 1.5) {
      float strands = sin(vWp.y * 23.0 + vWp.x * 15.0) * sin(vWp.y * 23.0 - vWp.x * 15.0);
      float glint = pow(1.0 - abs(dot(n, v)), 2.5);
      emit += alb * (glint * 0.26 + smoothstep(0.75, 0.98, strands) * 0.12);
    }
  } else if (vMat == 7) {
    // living mat: thin layers laid down over ages, glowing faintly as it breathes
    alb *= 0.72 + 0.32 * sin(vWp.y * 26.0 + detail * 5.0);
    emit = alb * uAccent * (0.25 + 0.35 * sin(uTime * 0.5 + vWp.x * 0.6 + vWp.z * 0.4)) * (1.2 - uLight) * (0.6 + 0.6 * uGlow);
  } else if (vMat == 8) {
    // ice: frosted on top, glassy blue inside, a cold rim of light, and glints that catch as you move
    float f = 1.0 - abs(dot(n, normalize(uCam - vWp)));
    alb *= 0.82 + 0.3 * detail;
    vec3 inner = mix(vec3(0.35, 0.78, 1.0), uAccent, 0.3);
    emit = inner * (0.19 + 0.85 * f * f) * (0.75 + 0.35 * uGlow) * (0.8 + 0.2 * sin(uTime * 0.4 + vWp.y * 0.7));
    float glint = pow(max(dot(n, normalize(v + uSunDir)), 0.0), 32.0);
    float layer = vWp.y * 1.55 + 0.34 * vWp.x + 2.6 * detail;
    float frost = smoothstep(0.84, 1.0, sin(layer));
    float split = abs(sin(vWp.x * 0.64 + vWp.z * 0.52 + 0.24 * layer + detail));
    float vein = 1.0 - smoothstep(0.0, 0.055, split);
    alb *= mix(vec3(0.28, 0.58, 0.94), vec3(1.0), smoothstep(-0.2, 0.8, n.y));
    emit += inner * (glint * 0.55 + frost * 0.066 + vein * 0.2);
  }
  }
#endif
  float ao = 0.55 + 0.45 * smoothstep(-0.6, 0.8, n.y);
  vec3 col;
  if (uEngine > .5) {
    float press = exp(-.22*dot(vWp-uContact.xyz,vWp-uContact.xyz))*uContact.w;
    if(vMat==0) ao*=clamp(.53+vCol.r,.45,1.);
    if(vMat==2 || vMat==5 || vMat==6) {
      alb=vCol*vec3(2.65,1.36,1.24);
      if (vMat==5) alb*=.48+.64*coverage+.38*detail;
      ao=.79+.21*max(n.y,0.);
    }
    relief(vWp,n,alb,ao);
    if(vMat==0 && vWp.z< -14.) {
      float offshore=smoothstep(15.,29.,-vWp.z);
      alb=mix(alb,vec3(.012,.068,.126),offshore*.83);
    }
    if(vMat==1) {
      float nearSand=1.-smoothstep(20.,39.,distance(vWp,uCam));
      alb*=1.+nearSand*vec3(.62,.37,.16);
    }
    // In moonlight the eye loses colour first, reds before blues.
    if(uAbyss<.5) alb=mix(alb,dot(alb,vec3(.21,.5,.29))*vec3(.74,.98,1.3),.78*moonlit());
    if(vMat==2) {
      float relay=uReefNoteAge-clamp((12.-vWp.z)*.012,0.,.35);
      alb*=1.+.45*smoothstep(0.,.055,relay)*exp(-max(0.,relay)*4.5);
    }
    if(uDebug==6.) {outColor=vec4(underwaterLight(vWp,n,ao)*.5,1.);return;}
    if(uDebug==3.) {outColor=vec4(.5+.5*n,1.);return;}
    if(uDebug==4.) {outColor=vec4(vec3(ao),1.);return;}
    float gloss=pow(max(0.,dot(n,normalize(v+uSunDir))),mix(48.,15.,smoothstep(8.,42.,length(vWp-uCam))));
    float shine=.075*gloss*max(dot(n,uSunDir),0.)*(1.-.8*smoothstep(.18,.75,fwidth(gloss)));
    if(shine>.003) shine*=visibility(vWp,n)*net(vWp,.6).g;
    else shine=0.;
    if(uDebug==2.) {outColor=vec4(net(vWp,0.)*.35,1.);return;}
    col = alb*underwaterLight(vWp,n,ao,vMat==1?0.:.75) + shine + (vec3(.65,.34,.14)+uAccent)*press;
    // Living light: the garden keeps its own glow where no sun reaches.
    if(uAbyss>.5 && vMat>1) col += emit*.62;
    outColor = vec4(uDebug==1. ? vec3(visibility(vWp,n)) : fogged(col,vWp),coverage);
    return;
  }
  col = alb * underwaterLight(vWp, n, ao) + emit;
  // a soft light from your side and a rim of water light, so dark rock keeps its shape instead of going flat
  float dark = 1.0 - uLight, fres = pow(1.0 - max(dot(n, v), 0.0), 3.0);
  col += alb * mix(uMid, uAccent, 0.4) * (0.1 + 0.25 * dark) * pow(dot(n, v) * 0.5 + 0.5, 2.0);
  col += mix(uTop, uAccent, 0.5 * dark) * fres * (0.045 + 0.065 * dark);
  if (vMat == 0) {
    col += alb * uKelpFloor * vec3(0.15, 0.42, 0.38) * (0.36 + 0.64 * max(n.y, 0.0));
  }
  if (vMat == 1) col *= 0.46 + 0.26 * uLight + 0.42 * uVent;
  col += vec3(0.17, 0.025, 0.006) * uVent * (0.25 + detail) * (0.6 + 0.4 * n.y);
  float pulse = 0.9 + 0.1 * sin(uTime * 0.8 + vWp.x * 0.16 + vWp.z * 0.1);
  col += vec3(0.64, 0.14, 0.026) * vHeat * pulse * (0.5 + 0.65 * max(n.y, 0.0));
  if (vMat == 9) col += vec3(0.60, 0.21, 0.094) * fres * (0.26 + vHeat * 0.75);
  if (vMat == 0 || vMat == 1) {
    // Light from abyssal crystals falls on nearby slopes; the dune troughs stay dark.
    float banks = vnoise(vWp * 0.072 + 6.0);
    col += vec3(0.04, 0.14, 0.26) * uAbyss * (0.1 + 0.9 * banks * banks)
         * (vMat == 0 ? 0.24 + 0.8 * fres + 0.42 * max(n.y, 0.0) : 0.39 + banks * 0.65);
  }
  if (vMat == 0 || vMat == 1) {
    float waterTint = uStageSediment == 1.0 && vMat == 1 ? 0.24 : 0.6 - 0.46 * uVent;
    col = mix(col, col * (vec3(0.18, 0.42, 0.62) + uMid * 1.3), waterTint);
  }
  // Keep vent faces readable through the hot haze. Remote cliffs still
  // fade before the edge of the floor.
  float reach = vMat == 9 || vMat == 4 ? 0.83 : 1.0;
  if (vMat == 1 || vMat == 3) reach -= 0.14 * uAbyss;
  float press = exp(-0.22 * dot(vWp-uContact.xyz,vWp-uContact.xyz)) * uContact.w;
  col += (vec3(.65,.34,.14)+uAccent) * press * (vMat == 1 ? .35 : 1.8);
  outColor = vec4(fogged(col, mix(uCam, vWp, reach)), coverage);
}`;

const PLUME_VS = `#version 300 es
${COMMON}
layout(location = 0) in vec3 aMouth;
layout(location = 1) in vec2 aUv;
layout(location = 2) in float aSize;
uniform mat4 uViewProj;
out vec2 vUv; out vec3 vMouth;
void main() {
  vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), uCam - aMouth));
  vec3 wp = aMouth + side * aUv.x * aSize + vec3(0.0, aUv.y * aSize * 2.7, 0.0);
  vUv = aUv; vMouth = aMouth;
  gl_Position = uViewProj * vec4(wp, 1.0);
}`;

const PLUME_FS = `#version 300 es
${COMMON}
in vec2 vUv; in vec3 vMouth;
out vec4 outColor;
void main() {
  float y = vUv.y;
  float t = uTime * 0.7 + vMouth.x * 0.12;
  float drift = 0.22 * sin(t + y * 5.2) * y;
  float gap = (vUv.x - drift) / (0.23 + 0.64 * y);
  float falloff = (1.0 - smoothstep(0.0, 1.0, abs(gap))) * (1.0 - smoothstep(0.32, 1.0, y));
  float heat = vnoise(vec3(vUv.x * 6.0, y * 5.0 - t, vMouth.z));
  vec2 grains = vec2(vUv.x * 16.0 + drift * 3.0, y * 15.0 - t * 2.0);
  vec2 seed = hash2(floor(grains) + vMouth.x);
  float emberGrain = (1.0 - smoothstep(0.055, 0.15, length(fract(grains) - (0.2 + 0.6 * seed)))) * step(0.83, seed.x);
  float light = (falloff * (0.32 + 1.6 * heat * heat + 4.0 * emberGrain)) * exp(-length(uCam - vMouth) * 0.007);
  vec3 ember = mix(vec3(1.2, 0.34, 0.08), vec3(0.5, 0.1, 0.045), smoothstep(0.0, 0.75, y));
  outColor = vec4(ember * light * (0.73 + 0.28 * uBeat), 0.0);
}`;

const FLORA_VS = `#version 300 es
${COMMON}
layout(location = 0) in vec3 aPos;      // x across (-1..1), y along (0..1)
layout(location = 4) in vec4 iBase;     // xyz, length
layout(location = 5) in vec4 iDir;      // grow direction xyz, phase
layout(location = 6) in vec4 iLook;     // width, hue mix, kind (0 kelp, 1 tentacle, 2 frond, 3 sea-lily stalk, 4 arm), -
uniform mat4 uViewProj;
uniform vec3 uCurrent;
uniform vec4 uTouch;                    // xyz, strength
uniform vec4 uKelpNoteAge;
uniform vec4 uLid;                      // the waterline's plane: eye height, slope, 1 where there is one, -
uniform vec3 uLidEye; uniform vec3 uLidAhead;
uniform vec4 uHand;                     // where the led animals gather, and how far the plants make way
out vec3 vWp; out vec3 vN; out float vT; out float vKind; out float vHue; out float vAcross;
out float vShimmer;
// Plants lean out of the line of sight to the animals you are leading, as if your hand pushed the water aside.
vec3 makeWay(vec3 p) {
  if (uHand.w < 0.01) return p;
  vec3 sight = uHand.xyz - uCam;
  float reach = max(length(sight), 0.1); sight /= reach;
  float along = dot(p - uCam, sight);
  vec3 across = normalize(cross(sight, vec3(0.0, 1.0, 0.0)));
  float offset = dot(p - uCam, across), high = dot(p - uCam - sight * along, cross(across, sight));
  float wide = mix(2.2, 6.5, clamp(along / reach, 0.0, 1.0));
  float near = (1.0 - smoothstep(reach + 1.0, reach + 7.0, along)) * smoothstep(0.0, 1.8, p.y - iBase.y);
  float gap = exp(-(offset * offset + high * high * 0.45) / (wide * wide));
  return p + across * offset / sqrt(offset * offset + 0.8) * wide * gap * near * uHand.w;
}
// Nothing stands up out of the water: what reaches the surface lies down along it with the current.
vec3 afloat(vec3 p) {
  p = makeWay(p);
  if (uLid.z < 0.5) return p;
  float top = uLid.x + uLid.y * max(6.0, dot(p - uLidEye, uLidAhead)) - 0.55 - 0.12 * sin(uTime * 0.7 + p.x * 0.3);
  float over = p.y - top;
  if (over <= 0.0) return p;
  vec3 along = vec3(0.86, 0.0, 0.5);
  return vec3(p.x, top - 0.5 * (1.0 - exp(-over)), p.z) + along * 3.2 * (1.0 - exp(-over / 9.0));
}
float noteFront(float t, float phase) {
  vec4 travel = uKelpNoteAge - t * 1.12 - mod(phase, 1.0) * 0.16;
  vec4 front = max(vec4(0.0), 1.0 - abs(travel - 0.08) * 6.2);
  return dot(front * front, vec4(1.0));
}
// A giant-kelp stipe's centre line at t (0 root, 1 crown): leaning into the current, swaying, and pushed
// aside by a touch. Stipe and blades both call it, so every blade stays fixed to its stipe.
vec3 stemAt(float t, float L, float ph, vec3 up, vec3 side) {
  vec3 c = iBase.xyz + up * t * L;
  float bendT = pow(t, 1.5) * (.94 + .22*uBreath);
  float sway = sin(uTime * 0.28 + ph + t * 2.0);
  float swell = uTime * .46 - dot(iBase.xz, vec2(.052, .031)) - t * 1.7;
  vec3 surge = vec3(.8, 0., .44) * (sin(swell) + .36 * sin(swell * 1.73 + ph));
  vec3 bend = (uCurrent * (0.6 + 0.4 * sway) + side * 0.3 * sin(uTime * 0.37 + ph * 1.7 + t * 2.6) + surge * .55) * bendT * L * 0.2;
  bend += side * noteFront(t, ph) * t * (0.45 + 0.68 * sin(t * 7.0 + ph));
  bend.y -= length(bend) * 0.3;
  vec3 away = c - uTouch.xyz;
  float d = length(away);
  bend += normalize(away + 1e-4) * uTouch.w * bendT * 2.5 * exp(-d * d / 30.0);
  return afloat(c + bend);
}
void main() {
  // a kelp blade spends a third of its rows on the round gas bulb at its root
  float t = iLook.z > 5.5 ? (aPos.y < .4 ? aPos.y * .475 : .19 + (aPos.y - .4) * 1.35) : aPos.y, L = iBase.w, ph = iDir.w;
  vec3 up = normalize(iDir.xyz);
  vec3 side = normalize(cross(up, abs(up.y) > 0.9 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0)));
  float kind = iLook.z;
  vKind = kind; vHue = iLook.y; vAcross = aPos.x; vT = t; vShimmer = 0.0;
  if (kind > 4.5) {
    if (kind < 5.5) {
      // 5: a stipe, a thin rope turned to face the camera so it never vanishes edge-on
      vec3 c = stemAt(t, L, ph, up, side);
      vec3 tg = normalize(stemAt(min(t + 0.02, 1.0), L, ph, up, side) - stemAt(max(t - 0.02, 0.0), L, ph, up, side));
      vec3 sd = normalize(cross(tg, normalize(uCam - c)));
      vec3 p = c + sd * aPos.x * iLook.x * (1.0 - 0.4 * t);
      vWp = p; vN = normalize(cross(sd, tg));
      gl_Position = uViewProj * vec4(p, 1.0);
      return;
    }
    // 6: a blade on its stipe. iLook.w = which way round (whole part, of 16) + how far up (fraction).
    float t0 = fract(iLook.w), ang = floor(iLook.w) / 16.0 * 6.28318;
    vShimmer = noteFront(t0, ph);
    vec3 a = stemAt(t0, L, ph, up, side);
    vec3 tg = normalize(stemAt(min(t0 + 0.02, 1.0), L, ph, up, side) - stemAt(max(t0 - 0.02, 0.0), L, ph, up, side));
    vec3 outw = normalize(side * cos(ang) + cross(up, side) * sin(ang));
    bool canopy = kind > 6.5;
    vec3 dirB = normalize(outw * (canopy ? 1.0 : 0.71) + tg * (canopy ? 0.10 : 0.81));
    vec3 naturalAcross = normalize(cross(dirB, outw));
    vec3 broadside = normalize(cross(dirB, normalize(uCam - a)));
    if (dot(broadside, naturalAcross) < 0.0) broadside = -broadside;
    vec3 across = canopy ? naturalAcross : normalize(mix(naturalAcross, broadside, 0.64));
    vec3 nrm = normalize(cross(across, dirB));
    // long tapering leaves, a few times longer than they are wide
    float room = uLid.z > .5 ? smoothstep(9.0, 30.0, distance(a, uCam)) * (canopy ? .7 : 1.) : smoothstep(2.0, 6.0, distance(a, uCam));
    float bw = iLook.x * .52 * room, bl = iLook.x * room * (canopy ? 6.8 : 5.4), bph = ph + t0 * 37.0 + ang;
    // the blade streams after the current, its tip a beat behind its root
    float drag = uTime * .46 - dot(iBase.xz, vec2(.052, .031)) - t0 * 1.7 - t * 1.4;
    vec3 flow = uCurrent * (0.9 + 0.5 * sin(uTime * 0.43 + bph - t * 2.5)) + across * 0.35 * sin(uTime * 0.66 + bph - t * 3.0)
      + vec3(.8, .12, .44) * .5 * sin(drag) + nrm * .24 * sin(uTime * .81 + bph * 1.9 - t * 4.2);
    flow += nrm * vShimmer * 0.2 * sin(t * 5.0 - uTime * 3.0);
    vec3 spine = a + dirB * t * bl + flow * t * t * bl * 0.8 + vec3(0.0, -0.25, 0.0) * t * t * bl * (canopy ? 0.17 : 1.0);
    float ax = t < .195 ? sin(aPos.x * 1.5708) : aPos.x;
    // a round gas bulb at the root, then a long ruffled blade tapering to a point
    float bulbT = 0.19;
    float neck = 1.0 - 0.37 * exp(-pow((t - 0.215) * 30.0, 2.0));
    float prof = t < bulbT ? 0.78 * sqrt(max(0.0, sin(3.14159 * t / bulbT))) : pow(sin(3.14159 * min((t - bulbT * 0.6) / (1.0 - bulbT * 0.6), 1.0)), 0.6);
    float ruffle = t < bulbT ? 0.0 : sin(t * 17.0 - uTime * 1.1 + bph) * 0.30 * bw * smoothstep(0.35, 1.0, abs(aPos.x));
    float bulge = t < bulbT ? sqrt(max(0.0, 1.0 - ax * ax)) * 0.77 * bw * sin(3.14159 * t / bulbT) : 0.0;
    spine = afloat(spine);
    vec3 p = spine + across * ax * bw * prof * neck * (1.0 + 0.09 * sin(22.0 * t + bph)) + nrm * (ruffle + bulge);
    float bladeFold = sin(t * 17.0 + bph) * aPos.x * 0.31;
    float bulbNormal = (1.0 - smoothstep(0.14, 0.2, t)) * ax * 1.9;
    vWp = p; vN = normalize(nrm + across * (bladeFold + bulbNormal));
    gl_Position = uViewProj * vec4(p, 1.0);
    return;
  }
  // kinds: 0 kelp ribbon, 1 anemone tentacle, 2 Ediacaran frond, 3 sea-lily stalk, 4 sea-lily arm
  bool kelp = kind < 0.5, frond = kind > 1.5 && kind < 2.5, stalk = kind > 2.5 && kind < 3.5, arm = kind > 3.5;
  // ribbons twist slowly along their length; fronds turn a little
  float tw = kelp ? sin(t * 3.0 + ph) * .8 : frond ? sin(ph) * 0.6 + t * 0.4 : 0.0;
  // a leaf twists about the way it faces us, so it never thins to a line halfway up
  if (kelp) side = normalize(cross(up, normalize(uCam - iBase.xyz)));
  vec3 s2 = side * cos(tw) + cross(up, side) * sin(tw);
  float w = iLook.x * (kelp ? (0.55 + 0.45 * sin(t * 3.14159)) * (0.86 + 0.14 * sin(t * 40.0 + ph)) * min(1., .3 + 3.*t) * sqrt(min(1., 5.*(1.-t)))
    : frond ? (t < 0.12 ? 0.08 : pow(sin(3.14159 * (t - 0.12) / 0.88), 0.75))
    : stalk ? 1.0 - t * 0.3 : arm ? 1.0 - t * 0.55 : (1.0 - t * 0.7));
  vec3 p = iBase.xyz + up * t * L + s2 * aPos.x * w;
  // the current bends them; the bend grows toward the tip
  float bendT = pow(t, kelp ? 1.6 : 1.2);
  float sway = sin(uTime * (kelp ? 0.55 : frond || stalk ? 0.4 : 1.4) + ph + t * 2.2);
  float give = kelp ? 0.22 : frond ? 0.07 : stalk ? 0.1 : 0.4;
  vec3 bend = (uCurrent * (0.6 + 0.4 * sway) + side * 0.35 * sin(uTime * 0.9 + ph * 1.7 + t * 3.0)) * bendT * L * give;
  // sea-lily arms curl inward as they feed, and open again
  if (arm) bend += (-up * 0.6 + vec3(0.0, -1.0, 0.0) * 0.4) * t * t * L * (0.35 + 0.25 * sin(uTime * 0.5 + ph));
  if (kelp) bend += side * sin(uTime * 1.05 + ph - t * 4.6) * t * L * 0.075 + up * -0.02 * L * t * t;
  bend.y -= length(bend) * 0.3;
  // touch pushes them away
  vec3 away = p - uTouch.xyz;
  float d = length(away);
  bend += side * t*t * .26*uBreath * sin(uTime * .31 + ph);
  bend += normalize(away + 1e-4) * uTouch.w * bendT * 2.5 * exp(-d * d / 18.0);
  p = afloat(p + bend);
  vWp = p; vN = normalize(cross(up, s2));
  gl_Position = uViewProj * vec4(p, 1.0);
}`;

const FLORA_FS = `#version 300 es
${COMMON}
uniform vec3 uKelpA; uniform vec3 uKelpB; uniform vec3 uAnemA; uniform vec3 uAnemB;
uniform float uGlow;
uniform vec4 uContact;
uniform float uStageKelp;
in vec3 vWp; in vec3 vN; in float vT; in float vKind; in float vHue; in float vAcross;
in float vShimmer;
out vec4 outColor;
void main() {
  // Across goes from -1 to +1 per ribbon. A pixel spanning much of that
  // interval sees mostly water. Keep the close blades and stipes intact.
  float ribbonFade=smoothstep(.65,2.1,fwidth(vAcross))*smoothstep(15.,42.,distance(vWp,uCam));
  vec3 n = normalize(vN);
  if (!gl_FrontFacing) n = -n;
  vec3 v = normalize(uCam - vWp);
  vec3 alb, emit = vec3(0.0);
  if (vKind < 0.5) {
    // thin leaves pass on the light that falls on them from above
    n = normalize(n + vec3(0., .7, 0.));
    alb = mix(uKelpA, uKelpB, .12 + vT * 0.6 + vHue * 0.28);
    alb *= 0.8 + 0.3 * vnoise(vec3(vAcross * 3.0, vT * 40.0, vHue * 10.0));
    float vein = 1.0 - smoothstep(0.0, 0.12, abs(vAcross));
    alb = mix(alb, alb * 1.4, vein * 0.4);
    // ruffled bright edges and small pale spots of growth along the blade
    alb *= 1.0 + 0.3 * smoothstep(0.38, 0.5, abs(vAcross));
    alb = mix(alb, uKelpB * 1.3, step(0.82, vnoise(vec3(vAcross * 9.0, vT * 90.0, vHue * 20.0))) * 0.35);
    // light shining through the blade from above
    float back = pow(max(dot(-v, uSunDir), 0.0), 3.0) * uLight;
    emit = uKelpB * back * 1.2;
    if (uStageKelp > .5) {
      float shade = .5+.5*vT+.09*sin(vWp.x+vWp.z);
      alb *= vec3(.74,.95,.72)*shade;
      emit *= .46;
    }
  } else if (vKind > 4.5) {
    // giant kelp: amber-olive, lit through from above like stained glass
    float crown = smoothstep(-uSurf - 21.0, -uSurf + 15.0, vWp.y);
    vec3 ka = mix(vec3(0.016, 0.14, 0.115), vec3(0.40, 0.22, 0.033), crown);
    vec3 kb = mix(vec3(0.06, 0.43, 0.29), vec3(1.0, 0.69, 0.20), crown);
    ka = mix(ka, uKelpA * (0.87 + crown * 0.4), uStageKelp);
    kb = mix(kb, uKelpB * (0.5 + crown * 0.52), uStageKelp);
    if (vKind < 5.5) {
      alb = mix(ka, kb, .30 + .32 * vT) * (0.85 + 0.2 * vnoise(vec3(vAcross * 4.0, vT * 60.0, vHue * 9.0)));
      n = normalize(n + normalize(cross(n, vec3(0., 1., 0.))) * vAcross * 1.3);
      alb *= 1.0 - 0.35 * smoothstep(0.4, 1.0, abs(vAcross));
    } else {
      float bulb = 1.0 - smoothstep(0.10, 0.2, vT);
      float ridge = 0.5 + 0.5 * sin(vT * 60.0 + vHue * 20.0 + abs(vAcross) * 3.0);
      float grain = vnoise(vec3(vAcross * 5.0, vT * 37.0, vHue * 16.0));
      n = normalize(n + uStageKelp * (grain - 0.5) * vec3(0.29, 0.16, 0.27));
      if (uEngine > .5) {
        // Real blades are corrugated: folds run out from the midrib towards the tip.
        float a = abs(vAcross), fold = vT * 74.0 - a * 5.0 + vHue * 20.0;
        float keep = smoothstep(.04, .4, a) * (1.0 - bulb) * (1.0 - smoothstep(.7, 2.0, fwidth(fold)));
        float h = (.5 + .5 * sin(fold)) * keep;
        // The slope comes from the leaf's own directions, so neighbouring pixels agree.
        vec3 dx = dFdx(vWp), dy = dFdy(vWp), rx = cross(dy, n), ry = cross(n, dx);
        float det = dot(dx, rx), wave = .5 * cos(fold) * keep;
        vec3 along = rx * dFdx(vT) + ry * dFdy(vT), over = rx * dFdx(vAcross) + ry * dFdy(vAcross);
        vec3 slope = along * 74.0 * wave
                   + over * sign(vAcross) * (6.0 * (1.0 - smoothstep(.0, .2, a)) * (1.0 - bulb) - 5.0 * wave);
        slope *= .035 * sign(det) / max(abs(det), 1e-7);
        n = normalize(n - slope / (1.0 + length(slope)));
        ridge = mix(ridge, h, .6);
      }
      float vein = 1.0 - smoothstep(0.0, 0.1, abs(vAcross));
      alb = mix(ka, kb, 0.2 + 0.35 * vT + 0.25 * vHue) * (0.9 + 0.12 * ridge);
      alb = mix(alb, alb * 1.3 + vec3(0.05, 0.04, 0.0), smoothstep(0.65, 0.97, abs(vAcross)));
      alb = mix(alb, ka * 0.9, vein * 0.3);
      alb = mix(alb, mix(kb, vec3(0.95, 0.8, 0.4), 0.5) * 0.85, bulb);
      float glint = 1.0 - smoothstep(0.08, 0.54, abs(vAcross + 0.26));
      alb *= 1.0 + bulb * (glint * 0.55 - 0.28 * abs(vAcross));
      float back = pow(max(dot(-v, uSunDir), 0.0), 2.0) * (0.35 + uLight);
      // light through the thin middle of the blade, a warm glow behind it
      float thin = 1.0 - 0.5 * smoothstep(0.2, 0.9, abs(vAcross));
      float rim = smoothstep(0.78, 1.0, abs(vAcross));
      float dapples = caustics(vWp, uTime) * (0.2 + 0.8 * crown);
      float lightVeins = pow(ridge, 7.0) * max(0.0, 1.0 - abs(vAcross));
      emit = kb * (back * 0.98 * thin + rim * (0.13 + 0.48 * crown) + 0.104 * crown
             + dapples * 0.21 + lightVeins * 0.085)
             + vec3(0.48, 0.29, 0.07) * bulb * glint * (0.32 + 0.39 * crown);
      float fleck = smoothstep(.27,.76,vnoise(vWp*.48+uTime*.05));
      alb *= .57+.59*fleck;
      emit *= .52+.61*fleck;
      emit += mix(kb, uTop, 0.55) * vShimmer * (0.29 + 0.66 * rim);
    }
  } else if (vKind > 1.5 && vKind < 2.5) {
    // a frond: quilted into chevron segments down a central seam, pale and lit through from above
    float seg = abs(fract(vT * 18.0 + abs(vAcross) * 1.2) - 0.5);
    float seam = 1.0 - smoothstep(0.0, 0.08, abs(vAcross));
    alb = mix(uKelpA, uKelpB, 0.45 + 0.35 * vHue + 0.25 * vT) * (0.72 + 0.4 * smoothstep(0.05, 0.35, seg));
    alb *= 1.0 - seam * 0.35;
    float back = pow(max(dot(-v, uSunDir), 0.0), 2.0) * (0.3 + uLight);
    emit = uKelpB * back * 0.7 + uAccent * 0.06 * (0.5 + uGlow);
  } else if (vKind > 2.5) {
    // a sea lily: a stalk of stacked discs, then feathery arms with a fringe of little branches
    vec3 c1 = mix(vec3(0.75, 0.25, 0.2), vec3(0.95, 0.75, 0.35), vHue);
    vec3 c2 = mix(vec3(0.55, 0.3, 0.6), c1, 0.5);
    if (vKind < 3.5) {
      alb = mix(c2 * 0.6, c1 * 0.8, vT) * (0.75 + 0.35 * step(0.5, fract(vT * 70.0)));
    } else {
      float pin = step(0.35, abs(vAcross)) * step(0.45, fract(vT * 26.0));
      #ifndef REEF_PASS
      if (pin > 0.5) discard;
#endif
      alb = mix(c1, vec3(1.0, 0.9, 0.7), vT * 0.5);
      emit = c1 * smoothstep(0.6, 1.0, vT) * 0.3 * (0.5 + uGlow);
    }
  } else {
    alb = mix(uAnemA, uAnemB, vT) * (0.82 + 0.18 * step(0.5, fract(vT * 7.0 + vHue)));
    emit = uAnemB * smoothstep(0.7, 1.0, vT) * (0.4 + 1.2 * uGlow) * (0.75 + 0.35 * uBreath + 0.12 * uBeat);
  }
  vec3 col = alb * underwaterLight(vWp, n, 0.7 + 0.3 * vT) + emit;
  if(uEngine>.5) {
    float through=max(0.,-dot(n,uSunDir))*visibility(vWp,n);
    // Sun through a leaf comes out yellower and stronger than off its face.
    col=alb*(underwaterLight(vWp,n,.51+.49*vT)+uSunCol*vec3(1.05,1.,.46)*.92*through+.32*vShimmer);
    if(vKind<1.5 && vKind>.5) col+=emit*.35;
  }
  float pulse = uContact.w * exp(-.23*dot(vWp-uContact.xyz,vWp-uContact.xyz));
  col += mix(uAccent, vec3(1.,.52,.26),.4) * pulse * (vKind == 1. ? 1.7 : .43) * (.35+.65*vT);
  outColor = vec4(mix(fogged(col,vWp),water(-v),ribbonFade*.72), 1.);
}`;

/** One strip of quads, x across -1..1 and y along 0..1, shared by every kelp blade and tentacle. */
function strip(segs: number, across = 1, upTo = Infinity): Shape {
  const p: number[] = [], idx: number[] = [];
  for (let i = 0; i <= segs; i++) for (let j = 0; j <= across; j++) {
    p.push(j / across * 2 - 1, i / segs, 0);
    if (i === segs || j === across) continue;
    const a = i * (across + 1) + j;
    idx.push(a, a + 1, a + across + 1, a + 1, a + across + 2, a + across + 1);
  }
  return { attrs: [{ loc: 0, size: 3, data: new Float32Array(p) }], index: new Uint16Array(idx), upTo };
}

/** Room each plant can fill as it sways. A blade (kind 6 and up) hangs from a point on its stem. */
function plantBalls([base, dir, look]: number[][]): Float32Array {
  const out = new Float32Array(base.length);
  for (let i = 0; i < base.length; i += 4) {
    const L = base[i + 3], blade = look[i + 2] > 5.5, at = blade ? look[i + 3] % 1 : .5;
    for (let a = 0; a < 3; a++) out[i + a] = base[i + a] + dir[i + a] * at * L;
    out[i + 3] = blade ? look[i] * 9 + .3 * L * at ** 1.5 + 1 : L * .85 + look[i] + 1;
  }
  return out;
}

export class Scenery {
  enhanced = false;
  private stage: Stage | null = null;
  private source?: { look: RealmLook; bandY: number; seed: number; detail: number };
  private builtStage?: { id: string; bandY: number };
  private readonly preview = import.meta.env.DEV && typeof location !== 'undefined'
    ? new URLSearchParams(location.search).get('sceneryStage') : null;
  private stones?: SkippingStones;
  private readonly kelpNotes = new Float32Array(NOTE_SLOTS).fill(-100);
  private readonly kelpAges = new Float32Array(NOTE_SLOTS);
  private kelpCursor = 0;
  private reefNote = -100;
  private time = 0;
  private stageEnteredAt = 0;
  private timing?: SceneryTiming;
  private previewNotes = 0;
  private depth: Program;
  private opaque?: Program;
  /** The still reef in cells: solid rock and coral, seabed, fans. */
  private cells: Cell[][] = [];
  private fans?: Program;
  private stat?: Program; private flora: Program; private reefFlora?: Program;
  private hasLilyArms = false; private plumeProgram?: Program;
  private rocks: Mesh | null = null;
  private plumes: Mesh | null = null;
  private abyss = false;
  private stageSediment = 0;
  private plants: Crowd | null = null;
  private shelfLight = 0;
  private kelpFloor = false;
  private colors = { kelpA: hex('#2e4d1a'), kelpB: hex('#a8b545'), anemA: hex('#f0a0c0'), anemB: hex('#ffe3f0') };
  /** Where the islands are, so animals and the camera can keep clear of them. */
  solids: { p: V3; r: number }[] = [];
  touch: [number, number, number, number] = [0, -999, 0, 0];
  /** Where the led animals are, and how far plants in front of them lean aside (0..1). */
  hand: [number, number, number, number] = [0, 0, 0, 0];

  prepareTerrain(reef: boolean) {
    if (reef) {
      const source = STATIC_FS.replace('#version 300 es','#version 300 es\n#define REEF_PASS');
      // Only sea lily arms need discard. Other plants can reject hidden fragments early.
      this.reefFlora ??= program(this.gl, FLORA_VS, FLORA_FS.replace('#version 300 es','#version 300 es\n#define REEF_PASS'), 'opaque plants');
      this.opaque ??= program(this.gl, STATIC_VS, source.replace('#define REEF_PASS','#define REEF_PASS\n#define SOLID'), 'opaque reef');
      this.fans ??= program(this.gl, STATIC_VS, source.replace('#define REEF_PASS','#define REEF_PASS\n#define FAN_PASS'), 'reef fans');
    } else {
      this.stat ??= program(this.gl, STATIC_VS, STATIC_FS, 'scenery');
    }
  }

  constructor(private gl: GL, reef=false, shared?: Scenery) {
    // A dive builder borrows programs. Only free its geometry.
    if (shared) {
      this.depth = shared.depth;
      this.flora = shared.flora;
      this.reefFlora = shared.reefFlora;
      this.opaque = shared.opaque;
      this.fans = shared.fans;
      this.plumeProgram = shared.plumeProgram;
      return;
    }
    this.depth = program(gl, STATIC_VS, DEPTH_FS, 'terrain shadow');
    this.prepareTerrain(reef);
    this.flora = program(gl, FLORA_VS, FLORA_FS, 'flora');
    if (this.preview) {
      // Recorder-only seam until the world dispatches stage and worklet notes.
      this.timing = new SceneryTiming(gl);
      Object.assign(window, {
        lullSceneryNote: (part: Part) => this.note(part),
        lullSceneryTiming: () => ({ stage: this.builtStage?.id, ...this.timing?.snapshot(),
          notes: this.previewNotes,
          triangles: (this.rocks?.count ?? 0) / 3, plants: this.plants?.count ?? 0 }),
      });
    }
  }

  skip(): void {
    this.stones ??= new SkippingStones(this.gl);
    this.stones.note(this.time);
  }

  note(part: Part): void {
    if (!this.stage || this.builtStage?.id !== this.stage.id) return;
    const player = sceneryPlayer(this.stage, part);
    if (player && this.preview) this.previewNotes++;
    if (player === 'kelpStalks') this.kelpNotes[this.kelpCursor++ % NOTE_SLOTS] = this.time;
    if (player === 'reefPulse') this.reefNote = this.time;
    if (player === 'stones') {
      this.stones ??= new SkippingStones(this.gl);
      this.stones.note(this.time);
    }
  }

  setStage(stage: Stage | null): void {
    if (this.preview || stage?.id === this.stage?.id) return;
    this.stage = stage;
    this.rebuildStage();
  }

  build(look: RealmLook, bandY: number, seed: number, detail: number): void {
    this.source = { look, bandY, seed, detail };
    if (this.preview) this.stage = stageFor(this.preview);
    if (!this.rebuildStage()) this.buildGeometry(look, bandY, seed, detail);
  }

  private rebuildStage(): boolean {
    const { source, stage } = this;
    if (!source) return false;
    const { look, bandY, seed, detail } = source;
    // A mismatched realm defers construction until build() supplies the
    // matching depth and seed. This also avoids dressing the departure scene.
    if (stage && stage.world !== look.realm) return false;
    const layout = stage && environmentFor(stage);
    if (!layout || !stage) {
      if (this.builtStage) {
        this.buildGeometry(look, bandY, seed, detail);
        return true;
      }
      return false;
    }
    if (this.builtStage?.id === stage.id && this.builtStage.bandY === bandY) return true;
    this.buildGeometry(look, bandY, seed, detail, layout);
    this.builtStage = { id: stage.id, bandY };
    this.stageEnteredAt = this.time;
    return true;
  }

  private startup?: Generator<void>;
  private slicing = false;

  // Startup can await frames directly. Dives advance from the render loop.
  async prepare(build: () => void) {
    this.slicing = true;
    try { build(); } finally { this.slicing = false; }
    const work = this.startup;
    this.startup = undefined;
    if (!work) return;
    let start = performance.now();
    while (!work.next().done) {
      if (performance.now()-start < 16) continue;
      await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
      start = performance.now();
    }
  }

  // The next place is built by a second builder in small steps while you are still in this one,
  // then handed over whole. The ray index and the VAOs travel together so taps land on the same surface.
  private stageKey = '';
  private incoming?: {builder: Scenery; work: Generator<void>; done: boolean};

  private keyFor(stage: Stage, look: RealmLook, bandY: number, seed: number, detail: number): string {
    return [stage.id,bandY,seed,detail,look.accent].join('/');
  }

  cancelArrival() {
    this.plumeProgram ??= this.incoming?.builder.plumeProgram;
    this.incoming?.builder.free();
    this.incoming = undefined;
  }

  /** Builds a bit more of the place you are heading for. True once it can be shown without a pause. */
  approach(stage: Stage, look: RealmLook, bandY: number, seed: number, detail: number): boolean {
    if (this.preview) return true;
    // A new stage in the same world keeps the source it was built from.
    const from = this.source?.look.realm === look.realm ? this.source : {look,bandY,seed,detail};
    const key = this.keyFor(stage,from.look,from.bandY,from.seed,from.detail);
    if (this.stageKey === key) return true;
    if (this.incoming && this.incoming.builder.stageKey !== key) this.cancelArrival();
    if (!this.incoming) {
      const layout = environmentFor(stage);
      if (!layout) return true;
      const builder = new Scenery(this.gl,true,this);
      builder.enhanced = true;
      builder.source = from;
      builder.stageKey = key;
      this.incoming = {builder,work:builder.geometry(from.look,from.bandY,from.seed,from.detail,layout),done:false};
    }
    const next = this.incoming, start = performance.now();
    while (!next.done && performance.now()-start < 6) next.done = !!next.work.next().done;
    return next.done;
  }

  private take(from: Scenery) {
    this.rocks = from.rocks; this.cells = from.cells; this.view.fill(0); this.patches = from.patches;
    this.hasLilyArms = from.hasLilyArms;
    this.plants = from.plants; this.solids = from.solids; this.ray = from.ray;
    this.plumes = from.plumes; this.plumeProgram ??= from.plumeProgram;
    this.colors = from.colors; this.abyss = from.abyss; this.stageSediment = from.stageSediment;
    this.shelfLight = from.shelfLight; this.kelpFloor = from.kelpFloor;
  }

  private buildGeometry(look: RealmLook, bandY: number, seed: number, detail: number, layout?: Environment): void {
    const key = this.enhanced && layout && this.stage ? this.keyFor(this.stage,look,bandY,seed,detail) : '';
    this.free();
    this.stageKey = key;
    if (key && this.incoming?.done && this.incoming.builder.stageKey === key) {
      this.take(this.incoming.builder);
      this.incoming = undefined;
      return;
    }
    this.cancelArrival();
    const work = this.geometry(look,bandY,seed,detail,layout);
    if (this.slicing) this.startup = work;
    else for (const _ of work) { /* synchronous scene change */ }
  }

  private *geometry(look: RealmLook, bandY: number, seed: number, detail: number, layout?: Environment): Generator<void> {
    const r = new Rand(seed), g = new Geo();
    g.enhanced = this.enhanced;
    g.detail = detail;
    const acc = hex(look.accent);
    this.abyss = look.realm === 'abyss';
    this.stageSediment = layout ? this.abyss ? 2 : 1 : 0;
    const coralCols = [hex('#ff8a6b'), hex('#ff6fa8'), hex('#ffc65c'), hex('#b48cff'), hex('#6fe0d0'), mix3(acc, [1, 0.6, 0.6], 0.3)];
    const plants: number[][] = [[], [], []];
    const addPlant = (base: V3, dir: V3, L: number, w: number, hue: number, kind: number, extra = 0, phase = r.range(0, 20)) => {
      plants[0].push(base[0], base[1], base[2], L); plants[1].push(dir[0], dir[1], dir[2], phase); plants[2].push(w, hue, kind, extra);
    };
    /** Giant kelp: a thin stipe from a holdfast to the light, with gas-bulbed blades all the way up it. */
    const giantKelp = (p: V3, L: number, layer: 'near' | 'middle' | 'far' = 'far') => {
      const dir: V3 = norm([r.range(-0.08, 0.08), 1, r.range(-0.08, 0.08)]), hue = r.next(), ph = r.range(0, 20);
      const featured = layer !== 'far', side = Math.sign(p[0]);
      addPlant(p, dir, L, featured ? r.range(0.26, 0.40) : r.range(0.16, 0.26), hue, 5, 0, ph);
      const n = Math.round((16 + 12 * detail) * L / 45);
      for (let k = 0; k < n; k++) {
        const t0 = Math.min(0.995, 0.12 + 0.88 * (k + r.range(0, 0.8)) / n);
        // Near blades lean along the edges and away from the swim lane.
        const turn = layer === 'near' ? ((side > 0 ? 12 : 4) + (k % 3 - 1) * 3) % 16 :
          (k * 7 + Math.floor(r.range(0, 3))) % 16;
        const width = layer === 'near' ? r.range(0.91, 1.42) :
          featured ? r.range(1.05, 1.66) : r.range(0.54, 0.97);
        addPlant(p, dir, L, width * (1.12 - 0.25 * t0), (hue + r.range(-0.15, 0.15) + 1) % 1, 6, turn + t0, ph);
      }
      if (featured) for (let k = 0; k < 12; k++) {
        const azimuth = ((side > 0 ? 4 : 12) + k * 5) % 16;
        // Central canopy gaps stay open under the camera-facing sunbeams.
        if (Math.abs(p[0]) < 12 && k % 3 === 0) continue;
        addPlant(p, dir, L, r.range(1.19, 1.73), hue, 7, azimuth + r.range(0.81, 0.995), ph);
      }
    };
    /** A sea lily: a jointed stalk with a crown of feathery arms. */
    const crinoid = (p: V3, L: number) => {
      const lean: V3 = norm([r.range(-0.15, 0.15), 1, r.range(-0.15, 0.15)]);
      const hue = r.next();
      addPlant(p, lean, L, 0.04, hue, 3);
      const top = add(p, scale(lean, L * 0.97));
      const arms = 6 + Math.floor(r.next() * 4);
      for (let k = 0; k < arms; k++) {
        const a = (k / arms) * Math.PI * 2 + r.range(-0.2, 0.2);
        addPlant(top, norm([Math.cos(a) * 0.8, 0.9, Math.sin(a) * 0.8]), L * r.range(0.28, 0.38), 0.09, hue, 4);
      }
    };
    /** A frond of the Ediacaran garden: a quilted leaf on a short stalk, rooted by a little disc. */
    const frond = (p: V3, L: number) => addPlant(p, norm([r.range(-0.12, 0.12), 1, r.range(-0.12, 0.12)]), L, L * r.range(0.13, 0.2), r.next(), 2);
    const discCols = [hex('#d9b9a0'), hex('#c9a58c'), hex('#e3cdb0')];
    const spongeCols = [hex('#d9c48a'), hex('#c48a62'), hex('#b8a77a'), hex('#e0b07a')];
    const plantAncient = (p: V3, roll: number, R: number) => {
      const k = R / 5;
      if (look.islandStyle === 'dawn') {
        if (roll < 0.35) mound(g, r, p, r.range(0.5, 1.1) * k, mix3(hex('#4f8a7c'), acc, 0.2));
        else if (roll < 0.55) tube(g, [p, add(p, [r.range(-0.2, 0.2), 1.2 * k, 0]), add(p, [r.range(-0.3, 0.3), 2.4 * k, r.range(-0.2, 0.2)])], 0.45 * k, 0.22 * k, hex('#2a2320'), MAT.vent, 7);
      } else if (look.islandStyle === 'frond') {
        if (roll < (look.fronds ?? 0.6) * 0.7) frond(p, r.range(2.5, 5.4) * k);
        else if (roll < 0.85) disc(g, r, p, r.range(0.25, 0.55) * k, r.pick(discCols));
      } else {
        if (roll < 0.22) cup(g, r, p, r.range(0.45, 0.9) * k, r.pick(spongeCols));
        else if (roll < 0.45) branchCoral(g, r, p, r.range(0.9, 1.8) * k, r.pick(spongeCols), 1);
        else if (roll < 0.62 && look.crinoids) crinoid(p, r.range(2.4, 4.8) * k);
        else if (roll < 0.8) {
          const hue = r.next();
          for (let q = 0; q < 16; q++) {
            const a = (q / 16) * Math.PI * 2, rr = r.range(0.05, 0.2);
            addPlant([p[0] + Math.cos(a) * rr, p[1], p[2] + Math.sin(a) * rr], norm([Math.cos(a) * 0.6, 1, Math.sin(a) * 0.6]), r.range(0.35, 0.7), 0.03, hue, 1);
          }
        }
      }
    };
    this.kelpFloor = look.realm === 'kelp';
    this.shelfLight = look.realm === 'coral' ? 1.5 : look.realm === 'lagoon' ? 1.24 :
      look.realm === 'kelp' ? 1.45 : look.realm === 'drift' ? 0.46 : 0;
    this.solids = [];
    const count = Math.round(look.islands * (0.6 + 0.4 * detail));
    const groundY = bandY + (layout?.floor?.[0] ?? (look.realm === 'whales' ? -41 : look.realm === 'kelp' ? -20 : -25));
    // Propagate the same dunes to the legacy plants and the new shelf.
    const height = shelfHeight(layout?.floor, bandY, seed);
    const root = (x: number, z: number): V3 =>
      [x, (layout?.floor ? Math.max(height(x,z),groundY-5+bedHeight(x,z,seed)) : groundY + bedHeight(x,z,seed)) - .24, z];
    yield;
    seabed(g, layout?.floor ? groundY - 5 : groundY, seed, look.islandStyle, look.realm === 'coral');
    // Leave the channel between the reefs open. A low home reef sits under the
    // routes. Taller outcrops and their gardens frame the edges of the screen.
    for (let i = 0; i < count; i++) {
      yield;
      const home = i === 0;
      const flank = i === 1 || i === 2;
      const side = i % 2 ? 1 : -1;
      const x = home ? -9 : flank ? side * 24 : side * r.range(40, 70);
      const z = home ? -12 : flank ? (i === 1 ? 18 : 13) : r.range(-65, 2);
      const R = home ? 8 : flank ? r.range(8, 11) : r.range(9, 16);
      const at = root(x, z);
      at[1] += R * (home ? -0.12 : flank ? 0.15 : 0.35);
      this.solids.push({ p: at, r: R * 1.4 });
      const tops = island(g, at, R, look.islandStyle, seed + i * 7.3);
      // Planting density is independent of tessellation. A sparse silhouette
      // on a distant ridge needs far fewer branches than the two near gardens.
      const stride = Math.max(1, Math.round(tops.length / ((home || flank ? 96 : 14) * detail)));
      for (let j = 0; j < tops.length; j += stride) {
        const s = tops[j];
        const roll = r.next();
        if (look.islandStyle === 'dawn' || look.islandStyle === 'frond' || look.islandStyle === 'reef') {
          plantAncient(s.p, roll, R);
          continue;
        }
        if (look.crinoids && roll > 0.82) { crinoid(s.p, r.range(1.2, 3.2) * (R / 5)); continue; }
        if (roll < look.coral * 0.55) {
          const c = r.pick(coralCols), kind = r.next(), sz = r.range(0.8, look.realm === 'lagoon' ? 2.5 : 1.65) * (R / 5);
          if (look.islandStyle === 'ice') crystal(g, r, s.p, sz * 1.3, mix3(hex('#d9f6ff'), acc, 0.25));
          else if (look.islandStyle === 'crystal' || (look.islandStyle === 'vent' && kind < 0.5)) crystal(g, r, s.p, sz * (look.islandStyle === 'vent' ? 0.7 : 1), look.islandStyle === 'vent' ? hex('#ff7a3a') : acc);
          else if (kind < 0.45) branchCoral(g, r, s.p, sz * 1.4, c);
          else if (kind < 0.75) brainCoral(g, r, s.p, sz * 0.45, c);
          else fanCoral(g, r, s.p, sz * 1.1, c);
        } else if (roll < look.coral * 0.55 + look.anemone * 0.35) {
          const hue = r.next(), n = 20;
          for (let k = 0; k < n; k++) {
            const a = (k / n) * Math.PI * 2, rr = r.range(0.05, 0.25);
            addPlant([s.p[0] + Math.cos(a) * rr, s.p[1], s.p[2] + Math.sin(a) * rr], norm([Math.cos(a) * 0.6, 1, Math.sin(a) * 0.6]), r.range(0.4, 0.8), 0.035, hue, 1);
          }
        } else if (roll < look.coral * 0.55 + look.anemone * 0.35 + look.kelp * 0.5) {
          const dir = norm([r.range(-0.15, 0.15), 1, r.range(-0.15, 0.15)]), L = r.range(3, home ? 4 : 8) * (R / 5);
          // Leaves on the near rocks end below the animals, so nobody swims with a leaf through them.
          const room = Math.max(3, bandY - 4 - s.p[1]);
          addPlant(s.p, dir, home || flank ? room * (1 - Math.exp(-L / room)) : L, r.range(0.18, 0.32), r.next(), 0);
        }
      }
      // a few small stones float round each island, or lie tumbled at its foot on the floor
      const stones = Math.round(r.range(2, 5) * (0.5 + 0.5 * detail));
      for (let k = 0; k < stones; k++) {
        const a = r.range(0, Math.PI * 2), d = R * r.range(1.4, 2.4), sr = R * r.range(0.12, 0.28);
        const p = root(at[0] + Math.cos(a) * d, at[2] + Math.sin(a) * d);
        island(g, p, sr, look.islandStyle, seed + i * 7.3 + k * 1.9 + 40);
      }
    }
    // Small suspended gardens in front of the far ridge leave a clear swim lane.
    if (['lagoon', 'abyss', 'ember'].includes(look.realm) && !(g.enhanced && look.realm==='abyss')) {
      const shelvesByRealm: Record<string, number[][]> = {
        lagoon: [[-19,-9,15,5.3], [26,0,-8,6.9], [-32,10,-35,4.2]],
        ember: [[19,-10,13,5.3], [-23,-3,-21,7.5], [34,7,-49,4.2]],
        abyss: [[-13,-13,21,4.1], [25,-8,-21,5.2], [-28,4,-50,5.6]],
      };
      const shapes: V3[] = [[1.46, 0.68, 0.72], [0.82, 1.26, 0.87], [1.03, 0.54, 1.55]];
      for (const [index, [x, y, z, radius]] of shelvesByRealm[look.realm].entries()) {
        const shelves = island(g, [x, bandY + y, z], radius, look.islandStyle, seed + x, false, true, shapes[index]);
        yield;
        for (let j = 0; j < shelves.length; j += Math.max(1, Math.ceil(shelves.length / 35))) {
          const p = shelves[j].p;
          if (look.realm === 'lagoon') {
            const tint = r.pick(coralCols);
            if (index === 0) {
              if (j % 3 === 0) branchCoral(g, r, p, r.range(2.5, 4.5), tint);
              else brainCoral(g, r, p, r.range(0.4, 1.2), tint);
            } else if (index === 1) {
              fanCoral(g, r, p, r.range(1.8, 4.1), tint);
            } else if (j % 2 === 0) {
              cup(g, r, p, r.range(0.66, 1.9), tint);
            }
          } else crystal(g, r, p, r.range(0.7, 2.6), acc);
        }
      }
    }
    if (look.islandStyle === 'ice') {
      // Stagger a blue glacial curtain and a broken ridge behind the swim lane.
      for (const [x, y, z, radius] of [[-8,32,-38,10], [12,30,-50,13], [1,42,-67,15]]) {
        island(g, [x, bandY + y, z], radius, 'ice', seed + x * 7, true);
      }
      for (const [x, z, radius] of [[-9,-37,6], [7,-50,7], [-1,-62,8]]) {
        const base = root(x, z);
        island(g, base, radius, 'ice', seed + z);
        for (let j = 0; j < 3; j++) {
          crystal(g, r, add(base, [(j - 1) * radius * 0.42, radius * 0.49, j * -1.1]),
            radius * (0.37 + j * 0.09), hex(j === 1 ? '#c0ebfb' : '#6dbcd6'));
        }
      }
      for (const side of [-1, 1]) for (let i = 0; i < 5; i++) {
        island(g, [side * (30 + i * 2), bandY - 23 + i * 12, 4 - 7 * i],
          15 + 3 * r.next(), 'ice', seed + side * (78 + i), i > 2);
      }
    }
    // Layered slopes beyond the channel. In the ice cave a broken roof
    // mirrors these silhouettes, with cold hanging spires above the channel.
    for (let i = -5; i <= 5; i++) {
      const x = i * 24 + r.range(-6, 6), z = r.range(-110, -70);
      const at = root(x, z);
      at[1] += r.range(-16, -6) + Math.abs(i) * 4;
      island(g, at, r.range(16, 31), look.islandStyle, seed + 500 + i * 3.1);
      if (look.islandStyle === 'ice') {
        island(g, [x, bandY + 53, z * 0.48], r.range(13, 19), 'ice', seed + 200 + i, true);
      }
    }
    if (look.realm === 'kelp') {
      // Three staggered stands leave an open central swim lane.
      const stands = [[12.9, 25], [15.8, 18], [9.3, -16], [16.8, -28], [27.5, -40]];
      for (const side of [-1, 1]) for (let i = 0; i < stands.length; i++) {
        const [offset, distance] = stands[i];
        const x = side * (offset - (side > 0 && i === 0 ? 0.8 : 0)), z = distance + (side > 0 ? 2.4 : 0);
        const stone = root(x, z), radius = r.range(2.6, 4.5);
        const crown = island(g, stone, radius, 'rock', seed + side * i + 180);
        const anchor = crown.reduce((high, spot) => spot.p[1] > high[1] ? spot.p : high, stone);
        const near = i < 2;
        const crownY = bandY + (near ? 29 + i * 4 : 39 + i * 3);
        giantKelp(anchor, crownY - anchor[1], near ? 'near' : 'middle');
        for (let j = 0; j < 6; j++) {
          const a = j * Math.PI / 3;
          const toe: V3 = [stone[0] + Math.cos(a) * radius * 0.82, stone[1] + radius * 0.24, stone[2] + Math.sin(a) * radius * 0.82];
          tube(g, [anchor, mix3(anchor, toe, 0.58), toe], 0.24, 0.09, hex('#8a7341'), MAT.rock, 5);
        }
      }
      for (let i = 0; i < 64 * detail + 22; i++) {
        const side = i % 2 ? 1 : -1;
        const z = i < 26 ? r.range(-47, 13) : r.range(-114, -52);
        giantKelp(root(side * r.range(i < 26 ? 21 : 7, 80), z), r.range(35, 68));
      }
    } else if (look.kelp >= 0.8) {
      for (const side of [-1, 1]) for (let i = 0; i < 4; i++) {
        giantKelp(root(side * (15.5 + i * 2.6), 21 - i * 8), r.range(47, 66) + side * 5);
      }
      // Kelp grows in stands with a clearing for the moving schools.
      // Stands all round the clearing; on the camera's side they keep to the edges, so a
      // few near stipes cross the view without hiding the schools.
      for (let i = 0; i < 120 * detail + 30; i++) {
        const a = r.range(0, Math.PI * 2), d = r.range(22, 78);
        const x = Math.sin(a) * d, z = Math.cos(a) * d;
        if (z > 12 && Math.abs(x) < 9 + z * 0.12) continue;
        giantKelp(root(x, z), r.range(25, 64));
      }
    }
    if (look.islandStyle === 'dawn' || look.islandStyle === 'frond' || look.islandStyle === 'reef') {
      // the ancient sea floor: a field of vents and mats, an Ediacaran meadow, or a sponge reef
      const n = Math.round((look.islandStyle === 'frond' ? 140 : 70) * (0.4 + 0.6 * detail));
      for (let i = 0; i < n; i++) {
        const a = r.range(0, Math.PI * 2), d = r.range(6, 70);
        const p: V3 = root(Math.cos(a) * d, Math.sin(a) * d);
        if (look.islandStyle === 'dawn' && i % 5 === 0) {
          const h = r.range(3, 9);
          tube(g, [p, add(p, [r.range(-0.4, 0.4), h * 0.35, 0]), add(p, [r.range(-0.6, 0.6), h * 0.7, r.range(-0.4, 0.4)]), add(p, [r.range(-0.5, 0.5), h, r.range(-0.5, 0.5)])], r.range(0.7, 1.3), 0.35, hex('#231d1b'), MAT.vent, 8);
        } else plantAncient(p, r.next(), r.range(5, 8));
      }
    }
    if (look.crinoids) for (let i = 0; i < 40 * look.crinoids * detail; i++) {
      const a = r.range(0, Math.PI * 2), d = r.range(6, 50);
      crinoid(root(Math.cos(a) * d, Math.sin(a) * d), r.range(2, 5));
    }
    const lamps: { p: V3; radius: number; height: number }[] = [];
    if (look.islandStyle !== 'dawn' && look.islandStyle !== 'frond' && look.islandStyle !== 'reef') {
      // each world dresses its floor its own way: seagrass meadows on the sand, chimneys and embers by the vents,
      // crystal clusters in the glowing deep, ice shards where it snows
      const st = look.islandStyle;
      const grassy = st === 'coral' || st === 'rock';
      if (st === 'vent') {
        // Place the main black smokers at staggered depths. The camera can
        // circle the field and see a different side of the same vents.
        const vents = [[-12, -19, 24], [12, -26, 20], [3, -50, 22], [-30, -46, 18],
          [32, -13, 19], [-26, 25, 16], [20, 27, 13], [-5, 20, 9], [8, -83, 23], [55, -71, 29], [-44, -86, 27]];
        const basalt = hex('#44312b');
        for (const [x, z, h] of vents) {
          const p = root(x, z);
          const radius = Math.min(7.6, h * 0.46);
          const summit = island(g, p, radius, 'vent', seed + x * 5.1 + z * 2.32)
            .reduce((highest, spot) => spot.p[1] > highest[1] ? spot.p : highest, p);
          const foot = add(summit, [0, -2, 0]);
          const mouth = add(p, [r.range(-0.8, 0.8), h, r.range(-0.9, 0.9)]);
          const stalk = sub(mouth, foot);
          const girth = Math.max(1, h * 0.102);
          tube(g, [foot, add(foot, scale(stalk, 0.38)), add(foot, scale(stalk, 0.78)),
            add(mouth, [-0.38, -0.95, 0.32]), mouth], girth, girth * 0.48, basalt, MAT.vent, 10);
          lamps.push({ p: mouth, radius: 18 + h * 0.62, height: 3 + h * 0.1 });
          for (let i = 0; i < 3; i++) {
            const a = i * 2.4 + r.next(), d = radius * r.range(0.83, 1.36);
            const base = root(x + Math.cos(a) * d, z + Math.sin(a) * d);
            const tip = add(base, [r.range(-1, 1), r.range(3, 9), r.range(-1, 1)]);
            tube(g, [base, add(base, scale(sub(tip, base), 0.65)), tip], girth * 0.67, girth * 0.27, basalt, MAT.vent, 7);
          }
        }
      }
      if (st === 'crystal' || st === 'ice') for (let i = 0; i < 30 * detail + 8; i++) {
        const a = r.range(0, Math.PI * 2), d = r.range(7, 70);
        crystal(g, r, root(Math.cos(a) * d, Math.sin(a) * d), r.range(1.2, 3.4), st === 'ice' ? mix3(hex('#dff6ff'), acc, 0.2) : acc);
      }
      if (look.realm === 'kelp') {
        for (const [x, z, radius] of [[-8, 29, 3.8], [11, 34, 3.1], [2, 12, 3.5]]) {
          const base = root(x, z);
          const crown = island(g, base, radius, 'rock', seed + x);
          const top = crown.reduce((high, spot) => spot.p[1] > high[1] ? spot.p : high, base);
          starfish(g, add(top, [0, 0.05, 0.05]), radius * 0.49, r.next());
          const shoulder = crown[Math.floor(crown.length / 3)]?.p ?? top;
          urchin(g, r, add(shoulder, [0, 0.63, 0]), 0.63);
        }
      }
      // Dress the foreground separately so the floor has a readable scale.
      const bottomRand = new Rand(seed + 701);
      if (look.realm === 'ember' || look.realm === 'abyss') {
        for (const [x, z] of [[-9, 29], [11, 23], [-5, 8]]) {
          const bank = root(x, z);
          for (let j = 0; j < 9; j++) {
            const a = j * 2.4, radius = 0.55 + j * 0.22;
            const foot = add(bank, [Math.cos(a) * radius, 0, Math.sin(a) * radius]);
            const head = add(foot, [Math.cos(a) * 0.44, 2.1 + r.next() * 1.7, Math.sin(a) * 0.44]);
            tube(g, [foot, mix3(foot, head, 0.56), head], 0.23, 0.16, hex('#d5b28f'), MAT.rock, 6);
            fanCoral(g, r, head, r.range(0.48, 0.86), hex(j % 2 ? '#f53d32' : '#ff7745'));
            for (let k = 0; k < 8; k++) {
              const angle = k * Math.PI / 4;
              addPlant(head, norm([Math.cos(angle), 1.0, Math.sin(angle)]), 0.95, 0.062, 0.2, 1);
            }
          }
        }
      }
      if (look.realm === 'abyss') {
        for (let i = 0; i < 21; i++) {
          const z = -18 - i * 3.2;
          const x = Math.sin(i * 1.14) * (17 + i * 0.7);
          const rise = bottomRand.range(1.9, 5.0);
          const p = root(x, z);
          mound(g, bottomRand, p, rise, hex('#302c67'));
          crystal(g, bottomRand, add(p, [0, rise * 0.42, 0]), rise * 0.88,
            hex(i % 3 ? '#57eeda' : '#a282ff'));
        }
      }
      yield;
      for (let i = 0; i < 29; i++) {
        const x = bottomRand.range(-29, 29), z = bottomRand.range(-14, 41);
        const p = root(x, z), size = bottomRand.range(0.7, 2.8);
        if(g.enhanced && p[0]>0 && p[0]<12) p[0]+=11;
        if (look.realm === 'kelp') {
          if (i % 3 === 0) starfish(g, p, size * 0.68, bottomRand.next());
          else if (i % 3 === 1) urchin(g, bottomRand, add(p, [0, 0.42, 0]), size * 0.25);
          else {
            island(g, p, size * 1.5, 'rock', seed + i);
            for (let j = 0; j < 9; j++) {
              addPlant(add(p, [bottomRand.range(-1, 1), 0.4, bottomRand.range(-1, 1)]),
                norm([bottomRand.range(-0.5, 0.5), 1, 0]), size * bottomRand.range(0.9, 2.5), 0.18, bottomRand.next(), 0);
            }
          }
        } else if (look.realm === 'lagoon') {
          const c = bottomRand.pick(coralCols);
          if (i % 3 === 0) brainCoral(g, bottomRand, p, size, c);
          else if (i % 3 === 1) branchCoral(g, bottomRand, p, size * 2.05, c);
          else for (let j = 0; j < 16; j++) {
            const a = j * Math.PI / 8;
            addPlant(add(p, [size * 0.25 * Math.cos(a), 0.18, size * 0.25 * Math.sin(a)]),
              norm([Math.cos(a), 1.2, Math.sin(a)]), size * 0.65, 0.085, 0.85, 1);
          }
        } else if (look.realm === 'coral') {
          if (i % 3 === 0) island(g, p, size, 'coral', seed + i);
          else for (let j = 0; j < 10; j++) {
            addPlant(add(p, [bottomRand.range(-0.55, 0.55), 0.1, bottomRand.range(-0.7, 0.7)]),
              norm([bottomRand.range(-0.35, 0.35), 1, -0.2]), size * bottomRand.range(0.32, 0.78), 0.12, 0.32, 0);
          }
        } else if (look.realm === 'drift') {
          if (i % 2) island(g, p, size * 1.15, 'ice', seed + i);
          else crystal(g, bottomRand, p, size, hex('#b9ecff'));
        } else if (look.realm === 'abyss') {
          if (i % 3) crystal(g, bottomRand, p, size * 1.4, hex(i % 2 ? '#5deedb' : '#b081fe'));
          else mound(g, bottomRand, p, size * 1.6, hex('#51519d'));
        } else if (look.realm === 'ember') {
          if (i % 2) island(g, p, size, 'vent', seed + i);
          else for (let j = 0; j < 5; j++) {
            const foot = add(p, [bottomRand.range(-1, 1), 0, bottomRand.range(-1, 1)]);
            const tip = add(foot, [bottomRand.range(-0.24, 0.24), bottomRand.range(1.35, 3.1), 0.12]);
            tube(g, [foot, mix3(foot, tip, 0.45), tip], 0.17, 0.12, hex('#baa087'), MAT.rock, 5);
            const crown = add(tip, [0, -0.12, 0]);
            cup(g, bottomRand, crown, 0.39, hex('#ff513a'));
            for (let k = 0; k < 9; k++) {
              const angle = k * Math.PI * 2 / 9;
              addPlant(crown, norm([Math.cos(angle) * 0.85, 1.0, Math.sin(angle) * 0.85]),
                bottomRand.range(0.43, 0.81), 0.054, 0.06, 1);
            }
          }
        }
      }
      // seagrass in tufts and boulders scattered over the sand
      for (let i = 0; i < (grassy ? (st === 'coral' ? 110 : 70) * detail + 20 : 0); i++) {
        const a = r.range(0, Math.PI * 2), d = r.range(6, 70), c: V3 = root(Math.cos(a) * d, Math.sin(a) * d), hue = r.next();
        for (let q = 0; q < 9; q++) {
          addPlant([c[0] + r.range(-0.6, 0.6), c[1], c[2] + r.range(-0.6, 0.6)], norm([r.range(-0.25, 0.25), 1, r.range(-0.25, 0.25)]), r.range(0.8, 2.2), r.range(0.04, 0.07), hue, 0);
        }
      }
      for (let i = 0; i < 14 * detail + 4; i++) {
        const a = r.range(0, Math.PI * 2), d = r.range(8, 80), sr = r.range(0.6, 2.4);
        island(g, root(Math.cos(a) * d, Math.sin(a) * d), sr, look.islandStyle, seed + 900 + i * 2.3);
      }
      // a kelp forest or a coral garden across the sand
      let foot: V3 = [0, 0, 0];
      for (let i = 0; i < 260 * look.kelp * detail; i++) {
        // Leaves share a foot, five to a clump, the way they grow.
        const a = r.range(0, Math.PI * 2), d = r.range(8, 90), k = i % 5;
        if (!k) foot = root(Math.cos(a) * d, Math.sin(a) * d);
        addPlant(k ? root(foot[0] + Math.cos(a) * .3, foot[2] + Math.sin(a) * .3) : foot,
          norm([Math.cos(a) * .05 * k, 1, Math.sin(a) * .05 * k]), r.range(3, 8) * (1 - .13 * k), r.range(0.13, 0.24), r.next(), 0);
      }
      for (let i = 0; grassy && i < (st === 'coral' ? 105 : 70) * look.coral * detail; i++) {
        const a = r.range(0, Math.PI * 2), d = r.range(7, 60);
        const p: V3 = root(Math.cos(a) * d, Math.sin(a) * d);
        if(g.enhanced && p[0]>0 && p[0]<12) p[0]+=11;
        const c = r.pick(coralCols), k = r.next();
        if (k < 0.4) branchCoral(g, r, p, r.range(1.2, 2.9), c); else if (k < 0.7) brainCoral(g, r, p, r.range(0.5, 1.1), c); else fanCoral(g, r, p, r.range(1.2, 2.4), c);
      }
    }
    yield;
    // Bake contact shadows into the sand once, without a shadow pass or
    // a texture. The seabed is always the first mesh in this batch.
    for (const { p, r } of this.solids) {
      for (let i = 0; g.mat[i] === MAT.sand; i++) {
        const dx = g.pos[3 * i] - p[0], dz = g.pos[3 * i + 2] - p[2];
        const d2 = (dx * dx + dz * dz) / (r * r);
        if (d2 >= 2) continue;
        const shade = 1 - 0.8 * (1 - d2 / 2) ** 2;
        for (let j = 0; j < 3; j++) g.col[3 * i + j] *= shade;
      }
    }
    // Add the stage shelf and garden before allocating the shared lighting buffer.
    if (layout) {
      this.kelpFloor = layout.world === 'kelp';
      this.shelfLight = layout.world === 'lagoon' ? .86 : layout.world === 'kelp' ? 0.82 : layout.world === 'coral' ? .86 : 0;
      yield;
      yield* this.dressStage(g, layout, bandY, seed, giantKelp);
      if (layout.world === 'lagoon') {
        // The crowns carry colonies at several scales. Keep a sandy channel
        // between the two banks for the ray and the breathing light.
        const pastel = layout.prop === 'sand flat';
        const colors = (layout.reefWall ? ['#bc73ff','#7e9bd8','#ff9f67','#9fe3e7'] :
          ['#ff7557','#ffb551','#ff638a','#fc936e','#b57cdf','#ffdb9b']).map(hex);
        for (const side of [-1,1]) for (let row=0;row<5;row++) {
          yield;
          if (layout.reefWall && side===1) continue;
          const along = 22 - row*10;
          const bearing = layout.reefWall ? .45 : pastel ? .15 : layout.prop === 'white sand' ? -.12 : -.26;
          const front = layout.prop === 'white sand' ? 8.6 : 10;
          const across = (g.enhanced ? (side>0 ? 2.1 : .6) : 0) + side*(front+row*4.05 + (pastel && side<0 ? 3.5 : 0));
          const z = along*Math.cos(bearing) - across*Math.sin(bearing);
          const radius = 5.1 + row*1.25;
          const x = across*Math.cos(bearing) + along*Math.sin(bearing);
          const y = (g.enhanced ? (side<0 ? 1 : -.35) : 0) + bandY - (layout.reefWall ? 7.4 : pastel ? 8.2 : 9.1) - row*.42 + (side>0 && !pastel ? -1.5 : 0);
          const crown = island(g,[x,y,z],radius,'coral',seed+side*row+741,false,false,
            [1,pastel && side<0 ? .52 : 1.48,1.35],true);
          const n = Math.round((row<3 ? 79 : 36)*(.42+.58*detail));
          for (let k=0;k<n && crown.length;k++) {
            const spot = r.pick(crown).p, c = r.pick(colors);
            if (k%2 === 0 && (spot[0]-x)*side > 0) continue;
            const size = (g.enhanced ? 1.12 : 1)*r.range(.9,3.2)*(pastel && side<0 ? .52 : 1);
            if (g.enhanced && row<2 && k%4===1) {
              // Separate seed keeps the neighbouring colonies in place.
              brainCoral(g,new Rand(seed+k+301),spot,size*.49,c);
              tableCoral(g,add(spot,[.35*side,.32,0]),size*.64,mix3(c,[1,.72,.52],.27));
            }
            switch (k%8) {
              case 0: case 1: case 2: branchCoral(g,r,spot,size,c); break;
              case 3: fanCoral(g,r,spot,size*1.55,c); break;
              case 4: brainCoral(g,r,spot,size*.42,c); break;
              case 5:
                for (let l=0;l<4;l++) cup(g,r,add(spot,[r.range(-.4,.4),0,r.range(-.4,.4)]),size*r.range(.29,.61),c);
                break;
              case 6:
                for (let l=0;l<3;l++) tableCoral(g,add(spot,[.16*l*size*Math.cos(k),l*.3,.16*l*size*Math.sin(k)]),size*(.75-l*.13),c);
                break;
              default:
                for (let l=0;l<22;l++) {
                  const a = l*2.4;
                  addPlant(spot,[Math.cos(a)*.58,1,Math.sin(a)*.58],size*r.range(.5,1),.085,.76,1);
                }
            }
          }
        }
      }
      if (layout.world === 'kelp') {
        // The forest goes on behind and around you, with a clearing for the swimmers.
        const wood = new Rand(seed + 977);
        for (let i = 0; i < 46 * detail + 12; i++) {
          if (i % 12 === 0) yield;
          const a = wood.range(0, Math.PI * 2), d = wood.range(27, 74);
          const x = Math.sin(a) * d, z = Math.cos(a) * d;
          if (Math.abs(x) < 9 + Math.abs(z) * .1) continue;
          const y = shelfHeight(layout.floor, bandY, seed)(x, z);
          giantKelp([x, y, z], wood.range(30, 47), 'far');
        }
        // Leafy tufts, pink crusts and sponges cover the rocks and spill on to the floor between them.
        const dyes = (layout.surface === 'rain' ? ['#8f4a5c','#5f6f3a','#a86b4a','#6d5a86'] :
          layout.prop.startsWith('kelp canopy') ? ['#a04a8c','#7d52a8','#c8687e','#5c7a4a'] :
          ['#c2456f','#8d3f78','#d9803c','#7f9438','#e0a24a']).map(hex);
        const floorAt = shelfHeight(layout.floor, bandY, seed);
        const spots: [V3, number][] = [];
        for (const [x, z, radius] of layout.rocks ?? []) {
          const crown = island(g, [x + radius * .7, floorAt(x + radius * .7, z + radius * .5), z + radius * .5], radius * .62, 'rock', seed + z + 31, false, false, [1.3, .8, 1.1], true);
          for (let k = 0; k < 26 * detail + 6 && crown.length; k++) spots.push([wood.pick(crown).p, radius * .24]);
        }
        for (let k = 0; k < 90 * detail + 20; k++) {
          const x = wood.range(-26, 26), z = wood.range(-34, 24);
          spots.push([[x, floorAt(x, z) - .05, z], 1]);
        }
        let k = 0;
        for (const [at, scaleBy] of spots) {
          if (k % 24 === 0) yield;
          const size = wood.range(.6, 1.5) * Math.max(.8, Math.min(1.5, scaleBy)), dye = wood.pick(dyes);
          switch (k++ % 6) {
            case 0: branchCoral(g, wood, at, size, dye); break;
            case 1: fanCoral(g, wood, at, size * 1.2, dye); break;
            case 2: for (let l = 0; l < 3; l++) cup(g, wood, add(at, [wood.range(-.5, .5), 0, wood.range(-.5, .5)]), size * wood.range(.25, .5), dye); break;
            default: {
              // understorey kelp: a fan of broad soft leaves from one foot
              const n = 5 + Math.floor(wood.range(0, 5)), foot = wood.range(0, 20);
              for (let l = 0; l < n; l++) {
                const a = l * 2.4 + foot;
                addPlant(at, norm([Math.cos(a) * .55, 1, Math.sin(a) * .55]), size * wood.range(1.5, 3.1), size * wood.range(.16, .3), wood.next(), 0, 0, foot + l * .4);
              }
            }
          }
        }
      }
      if (layout.kelpColors) {
        this.colors.kelpA = hex(layout.kelpColors[0]);
        this.colors.kelpB = hex(layout.kelpColors[1]);
      }
    }
    yield;
    const heat = new Float32Array(g.n);
    for (const { p, radius } of lamps) {
      const reach = radius * radius;
      for (let i = 0; i < g.n; i++) {
        const k = 3 * i;
        const dx = p[0] - g.pos[k], dy = p[1] - g.pos[k + 1], dz = p[2] - g.pos[k + 2];
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 >= reach) continue;
        const n = (dx * g.nrm[k] + dy * g.nrm[k + 1] + dz * g.nrm[k + 2]) / Math.sqrt(d2 + 0.01);
        const energy = (1 - d2 / reach) ** 3 * (0.25 + 0.75 * Math.max(n, 0));
        heat[i] = Math.min(1.25, heat[i] + energy);
      }
    }
    if (lamps.length) {
      this.plumeProgram ??= program(this.gl, PLUME_VS, PLUME_FS, 'vent plume');
      const mouths: number[] = [], uv: number[] = [], sizes: number[] = [], indices: number[] = [];
      lamps.forEach(({ p, height }, i) => {
        for (const [x, y] of [[-1, 0], [1, 0], [-1, 1], [1, 1]]) {
          mouths.push(...add(p, [0, 0.12, 0])); uv.push(x, y); sizes.push(height);
        }
        const j = 4 * i;
        indices.push(j, j + 1, j + 2, j + 2, j + 1, j + 3);
      });
      this.plumes = mesh(this.gl, [
        { loc: 0, size: 3, data: new Float32Array(mouths) },
        { loc: 1, size: 2, data: new Float32Array(uv) },
        { loc: 2, size: 1, data: new Float32Array(sizes) },
      ], new Uint16Array(indices));
    }
    yield;
    if(g.enhanced && look.realm!=='abyss') this.colonies(g,seed);
    yield;
    yield* this.uploadGeo(g, heat, plants);
    const kelpTint = layout?.kelpColors ?? (look.islandStyle === 'vent' ? ['#3a2a14', '#c27a2c'] : look.islandStyle === 'crystal' || look.islandStyle === 'ice' ? ['#1d2d4a', '#6fc0d8']
      : look.islandStyle === 'frond' ? ['#a77f6c', '#f3dcc2'] : look.islandStyle === 'dawn' ? ['#1d4a44', '#8fe6cf'] : ['#2b4a17', '#b6c24a']);
    this.colors = { kelpA: hex(kelpTint[0]), kelpB: hex(kelpTint[1]), anemA: mix3(acc, hex('#ff5f9e'), 0.5), anemB: mix3(acc, [1, 1, 1], 0.5) };
  }


  private patches: Crowd[] = [];

  // Small outcrops share geometry. Sample actual displaced vertices so rubble
  // and new growth sit against the stone even on the undercut shelves.
  private colonies(g: Geo, seed: number) {
    const rng=new Rand(seed+461);
    const dyes=['#ff6437','#ff9472','#ff748f','#f9b951','#f4ce9f','#d55786'].map(hex);
    for (const kind of ['antler','chip','shell']) {
      const positions:number[]=[], colors:number[]=[];
      const lean=kind==='antler' ? [0,1,2].map(()=>rng.range(-.16,.16)) : [];
      const shape=(near:boolean,upTo:number):Shape => {
        const unit=new Geo();
        if(kind==='antler') lean.forEach((z,k)=>{
          const i=k-1, tip:V3=[i*.33,.89-.14*Math.abs(i),z];
          tube(unit,near?[[0,0,0],[i*.22,.45,z],[i*.32,.66,z],tip]:[[0,0,0],[i*.22,.45,z],tip],
            .108,.058,[1,1,1],MAT.coral,near?5:3);
        });
        else {
          const shell=icosphere(kind==='chip'||!near?0:1);
          for(const p of shell.v) {
            const lip = kind==='shell' ? .32+.07*Math.cos(11*Math.atan2(p[0],p[2])) : .57;
            unit.v([p[0],p[1]*lip,p[2]*.67],norm([p[0],p[1]/lip,p[2]]),[1,1,1],MAT.coral);
          }
          for(const [i,j,k] of shell.f) unit.tri(i,j,k);
        }
        return { upTo, index:new Uint16Array(unit.idx), attrs:[
          {loc:0,size:3,data:new Float32Array(unit.pos)},
          {loc:1,size:3,data:new Float32Array(unit.nrm)},
          {loc:2,size:3,data:new Float32Array(unit.col)},
          {loc:3,size:1,data:new Float32Array(unit.mat)}
        ] };
      };
      for(let i=0;i<g.n;i++) {
        const x=g.pos[i*3],y=g.pos[i*3+1],z=g.pos[i*3+2];
        const growth=kind==='antler';
        if(g.mat[i] !== (growth ? MAT.rock : MAT.sand) || z<1 || z>32 || Math.abs(x)>20 || g.nrm[i*3+1]<.34) continue;
        if(growth) {
          if(rng.next()>.18 || fbm3(x*.52,y*.52,z*.52,2)<.46) continue;
          positions.push(x,y-.045,z,rng.range(.16,.84));
          colors.push(...rng.pick(dyes),rng.range(0,6.28));
        } else if(Math.abs(x)>3 && rng.next()<.33) {
          const size=rng.range(.04,.24);
          const color=kind==='shell'?hex('#f3cda2'):rng.pick([[.18,.15,.12],[.09,.13,.12],[.45,.34,.22]]);
          for(let j=0;j<6;j++) {
            positions.push(x+rng.range(-.48,.48),y,z+rng.range(-.48,.48),size*rng.range(.34,1.2));
            colors.push(...color,rng.range(0,6.28));
          }
        }
      }
      if(kind==='chip') for(const bud of g.buds) {
        positions.push(...bud.p,bud.radius);
        colors.push(...bud.tint,bud.p[0]);
      }
      if(!positions.length) continue;
      const at=new Float32Array(positions), ball=at.slice();
      for(let i=3;i<ball.length;i+=4) ball[i]=ball[i]*1.6+.4;
      this.patches.push(new Crowd(this.gl,[at,new Float32Array(colors)],5,ball,[shape(true,g.detail<.9?13:30),shape(false,Infinity)]));
    }
  }

  private *dressStage(
    g: Geo, layout: Environment, bandY: number, seed: number,
    kelp: (p: V3, height: number, layer: 'near' | 'middle' | 'far') => void,
  ): Generator<void> {
    const r = new Rand(seed);
    const floor = layout.floor;
    const height = shelfHeight(floor,bandY,seed);
    if(g.enhanced && layout.world!=='abyss') {
      for(let i=0;i<37;i++) {
        const z=r.range(7,29);
        const x=-6.9-1.7*Math.sin(.49*z)+r.range(-2,1);
        const p: V3=[x,height(x,z)-.08,z];
        const color=r.pick(['#fc6b38','#ffab56','#ff6882','#ff9972','#ffd7be']);
        branchCoral(g,r,p,r.range(.44,1.57),hex(color));
      }
    }
    if (floor) {
      const first = g.n, firstIndex = g.idx.length;
      const steps = this.source && this.source.detail < .6 ? 56 : 96, stride = steps + 1;
      const dark = hex(floor[2]), sand = hex(floor[3]);
      for (let i = 0; i <= steps; i++) { if (i % 8 === 0) yield; for (let j = 0; j <= steps; j++) {
        const x = (i / steps - 0.5) * 286;
        const z = (j / steps - 0.5) * 286;
        const color = mix3(dark, sand, 0.24 + 0.7 * fbm3(x * 0.075, 0, z * 0.09, 2));
        let shade = 1;
        for (const {p,r} of this.solids) {
          const d2 = ((x-p[0])**2 + (z-p[2])**2)/(r*r);
          if (d2 < 1.4) shade *= 1-.89*(1-d2/1.4)**2;
        }
        for (const [rx, rz, radius] of layout.rocks ?? []) {
          const distance = Math.hypot(x - rx, z - rz) / radius;
          shade *= 1 - 0.54 * Math.max(0, 1 - distance * 0.57) ** 2;
        }
        g.v([x, height(x, z), z], [0, 1, 0], scale(color, shade), MAT.sand);
      } }
      for (let i = 0; i < steps; i++) for (let j = 0; j < steps; j++) {
        const a = first + i * stride + j;
        g.tri(a, a + 1, a + stride);
        g.tri(a + 1, a + stride + 1, a + stride);
      }
      g.smooth(first, firstIndex);
    }
    const crowns = new Map<number, V3>();
    for (const [x, z, radius, rise = 1] of layout.rocks ?? []) {
      yield;
      const p: V3 = [x, height(x, z) - radius * 0.15, z];
      const crown = island(g, p, radius, layout.world === 'kelp' ? 'rock' : 'coral',
        seed + z, false, false, [1.16, rise, 1], true);
      const top = crown.reduce((highest, spot) => spot.p[1] > highest[1] ? spot.p : highest, p);
      crowns.set(z, top);
      this.solids.push({ p, r: radius });
    }
    if(g.enhanced && layout.prop==='white sand') {
      const garden = new Rand(seed+521);
      for(let j=0;j<19;j++){
        const z=garden.range(10,21);
        const x=13.7-.47*z+garden.range(-.56,.68);
        const at: V3=[x,height(x,z)-.08,z];
        const dye=hex(garden.pick(['#ff663a','#ff9367','#ff559a','#ffca6e']));
        branchCoral(g,garden,at,garden.range(1.3,2.84),dye);
      }
      // Overlapping spurs break the far horizon without closing the swim lane.
      for(const [x,z,radius,rise] of [[-17,-22,11,1.12],[-6,-32,10,.85],
        [7,-29,8,.62],[20,-26,12,.99],[27,-14,10,1.1]]) {
        island(g,[x,bandY-10,z],radius,'reef',seed+z,false,false,[1.2,rise,1],true);
      }
    }
    if (layout.reefWall) {
      // Overlapping buttresses hang down into the drop-off on one side.
      for (const [x, y, z, radius] of [[-20, -18, 14, 10], [-24, -18, 2, 11],
        [-30, -21, -14, 13], [-35, -22, -27, 15], [-50, -25, -55, 18]]) {
        yield;
        const p: V3 = [x, bandY + y, z];
        const crown = island(g, p, radius, 'reef', seed + z, false, false, [0.83, 1.42, 1.05], true);
        const top = crown.reduce((best, spot) => spot.p[1] + (spot.p[0] - x) * 1.65 >
          best[1] + (best[0] - x) * 1.65 ? spot.p : best, p);
        crowns.set(z + 1, top);
        this.solids.push({ p, r: radius * 0.83 });
      }
    }
    for (const [x, z, size, form, tint] of layout.coral ?? []) {
      yield;
      const top = crowns.get(z);
      const p: V3 = top ? add(top, [layout.reefWall ? Math.max(0, x - top[0]) * 0.45 : 0, -0.24, 0])
        : [x, height(x, z), z];
      const color = hex(tint);
      if (form === 'branch') branchCoral(g, r, p, size, color);
      if (form === 'brain') brainCoral(g, r, p, size, color);
      if (form === 'fan') fanCoral(g, r, p, size, color);
    }
    for (const [x, z, size] of layout.sponges ?? []) {
      const p: V3 = [x, height(x, z), z];
      cup(g, r, p, size, hex('#7496af'));
      cup(g, r, add(p, [size * 0.66, -0.22, -size * 0.25]), size * 0.63, hex('#677f9e'));
    }
    for (const [x, z, stalkHeight, layer] of layout.kelp ?? []) {
      const p = crowns.get(z) ?? [x, height(x, z), z];
      kelp(p, stalkHeight, layer);
    }
  }

  counts() {
    return { plants: this.plants?.count ?? 0, terrainTriangles: (this.rocks?.count ?? 0) / 3 };
  }
  ray?: GardenRay;
  private *uploadGeo(g: Geo, heat: Float32Array, plants: number[][]): Generator<void> {
    const pos = new Float32Array(g.pos), mat = new Float32Array(g.mat);
    // Solid shelves first, then the deeper seabed. Only the last group, the fans, needs discard and alpha-to-coverage.
    const triangles = g.enhanced && g.detail < .9
      ? yield* coarserSteps(pos, g.idx, i => mat[i], i => mat[i] === MAT.fan)
      : g.idx;
    const { idx, cells } = yield* cellSteps(pos, triangles, i => !g.enhanced ? 0 : mat[i] === MAT.fan ? 2 : mat[i] === MAT.sand ? 1 : 0, 3);
    this.cells = cells; this.view.fill(0);
    if (g.enhanced) {
      this.prepareTerrain(true);
    }
    this.ray = new GardenRay(pos, idx, mat, plants);
    yield;
    if (g.n) this.rocks = mesh(this.gl, [
      { loc: 0, size: 3, data: pos },
      { loc: 1, size: 3, data: new Float32Array(g.nrm) },
      { loc: 2, size: 3, data: new Float32Array(g.col) },
      { loc: 3, size: 1, data: mat },
      { loc: 4, size: 1, data: heat },
    ], idx);
    this.hasLilyArms = plants[2].some((v,i) => i % 4 === 2 && v === 4);
    if (plants[0].length) this.plants = new Crowd(this.gl, plants.map(d => new Float32Array(d)), 4, plantBalls(plants),
      this.stageSediment && this.kelpFloor ? [strip(26, 4, 9), strip(17, 2, 22), strip(9, 2)] :
        g.enhanced && g.detail < .9 ? [strip(18, 1, 9), strip(9, 1, 20), strip(5)] : [strip(18)]);
  }

  cast(f: Frame) {
    if (!this.rocks) return;
    this.depth.use();
    applyCommon(this.gl,this.depth,f);
    this.drawRocks(f, 0, 1, 2);
    for (const patch of this.patches) { patch.look(f.viewProj, f.cam); patch.draw(); }
  }

  /** Draws the cells of these groups that the frame can see. */
  private seen: Cell[][] = [];
  private readonly view = new Float32Array(16);
  private drawRocks(f: Frame, ...groups: number[]): void {
    const gl = this.gl;
    gl.bindVertexArray(this.rocks!.vao);
    if (moved(f.viewProj, this.view)) this.seen = this.cells.map(group => inView(group, f.viewProj, f.cam));
    for (const g of groups) for (const c of this.seen[g] ?? []) gl.drawElements(gl.TRIANGLES, c.count, gl.UNSIGNED_INT, c.start * 4);
  }

  render(f: Frame, glow: number, current: V3, coverage=false): void {
    const gl = this.gl;
    const timing = this.timing?.begin() ?? false;
    this.time = f.time;
    gl.disable(gl.CULL_FACE);
    if (this.rocks) {
      const p = f.engine && this.enhanced ? this.fans! : this.stat!;
      p.use(); applyCommon(gl, p, f);
      gl.uniform1f(p.u.uGlow, glow);
      gl.uniform1f(p.u.uAbyss, Number(this.abyss));
      gl.uniform1f(p.u.uShelfLight, this.shelfLight);
      gl.uniform1f(p.u.uKelpFloor, Number(this.kelpFloor));
      gl.uniform1f(p.u.uReefNoteAge, f.time - this.reefNote);
      gl.uniform4fv(p.u.uContact, this.touch);
      gl.uniform1f(p.u.uStageSediment, this.stageSediment);
      const breath = this.stage?.id === this.builtStage?.id ? this.stage?.breath : undefined;
      let breathRadius = 0;
      if (breath) {
        const phase = (f.time - this.stageEnteredAt) % (breath.inSeconds + breath.outSeconds);
        const linear = phase <= breath.inSeconds ? phase / breath.inSeconds :
          1 - (phase - breath.inSeconds) / breath.outSeconds;
        breathRadius = 2.5 + 2.2 * linear * linear * (3 - 2 * linear);
      }
      gl.uniform1f(p.u.uSandBreath, breathRadius);
      if (f.engine && this.opaque && this.enhanced) {
        const solid=this.opaque;
        gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
        solid.use(); applyCommon(gl,solid,f);
        gl.uniform1f(solid.u.uReefNoteAge,f.time-this.reefNote);
        gl.uniform4fv(solid.u.uContact,this.touch);
        this.drawRocks(f, 0, 1);
        for (const patch of this.patches) { patch.look(f.viewProj, f.cam); patch.draw(); }
        if(coverage) gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
        p.use();
        this.drawRocks(f, 2);
      } else {
        this.drawRocks(f, 0, 1, 2);
        for (const patch of this.patches) { patch.look(f.viewProj, f.cam); patch.draw(); }
      }
    }
    if (this.plants) {
      const p = f.engine && !this.hasLilyArms && this.reefFlora ? this.reefFlora : this.flora; p.use(); applyCommon(gl, p, f);
      gl.uniform3fv(p.u.uCurrent, current);
      gl.uniform4fv(p.u.uTouch, this.touch);
      gl.uniform4fv(p.u.uHand, this.hand);
      gl.uniform4fv(p.u.uContact, this.touch);
      for (let i = 0; i < NOTE_SLOTS; i++) this.kelpAges[i] = f.time - this.kelpNotes[i];
      gl.uniform4fv(p.u.uKelpNoteAge, this.kelpAges);
      gl.uniform1f(p.u.uStageKelp, Number(Boolean(this.stageSediment)));
      gl.uniform4f(p.u.uLid, f.shore?.eye[1] ?? 0, f.shore?.slope ?? 0, Number(Boolean(f.shore)), 0);
      if (f.shore) { gl.uniform3fv(p.u.uLidEye, f.shore.eye); gl.uniform3fv(p.u.uLidAhead, f.shore.ahead); }
      gl.uniform3fv(p.u.uKelpA, this.colors.kelpA); gl.uniform3fv(p.u.uKelpB, this.colors.kelpB);
      gl.uniform3fv(p.u.uAnemA, this.colors.anemA); gl.uniform3fv(p.u.uAnemB, this.colors.anemB);
      gl.uniform1f(p.u.uGlow, glow);
      this.plants.look(f.viewProj, f.cam);
      this.plants.draw();
    }
    if (this.preview) this.stones?.render(f);
    this.timing?.end(timing);
  }

  renderStones(f: Frame, split: number): void {
    if (!this.preview) this.stones?.render(f, split);
  }

  renderPlumes(f: Frame): void {
    if (!this.plumes || !this.plumeProgram) return;
    const gl = this.gl, p = this.plumeProgram;
    p.use(); applyCommon(gl, p, f);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.depthMask(false);
    draw(gl, this.plumes, gl.TRIANGLES);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }

  free(): void {
    const gl = this.gl;
    for (const patch of this.patches) patch.free();
    this.patches.length=0;
    if (this.rocks) freeMesh(gl, this.rocks);
    if (this.plumes) freeMesh(gl, this.plumes);
    this.plants?.free();
    this.builtStage = undefined;
    this.kelpNotes.fill(-100);
    this.kelpCursor = 0;
    this.reefNote = -100;
    this.previewNotes = 0;
    this.stones?.reset();
    this.timing?.clear();
    this.solids = [];
    this.rocks = null; this.plumes = null; this.plants = null;
  }

  destroy(): void {
    this.cancelArrival();
    this.free();
    this.stones?.destroy();
    if (this.plumeProgram) this.gl.deleteProgram(this.plumeProgram.prog);
    this.gl.deleteProgram(this.depth.prog);
    if(this.opaque) this.gl.deleteProgram(this.opaque.prog);
    if(this.fans) this.gl.deleteProgram(this.fans.prog);
    if(this.stat) this.gl.deleteProgram(this.stat.prog);
    if (this.reefFlora) this.gl.deleteProgram(this.reefFlora.prog);
    this.gl.deleteProgram(this.flora.prog);
  }
}
