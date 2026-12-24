import { canSculpt, coatOf, dress, FLESH_FS, freeCoat, model, wear } from './flesh';
import { formOf } from './forms';
import { gait, Habit } from './habit-clock';
import { environmentFor } from './env-layout';
import type { Stage } from '../../core/stage';
import gardenData from '../../../../shared/garden.json';
// Sea animals: bodies lofted from the numbers in species.ts, fins cut from their outlines, and a swimmer that
// steers each animal through the water around you. Big animals are drawn one by one; school fish are instanced.
import { type GL, type Mesh, type Program, draw, freeMesh, mesh, program, update } from '../gl';
import { applyCommon, type Frame, hex } from '../frame';
import { COMMON } from '../shaders/common';
import { type V3, Rand, add, fbm3, clamp, cross, dot, len, mix, norm, scale, smooth, sub } from '../math';
import { type FinSpec, type ShellSpec, type Species, habitatShoals, SCHOOLS, SPECIES } from './species';
import { type Lives, type Voice, type Parts, roleOf, assignParts, PARTS, VOICES } from '../../core/voices';
import type { Part, LayerTrims } from '../../core/types';
import type { CastMember } from '../../core/stage';
import { type Mind, newMind, think } from './mind';
import type { SongSection } from '../../dsp/score';
import { FIGURES, Intent, Trail, arc, drift, present, dwell, storyOf, styleOf, swim } from './motion';
import { type Rows, placeOf, rowsUnder, spotOf } from './places';
import { Shy, buildOf } from './shy';
import { Pet } from './pet';
import { beside, Frolic, haste, HELLO, pick, type Guest, type Together } from './company';

// ---------------------------------------------------------------- geometry

interface Geo { pos: number[]; nrm: number[]; uv: number[]; idx: number[] }

const PART = { body: 0, tail: 1, side: 2, top: 3, tusk: 4, head: 5, shell: 6 } as const;

/** Body station at u, smoothly interpolated (Catmull-Rom) between the listed stations. */
function station(sp: Species, u: number): [number, number, number] {
  const b = sp.body;
  let i = 0;
  while (i < b.length - 2 && b[i + 1][0] < u) i++;
  const p0 = b[Math.max(0, i - 1)], p1 = b[i], p2 = b[i + 1], p3 = b[Math.min(b.length - 1, i + 2)];
  const t = clamp((u - p1[0]) / Math.max(1e-6, p2[0] - p1[0]));
  const cr = (k: number) => {
    const a = p0[k], bb = p1[k], c = p2[k], d = p3[k];
    const v = 0.5 * ((2 * bb) + (-a + c) * t + (2 * a - 5 * bb + 4 * c - d) * t * t + (-a + 3 * bb - 3 * c + d) * t * t * t);
    return Math.max(k === 3 ? -1 : 0.0005, v);
  };
  return [cr(1), cr(2), cr(3)];
}

function addBody(g: Geo, sp: Species, rings: number, radial: number): void {
  const L = sp.length, flat = sp.flat ?? 0;
  const base = g.pos.length / 3;
  for (let i = 0; i <= rings; i++) {
    // more rings near the head and tail, where the shape changes fastest
    const s = i / rings;
    const u = 0.5 - 0.5 * Math.cos(s * Math.PI);
    const [width, height, yo] = station(sp, u);
    const narrow = SCALED.has(sp.pattern) && sp.pattern!==43 && sp.pattern!==49
      ? clamp((u-.67)*4.6) : 0;
    const hw=width*(1-.26*narrow), hh=height*(1-.18*narrow);
    const x = L * (0.5 - u);
    for (let j = 0; j < radial; j++) {
      const a = (j / radial) * Math.PI * 2;
      const section = sp.section ?? 1;
      const cy = Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** section;
      const cz = Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** section;
      // Uneven tubercles on the humpback's rostrum interrupt the silhouette.
      const bumps = (sp.id === 'humpback'||sp.id==='babyHumpback') && u < .26
        ? .008 * Math.max(0, cy) ** 3 * Math.max(0, Math.cos(u * 95 + Math.cos(a * 3) * 1.8)) ** 4 : 0;
      // Preserve the thorax and taper the outer disc into a thin foil.
      const span = Math.abs(hw*cz);
      const wing = (sp.pattern===14 || sp.pattern===76 || sp.pattern===7) && u<.6;
      const thickness = wing ? .36+1.02*Math.exp(-24*span*span) : 1;
      const y = (yo + bumps + thickness*hh*cy*(cy<0 ? 1-flat*.45 : 1)) * L;
      const plates = sp.id === 'shrimp' && u > .4 ? 1 - .105 * Math.max(0, Math.cos(56 * u)) ** 8 : 1;
      const z = hw * cz * L * plates;
      g.pos.push(x, y, z); g.nrm.push(0, 0, 0); g.uv.push(u, PART.body);
    }
  }
  for (let i = 0; i < rings; i++) for (let j = 0; j < radial; j++) {
    const a = base + i * radial + j, b = base + i * radial + (j + 1) % radial;
    const c = a + radial, d = b + radial;
    g.idx.push(a, b, c, b, d, c);
  }
  // close the nose and the tail
  for (const [ring, u] of [[0, 0], [rings, 1]] as const) {
    const [, , yo] = station(sp, u);
    const tip = g.pos.length / 3;
    g.pos.push(L * (0.5 - u) + (u === 0 ? 0.004 : -0.004) * L, yo * L, 0); g.nrm.push(0, 0, 0); g.uv.push(u, PART.body);
    for (let j = 0; j < radial; j++) {
      const a = base + ring * radial + j, b = base + ring * radial + (j + 1) % radial;
      if (u === 0) g.idx.push(tip, b, a); else g.idx.push(tip, a, b);
    }
  }
  // smooth normals from the faces
  const start = base * 3;
  for (let k = 0; k < g.idx.length; k += 3) {
    const ia = g.idx[k], ib = g.idx[k + 1], ic = g.idx[k + 2];
    if (ia < base) continue;
    const pa: V3 = [g.pos[ia * 3], g.pos[ia * 3 + 1], g.pos[ia * 3 + 2]];
    const pb: V3 = [g.pos[ib * 3], g.pos[ib * 3 + 1], g.pos[ib * 3 + 2]];
    const pc: V3 = [g.pos[ic * 3], g.pos[ic * 3 + 1], g.pos[ic * 3 + 2]];
    const n = cross(sub(pb, pa), sub(pc, pa));
    for (const v of [ia, ib, ic]) { g.nrm[v * 3] += n[0]; g.nrm[v * 3 + 1] += n[1]; g.nrm[v * 3 + 2] += n[2]; }
  }
  for (let k = start; k < g.nrm.length; k += 3) {
    const n = norm([g.nrm[k], g.nrm[k + 1], g.nrm[k + 2]]);
    // normals point outward from the body's axis
    g.nrm[k] = n[0]; g.nrm[k + 1] = n[1]; g.nrm[k + 2] = n[2];
  }
}

/** Skins that draw their own eyes. */
const OWN_EYES = new Set([1, 9, 24, 30, 31, 32, 33, 34, 35, 36, 37, 38, 40, 74, 75, 56]);
/** Bony fish: scales, rayed fins, a rainbow sheen. */
const SCALED = new Set([10, 11, 20, 21, 22, 23, 43, 44, 45, 46, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59]);
/** Where the eye sits, from the shape of the head: [u, height, radius, how far round the side], in body lengths. */
function eyeOf(sp: Species): [number, number, number, number] {
  if (OWN_EYES.has(sp.pattern)) return [0, 0, 0, 0];
  if (sp.pattern === 7 || sp.pattern === 14 || sp.pattern===76) {
    if (sp.pattern===76) return [.073,.111,.014,0];
    return sp.pattern === 7 ? [0.063, 0.22, 0.017, 0] : [0.05, 0.091, 0.017, 0];
  }
  const positions: Record<string, [number, number, number]> = {
    turtle:[.058,.043,.013], dolphin: [.181, -.012, .013], humpback: [.208, -.025, .009], babyHumpback:[.19,0,.014],
    blueWhale:[.188,-.012,.009], spermWhale: [.304, -.056, .008], beluga: [.209, -.024, .012], whaleShark: [.082, .002, .008],
    narwhal: [.16, -.011, .014], mola: [.133, .016, .015],
    octopus: [.228, .077, .021], shrimp: [.091, .116, .021],
  };
  const explicit = positions[sp.id];
  const u = explicit?.[0] ?? (sp.pattern >= 20 ? .145 : sp.pattern === 8 ? .081 : .13);
  const [hw, hh, yo] = station(sp, u);
  const radius = explicit?.[2] ?? Math.min(.025, hh * .31);
  return [u, explicit?.[1] ?? yo + hh * .2, radius, hw * .49];
}

/** Adds a flat fin as a fan of triangles from its first outline point. */
function addFlat(g: Geo, pts: V3[], n: V3, u: number, part: number): void {
  const base = g.pos.length / 3;
  for (const p of pts) { g.pos.push(p[0], p[1], p[2]); g.nrm.push(n[0], n[1], n[2]); g.uv.push(u, part); }
  for (let i = 1; i < pts.length - 1; i++) g.idx.push(base, base + i, base + i + 1);
}

/** A thin cambered surface with a marked leading edge and feathered trailing edge. */
function addFinSurface(g: Geo, points: V3[], n: V3, u: number, part: number): void {
  const centre = scale(points.reduce((sum, p) => add(sum, p), [0, 0, 0] as V3), 1 / points.length);
  const span = Math.max(...points.map(p => len(sub(p, centre))));
  for (const side of [-1, 1]) {
    const base = g.pos.length / 3;
    const face = scale(n, side);
    g.pos.push(...add(centre, scale(face, span * .085)));
    g.nrm.push(...face);
    g.uv.push(u, part);
    for (const [index, point] of points.entries()) {
      g.pos.push(...point);
      g.nrm.push(...norm(add(face, scale(norm(sub(point, centre)), .46))));
      g.uv.push(u, part + (index === 0 ? .28 : .86));
    }
    for (let i = 0; i < points.length; i++) {
      const a = base + i + 1, b = base + (i + 1) % points.length + 1;
      g.idx.push(base, side === 1 ? a : b, side === 1 ? b : a);
    }
  }
}

// Loft an elliptical section between the leading and trailing edges of
// a flipper. Intermediate ribs let the outer blade flex independently.
function paddle(g: Geo, f: FinSpec, root: V3, chord: V3, span: V3, L: number, part: number, knobs=false) {
  const normal = norm(cross(chord,span));
  const shape = f.shape;
  const start = Math.max(shape[0][1],shape[shape.length-1][1]);
  const tip = Math.max(...shape.map(p=>p[1]));
  const ribs = knobs ? 32 : 14, sides = 8;
  for (let i=0; i<=ribs; i++) {
    const t = i/ribs, reach = start+(tip-start)*t;
    let fore=Infinity, aft=-Infinity;
    for (let j=1;j<shape.length;j++) {
      const [x,y]=shape[j-1], [X,Y]=shape[j];
      if (y===Y || reach<Math.min(y,Y)-1e-7 || reach>Math.max(y,Y)+1e-7) continue;
      const at=x+(X-x)*(reach-y)/(Y-y);
      fore=Math.min(fore,at);
      aft=Math.max(aft,at);
    }
    if (knobs) fore-=.009*Math.max(0,Math.sin(t*52))**2*Math.sin(t*Math.PI);
    const width=Math.max(.0008,(aft-fore)*.5);
    for (let j=0;j<sides;j++) {
      const a=j*2*Math.PI/sides, x=Math.cos(a), y=Math.sin(a);
      const p=add(root,scale(add(scale(span,reach),scale(chord,(fore+aft)*.5+width*x)),L));
      const k=g.pos.length/3, next=k+((j+1)%sides-j);
      g.pos.push(...add(p,scale(normal,L*width*.22*y)));
      g.nrm.push(...norm(add(scale(normal,y),scale(chord,.22*x))));
      g.uv.push(f.at,part+.86*t);
      if(i) g.idx.push(k-sides,k,next-sides,next-sides,k,next);
    }
  }
}

function addFin(g: Geo, sp: Species, f: FinSpec): void {
  const L = sp.length;
  const [hw, hh, yo] = station(sp, f.at);
  const x0 = L * (0.5 - f.at);
  const u = f.at;
  switch (f.kind) {
    case 'dorsal': {
      const y0 = (yo + hh * 0.9) * L;
      addFinSurface(g, f.shape.map(([a, b]) => [x0 - a * L, y0 + b * L, 0] as V3), [0, 0, 1], u, PART.top);
      break;
    }
    case 'anal': {
      const y0 = (yo - hh * 0.9) * L;
      addFinSurface(g, f.shape.map(([a, b]) => [x0 - a * L, y0 - b * L, 0] as V3), [0, 0, 1], u, PART.top);
      break;
    }
    case 'caudal':
      addFinSurface(g, f.shape.map(([a, b]) => [x0 - a * L, yo * L + b * L, 0] as V3), [0, 0, 1], 1, PART.tail);
      break;
    case 'fluke':
      for (const side of [-1, 1]) {
        if (sp.id==='humpback' || sp.id==='babyHumpback' || sp.id==='spermWhale' || sp.id==='dolphin' || sp.id==='blueWhale') {
          paddle(g,f,[x0,yo*L,0],[-1,0,0],[0,.065,side],L,PART.tail);
          continue;
        }
        const lobe = f.shape.filter(([, span]) => span >= 0);
        addFinSurface(g, lobe.map(([a, b]) => [x0 - a * L, (yo + b * .075) * L, b * L * side]), [0, 1, 0], 1, PART.tail);
      }
      break;
    case 'foil':
      addFlat(g, f.shape.map(([a, b]) => [x0 + 0.02 * L - a * L, yo * L + 0.01 * L, b * L] as V3), [0, 1, 0], u, PART.head);
      break;
    case 'pectoral':
    case 'flipper':
      for (const s of [-1, 1]) {
        const droop = f.droop ?? 0.5, sweep = f.sweep ?? 0.4;
        const out = norm([-Math.sin(sweep), -Math.sin(droop) * Math.cos(sweep), s * Math.cos(droop) * Math.cos(sweep)]);
        let back: V3 = [-1, 0, 0];
        back = norm(sub(back, scale(out, dot(back, out))));
        const o: V3 = [x0, (yo - hh * 0.3) * L, s * hw * 0.8 * L];
        if ([3,6,8,12,13,40,74,75].includes(sp.pattern)) {
          paddle(g,f,o,back,out,L,PART.side,sp.pattern===12);
          continue;
        }
        const n = norm(cross(back, out));
        addFinSurface(g, f.shape.map(([a, b]) => add(o, add(scale(back, a * L), scale(out, b * L)))), n, u, PART.side);
      }
      break;
    case 'horns':
      for (const s of [-1, 1]) {
        const o: V3 = [x0, yo * L - 0.01 * L, s * hw * 0.8 * L];
        addFlat(g, f.shape.map(([a, b]) => [o[0] - a * L, o[1] - b * 0.3 * L, o[2] + s * b * 0.4 * L] as V3), [0, 1, 0], 0, PART.head);
      }
      break;
    case 'claw': {
      // two spiny grasping arms under the head, reaching forward and curling down and back
      const length = f.shape[1][0] * L, r0 = f.shape[1][1] * L, segs = f.count ?? 12;
      const R = length / 2.6;
      for (const s of [-1, 1]) {
        const o: V3 = [x0 - 0.02 * L, (yo - hh * 0.4) * L, s * hw * 0.35 * L];
        const pts: V3[] = [];
        for (let i = 0; i <= segs; i++) {
          const th = (i / segs) * 2.6;
          pts.push([o[0] + R * Math.sin(th), o[1] - R * (1 - Math.cos(th)), o[2] + s * (i / segs) * 0.04 * L]);
        }
        addTube(g, pts, (t) => r0 * (1 - 0.65 * t) * (0.85 + 0.15 * Math.cos(t * segs * Math.PI * 2)), 0, PART.tusk, 6);
        // a spine under every segment
        for (let i = 2; i < segs; i++) {
          const p = pts[i], d = norm(sub(pts[i + 1], pts[i - 1]));
          const dn: V3 = norm(cross(d, [0, 0, s]));
          const tip = add(p, add(scale(dn, -r0 * 2.6), scale(d, -r0)));
          const nn: V3 = [0, 0, s];
          addFlat(g, [add(p, scale(d, r0 * 0.6)), tip, add(p, scale(d, -r0 * 0.6))], nn, 0, PART.tusk);
        }
      }
      break;
    }
    case 'lure': {
      const stalk: V3[] = [];
      for (let i = 0; i <= 16; i++) {
        const t = i / 16;
        stalk.push([(.23 + .44 * t) * L, (.26 + .29 * Math.sin(t * 2.84)) * L, 0]);
      }
      addTube(g, stalk, () => L*.008, 0, PART.tusk, 8);
      break;
    }
    case 'fangs':
      for (const side of [-1, 1]) for (let i = 0; i < 3; i++) {
        const x = (.455 - i*.024) * L;
        addTube(g, [[x,-.021*L,side*.017*L],[x+.009*L,(-.084+i*.011)*L,side*.016*L]],
          t => (.006 - .0055*t)*L, 0, PART.tusk, 4);
      }
      break;
    case 'cephalic':
      for (const sign of [-1, 1]) {
        // Rolled cephalic lobes have an open seam on the medial side.
        for (let i=0;i<=12;i++) for (let j=0;j<=8;j++) {
          const t=i/12, a=j*.61-2.2+t*.72;
          const radius=.034-.021*t, y=Math.sin(a), z=sign*Math.cos(a);
          const k=g.pos.length/3;
          g.pos.push(x0+t*.147*L,L*(-.012-.032*Math.sin(Math.PI*t)+radius*y),
            L*(sign*(.121+.053*t)+radius*z));
          g.nrm.push(...norm([.19,y,z]));
          g.uv.push(u,PART.head);
          if(i && j) {
            const a=k-10,b=k-9;
            if(sign>0) g.idx.push(a,b,k,a,k,k-1);
            else g.idx.push(a,k,b,a,k-1,k);
          }
        }
      }
      break;
    case 'swimmerets':
      for (const sign of [-1, 1]) for (let i = 0; i < 7; i++) {
        const u = .2 + .086 * i;
        const [width, height, centre] = station(sp, u);
        const x = .5 - u, y = centre - height * .62, z = sign * width * .71;
        const points: V3[] = [[x,y,z], [x-.02,y-.054,z*1.4], [x+.027,y-.111,z*1.7], [x+.059,y-.143,z*1.5]];
        addTube(g, points.map(pt => scale(pt,L)), t => (.009 - .006 * t) * L, u, PART.side, 4);
      }
      break;
    case 'tentacles': {
      // arms trailing forward from the head, spread in a loose cone
      const arms = sp.id === 'octopus', antennae = sp.id === 'shrimp';
      if (arms || antennae) {
        const count = arms ? 8 : 2;
        for (let k = 0; k < count; k++) {
          const angle = arms ? k * Math.PI / 4 : k * Math.PI;
          const points: V3[] = [];
          for (let i = 0; i <= (arms ? 22 : 11); i++) {
            const t = i / (arms ? 22 : 11);
            const sweep = angle + t * t * (.52 + .23 * Math.sin(k * 2.4));
            const r = arms ? .069 + .34 * Math.sin(t * 1.88) : .038 + t * .29;
            const x = x0 / L + t * (arms ? .61 + .13 * Math.sin(k * 2.4) : .68) - (arms ? .19 * t ** 5 : 0);
            const y = arms ? -.068 + r * Math.sin(sweep) * .87 - .113 * t + .07 * t ** 4 : .088 + t * .096;
            points.push(scale([x, y, r * Math.cos(sweep)], L));
          }
          const radius = (t: number) => L * (arms ? .039 * (1 - t) ** .91 + .0025 : .0075 * (1 - .9 * t));
          addTube(g, points, radius, k / count, PART.tusk, arms ? 6 : 4);
          // Small paired cups follow exactly the same vertex deformation as the arm.
          if (arms) for (let j = 3; j <= 17; j += 3) {
            const r = radius(j / 22), [x,y,z] = points[j];
            for (const side of [-1, 1]) {
              const cup: V3 = [x, y - r * .79, z + side * r * .41];
              const rim: V3[] = [];
              for (let i = 0; i < 8; i++) {
                const phase = i * Math.PI / 4;
                rim.push([cup[0] + Math.cos(phase) * r * .43, cup[1] - r * .32, cup[2] + Math.sin(phase) * r * .36]);
              }
              addTube(g, [...rim,rim[0]], () => r * .095, k / count, PART.tusk, 3);
            }
          }
        }
        break;
      }
      const n = f.count ?? 8, length = f.shape[1][0] * L, r0 = f.shape[1][1] * L;
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2;
        const o: V3 = [x0, yo * L + Math.sin(a) * hh * 0.6 * L, Math.cos(a) * hw * 0.6 * L];
        const spread = 0.35 + 0.1 * Math.sin(k * 2.3);
        const d: V3 = norm([1, Math.sin(a) * spread - 0.12, Math.cos(a) * spread]);
        const len2 = length * (0.75 + 0.25 * Math.abs(Math.sin(k * 1.7)));
        const pts: V3[] = [];
        const steps = arms ? 20 : 6;
        for (let i = 0; i <= steps; i++) {
          const t = i / steps;
          const curl = arms ? .13 * L * t * Math.sin(6 * t + a) : 0;
          pts.push(add(o, add(scale(d, t * len2), [curl, -t*t*.05*L + curl, curl * Math.cos(a)])));
        }
        addTube(g, pts, (t) => r0 * (1 - 0.85 * t), 0, PART.tusk, 4);
      }
      break;
    }
    case 'tusk': {
      const length = f.shape[1][0] * L, r = f.shape[1][1] * L;
      const base = g.pos.length / 3, sides = 6;
      const tip: V3 = [x0 + length, yo * L - 0.004 * L, 0];
      for (let j = 0; j < sides; j++) {
        const a = (j / sides) * Math.PI * 2;
        g.pos.push(x0 - 0.02 * L, yo * L + Math.sin(a) * r, Math.cos(a) * r); g.nrm.push(0, Math.sin(a), Math.cos(a)); g.uv.push(0, PART.tusk);
      }
      g.pos.push(...tip); g.nrm.push(1, 0, 0); g.uv.push(0, PART.tusk);
      for (let j = 0; j < sides; j++) g.idx.push(base + j, base + (j + 1) % sides, base + sides);
      break;
    }
  }
}

/** A tapering tube through a list of points (arms, tentacles), its rings facing along the path. */
function addTube(g: Geo, pts: V3[], radius: (t: number) => number, u: number, part: number, sides = 5): void {
  const base = g.pos.length / 3;
  for (let i = 0; i < pts.length; i++) {
    const t = i / (pts.length - 1);
    const d = norm(sub(pts[Math.min(pts.length - 1, i + 1)], pts[Math.max(0, i - 1)]));
    const a = norm(cross(d, Math.abs(d[2]) > 0.9 ? [0, 1, 0] : [0, 0, 1]));
    const b = cross(d, a);
    const r = radius(t);
    for (let j = 0; j < sides; j++) {
      const ang = (j / sides) * Math.PI * 2;
      const n = add(scale(a, Math.cos(ang)), scale(b, Math.sin(ang)));
      const q = add(pts[i], scale(n, r));
      g.pos.push(q[0], q[1], q[2]); g.nrm.push(n[0], n[1], n[2]); g.uv.push(u, part);
    }
  }
  for (let i = 0; i < pts.length - 1; i++) for (let j = 0; j < sides; j++) {
    const a = base + i * sides + j, b = base + i * sides + (j + 1) % sides;
    g.idx.push(a, a + sides, b, b, a + sides, b + sides);
  }
}

/** A coiled shell: a tube wound in a logarithmic spiral, growing a little over three times wider each turn. */
function addShell(g: Geo, sp: Species, sh: ShellSpec, detail: number): void {
  const L = sp.length;
  const turns = sh.turns, tMax = turns * Math.PI * 2, b = Math.log(3.2) / (Math.PI * 2);
  const rings = Math.round(60 + 90 * detail), sides = Math.round(10 + 8 * detail);
  const base = g.pos.length / 3;
  for (let i = 0; i <= rings; i++) {
    const th = 0.8 + (tMax - 0.8) * (i / rings);
    const k = Math.exp(b * (th - tMax));
    const r = sh.r * k, rho = r * 0.5, w = sh.width * k;
    const phi = -0.6 + (tMax - th);
    const rad: V3 = [Math.cos(phi), Math.sin(phi), 0];
    const c: V3 = [(sh.cx + rad[0] * r) * L, (sh.cy + rad[1] * r) * L, 0];
    for (let j = 0; j < sides; j++) {
      const ps = (j / sides) * Math.PI * 2;
      const q = add(c, add(scale(rad, Math.cos(ps) * rho * L), [0, 0, Math.sin(ps) * w * L]));
      const n = norm(add(scale(rad, Math.cos(ps) / rho), [0, 0, Math.sin(ps) / w]));
      g.pos.push(q[0], q[1], q[2]); g.nrm.push(n[0], n[1], n[2]); g.uv.push(0.5, PART.shell);
    }
  }
  for (let i = 0; i < rings; i++) for (let j = 0; j < sides; j++) {
    const a = base + i * sides + j, bb = base + i * sides + (j + 1) % sides;
    g.idx.push(a, bb, a + sides, bb, bb + sides, a + sides);
  }
}

function diverMesh(g: Geo, L: number): void {
  const limb = (points: V3[], radius: number[], region: number, sides=9) => {
    addTube(g, points.map(p=>scale(p,L)), t=> {
      const at = t*(radius.length-1), lo = Math.min(radius.length-2,Math.floor(at));
      return L*(radius[lo] +(radius[lo+1]-radius[lo])*(at-lo));
    }, region, PART.body, sides);
  };
  limb([[.42,.028,0],[.395,.025,0],[.354,.018,0],[.327,.005,0]], [.018,.049,.053,.018], .05, 14);
  for (const side of [-1,1]) {
    const z=side*.043;
    const frame: V3[] = [[.385,.032,z],[.376,.053,z],[.358,.05,z],[.349,.031,z],[.356,.009,z],[.378,.008,z],[.385,.032,z]];
    addTube(g,frame.map(p=>scale(p,L)),()=>L*.006,.072,PART.head,6);
  }
  limb([[.362,.006,0],[.284,0,0],[.17,0,0],[.065,0,0],[-.067,-.004,0]], [.034,.081,.08,.061,.065], .3, 15);
  for (const sign of [-1,1]) {
    const z = sign*.074;
    limb([[.273,-.011,z],[.18,-.026,z*1.56],[.104,-.042+sign*.025,z*1.93],[-.009,-.024+sign*.026,z*1.75],[-.045,-.013+sign*.021,z*1.36]], [.029,.023,.019,.015,.009], .32);
    limb([[-.034,-.012,z*1.36],[-.065,-.012,z*1.28]], [.014,.004], .46);
    limb([[-.054,-.01,z*.53],[-.158,-.022+sign*.023,z*.91],[-.246,-.01+sign*.034,z*1.15],[-.326,-.035+sign*.046,z*1.3]], [.049,.037,.027,.014], .61);
    addFinSurface(g,[[-.308,-.035,z],[-.38,-.041,z-sign*.035],[-.536,-.061,z-sign*.046],[-.57,-.068+sign*.039,z+sign*.043],[-.388,-.051,z+sign*.035]].map(v=>scale(v as V3,L)),[0,1,0],.89,PART.tail);
  }
}

const meshRadius = new WeakMap<Mesh, number>();

// Detail coordinates are in body lengths. Parts 20+ carry material and joint ids.
function anatomy(g:Geo, sp:Species, detail:number) {
  const L=sp.length, id=sp.id, tau=Math.PI*2, {sin,cos}=Math;
  const strand=(points:V3[],r:number,k:number,end=.06)=>
    addTube(g,points.map(p=>scale(p,L)),t=>L*r*(1-t+t*end),.5,k,detail>.5?6:4);
  function oval(x:number,y:number,z:number,w:number,h:number,d:number,k:number,bell=false) {
    const n=bell?(detail>.45?48:24):k===29?32:detail>.45?12:8, rows=bell?14:n/2;
    for(let i=0;i<=rows;i++) for(let j=0;j<n;j++){
      const a=j*tau/n,b=.001+i*(bell?1.73:3.139)/rows;
      const X=sin(b)*cos(a),Y=cos(b),Z=sin(b)*sin(a);
      const base=g.pos.length/3, next=base+((j+1)%n-j);
      g.pos.push(L*(x+w*X),L*(y+h*Y+(bell?.014*cos(16*a)*sin(b)**6:0)),L*(z+d*Z));
      g.nrm.push(...norm([X/w,Y/h,Z/d])); g.uv.push(.5-x,k);
      if(i) g.idx.push(base-n,next-n,base,next-n,next,base);
    }
  }
  if (id==='spermWhale') {
    // Mandible converges to a slender chin below the melon.
    strand([[.19,-.069,0],[.27,-.085,0],[.36,-.087,0],[.438,-.082,0],[.463,-.076,0]],.037,0,.39);
    oval(.46,-.076,0,.018,.015,.015,0);
    for (let k=0;k<6;k++) {
      const u=.73+.031*k, [,h,y]=station(sp,u);
      oval(.5-u,y+h*.93,0,.021-k*.001,.013-k*.0013,.012-k*.001,0);
    }
  }
  if (id==='humpback') {
    for (const side of [-1,0,1]) for (let i=0;i<6;i++) {
      const u=.023+i*.033+.008*Math.abs(side);
      const [w,h,y]=station(sp,u);
      oval(.5-u,y+h*(side===0?.97:.61),w*side*.79,.007,.007,.008,0);
    }
  }
  if(id==='jelly'||id==='anemone'){
    const jelly=id==='jelly';
    if(jelly) {
      oval(0,.12,0,.355,.203,.355,20,true);
      for(let k=0;k<4;k++){
        const a=k*tau/4;
        strand(Array.from({length:20},(_,j)=>{
          const b=a+.42+j*.28;
          return [.102*cos(a)+.069*cos(b),.22+.014*sin(b-a),.102*sin(a)+.069*sin(b)];
        }),.009,23,1);
      }
    }
    else oval(0,-.21,0,.34,.2,.34,21);
    for(let j=0;j<(detail>.45?32:16);j++){
      const a=j*2.4, oral=j<4,r=jelly?(oral?.066:.344):.045+.27*j/32;
      const points:V3[]=Array.from({length:23},(_,i)=>{
        const t=i/22, q=r+t*.04*sin(8*t+a)+(jelly?(oral?.013*sin(31*t+a):-.04*t):.12*t);
        return [q*cos(a)+t*.035*sin(a+11*t),jelly?.092-t*(oral?.45+.08*sin(a):.38+.165*sin(a)):-.16+t*(.58-.6*r+.05*sin(a)),q*sin(a)];
      });
      strand(points,jelly?(oral?.029:.003):.026,oral?21:22,jelly?.12:.61);
      if(!jelly) oval(...points[22],.022,.03,.022,23);
    }
    return true;
  }
  if(id==='combJelly'){
    oval(0,0,0,.295,.49,.295,29);
    // Eight meridional combs. The moving light is evaluated on their actual curved ridges.
    for(let i=0;i<8;i++){
      const a=i*tau/8;
      const row=Array.from({length:25},(_,j):V3=>{
        const b=.24+j*(Math.PI-.48)/24;
        return [.297*sin(b)*cos(a),.49*cos(b),.297*sin(b)*sin(a)];
      });
      strand(row,.008,30,1);
    }
    return true;
  }
  if(id==='siphonophore'){
    const spine:V3[]=[];
    for(let i=0;i<40;i++){
      const t=i/39,x=.51-t,y=.12*sin(t*4.4),z=.09*cos(t*4.4),r=.039-.025*t;
      spine.push([x,y,z]);
      oval(x,y,z,r*.74,r,r,23);
      for(const sign of [-1,1]) {
        oval(x-.009,y-r*.64,z+sign*r,r*.51,r*1.26,r*.62,21);
        strand([[x,y,z],[x-.015,y-.05,z+sign*r],[x-.04,y-.1,z+sign*r],[x-.12,y-.18+.054*sin(i),z]],.0024,22);
      }
    }
    strand(spine,.009,20); return true;
  }
  if(id==='fireflySquid'){
    for(let j=0;j<10;j++){
      const a=tau*j/10;
      strand(Array.from({length:9},(_,i)=>[-.12-i*(j<2?.056:.038),(.04+i*.009)*sin(a+i*.14),.065*cos(a+i*.16)]),.015,21);
    }
    for(const side of [-1,1]){
      oval(-.086,.01,side*.066,.046,.044,.031,24);
      const fin:V3[]=Array.from({length:17},(_,i)=>{
        const t=i/16,q=Math.sin(t*Math.PI);
        return [.49-.4*t,.098*q,.202*side*q**.84];
      });
      addFinSurface(g,fin.map(p=>scale(p,L)),[0,1,0],.2,PART.side);
    }
  }
  if(id==='rockfish') for(let j=0;j<11;j++){
    const x=.32-j*.04;
    strand([[x,.086,0],[x-.038,.26+.027*sin(j)-.008*j,0]],.016,21);
  }
  if(id==='angler'){
    oval(.67,.346,0,.047,.055,.047,4);
    // Recessed throat and two jutting arcs of mandible.
    oval(.478,-.053,0,.13,.206,.21,25);
    const lip:V3[]=[];
    for(let j=0;j<28;j++){
      const a=tau*j/28,b=.175*cos(a),c=.197*sin(a);
      const x=.484+.153*Math.abs(cos(a))-.22*b;
      lip.push([x,b-.05,c]);
      strand([[x,b-.05,c],[x+.016,b*.8-.05,.96*c],[x-.014,b*(.26+.27*sin(j*7))-.05,.84*c]],.009,26);

    }
    strand([...lip,lip[0]],.025,21,1);
    for(const sign of [-1,1]){
      const side=lip.slice(sign===1?0:14,sign===1?15:28);
      addFinSurface(g,[[.286,-.064,.231*sign] as V3,...side].map(p=>scale(p,L)),[0,0,sign],.12,21);
    }
    for(let i=0;i<27;i++) oval(.18+.13*sin(i*5),.03+.28*cos(i*2.4),.246*sin(i*2.4),.025,.032,.036,21);
  }
  if(['seal','seaLion','seaOtter'].includes(id)){
    const ot=id==='seaOtter', y=ot?.14:id==='seaLion'?.008:0;
    for(const side of [-1,1]){
      // Set sockets into the widest head ring so the eyes follow the cheek.
      const eye=ot?.047:id==='seaLion'?.092:.073;
      const [w,h,mid]=station(sp,eye);
      const z=w*(ot?.83:.87);
      oval(.5-eye,mid+h*.37,side*z,.017,.018,.014,24);
      if (ot) {
        strand([[.506,y-.009,0],[.504,y-.016,.015*side],[.5,y-.017,.028*side],
          [.494,y-.015,.044*side]],.0024,25,.41);
      }
      if(id==='seaLion') oval(.336,.061,.069*side,.024,.011,.009,21);
      oval(.479,y+.001,(ot?.032:.024)*side,.032,ot?.033:.029,ot?.041:.032,26);
      if(ot) oval(.348,y+.012,side*.095,.016,.018,.012,21);
      if(ot){
        const lift=side*.009;
        strand([[.217,.026,.07*side],[.183,.057,.093*side],[.161,.096,.094*side],
          [.154,.115,.078*side],[.164,.126,.06*side],[.186,.127+lift,.043*side]],.037,27,.55);
        oval(.19,.129+lift,.043*side,.041,.026,.034,27);
        for(let j=0;j<4;j++) oval(.216,.131+lift,.026*side+j*.011*side,.016-.001*j,.009,.007,27);
      }
      for(let j=0;j<9;j++) {
        const root=y+.014-.003*j, tip=.036-.01*j;
        strand([[.494,root,.043*side],[.506,root+tip*.16,.073*side],
          [.504-j*.003,root+tip*.58,.102*side],[.475-.007*j,root+tip,.132*side]],.00135,32,.12);
      }
    }
    // Broad, flattened nasal plane inset between the two whisker pads.
    oval(.502,y+.021,0,.011,ot?.018:.014,ot?.036:.024,31);
    for(const side of [-1,1]) oval(.511,y+.023,side*.01,.003,.006,.003,25);
    // Carry the muscular tail beyond the rear paws.
    if(ot) strand([[-.405,-.05,0],[-.466,-.061,0],[-.522,-.075,0],
      [-.602,-.094,0],[-.669,-.106,0],[-.71,-.107,0]],.031,28,.11);
  }
  return false;
}

export function buildCreature(gl: GL, sp: Species, detail: number): Mesh {
  const g: Geo = { pos: [], nrm: [], uv: [], idx: [] };
  const props=['dolphin','seaLion','seaOtter','batRay','parrotfish','humpback'].includes(sp.id);
  if (anatomy(g,sp,detail)) { /* complete radial body */ }
  else if (sp.id === 'freediver') diverMesh(g, sp.length);
  else {
    const profile = sp.id==='humpback' || sp.id==='spermWhale' || sp.id==='dolphin' || [7,8,14,40,74,75,76].includes(sp.pattern);
    addBody(g, sp, Math.round(14 + (profile ? 41 : 18) * detail)-Number(props), Math.round(8 + (profile ? 16 : 10) * detail));
    for (const f of sp.fins) {
      addFin(g, sp, f);
    }
  }
  
  // Reuse one body ring's triangle budget. Each indexed quad has a
  // local corner in xy and its place along the strand or plume in z.
  if(props){
    for(let i=0;i<8;i++){
      const base=g.pos.length/3;
      for(const [x,y] of [[-1,-1],[1,-1],[-1,1],[1,1]]){
        g.pos.push(x*.01*sp.length,y*.01*sp.length,i*.01*sp.length);
        g.nrm.push(0,0,1); g.uv.push(.5,35);
      }
      g.idx.push(base,base+1,base+2,base+2,base+1,base+3);
    }
  }
  if (sp.id === 'mola') for (let i=0;i<g.pos.length;i+=3) {
    g.pos[i] *= .83;
    g.nrm[i] /= .83;
  }
  if (SCALED.has(sp.pattern) && sp.pattern !== 10 && sp.pattern !== 56) {
    const paired: [number, number][] = [[0,0],[.022,.036],[.069,.107],[.095,.085],[.072,.017],[.047,0]];
    if (!sp.fins.some(f => f.kind === 'pectoral')) addFin(g, sp, {kind:'pectoral', at:.27, shape:paired});
    addFin(g, sp, {kind:'pectoral', at:.52, droop:1.03, sweep:.59, shape:paired.map(([x,y])=>[x*.72,y*.64])});
  }
  if (sp.shell) addShell(g, sp, sp.shell, detail);
  const result = mesh(gl, [
    { loc: 0, size: 3, data: new Float32Array(g.pos) },
    { loc: 1, size: 3, data: new Float32Array(g.nrm) },
    { loc: 2, size: 2, data: new Float32Array(g.uv) },
  ], new Uint32Array(g.idx));
  let radius = 0;
  for (let i=0;i<g.pos.length;i+=3) radius = Math.max(radius,Math.hypot(g.pos[i],g.pos[i+1],g.pos[i+2]));
  meshRadius.set(result,radius * 1.11);
  return result;
}

// ---------------------------------------------------------------- shaders

export const VS = (school: boolean, skin = false) => `#version 300 es
${school ? '#define SCHOOL' : ''}
${skin ? '#define FLESH' : ''}
${COMMON}
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNrm;
layout(location = 2) in vec2 aUv;
#ifdef FLESH
layout(location = 3) in vec3 aSkin;
out vec3 vSkin; out vec3 vAhead, vAbove, vAside;
#endif
#ifdef SCHOOL
layout(location = 4) in vec4 iPos;
layout(location = 5) in vec4 iDir;
layout(location = 6) in vec4 iCol;
#else
uniform mat4 uModel;
uniform float uPhase;
uniform vec2 uMember;
uniform float uBend;
#endif
uniform mat4 uViewProj;
uniform highp int uPattern;
uniform vec3 uHabit;
uniform float uLen;
uniform vec4 uSwim;
uniform float uReach;
out vec3 vLp;
out vec3 vLn;
out vec3 vWp;
out vec3 vN;
out vec2 vUv;
out float vFinEdge;
out float vVar;
out vec2 vMember;
uniform float uClock;
uniform float uGhost;

uniform vec3 uAction;
uniform float uFish;
vec3 localN;
vec3 swim(vec3 p, float u, float part, float t, float bend) {
  localN=aNrm;
  float stroke=uAction.x;
  float hold=uHabit.x, feed=uHabit.y, age=uHabit.z;
  if(uPattern==2){
    float jaw=feed*(1.-smoothstep(.0,.16,u));
    p.y+=uLen*jaw*(.035*tanh((p.y/uLen+.016)*140.)-.018);
  }
  if(uPattern==75 && part==27.){
    float paw=smoothstep(.06,.13,p.y/uLen);
    p.y+=uLen*paw*feed*(.019+.018*sin(5.*age));
    p.z*=1.-paw*feed*.33;
  }
  if(uPattern==11 && part==3.) p.y*=1.+hold*.45;
  if(uPattern==53 && part==2.) stroke=max(stroke,hold);
  if(uPattern==42 && part==4.){
    float tip=smoothstep(.23,.64,p.x/uLen);
    p.y+=uLen*hold*tip*.058*sin(3.*age);
    p.z+=uLen*hold*tip*.082*cos(2.*age);
  }
  if(uPattern==53 && part==2.){
    float span=smoothstep(.08,.52,abs(p.z/uLen));
    p.y+=uLen*span*(.043+.12*stroke);
    p.z*=1.-.24*span*(1.-stroke);
  }
  if(uPattern==2) p.z+=stroke*uLen*.13*u*u;
  if(uPattern==40 || uPattern==74 || uPattern==75) u=clamp(.5-p.x/uLen,0.,1.);
  if(uPattern==75 && part==27.) p.x+=.021*uLen*stroke*smoothstep(.055,.13,p.y/uLen);
  if(uPattern==11 && part==3.) p.y*=1.+.4*stroke;
  if(uPattern==10 && part==3.) p.z+=p.y*.43*stroke;
  vec3 q=p/uLen;
#ifndef SCHOOL
  if(uPattern==7 || uPattern==14 || uPattern==76) {
    // Integrate the changing tangent across the span, preserving wing length.
    // Avoid the hard centre crease that adding abs(z) to y produces on a stroke.
    float radius=abs(p.z);
    float phase=t*uSwim.y*6.2831853;
    vec2 yz=vec2(0.), chordSlope=vec2(0.), tangent=vec2(0.);
    float lag=uPattern==7 ? 3.35 : 4.3;
    float amplitude=((uPattern==7 ? .69 : .79)+.16*stroke)*uReach;
    for(int j=0;j<5;j++) {
      float s=radius*(float(j)+.5)/5./uLen;
      float travel=phase-(uPattern==7 ? 2.32 : 2.75)*s-lag*u;
      float flex=smoothstep(.09,uPattern==7 ? .46 : .34,s);
      float theta=flex*(amplitude*sin(travel)+.08);
      tangent=vec2(sin(theta),cos(theta));
      yz+=tangent;
      chordSlope+=vec2(tangent.y,-tangent.x)*(amplitude*flex*cos(travel));
    }
    // Transport normals by the inverse transpose of the local shear.
    // The span derivative is the tangent at the integration limit.
    localN.z=(aNrm.z-sign(p.z)*tangent.x*aNrm.y)/max(.32,tangent.y);
    localN.x-=dot(localN.yz,chordSlope*vec2(radius,p.z))*.2*lag/uLen;
    p.y+=radius*yz.x*.2;
    p.z*=yz.y*.2;
    p.z+=bend*p.x*p.x/uLen;
    return p;
  }
  if (uPattern==70) {
    // Fast squeeze travels down the bell. The skirt opens slowly on refill.
    float lag=max(0.,.115-q.y);
    float cycle=fract(.37*t-.48*lag-.27*length(q.xz));
    float squeeze=smoothstep(0.,.19,cycle)*(1.-smoothstep(.19,.82,cycle));
    float edge=smoothstep(.02,.34,length(q.xz));
    q.xz*=1.-(.115+.176*edge)*squeeze*uReach+.026*cos(6.283*cycle);
    q.y+=squeeze*(.28*(q.y-.12)-.024*edge)*exp(-lag*7.);
    q.x+=lag*(.23*sin(2.32*t-8.*lag+q.z)+.12*sin(11.*lag+q.z*6.));
    q.z+=lag*.135*cos(t*1.95-7.*lag+q.x*6.);
    if(part==21.) q.z+=.013*sin(q.y*77.+t*2.);
    return q*uLen;
  }
  if(uPattern==72){
    float lag=max(.0,.12-q.y), pulse=sin(t*2.6-lag*6.);
    float fold=feed*smoothstep(-.17,.28,q.y);
    q.xz*=1.-.44*fold;
    q.y-=.24*fold;
    q.xz*=1.+.105*pulse*uReach+.32*stroke;
    q.y+=stroke*.046;
    q.y+=.038*pulse*uReach;
    q.x+=lag*.17*sin(t*2.-lag*7.+q.z);
    if(part==21.) q.z+=.016*sin(q.y*94.+t*3.);
    return q*uLen;
  }
  if(uPattern==77){
    p.xz*=1.+.026*uReach*sin(t*2.-q.y*4.)+.04*stroke;
    return p;
  }
  if(uPattern==71){
    q.y+=feed*.38*min(q.y,0.);
    q.y+=.06*uReach*sin(t*.8+q.x*4.6);
    q.z+=.08*cos(t*.6+q.x*3.8);
    return q*uLen;
  }
#endif
  if(uPattern==42 && part==4.) p.z+=.1*sin(t*2.)*smoothstep(.22,.68,q.x);
  if(uPattern==73) return p+uLen*vec3(0.,.051*uReach*sin(t*4.+q.x*17.)*smoothstep(.1,.56,-q.x),0.);
  float style = uSwim.x;
  float A = uSwim.z * uLen * 1.22;
  float ph = t * uSwim.y * 6.2831853;
#ifndef SCHOOL
  // Otariids sweep the paired foreflippers. Phocids scull from the hips.
  if(uPattern==74 && part==2. && u<.66){
    // Rotate the blade around its shoulder instead of shortening the tip.
    float arm=max(.0,abs(q.z)-.075);
    float reach=smoothstep(.0,.18,arm);
    float beat=ph+.6-arm*2.65;
    float sweep=reach*uReach*(.54+.12*stroke)*sin(beat);
    float pitch=sign(q.z)*reach*(.14+.52*cos(beat));
    vec3 joint=vec3(.207,-.019,sign(q.z)*.075);
    vec3 blade=q-joint;
    mat2 azimuth=mat2(cos(sweep),-sin(sweep),sin(sweep),cos(sweep));
    mat2 roll=mat2(cos(pitch),-sin(pitch),sin(pitch),cos(pitch));
    blade.xy=azimuth*blade.xy;
    blade.yz=roll*blade.yz;
    localN.xy=azimuth*localN.xy;
    localN.yz=roll*localN.yz;
    p=uLen*(joint+blade);
  }
  if(uPattern==40 || uPattern==74 || uPattern==75){
    float drive=uReach*(.49+.31*cos(.43*ph)+.3*stroke);
    float hip=smoothstep(.38,1.,u);
    p.z+=uLen*hip*sin(ph-u*4.)*(uPattern==40?.138:.036)*drive;
    if (uPattern==75) {
      float trail=max(0.,.5-q.x-.69);
      p.y+=uLen*trail*.13*sin(ph-6.*trail+q.z*9.);
      p.z+=uLen*trail*.084*cos(ph-8.*trail);
      return p+vec3(0.,0.,bend*p.x*p.x/uLen);
    }
    if (uPattern==74) return p+vec3(0.,0.,bend*p.x*p.x/uLen);
    if (uPattern==40) {
      if (part==2.) p.y+=uLen*(q.x<0.?.033*hip:.37*max(.0,abs(q.z)-.09))*sin(ph+q.z*9.);
      p.z+=bend*p.x*p.x/uLen;
      return p;
    }
  }
  if (uPattern==8) {
    if (part==2.) {
      // Paired downstroke, then feather the blade on the recovery.
      // Lateral and vertical sweeps trace two lobes about each shoulder.
      float reach=max(0.,abs(q.z)-.125);
      float cycle=ph-.93*reach;
      if (u<.5) {
        float angle=uReach*(.73+.13*stroke)*sin(cycle);
        float sweep=.44*sin(2.*cycle+.17)-.09;
        float pitch=cos(cycle)*.44*(q.x-.2+.47*reach);
        float feather=smoothstep(0.,.12,reach);
        localN.x-=.44*cos(cycle)*feather*aNrm.y;
        localN.z=(aNrm.z-sign(q.z)*feather*(sweep*localN.x+sin(angle)*localN.y))/(cos(angle)*cos(sweep));
        p.y+=uLen*(reach*sin(angle)+pitch*feather);
        p.x+=uLen*reach*sweep;
        p.z+=sign(q.z)*uLen*reach*(cos(angle)*cos(sweep)-1.);
      } else {
        p.y+=uLen*reach*.18*sin(cycle-1.8);
        p.x-=uLen*reach*.18;
      }
    }
    return p;
  }
  if (uPattern==12 || uPattern==13 || uPattern==3 || uPattern==6) {
    // Pitch travels from the peduncle into the lobes, with a pause
    // between bursts. Keep the skull still and flipper roots attached.
    float station=clamp(.5-q.x,0.,1.2);
    float drive=.32+.68*smoothstep(-.68,.22,cos(ph*.41))+.2*stroke;
    float tail=max(0.,(station-.22)/.78);
    float wave=ph-station*uSwim.w;
    float lift=sin(wave)+.14*sin(2.*wave);
    float derivative=2.*tail*lift/.78-tail*tail*uSwim.w*(cos(wave)+.28*cos(2.*wave));
    localN.x+=aNrm.y*derivative*uSwim.z*1.22*drive;
    p.y+=A*drive*tail*tail*lift;
    if (part==2.) {
      float reach=max(abs(q.z)-.075,0.);
      float rake=.25*sin(.56*ph-3.*reach)+.19*stroke;
      localN.z-=aNrm.y*sign(q.z)*(rake-.75*reach*cos(.56*ph-3.*reach));
      p.y+=uLen*reach*rake;
    }
    p.z+=bend*p.x*p.x/uLen;
    return p;
  }
#endif
  if (uFish>.5 && (style==1. || style==3.)) {
    // Body and fin vertices sample the same wave by physical position.
    // Its derivative shears normals with the peduncle, including instanced fish.
    float x=clamp(.5-q.x,0.,1.25);
    float along=max(0.,x-.135);
    float power=uSwim.z*(.84+.16*cos(.39*ph)+.36*stroke);
    float angle=ph-x*uSwim.w;
    float amplitude=power*along*along;
    p.z+=uLen*amplitude*sin(angle);
    localN.x+=aNrm.z*(2.*power*along*sin(angle)-amplitude*uSwim.w*cos(angle));
    if (part==2.) {
      float reach=max(0.,abs(q.z)-.05);
      p.y+=uLen*reach*.43*sin(ph-2.*reach);
      p.x+=uLen*reach*.23*cos(ph);
    }
    return p+vec3(0.,0.,bend*p.x*p.x/uLen);
  }
  float env = 0.1 + 0.9 * u * u;
#ifndef SCHOOL
  if (part > 0.5 && part < 1.5) env = 1.0;
#endif
  float w = sin(ph - u * uSwim.w) * env * A;
  if (uPattern == 41 && part == 4.0) {
    float reach = max(0.0, p.x / uLen - .47);
    float travel = ph - reach * 14.0 + u * 12.2 + sin(u * 26.0) * .82 + atan(p.z,p.y) * .46;
    p.y += uLen * .30 * reach * sin(travel);
    p.z += uLen * .2 * reach * cos(travel + .6);
    return p;
  }
  if (uPattern == 47 && part == 2.0) p.x += sin(ph * 1.6 - u * 23.0) * max(0.0,-p.y) * .28;
  if (style < 0.5) {
    p.y += w;
    if (part == 1.0) p.y += sin(ph - uSwim.w + .8) * (p.x + .45 * uLen) * .46;
  }
  else if (style < 1.5) p.z += w;
  else if (style < 2.5) {
    float span = clamp(abs(p.z) / (uLen * 0.9), 0.0, 1.6);
    p.y += sin(ph - u * uSwim.w - span * 0.9) * A * 1.3 * pow(span, 1.5);
    p.y += (abs(p.z) < uLen * 0.06 ? 1.0 : 0.0) * sin(ph * 2.0 - u * 6.0) * uLen * 0.01 * u;
  } else if (style < 3.5) {
    if (part > 1.5 && part < 2.5) {
      float front = step(0.0, p.x);
      float reach = abs(p.z) / uLen;
      float strokePhase=ph + (uPattern==8 && p.z<0. ? 3.14159 : 0.);
      float s = sin(strokePhase + (1.0 - front) * 1.4);
      p.y += s * reach * uLen * (front * 0.55 + (1.0 - front) * 0.25);
      p.x += cos(strokePhase) * reach * uLen * 0.25 * front;
    }
    p.y += sin(ph + 1.0) * uLen * 0.008;
  } else {
    if (part > 2.5 && part < 3.5) p.z += sin(ph) * abs(p.y) * 0.45;
    if (part > 3.5 && part < 4.5) {
      float reach = max(0.0, p.x / uLen - 0.45);
      p.y += sin(ph * 1.7 - p.x / uLen * 14.0) * uLen * 0.22 * reach * reach;
      p.z += cos(ph * 1.3 - p.x / uLen * 11.0 + p.z * 9.0) * uLen * 0.14 * reach * reach;
    }
    // drifters pulse: a slow swell, like a cell breathing or a shell jetting
    float pulse = 1.0 + sin(ph * 0.5) * 0.03 * step(part, 0.5);
    p.yz *= pulse;
    p.z += sin(ph * 0.3 - u * 2.0) * uLen * 0.01;
  }
  if (part > 1.5 && part < 2.5 && style < 1.5) p.y += sin(ph * 0.5 + 1.0) * abs(p.z) * 0.24;
  p.z += bend * p.x * p.x / uLen;
  return p;
}

void main() {
  float u = aUv.x, part = floor(aUv.y);
#ifdef SCHOOL
  vec3 f = normalize(iDir.xyz);
  vec3 up = normalize(vec3(0.0, 1.0, 0.0) - f * f.y);
  vec3 side = cross(f, up);
  // A lone muted glint must still be legible as a finger target.
  // A fish that is not out takes no room, and casts no shadow.
  float s = iPos.w * (1.0 + 1.35 * uGhost);
#ifdef FLESH
  // It comes from far away, small and whole: a see-through one would leave a dark hole in the haze.
  s *= smoothstep(.02, .7, iCol.w);
#else
  s *= step(.02, iCol.w);
#endif
  vec3 lp = swim(aPos, clamp(0.5 - aPos.x / uLen, 0.0, 1.0), part, uClock * iCol.z + iDir.w, iCol.y);
  vec3 wp = iPos.xyz + (f * lp.x + up * lp.y + side * lp.z) * s;
  vN = normalize(f * localN.x + up * localN.y + side * localN.z);
  vVar = iCol.x;
  vMember = vec2(iCol.w, float(gl_InstanceID));
#ifdef FLESH
  vMember.x = 1.;
  vAhead=f; vAbove=up; vAside=side;
#endif
#else
  vec3 lp = swim(aPos, u, part, uClock + uPhase, uBend);
  if(part==35.){
    vec2 corner=aPos.xy*100./uLen;
    float i=round(aPos.z*100./uLen), age=uHabit.z;
    float k=uHabit.y, t=fract(i*.382+age*.37);
    float size=k*(.012+.009*sin(i*4.));
    vec3 at=vec3(.48-.16*t,.04+.43*t,.05*sin(i*4.));
    if(uPattern==12) at+=vec3(-.18,.06,0.);
    if(uPattern==43 || uPattern==76){
      float ray=float(uPattern==76);
      at=vec3(mix(-.21,.26,ray)-.28*t,-.1-.08*t,(.1+.21*ray)*sin(i*3.7));
      size=k*(.014+.044*t);
    }
    lp=at+size*vec3(corner,corner.x*.66);
    if(uPattern==3){
      float s=(i+.5+.5*corner.x)/8.;
      lp=vec3(.49-.31*s,.012+.09*sin(4.*s+age*1.6)*s+.022*corner.y*uHabit.x,
        .03+.14*s+.045*cos(6.*s+age)*s);
    }
    if(uPattern==75){
      float leaf=i<4.?-1.:1., a=(mod(i,4.)+.5+.5*corner.x)*.7854;
      float r=.035*(corner.y+1.)*uHabit.x;
      lp=vec3(.2+r*cos(a),.153+r*sin(a)+k*(.019+.018*sin(5.*age)),
         leaf*r*sin(a)*(.28+.76*smoothstep(5.,7.,age)));
    }
    lp*=uLen;
    if(uHabit.x<=0.) lp=vec3(0.);
  }
  vec3 wp = (uModel * vec4(lp, 1.0)).xyz;
  vN = normalize(mat3(uModel) * localN);
  vVar = 0.0;
  vMember = uMember;
#ifdef FLESH
  vAhead=normalize(uModel[0].xyz); vAbove=normalize(uModel[1].xyz); vAside=normalize(uModel[2].xyz);
#endif
#endif
#ifdef FLESH
  vSkin=aSkin;
#endif
  vLp = aPos / uLen;
  vLn = aNrm;
  vWp = wp;
  vUv = vec2(aUv.x, part);
  vFinEdge = fract(aUv.y);
  gl_Position = uViewProj * vec4(wp, 1.0);
}`;

const FS = `#version 300 es
${COMMON}
uniform vec3 uTopC;
uniform vec3 uBellyC;
uniform vec3 uAccentC;
uniform highp int uPattern;
uniform vec3 uHabit;
uniform float uGlow;
uniform float uShine;
uniform float uMouth;   // height of the lips, in body lengths
uniform vec4 uEye;   // u, height, radius, how far round the side (body lengths); radius 0 = draws its own or none
uniform float uFish; // 1 for scaled bony fish: scales, rayed see-through fins, a rainbow sheen
in vec3 vLp;
in vec3 vLn;
in vec3 vWp;
in vec3 vN;
in vec2 vUv;
in float vFinEdge;
in float vVar;
in vec2 vMember;
uniform float uBrightness;
uniform vec3 uMusic;
uniform vec3 uAction;
uniform float uGhost;
out vec4 outColor;

vec2 cells(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  float d1 = 9.0, d2 = 9.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(float(x), float(y));
    vec2 o = hash2(i + g) * 0.8 + 0.1;
    float d = length(g + o - f);
    if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) { d2 = d; }
  }
  return vec2(d1, d2);
}
float spot(vec2 p, float r) {
  // Centres stay .1 inside their cell and r never exceeds .3.
  // Only the nearest corner's four cells can possibly reach this pixel.
  vec2 corner=floor(p+.5), f=p-corner;
  float best=1.;
  for (int y=-1;y<=0;y++) for(int x=-1;x<=0;x++) {
    vec2 offset=vec2(x,y);
    vec2 d=offset+.8*hash2(corner+offset)+.1-f;
    best=min(best,dot(d,d));
  }
  return 1.-smoothstep(.75*r,r,sqrt(best));
}

vec3 skin(vec3 lp, vec3 ln, float u, float part, out float emit, out float shine) {
  emit = 0.0;
  shine = uShine;
  float up = ln.y;
  float shade = smoothstep(-0.3, 0.35, up + lp.y * 3.0);
  vec3 c = mix(uBellyC, uTopC, shade);
  int p = uPattern;
  if (p == 40 || p == 41) {
    float flecks = smoothstep(0.55, 0.74, vnoise(lp * 28.0));
    c = mix(c, uAccentC, flecks * 0.6);
    if (p == 40) shine=.09;
    if (p == 40 && part == 4.0) c = vec3(.52,.46,.35);
    if (p == 41 && part == 4.0) {
      float cup = smoothstep(.56,.95,cos(lp.x * 154.0 + u * 2.0)) * smoothstep(.05,.82,-ln.y);
      float well = smoothstep(.86,.99,cos(lp.x * 154.0 + u * 2.0));
      c = mix(c,uBellyC,cup * .76) * (1.0 - cup * well * .38);
    }
  } else if (p == 42) {
    if (part == 4.0) emit = 4.0 * smoothstep(0.56, 0.63, lp.x);
    else c += uAccentC * spot(lp.xy * 14.0, 0.12) * 0.35;
  } else if (p >= 48 && p <= 59) {
    float stripe = abs(lp.y + .012*sin(u*14.0));
    if (p == 48) {
      c = mix(uTopC * .58,uTopC,smoothstep(.025,.065,abs(lp.y + .036 * sin(u*7.0))));
      c = mix(c,uAccentC,smoothstep(.78,.94,u));
    } else if (p == 49) {
      float band = min(abs(u-.21+.43*lp.y),min(abs(u-.52-.26*lp.y),abs(u-.82)));
      c = mix(uTopC,vec3(.023,.018,.015),1.0-smoothstep(.044,.061,band));
      c = mix(c,uAccentC,1.0-smoothstep(.028,.043,band));
    } else if (p == 50) {
      c *= .85 + .19 * sin(u*75.0 + lp.y*23.0);
      c = mix(c,uAccentC,1.0-smoothstep(.024,.041,abs(u-.129+lp.y*.29)));
    } else if (p == 51) {
      float band = abs(sin(u*13.3+lp.y*.74));
      c = mix(c,uAccentC,smoothstep(.76,.92,band)*.91);
    } else if (p == 52) {
      if (lp.y < .02) c = mix(c,uBellyC,.28);
      c = mix(c,uAccentC,(1.0-smoothstep(.006,.026,stripe))*.66);
    } else if (p == 53) {
      c = mix(c,uAccentC,(1.0-smoothstep(.008,.035,stripe))*.55);
      shine = .86;
    } else if (p == 54 || p == 56) {
      c = mix(c,uAccentC,smoothstep(.49,.69,vnoise(lp*38.0))*.64);
      if (p == 56) {
        float eyes = min(length(lp.xz-vec2(.345,.074)),length(lp.xz-vec2(.31,-.036)));
        c = mix(c,vec3(.016,.02,.017),(1.0-smoothstep(.021,.031,eyes))*step(.15,ln.y));
      }
    } else if (p == 55) {
      float bars = smoothstep(.59,.88,sin(u*91.0+lp.y*29.0+sin(u*19.0+lp.y*38.0)));
      c = mix(c,uAccentC,bars*smoothstep(-.012,.039,lp.y)*.73);
    } else if (p == 57) {
      c = mix(c,uAccentC,spot(lp.xy*26.0,.155)*.65);
    } else if (p == 58) {
      float lamps = smoothstep(.77,.96,cos(u*75.0));
      emit = lamps*(1.0-smoothstep(.004,.017,abs(lp.y+.03)))*step(.24,u)*step(u,.84)*.75;
      if (part == 4.0) c = mix(uBellyC,vec3(.64,.58,.45),.52);
    } else {
      c = mix(c,uAccentC,(1.0-smoothstep(.08,.21,abs(u-.12)))*smoothstep(.025,.07,lp.y));
    }
  } else if (p == 47) {
    float seam = smoothstep(.78,.98,cos(56.0 * u + lp.y * 10.0)) * smoothstep(.32,.49,u);
    c *= (1.0 - seam * .58) * (.91 + .14 * vnoise(lp * 38.0));
    if (part > .5) c = mix(uTopC,uBellyC,.55);
    shine = .48;
  } else if (p >= 43 && p <= 46) {
    float band = abs(sin(u * 10.0 + lp.y * 1.8));
    if (p == 43) c = mix(c, uAccentC, 0.7 * smoothstep(0.5, 0.95, sin(lp.y * 60.0 + u * 9.0)));
    if (p==43) {
      vec2 scales=vec2(u*19.,lp.y*22.);
      scales.x+=.5*mod(floor(scales.y),2.);
      vec2 uv=fract(scales)-.5;
      float lip=length(vec2(uv.x+.21,uv.y));
      float edge=smoothstep(.39,.54,lip)*(1.-smoothstep(.54,.64,lip));
      c=mix(vec3(.015,.57,.31),vec3(.015,.28,.44),smoothstep(-.09,.13,lp.y));
      c=mix(c,vec3(.96,.085,.31),.52*edge*smoothstep(.13,.24,u)*(1.-smoothstep(.64,1.18,fwidth(scales.x))));
      c=mix(c,vec3(.99,.62,.12),smoothstep(.79,1.,u));
      c=mix(c,vec3(1.,.37,.34),1.-smoothstep(.03,.055,u));
      float beak=1.-smoothstep(.017,.043,u);
      c=mix(c,vec3(.87,.71,.42),beak);
      c*=1.-beak*.81*(1.-smoothstep(.001,.005,abs(lp.y+.039+.067*u)));
      shine=.29+.28*edge;
    }
    if (p == 44) c = mix(c, uAccentC, smoothstep(0.68, 0.93, cos(48.0 * u)) * 0.58);
    if (p == 45) c = mix(mix(uBellyC, uAccentC, smoothstep(0.22, 0.32, band)), uTopC, smoothstep(0.36, 0.46, band));
    if (p == 46) c = mix(c, uAccentC, spot(lp.xy * 16.0, 0.27) * 0.7);
  } else if (p == 1) {
    c = uTopC;
    float belly = smoothstep(0.15, -0.25, up) * (1.0 - smoothstep(0.52, 0.66, u));
    float flank = (1.0 - smoothstep(0.0, 0.025, abs(lp.y + 0.03 - (u - 0.6) * 0.3))) * step(0.56, u) * step(u, 0.76) * step(0.025, abs(lp.z));
    c = mix(c, uBellyC, max(belly, flank));
    vec2 e = vec2((u - 0.155) / 0.05, (lp.y - 0.03) / 0.017);
    float eye = (1.0 - smoothstep(0.75, 1.0, length(e))) * step(0.03, abs(lp.z));
    c = mix(c, uBellyC, eye);
    float saddle = (1.0 - smoothstep(0.0, 0.07, abs(u - 0.5))) * smoothstep(0.35, 0.85, up);
    c = mix(c, uAccentC, saddle * 0.6);
    if (part > 0.5 && part < 1.5) c = mix(uTopC, uBellyC, smoothstep(0.0, -0.6, ln.y) * 0.9);
    if (part > 2.5) c = uTopC;
  } else if (p == 2) {
    float s = spot(vec2(lp.x * 1.0, lp.y + lp.z) * 36.0, 0.22);
    float freckles = spot(vec2(u * 21.0, (lp.z + lp.y * .42) * 38.0), .19);
    float broken = .66 + .34 * vnoise(lp * 61.0);
    c = mix(c, uAccentC, max(s * .56, freckles * .54) * broken * shade);
    shine *= .57;
    float gape=length(vec2(lp.z/.073,(lp.y+.016)/.018));
    float mouth=(1.-smoothstep(.72,1.,gape))*(1.-smoothstep(.001,.014,u));
    c=mix(c,vec3(.011,.006,.015),uHabit.y*mouth);
  } else if (p == 9) {
    if (part == 5.0) {
      c = uTopC;
    }
  } else if (p == 3) {
    float cape = smoothstep(-.043,.028,lp.y - .023 * sin(7.5 * u));
    float flank=lp.y+.024*sin(9.*u+.5);
    c=mix(uBellyC,uAccentC,smoothstep(-.068,-.012,flank));
    c=mix(c,uTopC*.67,.76*cape+.24*smoothstep(.0,.044,flank));
    float crease=abs(u-.12-.36*abs(lp.z));
    c*=1.-.47*(1.-smoothstep(.001,.006,crease))*smoothstep(-.03,-.01,lp.y);
    float gape = 1.0 - smoothstep(.001,.006,abs(lp.y + .034 + .03 * u));
    c *= 1.0 - .76 * gape * (1.0 - smoothstep(.19,.25,u)) * step(.01,abs(lp.z));
    if (part>0.) c=mix(uTopC,uAccentC,.19);
    shine = .18;
  } else if (p == 4) {
    c *= 0.95 + 0.08 * vnoise(lp * 30.0);
    shine *= 1.3;
  } else if (p == 5 || p == 6 || p == 13) {
    // Turned and warped, so the dapples never line up with the body.
    vec3 q = mat3(.36,.48,-.8,-.8,.6,0.,.48,.64,.6) * lp * (p == 5 ? 24.0 : 17.0);
    float m = fbm(q + 1.4 * vnoise(q * .7 + 5.));
    float dapple = p == 5 ? .85 * smoothstep(.52,.68,m) : (p == 6 ? .5 : .2) * smoothstep(.36,.74,m) * (.45 + .75 * vnoise(q * 5.3));
    c = mix(c, uAccentC, dapple);
    if (p==6) shine=.14;
    if (p == 13) {
      float wrinkle = vnoise(vec3(lp.x * 97.0, lp.y * 17.0, lp.z * 17.0));
      float flank=smoothstep(.29,.44,u)*(1.-smoothstep(.73,.91,u));
      float creases=sin(lp.x*248.+8.*m+wrinkle*3.4+lp.y*lp.y*298.+4.*vnoise(lp*38.));
      float furrow=smoothstep(.34,1.,creases)*(1.-smoothstep(1.2,3.,fwidth(lp.x*229.)));
      c *= .86+.23*wrinkle+flank*(.13*wrinkle-.29*furrow);
      shine=.11;
      float jaw = 1.0 - smoothstep(.003,.012,abs(lp.y + .089 - .075*u));
      c *= 1.0 - .62 * jaw * (1.0 - smoothstep(.31,.42,u));
    }
  } else if (p==76) {
    c=mix(uBellyC*.88,uTopC,smoothstep(-.21,.17,up));
    float gills=abs(abs(lp.z)-.12+.16*(u-.2));
    float slits=smoothstep(.58,.97,cos(205.*u+gills*28.))*(1.-smoothstep(.012,.026,gills));
    float mouth=length(vec2((u-.097-.9*lp.z*lp.z)*130.,lp.z*17.));
    c*=1.-(1.-smoothstep(-.65,-.15,up))*(.48*slits*step(.137,u)*step(u,.29)+.7*(1.-smoothstep(.62,1.,mouth)));
    c*=.86+.23*vnoise(lp*21.);
    shine=.12;
  } else if (p == 7 || p == 14) {
    float edge = smoothstep(-0.12, 0.12, up);
    c = mix(uBellyC, uTopC, edge);
    if (p == 7) {
      c=mix(uBellyC,vec3(.009,.024,.053),edge);
      shine=.13;
      float patchT = (1.0 - smoothstep(0.18, 0.38, length(vec2((u - 0.26) * 2.2, abs(lp.z) - 0.36)))) * edge;
      {
        float mark=abs(abs(lp.z)-.23-.55*abs(u-.27));
        patchT*=1.-smoothstep(.025,.117,mark);
        c=mix(c,vec3(.49,.65,.67),patchT*.83);
      }
      if (part==5.) c=mix(uTopC,uBellyC*.54,smoothstep(-.2,.4,-up));
      float sp = spot(lp.xz * 9.0, 0.3) * (1.0 - edge) * step(u, 0.58);
      c = mix(c, uTopC * 1.4, sp * 0.8);
      // Five short paired gill slits on the ventral disc, curving toward the wing roots.
      float lateral=abs(lp.z);
      float rib=(u-.095+1.35*pow(abs(lateral-.12),2.))*24.;
      float slit=(1.-smoothstep(.05,.18,abs(fract(rib)-.5)))*step(0.,rib)*step(rib,5.);
      slit*=smoothstep(.035,.08,lateral)*(1.-smoothstep(.152,.208,lateral));
      c*=1.-.64*slit*(1.-edge)*(1.-smoothstep(.3,.95,fwidth(rib)));
      c=mix(c,uTopC,.38*smoothstep(.58,.86,lateral));
    } else {
      float sp = spot(lp.xz * 18.0, 0.19) * edge*(1.-smoothstep(.33,.43,u));
      c = mix(c, uAccentC, sp*.63);
      shine=.17;
    }
  } else if (p == 8) {
    bool shell = u > 0.17 && u < 0.93 && part < 0.5 && up > -0.2;
    if (shell) {
      // Five vertebral shields, staggered costals, narrow marginal plates.
      float x=(u-.53)/.371, z=abs(lp.z)/.33;
      float r=length(vec2(x,z)), row=2.5*(x+1.);
      float centre=.32-.23*x*x-.26*abs(fract(row)-.5);
      float band=z<centre ? row : 2.*(x+1.)+.46-.37*z;
      float line=min(abs(z-centre),.68*abs(fract(band+.5)-.5));
      if (r>.84) line=abs(fract(3.5*atan(z,x))-.5)*.29;
      line=min(line,abs(r-.84));
      float seam=1.-smoothstep(.002,.014+fwidth(r),line);
      // Honey-coloured rays fan out from the growth point at the back of every shield.
      vec2 fan=vec2(fract(band+.5)+.12,(z<centre ? z*sign(lp.z)*.7 : z-.62)*1.5);
      float shield=floor(band+.5)*7.3+(z<centre ? 0. : 31.*sign(lp.z));
      float ray=vnoise(vec3(atan(fan.y,fan.x)*7.,length(fan)*1.7,shield))+.3*vnoise(vec3(atan(fan.y,fan.x)*23.,length(fan)*4.,shield));
      float amber=smoothstep(.42,.86,ray)*(.55+.45*vnoise(lp*31.));
      c=mix(uTopC*.62,vec3(.36,.205,.066),amber);
      c*=.9+.1*cos(line*144.+ray*6.);
      c=mix(c,uAccentC*.42,seam*.9);
      if (r>.84) c=mix(c,uBellyC*.62,.5*smoothstep(.93,1.03,r));
      shine=.24;
    } else {
      vec2 scales=cells(vec2(lp.x,lp.y+lp.z)*40.);
      float sc=1.-smoothstep(0.,.12,scales.y-scales.x);
      // Dark plates edged in cream on the skin; broad pale shields under the body.
      vec2 plate=vec2(abs(fract((lp.x+.03)*7.4)-.5)/7.4,abs(lp.z));
      float join=min(.5/7.4-plate.x,plate.y);
      vec3 under=uBellyC*(.93+.12*vnoise(lp*19.))*(1.-.34*(1.-smoothstep(.0015,.0055+fwidth(lp.x),join))*step(.5,part<.5 ? 1. : 0.));
      c=mix(mix(vec3(.082,.079,.043),uBellyC*.8,.6*sc),under,1.-smoothstep(-.83,-.21,up));
      if (u<.075 && part==0.) {
        float beak=1.-smoothstep(.028,.044,u);
        c=mix(c,vec3(.34,.265,.15),beak);
        float nare=length(vec2(abs(lp.z)-.016,lp.y-.027));
        c*=1.-.89*(1.-smoothstep(.002,.005,nare))*(1.-smoothstep(.004,.016,u));
        c*=.25+.75*smoothstep(.001,.004,abs(lp.y+.009-.23*u));
      }
      if (part == 2.0) c = mix(c,uTopC,.43) + vec3(.067,.075,.037) * smoothstep(.22,.79,abs(lp.z));
    }
  } else if (p == 10) {
    float dorsal = smoothstep(-.036,.25,lp.y);
    c = mix(uBellyC,uTopC,dorsal) * (.78 + .38 * fbm(lp * 26.0));
    if (part > .5) {
      float ribs = sin((lp.x - lp.y * lp.y * .15) * 118.0);
      c = mix(uTopC,uAccentC,.23 + .1*ribs) * .76;
    }
    c *= 1.0 - .43 * exp(-abs(u - .245 + lp.y*.15)*85.0) * smoothstep(-.16,.01,-lp.y);
    shine *= part > .5 ? .18 : .38;
  } else if (p == 11) {
    float bars = smoothstep(0.35, 0.5, abs(fract(lp.x * 22.0) - 0.5)) * smoothstep(0.3, -0.1, abs(lp.y) - 0.02) * step(0.2, u);
    c = mix(c, uAccentC, bars * 0.7);
    if (part > 2.5 && part < 3.5) { c = mix(uTopC * .76, uAccentC * .72, spot(lp.xy * 24.0, .22)*.31); emit = 0.0; }
    shine *= 1.6;
  } else if (p == 12) {
    if (part > 1.5 && part < 2.5) c = mix(uAccentC*.72, uTopC, smoothstep(.54,.73,vnoise(lp * 21.0)) * .76);
    if (part==0.) {
      float bib=1.-smoothstep(-.055,-.015,lp.y+.015*vnoise(lp*37.));
      c=mix(uTopC,uBellyC,bib*(1.-smoothstep(.41,.67,u)));
    }
    shine=.13;
    float grooves = (1.0 - smoothstep(0.1, 0.35, abs(fract((lp.z + .18 * lp.y) * 53.0 + .25 * u) - 0.5))) * (1.-smoothstep(-.6,0.,up)) * step(u, 0.45);
    c = mix(c, uTopC, grooves * 0.24);
  } else if (p == 20 || p == 22) {
    c = mix(vec3(0.76, 0.92, 1.0), mix(vec3(0.01, 0.36, 0.44), vec3(0.05, 0.15, 0.55), vVar), smoothstep(-0.056, 0.02, lp.y));
    float stripe = 1.0 - smoothstep(0.0, 0.015, abs(lp.y - 0.008));
    c = mix(c, uAccentC, stripe * 0.6);
    if (p == 22) c = mix(c, uTopC * 0.4, spot(vec2(lp.x * 40.0, lp.y * 10.0), 0.25) * step(0.0, lp.y) * 0.5);
    shine *= 0.78;
  } else if (p == 21) {
    vec3 body = vVar < 0.5 ? vec3(1.0, 0.41, 0.018) : vec3(0.015, 0.12, 0.92);
    vec3 tail = vVar < 0.5 ? vec3(1.0, 0.85, 0.3) : vec3(1.0, 0.75, 0.1);
    c = mix(body, tail, smoothstep(0.73, 0.86, u - abs(lp.y) * 0.6));
    c = mix(c, vec3(0.02, 0.03, 0.08), (1.0 - smoothstep(0.0, 0.03, abs(lp.y - 0.05 + (u - 0.4) * 0.2))) * step(0.5, vVar) * 0.8 * (1.0 - smoothstep(0.68, 0.81, u)));
    shine *= 1.2;
  } else if (p == 23) {
    float line = abs(lp.y + 0.043 - 0.035 * cos(u * 6.28));
    float dots = smoothstep(0.15, 0.9, cos(u * 56.55));
    emit = (0.32 + dots * 2.4) * (1.0 - smoothstep(0.006, 0.026, line)) * step(0.18, u) * step(u, 0.84);
  } else if (p == 24) {
    // trilobite: a head shield with crescent eyes, then ribbed segments split into three lobes
    float side = abs(lp.z);
    float axial = 1.0 - smoothstep(0.075, 0.095, side);
    float groove = 1.0 - smoothstep(0.0, 0.018, abs(side - 0.085));
    float seg = smoothstep(0.32, 0.5, abs(fract(lp.x * 26.0) - 0.5)) * step(0.18, u);
    c = mix(uTopC * 0.8, uAccentC, axial * 0.45 + seg * 0.25);
    c *= 1.0 - groove * 0.45 - seg * 0.2 * (1.0 - axial);
    float eye = (1.0 - smoothstep(0.0, 0.02, length(vec2((u - 0.1) * 1.4, side - 0.13)) - 0.02)) * step(0.0, ln.y);
    c = mix(c, vec3(0.05, 0.04, 0.03), eye * 0.85);
    if (ln.y < -0.2) c = uBellyC;
    shine *= 1.5;
  } else if (p == 30) {
    if (part > 5.5) {
      // ammonite shell: ribs that follow the coil, brown flame bands, and a mother-of-pearl sheen
      vec2 q = lp.xy - vec2(-0.16, 0.04);
      float ang = atan(q.y, q.x), rr = length(q);
      float ribs = 0.5 + 0.5 * sin(ang * 26.0 + log(rr + 0.01) * 3.0);
      float bands = smoothstep(0.55, 0.8, sin(ang * 7.0 + rr * 30.0 + sin(ang * 3.0)));
      c = mix(uTopC, uAccentC, bands * 0.75) * (0.78 + 0.3 * ribs);
      emit = 0.04 * ribs;
      shine *= 2.4;
    } else {
      c = mix(uBellyC, uAccentC, 0.4 + 0.4 * vnoise(lp * 40.0));
      if (part > 3.5 && part < 4.5) c = mix(uBellyC, uTopC, 0.3);
    }
  } else if (p == 31) {
    c = uTopC;
  } else if (p == 32) {
    // anomalocaris: banded back, see-through flaps with veins, black stalked eyes, orange spiny arms
    float bands = smoothstep(0.3, 0.5, abs(fract(lp.x * 20.0) - 0.5));
    c = mix(uTopC, uTopC * 0.6, bands * step(0.08, u));
    if (part > 1.5 && part < 2.5) { c = mix(uBellyC, uAccentC, 0.4); c *= 0.8 + 0.3 * smoothstep(0.85, 1.0, abs(sin(atan(lp.z, lp.x) * 30.0))); emit = 0.05; }
    if (part > 3.5 && part < 4.5) { c = uAccentC * (0.7 + 0.3 * sin(lp.x * 160.0)); shine *= 1.5; }
    float eye = 1.0 - smoothstep(0.02, 0.035, length(vec2((u - 0.05) * 1.0, abs(lp.z) - 0.085)));
    c = mix(c, vec3(0.02), eye * step(0.0, ln.y + 0.3));
  } else if (p == 33) {
    // dunkleosteus: a head of bony plates with dark seams and a shine like old bronze; mottled body behind
    if (u < 0.3) {
      vec2 d = cells(vec2(lp.x, lp.y + lp.z) * 11.0);
      float seam = 1.0 - smoothstep(0.0, 0.06, d.y - d.x);
      c = mix(uTopC * 1.25, uBellyC, smoothstep(0.1, -0.4, ln.y) * 0.6) * (0.9 + 0.2 * vnoise(lp * 50.0));
      c = mix(c, uAccentC, seam * 0.8);
      float jaw = 1.0 - smoothstep(0.0, 0.012, abs(lp.y + 0.02 - (0.08 - u) * 0.3));
      c = mix(c, vec3(0.9, 0.85, 0.7), jaw * step(u, 0.12) * 0.8);
      shine *= 2.6;
    } else {
      c *= 0.8 + 0.35 * fbm(lp * 16.0);
    }
    float eye = 1.0 - smoothstep(0.012, 0.022, length(vec2(u - 0.1, lp.y - 0.04)));
    c = mix(c, vec3(.037,.039,.029), eye * step(0.04, abs(lp.z)));
  } else if (p == 34) {
    // coelacanth: deep blue with white blotches, and fleshy fin lobes
    float bl = smoothstep(0.62, 0.78, fbm(vec3(lp.x * 9.0, lp.y * 9.0, abs(lp.z) * 9.0) + 3.0));
    c = mix(uTopC, uAccentC, bl * 0.85) * (0.85 + 0.25 * vnoise(lp * 70.0));
    if (part > 1.5 && part < 2.5) c = mix(uBellyC, uTopC, 0.5);
    float eye = 1.0 - smoothstep(0.012, 0.022, length(vec2(u - 0.07, lp.y - 0.025)));
    c = mix(c, vec3(.027,.031,.021), eye * step(0.03, abs(lp.z)));
    shine *= 1.4;
  } else if (p == 35) {
    // Ichthyosaur with a dark eye set just above the jaw.
    float st = smoothstep(0.45, 0.5, abs(fract(lp.x * 9.0 + lp.y * 3.0) - 0.5)) * smoothstep(0.0, 0.5, ln.y);
    c = mix(c, uTopC * 0.7, st * 0.3);
    float e = length(vec2((u - 0.2) * 1.2, lp.y - 0.025));
    c = mix(c, uTopC * .6, (1.0 - smoothstep(.019,.025,e)) * step(.025,abs(lp.z)));
    c = mix(c, vec3(0.02), (1.0 - smoothstep(0.012, 0.016, e)) * step(0.025, abs(lp.z)));
    shine *= 1.3;
  } else if (p == 36) {
    // plesiosaur: dappled back, pale belly
    float dap = smoothstep(0.55, 0.7, fbm(lp * 22.0)) * smoothstep(-0.2, 0.4, ln.y);
    c = mix(c, uAccentC, dap * 0.6);
  } else if (p == 37) {
    // tiktaalik: rough scales, mottled olive, eyes on top of a flat head
    vec2 d = cells(vec2(lp.x * 60.0, (lp.y + lp.z) * 60.0));
    c *= 0.75 + 0.35 * smoothstep(0.0, 0.25, d.y - d.x);
    c = mix(c, uAccentC, smoothstep(0.6, 0.75, fbm(lp * 14.0)) * 0.5);
    float eye = 1.0 - smoothstep(0.01, 0.018, length(vec2(u - 0.09, abs(lp.z) - 0.04)));
    c = mix(c, vec3(.031,.028,.02), eye * step(0.2, ln.y));
  } else if (p == 38) {
    if (u < .09) {
      float mask = smoothstep(.014,.047,abs(lp.z)) * (1.0-smoothstep(.019,.037,abs(lp.y-.014)));
      c = mix(uAccentC,vec3(.025,.105,.13),mask);
      c = mix(c,vec3(.035,.029,.024),smoothstep(.048,.068,lp.y));
      emit = mask * .08;
      if (part == 5.0) { c = vec3(.025,.075,.081); mask = 1.0; }
      shine = .6 + mask * 1.15;
    } else if (u > .43 && u < .49) c = uAccentC;
    else c = mix(uTopC,vec3(.12,.24,.26),smoothstep(.017,.042,abs(lp.z))*.59);
    if (part == 1.0) c = mix(uTopC,vec3(.16,.42,.49),.61);
  }
  if (part < 0.5) {
    if (p == 2 || p == 9) {
      float gills = smoothstep(0.3, 0.95, cos((u + lp.y * 0.14) * 360.0));
      c *= 1.0 - 0.72 * gills * step(0.16, u) * step(u, 0.246) * (1.0 - smoothstep(0.02, 0.052, abs(lp.y)));
    }
    if (p == 6 || p == 12) {
      // Rorqual grooves converge on the jaw. Band-limit the ridges when the
      // body is small enough that several would land in the same pixel.
      float angle=atan(abs(lp.z),-lp.y+.001);
      float groove=angle*(p==6?60.:48.)+u*5.;
      float pleats=sin(groove)*(1.-smoothstep(1.,3.14,fwidth(groove)));
      c *= 1.0 + 0.21 * pleats * (1.0 - smoothstep(0.29, 0.53, u)) * max(-up, 0.0);
    }
    if (p == 3 || p == 4 || p == 5 || p == 6 || p == 12 || p == 13) {
      float jaw = abs(lp.y + 0.018 + 0.012 * sin(15.0 * u));
      c *= 1.0 - 0.68 * (1.0 - smoothstep(0.001, 0.006, jaw)) * (1.0 - smoothstep(0.11, 0.21, u));
      c *= mix(vec3(1.0), vec3(0.56, 0.69, 0.88), smoothstep(0.0, 0.8, up));
    }
  }
  return c;
}

void main() {
  float material=floor(vUv.y+.5);
  if(material==35.){
    float r=length(vLp.xy*100.);
    float edge=1.-smoothstep(.72,1.,r);
    vec3 tint=vec3(.61,.87,.95);
    float a=edge*(.12+.68*smoothstep(.45,.79,r))*uHabit.y;
    if(uPattern==43 || uPattern==76){tint=vec3(.85,.72,.48);a=edge*.48*uHabit.y;}
    if(uPattern==3){tint=vec3(.22,.48,.12)*(.77+vLp.y*21.);a=uHabit.x;}
    if(uPattern==75){tint=mix(vec3(.24,.09,.04),vec3(.97,.68,.38),.5+vLp.y*42.);a=uHabit.x;}
    if(a<.01) discard;
    outColor=vec4(tint*uBrightness,a*vMember.x);return;
  }
  vec3 n = normalize(vN);
  if (!gl_FrontFacing) n = -n;
  float emit, shine;
  vec3 albedo = skin(vLp, normalize(vLn), vUv.x, vUv.y, emit, shine);
  // skin that isn't plastic: fine wrinkles and scars bend the light and break up the colour a little
  vec3 bq = vLp * 46.0;
  vec3 bump = vec3(vnoise(bq), vnoise(bq + 7.3), vnoise(bq + 13.1)) - 0.5;
  n = normalize(n + bump * 0.22);
  albedo *= 0.9 + 0.2 * vnoise(vLp * 23.0 + 4.0);
  vec3 v = normalize(uCam - vWp);
  bool finPart = vUv.y > 0.5 && vUv.y < 3.5;
  // Two-sided fins can have either winding. Keep their lit face toward the viewer.
  if (finPart && dot(n, v) < 0.0) n = -n;
  float finFar = 0.0;
  if (uFish > 0.5 && uPattern != 10) {
    if (!finPart) {
      float back = smoothstep(0.01, 0.82, vLn.y + vLp.y * 4.5);
      albedo *= mix(vec3(1.0), vec3(.64,.69,.74), back * .69);
      float belly = 1.0 - smoothstep(-0.93, -0.18, vLn.y + vLp.y * 4.5);
      albedo = mix(albedo, uBellyC, belly * .57);
      float gill = abs(vUv.x - 0.245 + 2.7 * vLp.y * vLp.y);
      albedo *= 1.0 - 0.44 * (1.0 - smoothstep(0.002, 0.012, gill)) * (1.0 - smoothstep(0.045, 0.095, abs(vLp.y)));
      // the lips, from the tip of the snout back towards the eye
      float lips = abs(vLp.y-uMouth+.22*vUv.x);
      if (uPattern != 43) albedo *= 1.0-.7*(1.0-smoothstep(.0015,.0055,lips))*(1.0-smoothstep(uEye.x*.3,uEye.x*.5,vUv.x));
      // overlapping scales in staggered rows, each catching the light a little differently
      vec2 q = vec2(vUv.x * 46.0, vLp.y * 46.0 + sign(vLp.z) * 0.25);
      float row = floor(q.y);
      q.x += 0.5 * mod(row, 2.0);
      vec2 cell = fract(q);
      float rim = smoothstep(0.38, 0.5, length((cell - vec2(0.0, 0.5)) * vec2(1.0, 0.85)));
      albedo *= mix(1.0, (1.0 - 0.13 * rim) * (0.93 + 0.14 * hash2(floor(q) + row).x), 1.0 - smoothstep(0.35, 1.0, fwidth(vUv.x) * 46.0));
    } else {
      // fins: fine rays fanning from the root, thinning to a pale, see-through edge
      vec2 rp = vec2(vLp.x - (0.5 - min(vUv.x, 0.9)), vLp.y);
      finFar = smoothstep(0.03, 0.2, length(rp));
      float ray = smoothstep(0.55, 1.0, sin(atan(rp.y, rp.x) * 70.0));
      albedo = mix(albedo, albedo * 0.7, ray * 0.6) * (1.0 + 0.35 * finFar);
    }
  }
  bool ray = uPattern == 7 || uPattern == 14 || uPattern == 76;
  float eyeMask = 0.0; vec2 eyeP = vec2(9.0);
  bool foil = uPattern == 9 && vUv.y == 5.0;
  if ((uEye.z > 0.0 && !finPart) || foil) {
    // an eye: a dark pupil in a gold or silver iris with a dark rim, set into the side of the head
    eyeP = foil ? vec2(vLp.x - 0.46, abs(vLp.z) - 0.114) / 0.015
                : vec2(vUv.x - uEye.x, vLp.y - uEye.y) / uEye.z;
    if (ray) eyeP.y = (abs(vLp.z) - uEye.y) / uEye.z;
    float r = length(eyeP);
    float onHead = ray ? smoothstep(-0.24, 0.16, vLn.y) * (1.0 - step(0.5, vUv.y))
                 : foil ? 1.0 : smoothstep(uEye.w * 0.8, uEye.w, abs(vLp.z));
    eyeMask = (1.0 - smoothstep(0.87, 1.08, r)) * onHead;
    // Gold or silver in bony fish, amber in turtles, deep brown in whales and rays, finely rayed around the pupil.
    vec3 iris = uFish > .5 ? mix(vec3(.78,.58,.2),uBellyC,.3) : uPattern == 8 ? vec3(.3,.17,.06) : vec3(.15,.095,.055);
    iris *= .72+.28*vnoise(vec3(eyeP/max(r,.01)*7.,2.))+.3*smoothstep(-.2,-.8,eyeP.y);
    float pupil = uFish > .5 ? .56 : .62;
    vec3 ec = mix(vec3(.006,.01,.013), iris, smoothstep(pupil-.05,pupil+.05,r)*(1.-.85*smoothstep(.8,.96,r)));
    // The socket is set into the head.
    albedo *= 1.-.42*onHead*(1.-smoothstep(1.,1.6,r));
    albedo = mix(albedo, ec, eyeMask);
    n = normalize(mix(n, normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0), eyeMask));
  }
  // Whale hide has streaks at several scales and localised rake scars.
  if((uPattern==6 || uPattern==13 || uPattern==12) && eyeMask<.1){
    vec2 uv=vec2(vLp.x,vLp.y+.2*vLp.z);
    float wrinkle=vnoise(vec3(uv*vec2(48.,270.),1.));
    float rakes=104.*(uv.x-.56*uv.y+.64*uv.y*uv.y);
    float rake=abs(fract(rakes)-.5);
    float scarMask=1.-smoothstep(.018,.049,length(uv-vec2(.16,.033)));
    float scars=scarMask*(1.-smoothstep(.04,.16,rake))*(1.-smoothstep(.29,.75,fwidth(rakes)));
    float colony=spot(uv*69.,.21)*smoothstep(.7,.87,vnoise(vLp*23.));
    colony*=1.-smoothstep(.24,.71,69.*length(fwidth(uv)));
    albedo=albedo*(.84+.28*wrinkle)+vec3(.23,.29,.31)*(scars*.49+colony);
    n=normalize(n+vec3(.0,wrinkle-.5,.0)*.13);
  }
  if(uPattern==40 && vUv.y==0.){
    float speckle=spot((vLp.xy+vLp.z*vec2(.24,.56))*27.+.68*vnoise(vLp*32.),.23);
    float mask=smoothstep(.05,.19,vUv.x);
    albedo*=1.-.58*speckle*mask;
  }
  if(uPattern==75){
    float fur=vnoise(vLp*vec3(100.,230.,190.));
    float hood=smoothstep(.244,.404,vLp.x+.037*fur);
    float bib=smoothstep(.058,.15,vLp.y)*smoothstep(.04,.27,vLp.x);
    albedo=mix(vec3(.119,.063,.032),vec3(.57,.397,.244),max(hood,.59*bib))*(.65+.68*fur);
    float mask=length((vLp.xy-vec2(.443,.166))*vec2(1.,1.6));
    albedo*=.73+.27*smoothstep(.017,.056,mask);
    if (material==21.) albedo=vec3(.185,.095,.051)*(.71+.7*fur);
    if (material==27.) albedo=vec3(.109,.056,.031)*(.62+.7*fur);
    shine=.09;
  }
  float ao = 0.55 + 0.45 * smoothstep(-1.0, 0.6, n.y);
  vec3 col = albedo * underwaterLight(vWp, n, ao);
  // in the dark deep the glow you hold lights the animals from your side, so they keep their shape
  float dark = 1.0 - uLight;
  float wrap = dot(n, v) * 0.5 + 0.5;
  col += albedo * mix(uMid, uAccent, 0.5) * (0.16 + 0.34 * dark) * wrap * wrap;
  vec3 h = normalize(uSunDir + v);
  float nearWater = 1.0 - smoothstep(9.0, 24.0, length(vWp - uCam));
  float spec = pow(max(dot(n, h), 0.0), mix(40.0, 14.0, nearWater)) * shine * uLight * (1.0 - 0.77 * nearWater);
  float fres = pow(1.0 - max(dot(n, v), 0.0), 3.0);
  col += uTop * spec * mix(1.48,.58,uFish) + water(-v) * fres * 0.12;
  if (uFish > 0.5 && uPattern != 10) {
    col = col * 0.78 + albedo * vec3(0.39, 0.26, 0.21) * (0.4 + 0.6 * uLight);
    // a thin-film sheen: blue, green and violet slide over the flank as the fish turns
    vec3 film = 0.5 + 0.5 * cos(6.2832 * (vec3(0.0, 0.33, 0.67) + fres * 1.6 + dot(n, v) * 0.7 + vUv.x * 0.8));
    col += film * (fres * 0.09 + spec * 0.35 + 0.13 * wrap * (1.0 - smoothstep(0.0, 0.06, abs(vLp.y)))) * (finPart ? 0.3 : 1.0) * (0.4 + 0.6 * uLight);
    if (finPart) {
      // light through the fin
      float back = pow(max(dot(-v, uSunDir), 0.0), 2.0);
      col = mix(col, water(-v) * 0.9 + albedo * 0.25, finFar * 0.35) + albedo * back * 0.5 * uLight;
    }
  }
  // the water's light wraps round the silhouette
  col += mix(uTop, uAccent, 0.5 * dark) * fres * (0.09 + 0.24 * dark);
  // At phone scale the rim may be subpixel. Carry part of each note into
  // the body, with a pearl highlight so warm fish separate from vent water.
  vec3 pearl = mix(albedo,uAccentC,.26);
  col += albedo * vec3(0.29, 0.18, 0.12) * (0.35 + dark);
  // Keep a dark dorsal silhouette against the bright surface, even during
  // a note. A narrow band picks up the sky along the leading edge of a ray.
  float back = smoothstep(-0.38, 0.16, vLn.y + vLp.y * 3.0);
  if (ray) {
    float edge = smoothstep(0.68, 1.0, abs(vLn.x));
    float spots = smoothstep(0.1, 0.32, albedo.r) * back;
    float mantle = 1.0 - smoothstep(0.02, 0.46, abs(vLp.z));
    vec3 ink = mix(vec3(0.011, 0.055, 0.12), vec3(0.005, 0.012, 0.035), mantle);
    float dorsal = smoothstep(-.2,.22,vLn.y);
    col = mix(col, ink, (.25 + .67 * dorsal) * (1.0 - .32 * spots));
    col += pearl * edge * 0.18;
  } else if (uPattern == 20 || uPattern == 22) {
    col = col / (1.0 + 1.7 * col) * (1.0 - 0.51 * back);
  }
  float rim = pow(max(0.0, 1.0 - abs(dot(n, v))), 1.7);
  // When a flat wing banks its whole surface can be grazing. Leave
  // the broad silhouette dark and put the highlight on its leading edge.
  if (ray) rim *= 0.23 + 0.77 * smoothstep(0.64, 0.96, abs(vLn.x) + abs(vLn.z));
  if (uPattern == 20) rim *= 1.0 - 0.55 * back;
  float finGlow = uPattern == 10 && finPart ? .25
    : uPattern == 41 && vUv.y == 4.0 ? .49 : 1.0;
  col += uAccent * emit * (0.7 + 0.6 * uBeat) + pearl * (0.19 + 0.52 * uGlow) * rim * finGlow;
  col += vec3(0.48, 0.78, 1.0) * dark * rim * 0.46 * finGlow;
  if (uPattern == 23) {
    // A diffuse halo survives when the individual light organs are subpixel.
    float halo = 1.0 - smoothstep(0.01, 0.105, abs(vLp.y + 0.035));
    col += mix(uAccentC, vec3(1.0, 0.67, 0.19), uVent) * halo * (0.22 + 0.16 * vVar) * (1.0 - eyeMask);
  }
  if (uPattern == 23 || uPattern == 58 || uPattern == 59) {
    float flank = smoothstep(.11,.7,abs(vLn.z));
    float contour = pow(1.0 - clamp(abs(dot(n,v)),0.0,1.0),1.25);
    vec3 edgeLight = mix(vec3(.24,.48,.61),uAccentC,.24);
    col += edgeLight * (.12 * flank + .48 * contour) * (1.0 - eyeMask);
  }
  if (uPattern == 31) {
    // a living cell: you see through the membrane to a bright nucleus and drifting grains
    float facing = max(dot(n, v), 0.0);
    float grains = smoothstep(0.72, 0.9, vnoise(vLp * 26.0 + vec3(0.0, uTime * 0.4, 0.0)));
    col = uBellyC * 0.35 + uTopC * pow(1.0 - facing, 2.5) * 1.6;
    col += uAccentC * (pow(facing, 7.0) * 1.4 + grains * 0.35 * facing) * (0.62 + 0.4 * uGlow);
  }
  // animals stay a little clearer than the water around them, so they read from further away
  vec3 tint = uMusic.x < 0.0 ? vec3(0.10, 0.55, 1.0) : vec3(1.0, 0.47, 0.12);
  col = mix(col, col * tint * 1.8 + tint * (0.1 + fres * 0.43), abs(uMusic.x) * 0.74);
  // Alternate the players. The light travels down the flanks as it decays.
  float played = uAction.z<.5?1.:1.-step(.5,abs(floor(vMember.y/uAction.z)-uMusic.z));
  float trail = exp(-abs(vUv.x - (1.0 - uMusic.y)) * 7.0);
  if (uEngine>.5) {
    vec3 key=underwaterLight(vWp,n,.93);
    if(uPattern==72) {
      albedo=mix(vec3(.42,.037,.093),vec3(1.,.47,.21),smoothstep(.02,.47,vLp.y));
      key+=.58*visibility(vWp,n)*max(0.,-dot(n,uSunDir));
    }
    if(uPattern==43 || uPattern==49) key*=vec3(2.35,1.62,1.18);
    float direct=visibility(vWp,n);
    float through=finPart ? max(0.,-dot(n,uSunDir))*.47 : 0.;
    if(uDebug==6.) { outColor=vec4(key*.5,1.); return; }
    vec3 film=.5+.5*cos(6.2832*(vec3(0.,.33,.67)+fres*1.6+dot(n,v)*.7+vUv.x*.8));
    col=albedo*(key+through*direct)+spec*.34*direct*mix(albedo,uTopC,.4);
    if(ray) {
      // A grazing highlight follows the curvature of the lit leading edge.
      float edge=pow(1.-clamp(abs(dot(n,v)),0.,1.),3.);
      float glint=pow(max(dot(n,h),0.),28.);
      col+=vec3(.28,.57,.64)*direct*max(0.,dot(n,uSunDir))*(.36*edge+.15*glint);
    }
    col+=film*uFish*direct*max(dot(n,uSunDir),0.)*(.026*fres+.22*spec);
    // Pitch warms or cools the animal without repainting it.
    col=mix(col,col*tint*1.75,abs(uMusic.x)*.24);
    if(uDebug==3.) { outColor=vec4(.5+.5*n,1.); return; }
    if(uDebug==4.) { outColor=vec4(vec3(ao),1.); return; }
    if(uDebug==2.) { outColor=vec4(net(vWp,1.45)*.35,1.); return; }
  }
  vec3 lit = fogged(col, uCam + (vWp - uCam) * (uEngine>.5 ? .70 : .51));
  float strike=clamp(played*uMusic.y,0.,1.);
  float emphasis=clamp(uGlow-.52,0.,1.);
  vec3 signal=mix(albedo,uAccentC,.06);
  float pulse=strike*(.13+.37*trail)+.19*emphasis;
  // Leave headroom for the tone curve, which compresses saturated highlights.
  float baseLuma=dot(lit,vec3(.2126,.7152,.0722));
  lit=max(vec3(0.),mix(vec3(baseLuma),lit,1.+.24*strike));
  lit=lit*(1.+pulse)+signal*finGlow*(.018+.27*rim+.11*trail)*(strike+emphasis);
  // Finish the pupil and catchlight after the fog and note highlights.
  float glint = 1.0 - smoothstep(0.08, 0.24, length(eyeP - vec2(-0.27, 0.29)));
  lit = mix(lit, albedo * 0.79 + vec3(.42,.48,.48) * glint, eyeMask);
  lit += uGhost * vec3(0.26, 0.74, 0.89) * (0.28 + rim);
  lit = mix(lit, mix(uBellyC, uAccent, .64), (uEngine>.5 ? .02 : .15) * nearWater * (1.0 - eyeMask) * finGlow);
  if (uPattern == 10) {
    if (vUv.y == 3.0) {
      float rays = .5 + .5 * sin((vLp.x - vLp.y * vLp.y * .18) * 114.0);
      vec3 slate = vec3(.105,.125,.133) * (.82 + .20*rays + .14*vFinEdge);
      lit = min(lit * .40, vec3(.14)) + slate;
    } else if (!finPart) {
      float cap = smoothstep(.084,.37,vLp.y);
      lit = mix(lit,lit * vec3(.57,.70,.77) + vec3(.012,.02,.025),cap*.68);
    }
  }
  // Diffuse wrap and transmitted sunlight on the thin margins of fins.
  float ndl=dot(n,uSunDir);
  float transmitted=finPart?(.22+.78*vFinEdge)*max(-ndl,0.):0.;
  float softKey=clamp((ndl+.46)/1.46,0.,1.);
  if(uEngine<.5) {
  lit+=albedo*(.22*softKey+.48*transmitted)*uLight;
  if(uPattern==3 || uPattern==53 || uPattern==11){
    float mantle=smoothstep(-.03,.07,vLp.y);
    lit=mix(lit,albedo*(.55+.47*softKey),.17+.31*mantle);
    lit+=vec3(.04,.12,.19)*rim;
    if(uPattern==3 && eyeMask<.1) lit=mix(lit,albedo*(.32+.64*softKey)*(1.+pulse),.53);
  }
  if(ray || uPattern==8 || uPattern==2){
    // Preserve shell scutes and dark dorsal colours under the shallow-water key.
    lit=mix(lit,albedo*(.56+.44*softKey),.29);
    lit+=vec3(.18,.38,.46)*rim*softKey*(uPattern==14 || uPattern==76 ? .27 : 1.);
  }
  lit+=mix(vec3(.65,.83,1.),uTop,.26)*pow(max(dot(n,h),0.),84.)*.29*uLight;
  lit+=vec3(.13,.34,.41)*caustics(vWp*.67,uTime)*max(.0,n.y)*uLight;
  }
  if(uPattern==49 && finPart) {
    float margin=smoothstep(.61,.84,vFinEdge);
    lit*=1.-.72*margin;
  }
  if(uPattern==8 && uEngine<.5 && eyeMask<.1) {
    vec3 scaleLight=albedo*(.39+.84*softKey+.23*max(0.,n.y)*caustics(vWp*.67,uTime));
    lit=mix(lit,scaleLight*(1.+pulse),.81);
  }
  if(uPattern==42 && material==4.) lit=mix(lit,vec3(1.,.62,.23)*(.69+strike*4.+uHabit.y*1.7),smoothstep(.57,.63,vLp.x));
  if(uPattern==77){
    float phase=5.*vLp.y-uTime*2.7+atan(vLp.z,vLp.x);
    vec3 spectrum=.56+.44*cos(phase*2.+vec3(0.,2.1,4.2));
    float comb=.6+.4*cos(148.*vLp.y-uTime*13.);
    vec3 sheen=material==30.?spectrum*(1.15+strike)*comb:uTopC*(.08+rim*.64);
    outColor=vec4(sheen*uBrightness,vMember.x*(material==30.?.75:.28));return;
  }
  if(uPattern==70 || uPattern==71){
    float radial=pow(.5+.5*cos(16.*atan(vLp.x,vLp.z)),22.);
    float wave=pow(.5+.5*sin(uTime*2.+vLp.x*12.),6.);
    float core=material==23.?1.:.0;
    vec3 dye=mix(uTopC,uAccentC,.48+.4*sin(vLp.y*12.+uTime));
    lit=dye*(.42+rim+wave)+vec3(.83,.69,1.)*(rim*.6+core*wave+radial*.21);
    if (uPattern==70) {
      float margin=1.-smoothstep(.0,.027,abs(vLp.y-.09));
      float halo=pow(1.-abs(dot(normalize(vN),v)),2.);
      float bell=material==20. ? 1. : 0.;
      float tissue=material==21. ? .21 : .14;
      float alpha=mix(tissue,.074+.31*halo+.09*radial+.17*margin,bell);
      vec3 glass=mix(uTopC,uAccentC,.41+.19*wave);
      lit=glass*(.46+.58*halo+.19*radial+.43*strike)+vec3(.41,.56,.72)*(.34*halo+core*.67+margin*.26);
      outColor=vec4(lit*uBrightness,vMember.x*alpha);
      return;
    }
    lit+=uAccentC*2.*exp(-abs(.5-vLp.x-uAction.y)*17.);
    outColor=vec4(lit*uBrightness,vMember.x*(core>.5?.19:.075)); return;
  }
  if(uPattern==73){
    float dots=spot(vLp.xy*34.,.24);
    lit+=uAccentC*dots*(material==21.?.23:1.)*(1.3+strike*5.+uHabit.y*(3.+2.*sin(6.*uHabit.z))+sin(uTime*5.+vLp.x*27.));
  }
  if((uPattern==40 || uPattern==74 || uPattern==75) && material!=24.){
    float guardHair=vnoise(vLp*vec3(72.,235.,210.));
    float saddle=smoothstep(-.08,.04,vLp.y);
    if (uPattern==74 && material==2.) albedo=uTopC*(.62+.37*guardHair);
    vec3 coat=mix(uBellyC,uTopC,.32+.68*saddle)*(.59+.41*guardHair);
    lit=mix(lit,coat*(.58+.42*softKey),material==27.?.82:.46);
    float neck=smoothstep(.12,.185,vUv.x)*(1.-smoothstep(.24,.34,vUv.x));
    float fold=sin(164.*(vUv.x-.8*vLp.y*vLp.y)+guardHair);
    vec3 wet=mix(albedo,coat,.28)*(.32+.72*softKey)*(.78+.4*guardHair);
    wet*=1.-.23*neck*smoothstep(.28,.97,fold);
    lit=mix(lit,wet*(1.+pulse),.74)+vec3(.032,.059,.067)*rim*softKey;
  }
  if((uPattern==13 || uPattern==6 || uPattern==12) && eyeMask<.1){
    // Compress bright body highlights without flattening the cyan contour.
    vec3 mottled=albedo*(.31+.45*softKey);
    float scatter=smoothstep(.3,.8,vnoise(mat3(.36,.48,-.8,-.8,.6,0.,.48,.64,.6)*vLp*52.));
    mottled+=vec3(.023,.046,.063)*scatter;
    lit=mix(lit/(1.+.72*lit),mottled,uPattern==13?.24:.54);
    lit+=vec3(.035,.18,.29)*rim*(.55+strike);
    float backlight=smoothstep(-.14,.95,vLn.y);
    float corrugation=vnoise(vec3(vLp.x*115.,vLp.yz*18.));
    lit+=vec3(.035,.114,.21)*backlight*(.28+.72*corrugation);
    if(material==2.) lit=lit*.74+vec3(.043,.11,.17)*(.32+rim);
    if(uPattern==13){
      float jawLine=abs(vLp.y+.089-.075*vUv.x);
      lit*=1.-.55*(1.-smoothstep(.003,.011,jawLine))*(1.-smoothstep(.23,.33,vUv.x));
    }
  }
  if((uPattern==12 || uPattern==13) && eyeMask<.1) {
    // Broad matte diffuse response, with scattered light on the dorsal ridge.
    vec3 hide=albedo*(.29+.66*softKey)+vec3(.012,.045,.07)*softKey;
    lit=mix(lit,hide*(1.+pulse),uPattern==13?.36:.52);
  }
  if(uEngine>.5 && uPattern!=72 && uPattern!=73) {
    // Light falls from above and wraps a round body: a bright back, a shaded belly, softly turning edges,
    // and the bright surface mirrored along a wet flank.
    float face=clamp(dot(n,v),0.,1.);
    float close=1.-smoothstep(18.,60.,length(vWp-uCam));
    float round=mix(.56,1.2,smoothstep(-.8,.75,n.y))*mix(.7,1.06,smoothstep(.02,.7,face));
    lit*=mix(1.,round,close*(1.-eyeMask)*(finPart ? .45 : 1.));
    vec3 mirror=reflect(-v,n);
    float wet=(uPattern==40 || uPattern==74 ? .6 : uPattern==75 ? .22 : 1.)*(1.-eyeMask);
    float lip=.03+.62*pow(1.-face,4.);
    lit+=downLight(vWp)*uSunCol*vec3(.5,.8,.9)*smoothstep(.1,.95,mirror.y)*lip*wet*close*.55;
    // Silver scales mirror the water around them.
    lit+=water(mirror)*uFish*(finPart ? .04 : .13)*(1.-eyeMask);
  }
  if(material==24.) lit=vec3(.009,.013,.019)+vec3(.84)*pow(max(dot(normalize(vN),normalize(v+vec3(.4,.64,0.))),0.),36.);
  if(material==31.) lit=vec3(.012,.013,.014)*(.6+softKey)+vec3(.038)*pow(max(dot(n,h),0.),12.);
  if(material==32.) lit=vec3(.31,.29,.25)*(.5+softKey);
  if(material==25.) lit=vec3(.036,.003,.016);
  if(material==26.) lit=(uPattern==42?vec3(.9,.81,.62):vec3(.53,.39,.27))*(.44+.56*max(dot(normalize(vN),uSunDir),0.));
  if(material==26. && (uPattern==40 || uPattern==74 || uPattern==75)) {
    vec3 muzzle=uPattern==40 ? vec3(.31,.33,.31) : vec3(.32,.22,.13);
    lit=muzzle*(.29+.58*softKey)*(.79+.38*vnoise(vLp*172.));
  }
  if(material==28.) lit=vec3(.085,.042,.025)*(.6+.4*n.y);
  float membrane = uFish * float(finPart) * (uPattern == 10 ? .28 : .65);
  float edgeAlpha = 1.0 - membrane * smoothstep(.4,.87,vFinEdge);
  if (uFish>.5 && finPart) edgeAlpha*=.93-.34*finFar;
  vec3 radiance = max(vec3(0.),lit*uBrightness);
  float luminance=dot(radiance,vec3(.2126,.7152,.0722));
  float knee=mix(.72,1.4,1.-uLight);
  float hot=max(0.,luminance-knee);
  if(hot>0.) radiance*=(knee+hot/(1.+hot*2.6))/luminance;
${import.meta.env.DEV ? `
  if(uDebug==8.) {
    if(uBrightness<0.) discard;
    vec3 label=uPattern==7 ? vec3(1.,0.,0.) : uPattern==43 ? vec3(0.,1.,0.) : uPattern==49 ? vec3(0.,0.,1.) : vec3(1.,1.,0.);
    outColor=vec4(label,1.);
    return;
  }` : ''}
  outColor = vec4(uDebug==1. ? vec3(visibility(vWp,n)) : radiance, vMember.x * edgeAlpha);
}`;

// ---------------------------------------------------------------- swimmers

const STYLE = { vertical: 0, lateral: 1, wing: 2, paddle: 3, drift: 4 } as const;

/** A point on the route plus a damped displacement while the group is being led. */
const CLOSE_VISITORS = ['mola', 'whaleShark', 'humpback', 'spermWhale', 'manta', 'hammerhead', 'beluga', 'dolphin'];
const PASS_LENGTH = 12;
/** Those the small ones keep well clear of. */
const HUNTERS = new Set(['sailfish', 'seal', 'seaLion', 'dolphin', 'spermWhale', 'angler', 'hammerhead']);
const BUILDS = { vertical: buildOf('vertical'), lateral: buildOf('lateral'), wing: buildOf('wing'), paddle: buildOf('paddle'), drift: buildOf('drift') };
/** The part of a narrow screen the animals keep to, in half widths and half heights, and how much of it they cross in a second. */
const FRAME = { side:.6, low:.48, high:.44, fast:.55 };
const CROSSING_START = 3;
const CROSSING_END = 9;
const apparentLength = (sp: Species) => sp.id === 'mola' ? .88 : sp.id === 'manta' ? 1.35 : sp.id === 'narwhal' ? 1.32 : sp.id === 'octopus' ? 1.62 : 1.05;

interface Portrait { dir:V3; size:number; weight:number; bank:number; loop?:number }

class Swimmer {
  bend = 0; roll = 0;
  private goal?: V3;
  private until = 0;
  private velocity: V3 = [0, 0, 0];
  target: V3 | null = null;
  yawRate = 0; pitchRate = 0; speed = 0; effort = .8;
  /** A leap or a roll drawn on top of the swimming body: height, extra pitch, extra roll. */
  lift = 0; tilt = 0; twist = 0; loop = 0;
  /** How it drifts while it lives at a place. Gone as soon as it swims on. */
  vel?: V3;
  /** Its number among those giving way, -1 when it is not one of them. */
  shy = -1;
  constructor(public pos: V3, public dir: V3, public size = 1) {}

  follow(r: Route, t: number, dt: number, held: boolean, rng: Rand, mood: string, social?: V3, passing = false): void {
    if (!held) this.target = null;
    if (!this.goal || t > this.until || len(sub(this.goal, this.pos)) < 0.6) {
      this.until = t + rng.range(4, 9);
      const side = this.pos[0] > r.c[0] ? -1 : 1;
      this.goal = add(r.c, [side * rng.range(2, 5), rng.range(-3, 3), rng.range(-3, 3)]);
    }
    const goal = this.target ?? social ?? this.goal;
    const delta = sub(goal, this.pos);
    const pace = mood === 'rest' ? 0.35 : mood === 'curious' ? 1.5 : 1;
    const speed = this.target ? 10 : passing ? 14 : social ? 5 : pace * (0.76 + r.len / r.lap);
    const desired = scale(delta, Math.min(passing ? 3 : social || held ? 1.7 : 0.65, speed / Math.max(.001, len(delta))));
    this.velocity = add(this.velocity, scale(sub(desired, this.velocity), 1 - Math.exp(-dt * (passing ? 9 : 3))));
    const next = add(this.pos, scale(this.velocity, dt));
    const want = len(this.velocity) > .04 ? norm(this.velocity) : this.dir;
    // Turn through a reversal rather than flipping when a finger changes direction.
    const angle = Math.atan2(this.dir[2], this.dir[0]);
    const turn = Math.atan2(-cross(this.dir, want)[1], this.dir[0] * want[0] + this.dir[2] * want[2]);
    const turnLimit = dt * (passing ? 2.3 : 1);
    const heading = angle + clamp(turn * (1 - Math.exp(-dt * 6)), -turnLimit, turnLimit);
    const slope = this.dir[1] + (clamp(want[1], -0.55, 0.55) - this.dir[1]) * (1 - Math.exp(-dt * 5));
    const horizontal = Math.sqrt(1 - slope * slope);
    this.dir = [Math.cos(heading) * horizontal, slope, Math.sin(heading) * horizontal];
    this.bend += (clamp(turn, -0.22, 0.22) - this.bend) * (1 - Math.exp(-dt * 3));
    this.roll = -this.bend * 1.4;
    this.pos = next;
  }

  crossNearCamera(position: V3, direction: V3, t: number, dt: number, bank: boolean): void {
    this.velocity = scale(sub(position, this.pos), 1 / dt);
    this.pos = position;
    this.dir = norm(add(this.dir, scale(sub(direction, this.dir), 1 - Math.exp(-dt * (t < CROSSING_START ? 1.6 : 4)))));
    this.bend *= Math.exp(-dt * 2);
    const window = Math.sin(Math.PI * clamp((t - 2.4) / 7.7)) ** 2;
    this.roll += ((bank ? -.36 * window : 0) - this.roll) * (1 - Math.exp(-dt * 2.7));
  }

  model(pos = this.pos, pose?: Portrait): Float32Array {
    let f = pose?.dir ?? this.dir;
    const natural=1-(pose?.weight??0);
    if (this.tilt) {
      const flat = Math.hypot(f[0], f[2]) || 1, a = clamp(Math.asin(clamp(f[1], -1, 1)) + this.tilt*natural, -1.35, 1.35);
      f = [f[0] / flat * Math.cos(a), Math.sin(a), f[2] / flat * Math.cos(a)];
    }
    let up = norm(sub([0, 1, 0], scale(f, f[1])));
    let side = cross(f, up);
    const loop=this.loop*natural+(pose?.loop??0);
    if(loop){
      const c=Math.cos(loop), s=Math.sin(loop);
      const nose=add(scale(f,c),scale(up,s));
      up=add(scale(up,c),scale(f,-s));
      f=nose;
    }
    const bank=(this.roll+this.twist)*natural+(pose?.bank??0);
    const cr = Math.cos(bank), sr = Math.sin(bank);
    const up2 = add(scale(up, cr), scale(side, sr));
    side = cross(f, up2); up = up2;
    const s = pose?.size ?? this.size;
    return new Float32Array([f[0] * s, f[1] * s, f[2] * s, 0, up[0] * s, up[1] * s, up[2] * s, 0, side[0] * s, side[1] * s, side[2] * s, 0, pos[0], pos[1], pos[2], 1]);
  }
}

/**
 * The home range of a group. The loop supplies its starting tangent and cruise speed.
 * Each lap takes a whole number of 4 second bars, so the sea repeats like a song does.
 */
export interface Route {
  c: V3; rx: number; rz: number; bob: number; lap: number; dir: number;
  phase: number; eight: boolean; len: number; near?: number;
}

/** Where on its route a group should be at time t. */
export function routeAt(r: Route, t: number): V3 {
  const a = r.phase + r.dir * (Math.PI * 2 * t) / r.lap;
  const y = r.c[1] + Math.sin(a + 0.48) * r.bob;
  const approach = (r.near ?? 0) * Math.max(0, Math.sin(a)) ** 4;
  return r.eight
    ? [r.c[0] + Math.cos(a) * r.rx, y, r.c[2] + Math.sin(a) * Math.cos(a) * r.rz * 2 + approach]
    : [r.c[0] + Math.cos(a) * r.rx, y, r.c[2] + Math.sin(a) * r.rz + approach];
}

const BAR = 4;
/** Makes a route and times its lap to the animal's own cruising speed, rounded to whole bars. */
export function makeRoute(c: V3, rx: number, rz: number, bob: number, speed: number, dir: number, phase: number, eight: boolean, near?: number): Route {
  const r: Route = { c, rx, rz, bob, lap: 1, dir, phase, eight, len: 0, near };
  let len = 0, prev = routeAt(r, 0);
  for (let k = 1; k <= 96; k++) { const p = routeAt(r, k / 96); len += Math.hypot(p[0] - prev[0], p[1] - prev[1], p[2] - prev[2]); prev = p; }
  r.len = len;
  r.lap = Math.max(4, Math.round(len / Math.max(0.2, speed) / BAR)) * BAR;
  return r;
}

/** Stagger the upper and lower currents, leaving the centre free for the play control.
 * Two neighbours start broadside at different depths. A solitary pod has room for a long pass. */
export function groupRoute(origin: V3, slot: number, paired: boolean, speed: number): Route {
  // One school passes up the channel and back into the reef. It stays on
  // a world-space route while the camera moves independently around it.
  if (slot === 3) return makeRoute(add(origin, [5, 10, 6]), 6.6, 3.2, 1.3, 1.55 + 0.25 * speed, 1, 0.18, false, 2);
  const left = slot === 0 || slot === 2;
  const height = paired ? [13.6, -10, -14.2][slot] : slot === 1 ? -11.5 : 14;
  const x = paired ? (left ? -7.2 : 7.8) : 0;
  // Swim into the channel broadside, then bank away. Depth and timing
  // differ between rows so the whole cast never turns in unison.
  const phase = [0.69, 0.42, 0.52][slot] * Math.PI;
  const depth = [9, 6, 10][slot];
  return makeRoute(add(origin, [x, height, depth]), paired ? 4.1 : 10, 2.8,
    1.4, clamp(0.26 + speed * 0.11, 0.35, 0.66), left ? -1 : 1, phase, false);
}

function swarmRoute(origin: V3, i: number, speed: number): Route {
  const side = i % 2 ? 1 : -1;
  const row = Math.floor(i / 2);
  const p: V3 = [side * (row === 0 ? 8 : 7), [2, 15, 18, -8, 8][row] ?? 0, 4];
  return makeRoute(add(origin, p), 3, 2.7, 1.6, 0.48 + speed * 0.2, side, side * 1.6, true);
}

function formation(leader: Swimmer, offset: V3, wave: number): V3 {
  const side = norm(cross(leader.dir, [0, 1, 0]));
  return add(leader.pos, add(scale(leader.dir, offset[0]), add([0, offset[1] + wave, 0], scale(side, offset[2]))));
}

interface Pod { coarse?:Mesh; fresh?: number; sp: Species; mesh: Mesh; leader: Swimmer; members: { sw: Swimmer; offset: V3; phase: number }[]; role: Voice; mind: Mind; route: Route }

/** One group in the water and the part of the music it plays. */
export interface Group { id: string; voice: Part; school: boolean; visible: number;
  role?: CastMember['role']; part?: Part; instrument?: CastMember['instrument']; species?: string; label?: string;
}

function entrySide(index: number): number { return (index * 3 + 4) % 5; }

/** Render slots are a prefix. Fades reverse in place if the trim changes
 * direction, and an off part keeps a single pickable silhouette. */
export class Formation {
  habit?: Habit;
  time = 0;
  pitch = 0;
  spread = 1;
  note = 0;
  age=99;
  spin=1;
  shift:V3=[0,0,0];
  visible = 0;
  /** The swimming clock. It runs with effort, so a sprint beats faster and a glide rests. */
  stroke = 0;
  intent?: Intent;
  /** The figure this shoal draws in its song, and how far it has formed, 0..1. */
  draws?: 'ring'|'rows';
  /** One of the family, playing round its leader. */
  frolic?: Frolic;
  figure = 0;
  /** How many of a playing shoal are out in the light, as a slow number. */
  out = 0;
  /** How far from home a hand last left the group. It drifts back slowly. */
  left: V3 = [0,0,0];
  settled = false;
  /** How far a shoal has drawn round its own place, 0..1. */
  housed = 0;
  heading: V3 = [1, 0, 0];
  private life: Float32Array;

  positions: V3[];
  alpha: Float32Array;

  constructor(readonly capacity: number) {
    this.life = new Float32Array(capacity);
    this.alpha = new Float32Array(capacity);

    this.positions = Array.from({ length: capacity }, () => [0, 0, 0]);
  }

  advance(dt: number, level: number, busy: number, pitch: number, waiting: boolean, residents = 0): void {
    this.time += dt * busy ** 1.4;
    this.spread = 1.4 - 0.4 * busy;
    this.pitch += (pitch - this.pitch) * (1 - Math.exp(-dt * 3.6));
    const target = waiting && level > 0 ? Math.round(this.capacity * residents * Math.min(1, level)) : Math.max(1, Math.round(this.capacity * level * 0.5));
    this.visible = 0;
    for (let i = 0; i < this.capacity; i++) {
      const entering = i < target;
      const speed = 1 / (1.12 + 0.56 * ((i * 0.618) % 1));
      const life = this.life[i] = clamp(this.life[i] + dt * (entering ? speed : -(0.62 + .65 * ((i * .73) % 1))));
      if (life > 0) this.visible = i + 1;
      const opacity = !level && !i ? 0.48 : 1;
      this.alpha[i] += (opacity * clamp(life * 2) - this.alpha[i]) * (1 - Math.exp(-dt * 9));
    }
  }

  /** Background shoals: how many fish are out follows how full the song is. They thin into the haze one by one. */
  thin(full: number, seed: number, dt: number): void {
    const keep = clamp(.12 + 1.05 * full), k = 1 - Math.exp(-dt * .9);
    let last = 0;
    for (let i = 0; i < this.capacity; i++) {
      const here = (seed + i * .618) % 1 < keep;
      this.alpha[i] += ((here ? 1 : 0) - this.alpha[i]) * k;
      if (this.alpha[i] > .02) last = i + 1;
    }
    this.visible = last;
  }

  // Approach from just beyond the frame, in the plane of the swimmer.
  // Keep the rendered position for the touch tests between GL frames.
  settle():void { this.life.fill(1); this.alpha.fill(1); this.visible=this.capacity; }

  place(i: number, p: ArrayLike<number>, offset: number, f: Frame, _direction: V3): V3 {
    const x = p[offset], y = p[offset + 1], z = p[offset + 2];
    const v = f.view, pos = this.positions[i], life = this.life[i];
    if (life === 1) {
      pos[0] = x; pos[1] = y; pos[2] = z;
      return pos;
    }
    const side = entrySide(i);
    const depth = -(v[2] * x + v[6] * y + v[10] * z + v[14]);
    const ease = (1 - life) ** 2;
    const arc = Math.sin(life * Math.PI) * Math.cos(1.9 * i) * 4;
    const dx = side < 2 ? ((side ? 1 : -1) * (depth / f.proj[0] + 4) - (v[0]*x + v[4]*y + v[8]*z + v[12])) * ease : arc;
    const dy = side === 2 || side === 3 ? ((side === 2 ? 1 : -1) * (depth / f.proj[5] + 4) - (v[1]*x + v[5]*y + v[9]*z + v[13])) * ease : arc;
    const dz = side === 4 ? -95 * ease : 0;
    for (let k = 0; k < 3; k++) pos[k] = p[offset + k] + dx*v[k*4] + dy*v[k*4+1] + dz*v[k*4+2];
    return pos;
  }
}

interface School {
  hidden?: boolean; fresh?: number;
  sp: Species; mesh: Mesh; leader: Swimmer; n: number; mind: Mind; route: Route;
  pos: Float32Array; vel: Float32Array; off: Float32Array; phase: Float32Array; inst: Mesh;
  bufPos: Float32Array; bufDir: Float32Array; bufCol: Float32Array;
  trail?: Trail;
}

export interface Disturbance { p: V3; t: number; s: number }

interface CollisionSphere { position: V3; radius: number }

/** Place in priority order and preserve depth. A displaced companion can never cross a placed silhouette. */
export function separateAnimals(spheres: CollisionSphere[], right: V3, up: V3, forward: V3): void {
  const accepted: CollisionSphere[] = [];
  for (const animal of spheres) {
    const p = animal.position;
    // The outermost boundary of all accepted clearance circles on the shortest exit ray.
    const nearest = accepted.find(other => len(sub(p, other.position)) < animal.radius + other.radius);
    if (nearest) {
      const delta = sub(p,nearest.position);
      const x = dot(delta,right),y = dot(delta,up);
      const axis = Math.hypot(x,y) > .001 ? norm(add(scale(right,x),scale(up,y))) : up;
      let extent = 0;
      for (const other of accepted) {
        const d = sub(p,other.position);
        const parallel = dot(d,axis);
        const rr = (animal.radius+other.radius+.06) ** 2;
        const perpendicular = dot(d,forward) ** 2 + Math.max(0,dot(d,d)-parallel*parallel-dot(d,forward)**2);
        if (perpendicular < rr) extent = Math.max(extent,-parallel + Math.sqrt(rr-perpendicular));
      }
      for (let k=0;k<3;k++) p[k] += axis[k]*extent;
    }
    accepted.push(animal);
  }
}

/** Groups gathered round one point in the water. */
interface Hand { groups:number[]; p:V3; to:V3; v:V3; turn:number; path:Trail }

export class Creatures {
  private depthHero: Program;
  private depthFish: Program;
  freeDepth() {
    this.gl.deleteProgram(this.depthHero.prog);
    this.gl.deleteProgram(this.depthFish.prog);
  }
  private hero: Program;
  private fish: Program;
  private pods: Pod[] = [];
  private schools: School[] = [];
  private rnd: Rand;
  /** The soundscape's layer levels and your trims: which part each group plays, and how loud. */
  private cast: Group[] = [];
  private formations: Formation[] = [];
  private waiting: Part[] = [];
  private joining?: Part;

  cues(joining?: Part, waiting: Part[] = []): void {
    if (joining && this.joining !== joining) this.note(joining);
    this.joining = joining;
    this.waiting = waiting;
  }
  private active: Part[] = VOICES;
  private full=.5;
  private section?:SongSection;
  /** Where the song is and how full it is: that sets what the animals do, how fast, and how many shoals are out. */
  song(full:number,section?:SongSection,rise=0,peaks=0):void {
    this.full=clamp(full); this.section=section??this.section;
    this.climb=clamp(rise,-1,1)*(this.gentle?.55:1);
    for(const form of this.formations) {
      if(!form.intent) continue;
      form.intent.full=this.full;
      if(section) form.intent.scene(section);
    }
    // The count starts again with every song, so only a step up is a big moment.
    if(this.peaks>=0 && peaks>this.peaks) this.celebrate();
    this.peaks=peaks;
  }
  /** You pressed the water down: everyone sinks a little and slows, then finds the song again. */
  settle(seconds=9):void { this.hushUntil=this.elapsed+seconds; this.joins=[]; }
  private hushUntil=0;
  private climb=0;
  private peaks=-1;
  private gentle=false;
  /** The music's direction as the animals feel it: it turns over seconds, never on a beat. */
  private rise=0;
  /** When each group joins in after a big moment: one after another, like a wave through the water. */
  private joins:number[]=[];
  private celebrate():void {
    for(let i=0;i<this.controlCount;i++) if(this.levelOf(i)>0 && !this.muted.has(i)) this.joins[i]=this.elapsed+.15+i*.55;
    for(let i=this.controlCount;i<this.cast.length;i++) this.flash[i]=.6;
  }

  // ---- places. An animal you leave at one of the nine places lives there until you free it.
  /** The rows of places for this window, high to low. The lights you aim for read them too. */
  rows:Rows=rowsUnder(.44);
  private top=.44;
  private places:({pan:number;pitch:number;slot:number;of:number;far:number}|undefined)[]=[];
  private settlePlaces():void {
    const at=this.cast.slice(0,this.controlCount).map(g=>g.role==='garden'?undefined:placeOf(this.shapes[g.voice]));
    this.places=at.map((p,i)=>{
      if(!p) return undefined;
      const same=at.flatMap((q,k)=>q && q.pan===p.pan && q.pitch===p.pitch?[k]:[]);
      return {...p,slot:same.indexOf(i),of:same.length,far:0};
    });
  }
  /** True while group i lives at a place you gave it. */
  placed(i:number):boolean { return !!this.places[i]; }
  /** How far back the camera sits, 1 for the closest seat. The animals stay on the reef instead of following it out. */
  back=1;
  /** How far out a place lies: far enough to see the whole animal beside the edge of the window, but in front of the sand and the rocks. */
  private seat(i:number,own:number,dt:number,f:Frame):void {
    const b=this.places[i]!, at=spotOf(b.pan,b.pitch,this.rows), 
      // On a wide window it is the height that a big body fills: low down it would hang behind the buttons.
      near=Math.max(15,own*Math.max(f.proj[0]*1.04,b.pitch<0?f.proj[5]*.95:0));
    // Under the waves a big back needs water over it: further out that is a smaller step down.
    const wet=this.surfaceStage && b.pitch>=0?(.9+.115*own)*f.proj[5]/(.13+this.rows[0]-at.y)+(b.pitch?0:clamp(own*.4,1.3,5.5)):0;
    const least=Math.max(10,own*f.proj[0]*.8,wet);
    const x=at.x/f.proj[0], y=at.y/f.proj[5];
    const way:V3=[f.fwd[0]+f.view[0]*x+f.view[1]*y,f.fwd[1]+f.view[4]*x+f.view[5]*y,f.fwd[2]+f.view[8]*x+f.view[9]*y];
    let far=clamp(dot(sub(this.home(i),f.cam),f.fwd),near,Math.max(near,50*this.back));
    far=clamp(wet,far,Math.max(far,46*this.back));
    if(way[1]<0) far=clamp((this.bed(f.cam[0]+far*way[0],f.cam[2]+far*way[2])+3.4+own*.3-f.cam[1])/way[1]-2,Math.min(far,least),far);
    const w2=dot(way,way);
    for(const rock of this.rocks){
      const to=sub(rock.p,f.cam), mid=dot(to,way)/w2, room=rock.r+own*.2+1.5, gap2=dot(to,to)-mid*mid*w2;
      if(mid>0 && gap2<room*room) far=clamp(mid-Math.sqrt((room*room-gap2)/w2)-3,Math.min(far,least),far);
    }
    b.far=b.far?b.far+(far-b.far)*(1-Math.exp(-dt*.8)):far;
  }
  /** Where body j of n is on the small loop round its group's place, `on` radians further along. */
  private berth(i:number,j:number,n:number,own:number,on:number,f:Frame):V3 {
    const b=this.places[i]!, at=spotOf(b.pan,b.pitch,this.rows), tall=(this.rows[0]-this.rows[2])/.76;
    const a=this.formations[i].intent!.angle+on+j/n*Math.PI*2, share=(b.slot/b.of*2+.25)*Math.PI, many=b.of>1?1:0;
    const deep=clamp(own*(.3+.1*n),1.3,5.5);
    const z=b.far+deep*Math.sin(a)+many*3*Math.sin(share);
    const x=at.x+many*.12*Math.cos(share)+(many?.07:.1)*Math.cos(a);
    const y=at.y+tall*(many*.075*Math.sin(share)+.035*Math.sin(a*.7+i*2)+.05*this.rise);
    const p=add(f.cam,add(scale(f.fwd,z),[
      f.view[0]*x*z/f.proj[0]+f.view[1]*y*z/f.proj[5],
      f.view[4]*x*z/f.proj[0]+f.view[5]*y*z/f.proj[5],
      f.view[8]*x*z/f.proj[0]+f.view[9]*y*z/f.proj[5]]));
    return this.wet(p,own*.6);
  }
  /** Whoever answers turns to whoever is singing. */
  private caller(i:number,p:V3):V3|undefined {
    let star=-1;
    if((this.singing[i]??0)<.3) for(let k=0;k<this.controlCount;k++)
      if(k!==i && (this.singing[k]??0)>Math.max(.55,this.singing[star]??0)) star=k;
    const at=star<0?undefined:this.leaderOf(star)?.pos;
    return at?norm(sub(at,p)):undefined;
  }

  // ---- company. Two of them meet, greet, do something together and part again.
  private bond?:{a:number;b:number;from:number;until:number;k:number;turn:number;kind:Together;side:number;p:V3};
  private nextMeet=8;
  private lastKind?:Together;
  /** How long an animal is, or how wide its shoal. */
  private lengthOf(i:number):number { const pod=this.pods[i]; return pod?pod.leader.size*pod.sp.length+(this.flits(i)?3.5:0):6; }
  private flits(i:number):boolean { return !this.pods[i] || this.formations[i].intent?.style.kind==='flit'; }
  private guest(i:number):Guest { const L=this.leaderOf(i)!; return {pos:L.pos,heading:this.formations[i].heading,speed:L.speed,own:this.lengthOf(i),cloud:this.flits(i)}; }
  /** It lives on one spot of the sea floor: the others come to it. */
  private sits(i:number):boolean { return this.cast[i].id==='rockfish'||this.cast[i].id==='anemone'; }
  /** Two groups swim together for a while. The bigger one leads. */
  pair(a:number,b:number,seconds=20,kind?:Together):void {
    if(a===b || a>=this.controlCount || b>=this.controlCount || !this.leaderOf(a) || !this.leaderOf(b)) return;
    if(this.sits(b) || !this.sits(a) && this.lengthOf(b)>this.lengthOf(a)) [a,b]=[b,a];
    if(this.sits(a)) kind='circle';
    const p=this.leaderOf(a)!.pos, q=this.leaderOf(b)!.pos, style=(i:number)=>this.formations[i].intent?.style;
    kind??=pick(this.lengthOf(a)/this.lengthOf(b),(style(a)?.turn??0)>.45 && (style(b)?.turn??0)>.45,style(a)?.kind==='drift'||style(b)?.kind==='drift',this.gentle,this.lastKind,this.rnd.next());
    this.lastKind=kind;
    this.bond={a,b,from:this.elapsed,until:this.elapsed+seconds,k:0,turn:0,kind,side:0,p:scale(add(p,q),.5)};
  }
  private meet(dt:number,f:Frame):void {
    const b=this.bond;
    if(b){
      const over=this.elapsed>b.until || this.muted.has(b.a) || this.muted.has(b.b), age=this.elapsed-b.from;
      b.side||=dot(sub(this.leaderOf(b.a)!.pos,this.leaderOf(b.b)!.pos),[f.view[0],f.view[4],f.view[8]])<0?-1:1;
      // Face to face they perk up. Their light stays with the notes they play.
      if(age-dt<HELLO*.7 && age>=HELLO*.7 && !over) for(const i of [b.a,b.b]) this.formations[i].intent?.notice();
      b.k+=((over?0:1)-b.k)*(1-Math.exp(-dt*(over?.8:.6)));
      b.turn+=dt*(this.gentle?.22:.36);
      if(over && b.k<.03){ this.bond=undefined; this.nextMeet=this.elapsed+(this.gentle?12:6)+8*Math.abs(drift(this.castSeed,this.elapsed)); return; }
      // They meet where one of them lives, or halfway, and that spot comes slowly to the middle of the water.
      const live=this.places[b.a]||this.sits(b.a)?b.a:this.places[b.b]?b.b:-1;
      const to=live>=0?this.leaderOf(live)!.pos:add(f.cam,scale(f.fwd,clamp(dot(sub(b.p,f.cam),f.fwd),20,40)));
      b.p=add(b.p,scale(sub(to,b.p),1-Math.exp(-dt*(live>=0?1:.12))));
      return;
    }
    if(this.elapsed<this.nextMeet || this.hand || this.star) return;
    const free:number[]=[];
    for(let i=0;i<this.controlCount;i++) if(!this.places[i] && !this.muted.has(i) && (this.sits(i) || this.cast[i].role!=='garden') && this.cast[i].id!=='clownfish' && !this.waiting.includes(this.cast[i].voice)) free.push(i);
    this.nextMeet=this.elapsed+8;
    // The swimmers seek each other out first; whoever has nobody visits those on the rocks.
    const swims=free.filter(i=>!this.sits(i)), others=swims.length>1?swims:free;
    if(!swims.length || others.length<2) return;
    const a=swims[Math.floor(this.rnd.next()*swims.length)], b2=others.filter(i=>i!==a)[Math.floor(this.rnd.next()*(others.length-1))];
    this.pair(a,b2,this.gentle?26:22);
  }
  /** Where company draws a leader, and how much it hurries there. */
  private beside(i:number,goal:V3,f:Frame):{to:V3;haste:number} {
    const b=this.bond!, lead=i===b.a, age=this.elapsed-b.from;
    const to=beside(b.kind,lead,b.side||1,age,b.turn,this.guest(i),this.guest(lead?b.b:b.a),b.p,
      {right:[f.view[0],f.view[4],f.view[8]],up:[0,1,0],fwd:f.fwd,room:7/Math.max(1,f.proj[0]*.45)});
    return to ? {to:add(goal,scale(sub(to,goal),b.k*.9)),haste:b.k*haste(b.kind,age)*(this.gentle?.5:1)} : {to:goal,haste:0};
  }

  /** A ring forms as the song grows and drifts apart when it settles. Rows form with the beat. A hand breaks both. */
  private draw(i:number,form:Formation,dt:number,f:Frame):void {
    if(!form.draws) return;
    if(form.draws==='ring'){
      // It hangs in the water, not on the glass: when you look round it follows late.
      const ahead=add(f.cam,scale(f.fwd,23)), m=this.middle??ahead;
      this.middle=add(m,scale(sub(ahead,m),1-Math.exp(-dt*.7)));
    }
    const free=!this.places[i] && !this.hand?.groups.includes(i) && !this.star?.groups.includes(i) && !this.muted.has(i);
    const to=!free?0:form.draws==='rows'?smooth(.42,.8,this.full):this.section==='grow'||this.section==='big'?1:0;
    form.figure+=(to-form.figure)*(1-Math.exp(-dt*(free?.4:3)));
  }
  /** Where swimmer `j` of `n` is on a ring round the middle of the water. It leans, so it passes in front of you and behind. */
  private middle:V3|undefined;
  private onRing(i:number,j:number,n:number,t:number,f:Frame):V3 {
    const m=this.middle!, outer=this.cast[i].school;
    const right:V3=[f.view[0],f.view[4],f.view[8]], upward:V3=[f.view[1],f.view[5],f.view[9]];
    const r=Math.min(23/f.proj[0],16/f.proj[5])*(outer?.8:.46)*(1+.06*Math.sin(t*.4)), a=j/n*Math.PI*2+(outer?1:-1)*t*.17+.12*drift(j*3.1+i,t*.2);
    const lean=1.02+.22*drift(i+61,t*.05), sway=.35*drift(i+67,t*.04), c=r*Math.cos(a), s=r*Math.sin(a);
    return add(m,add(scale(right,c*Math.cos(sway)-s*Math.cos(lean)*Math.sin(sway)),
      add(scale(upward,s*Math.cos(lean)+c*Math.sin(sway)+.5*drift(j+i*7,t*.3)),scale(f.fwd,s*Math.sin(lean)))));
  }

  /** The group playing a solo. It swims round the middle of the view until it is let go. */
  private star?:Hand;
  get soloist():number { return this.star?.groups[0] ?? -1; }
  feature(i:number):void {
    if(i===this.soloist) return;
    this.settling.delete(i);
    if(this.star) this.sendHome(this.star);
    this.star=undefined;
    if(i<0 || i>=this.controlCount) return;
    const p=this.groupPos(i);
    if(!p) return;
    this.star={groups:[i],p:[...p],to:[...p],v:[0,0,0],turn:0,path:new Trail()};
    this.formations[i].intent?.perform();
  }

  /** Where your finger or mouse points in the water, how close the animals have let themselves be drawn, and until when. */
  private lure={eye:[0,0,0] as V3,ray:[0,0,-1] as V3,to:[0,0,-1] as V3,k:0,until:-1};
  attend(eye:V3,ray:V3):void {
    const l=this.lure;
    l.eye=eye; l.to=ray;
    if(l.k<.02) l.ray=ray;
    l.until=this.elapsed+4;
  }
  /** Version 2 of the touch: they notice the finger at once, and up close they are a pet, not a portrait. */
  private lively=false;
  still=false;
  setLively(on:boolean):void { this.lively=on; if(!on) { this.pets.clear(); this.nearer=0; } }
  /** Touched: it lights up and wakes. After a tap up close it also turns to you. */
  greet(i:number,tap:boolean):void {
    if(!this.cast[i]) return;
    this.flash[i]=1; this.formations[i]?.intent?.notice();
    if(tap) this.pets.get(i)?.greet();
  }
  /** How far a spot is pulled over toward the pointer. Whoever is near comes; whoever is far only leans. */
  private drawn(p:V3,own:number,f:Frame):V3 {
    const l=this.lure;
    if(l.k<.01) return [0,0,0];
    const depth=dot(sub(p,l.eye),f.fwd), near=Math.min(depth,14+own*1.3);
    const to=sub(add(l.eye,scale(l.ray,mix(depth,near,.55)/Math.max(.2,dot(l.ray,f.fwd)))),p), d=len(to);
    return scale(to,l.k*(own>9?.5:.78)*Math.exp(-((d/34)**2)));
  }
  /** How much each group is singing now, 0 to 1, and until when. It rises and falls over seconds. */
  private singing: number[] = [];
  private singUntil: number[] = [];
  /** Whoever sings comes a little closer, and those nearby lean over to it. */
  private listening(p:V3,i:number,f:Frame):V3 {
    const own=this.singing[i]??0, closer=scale(sub(f.cam,p),.2*own);
    let star=-1;
    for(let k=0;k<this.controlCount;k++) if(k!==i && (this.singing[k]??0)>Math.max(.05,own,this.singing[star]??0)) star=k;
    const at=star<0?undefined:(this.pods[star]??this.schools[star-this.pods.length])?.leader.pos;
    if(!at) return closer;
    const to=sub(at,p);
    return add(closer,scale(to,.24*(this.singing[star]-own)*Math.exp(-((len(to)/32)**2))));
  }
  private trims: LayerTrims = {};
  private shapes: Parts = {};
  private population?: Parameters<Creatures['populate']>;
  /** The group you're holding, or -1. */
  selected = -1;
  /** The group under the mouse, or -1: it lights up to show it can be led. */
  hover = -1;
  /** Each group's light from its last note, 1 on the note and fading. */
  private flash: number[] = [];
  private fleshHero: Program; private fleshFish: Program;
  /** Modelled animals waiting for their coat: one a frame, so the picture never stops. */
  private arriving: (() => void)[] = [];
  private wave = 0;
  constructor(private gl: GL) {
    this.fleshHero = program(gl, VS(false, true), FLESH_FS, 'animal');
    this.fleshFish = program(gl, VS(true, true), FLESH_FS, 'shoal');
    const depth = '#version 300 es\nprecision highp float; void main() {}';
    this.depthHero = program(gl, VS(false), depth, 'swimmer shadow');
    this.depthFish = program(gl, VS(true), depth, 'school shadow');
    this.hero = program(gl, VS(false), FS, 'creature');
    this.fish = program(gl, VS(true), FS, 'school');
    this.rnd = new Rand(7);
  }

  get animals(): string[] { return this.pods.map((p) => p.sp.id); }

  private muted=new Set<number>();
  private attenuation=new Map<number,number>();
  private shade:number[]=[];
  hold(i:number):void { this.selected=this.cast[i]?i:-1; }
  /** Sends a group off, along `way` on screen (x right, y up) when it was flicked. */
  mute(i:number,on:boolean,way?:readonly [number,number]):void {
    if(on) this.muted.add(i); else this.muted.delete(i);
    if(on && way) this.away.set(i,way); else this.away.delete(i);
  }
  private away=new Map<number,readonly [number,number]>();
  /** Where a leaping animal broke the surface since the last frame. */
  splashes:{p:V3;s:number}[]=[];
  private crowd:{i:number;j:number;p:V3;r:number}[]=[];
  /** Everyone's sideways speed for keeping out of each other's way. */
  private shy=new Shy();
  private nudge=[0,0,0];
  private readonly kin=(a:number,b:number)=>a>>6===b>>6;
  /** A cleaner may touch the one it cleans, and two in the same hand keep the places the hand gives them. */
  private readonly touching=(a:number,b:number)=>{
    const p=this.cast[a>>6]?.id, q=this.cast[b>>6]?.id;
    return p==='wrasse' && q==='turtle' || p==='turtle' && q==='wrasse';
  };
  /** Moves every body a little aside, as drawn and as it swims on. Its own route brings it back. */
  private giveWay(dt:number):void {
    const shy=this.shy;
    shy.begin();
    for(let i=0;i<this.pods.length;i++){
      const pod=this.pods[i], form=this.formations[i], g=this.cast[i];
      if(!form || g.role==='garden' || this.muted.has(i)) continue;
      const build=BUILDS[pod.sp.swim], hunts=HUNTERS.has(g.id);
      const firm=!!this.hand?.groups.includes(i) || i===this.soloist || i===this.selected;
      for(let j=0;j<form.visible;j++){
        const sw=j?pod.members[j-1]?.sw:pod.leader;
        if(!sw) break;
        sw.shy=shy.add(i<<6|j,form.positions[j],sw.dir,sw.size*pod.sp.length,build,firm,hunts,dt);
      }
    }
    shy.solve(dt,this.kin,this.touching);
    for(let i=0;i<this.pods.length;i++){
      const pod=this.pods[i], form=this.formations[i], g=this.cast[i];
      if(!form || g.role==='garden' || this.muted.has(i)) continue;
      const own=pod.leader.size*pod.sp.length;
      for(let j=0;j<form.visible;j++){
        const sw=j?pod.members[j-1]?.sw:pod.leader, at=form.positions[j];
        if(!sw) break;
        if(sw.shy<0) continue;
        const k=sw.shy*3, slip=shy.slip;
        // Never into the sand, nor out through the waves.
        const down=slip[k+1]<0 && this.floor && at[1]<this.bed(at[0],at[2])+1+own*.2;
        const out=slip[k+1]>0 && this.surfaceStage && at[1]>this.surfaceAt(at)-.9-.19*own;
        for(let c=0;c<3;c++){
          if(c===1 && (down||out)) continue;
          sw.pos[c]+=slip[k+c]*dt;
          if(at!==sw.pos) at[c]+=slip[k+c]*dt;
        }
      }
    }
  }
  private shore?:Frame['shore'];
  /** Height of the surface over a point, as it is drawn on screen. */
  private surfaceAt(p:V3):number {
    const s=this.shore;
    return s && this.surfaceStage ? s.eye[1]+s.slope*Math.max(6,dot(sub(p,s.eye),s.ahead)) : 0;
  }
  /** The sea floor, for a camera that swims. */
  ground(x:number,z:number):number { return this.bed(x,z); }
  dim(i:number,amount:number):void { this.attenuation.set(i,clamp(amount,0,2)); }
  brightness(i:number):number {
    const focus=this.selected>=0 && this.selected!==i ? .42 : this.hand && !this.hand.groups.includes(i) ? .72 : 1;
    const light=Math.min(focus===1?2:focus,this.attenuation.get(i)??this.levelOf(i))*(this.shade[i]??1);
    // Beside a solo, the partner up close stays a lit animal.
    return this.muted.has(i) ? light : Math.max(light,.8*(this.portraits.get(i)?.weight??0));
  }

  private rocks:{p:V3;r:number}[]=[];
  private occupied:{p:V3;r:number}[]=[];

  // Reserve space in draw order. Steer early with yielding(), then resolve
  // residual overlaps on the drawn positions without feeding impulses back
  // into yaw, pitch or the trail. Schools upload these same positions.
  private reserve(p:V3,r:number):void {
    for(let pass=0;pass<6;pass++){
      let contact=false;
      for(const list of [this.rocks,this.occupied]){
        for(const b of list){
          const x=p[0]-b.p[0], y=p[1]-b.p[1], z=p[2]-b.p[2];
          const space=b.r+r, d2=x*x+y*y+z*z;
          if(d2>=space*space) continue;
          const d=Math.sqrt(d2);
          if(d<.001) p[1]+=space;
          else {
            const k=(space-d)/d;
            p[0]+=x*k; p[1]+=y*k; p[2]+=z*k;
          }
          contact=contact || space-d>.002;
        }
      }
      const min=this.bed(p[0],p[2])+r;
      if(p[1]<min){ p[1]=min; contact=true; }
      if(!contact) break;
    }
    this.occupied.push({p,r});
  }

  private floor?:readonly [number,number,string,string];
  private trail?:{i:number;p:V3;until:number};
  private surfaceStage=false;
  private orbiting=false;
  private elapsed=0;
  private arrivals=0;
  private staged=false;
  private origin:V3=[0,0,0];
  private castSeed=0;
  private tempoScale=1;
  tempo(scale:number):void { this.tempoScale=clamp(scale,.4,2.5); }

  /** Outside the six crossing lanes, residents circle both flanks of the
   * channel. A camera turn reveals their routes without moving the schools. */
  private flank(s:School,lane:number,t:number,dt:number,f:Frame){
    const side=lane%2===0?1:-1, row=Math.floor(lane/2);
    const phase=t*(.075+.009*(row%4))+lane*2.4;
    const h=this.surfaceStage?-6-row%6*2.5:this.origin[1]-5+row%5*5;
    const p:V3=[side*((this.orbiting?57:41)+row%3*10+6*Math.sin(phase)),h+2*Math.sin(phase*.72)+2.4*this.rise,
      (this.orbiting?9:-8)+Math.floor(row/3)*14+10*Math.cos(phase)];
    s.leader.pos=p;
    s.leader.dir=norm([side*6*Math.cos(phase),1.44*Math.cos(phase*.72),-10*Math.sin(phase)]);
    // Cull only when the whole ribbon is well outside the lens. Re-seed
    // the formation on its moving route before it re-enters the view.
    const delta=sub(p,f.cam), depth=dot(delta,f.fwd);
    const lateral=Math.abs(dot(delta,[f.view[0],f.view[4],f.view[8]]));
    const hidden=depth < -22 || lateral > Math.max(0,depth)/f.proj[0]+22;
    if(!hidden && (s.hidden || this.elapsed<=dt)){
      for(let j=0;j<s.n;j++){
        const k=3*j;
        s.pos.set(add(p,[s.off[k],s.off[k+1],s.off[k+2]]),k);
      }
      s.vel.fill(0);
    }
    s.hidden=hidden;
  }

  /** The sea floor under a point, matching the drawn sand. */
  private bed(x:number,z:number,drop=25):number {
    const floor=this.floor;
    return floor ? this.origin[1]+floor[0]+floor[1]*(.67*Math.sin(x*.14+1.8*Math.sin(z*.11))+
      (fbm3(x*.042+this.castSeed,1,z*.046,3)-.5)*3) : this.origin[1]-drop+Math.sin(x*.13+Math.sin(z*.08)*2)*.75+
      (fbm3(x*.038+this.castSeed,0,z*.038,3)-.5)*6;
  }

  /** Six staggered shoals weave across the channel. Past the far edge they start again beyond the near one. */
  private crossing(lane:number,form:Formation,school:School,dt:number,f:Frame):void {
    const period=78, phase=(this.elapsed+lane*13+5)%period, sign=lane%2?1:-1, t=form.time;
    const reset=phase<dt || this.elapsed<=dt;
    if(phase<dt) this.arrivals++;
    const L=school.leader, z=(f.engine?-14:-5)-lane*1.6;
    // Begin and end beyond the edge of the widest window, never inside it.
    const span=Math.max(66,2*((40-z)/f.proj[0]+11));
    const at=(p:number,u:number):V3=>{
      const x=sign*(p/period-.5)*span;
      const y=this.surfaceStage?-6-lane*2.7+2.2*drift(lane+1,u*.13):this.origin[1]+11-(lane*7%17)+5*drift(lane+1,u*.12);
      return [this.origin[0]+x,y,this.origin[2]+z+5*drift(lane+20,u*.1)];
    };
    L.pos=at(phase,t);
    const next=at(phase+.4,t+.4);
    const target=this.trail, i=this.controlCount+lane;
    const pulled=target && i===target.i && this.elapsed<target.until;
    const ease=1-Math.exp(-dt*(pulled?6:1.1));
    const way=norm(sub(next,L.pos));
    L.pos[1]+=2.2*this.rise;
    form.shift=add(scale(form.shift,1-ease),pulled?scale(sub(target.p,L.pos),ease):[0,0,0]);
    L.pos=add(L.pos,form.shift);
    L.dir=norm(add(L.dir,scale(sub(way,L.dir),reset?1:1-Math.exp(-dt*2))));
    if(reset) this.reseed(school);
  }

  private reseed(school:School):void {
    const L=school.leader, side=norm(cross(L.dir,[0,1,0]));
    school.trail?.clear();
    for(let j=0;j<school.n;j++){
      const k=j*3;
      school.pos.set(add(add(L.pos,scale(L.dir,school.off[k]-6)),add([0,school.off[k+1],0],scale(side,school.off[k+2]))),k);
    }
    school.vel.fill(0);
  }

  /** The middle of a group's home range. Near the surface every animal keeps its own depth. */
  private home(i:number):V3 {
    const g=this.cast[i], C=(this.pods[i]??this.schools[i-this.pods.length]).route.c, id=g.id;
    if(this.surfaceStage) {
      const y=g.school?-11:({dolphin:-4.4,sailfish:-13,turtle:-5.6,humpback:-9.5} as Record<string,number>)[id]
        ?? (id==='flyingFish'?(g.role==='hero'?-3.6:-7):C[1]);
      return [C[0],y+this.surfaceAt(C),C[2]];
    }
    if(id==='seaOtter') return [C[0],this.origin[1]+9,C[2]];
    if(id==='lantern' && !g.school) return add(C,[0,-4,0]);
    if(id==='combJelly') return add(C,[5,-9,0]);
    return C;
  }

  /** Animals that belong to a spot on the sea floor. */
  private rooted(i:number,form:Formation,dt:number):void {
    const pod=this.pods[i], rock=this.cast[i].id==='rockfish';
    if(!pod) return;
    // After a solo it sinks back to its ledge.
    const k=form.age<.2 || !rock ? 1 : 1-Math.exp(-dt*.7);
    for(let j=0;j<form.capacity;j++){
      const sw=j?pod.members[j-1].sw:pod.leader;
      let x=(j%2?1:-1)*Math.ceil(j/2)*4.2, z=7-j, y=0;
      if(rock){
        // Perch, then drift a body length along the bed and settle again.
        const u=form.time*.09*(form.habit?.swim[2]??1)+j*3.1, move=drift(j+3,u);
        const ambush=form.habit?.middle??0;
        x+=2.4*ambush; y+=1.5*ambush;
        x+=3.4*move; z+=1.8*drift(j+8,u);
        y+=.5*Math.abs(drift(j+12,u*1.7));
        sw.dir=norm(add(sw.dir,scale(sub(norm([.94,.05*drift(j,u*2),.5*drift(j+5,u*.8)]),sw.dir),k)));
        sw.twist=.05*drift(j+9,form.time*.3);
      } else { sw.dir=norm([1,0,.23]); }
      const bed=this.bed(x,z,rock?20:25);
      if(this.enhanced && !rock){ x-=1.6; z+=4; }
      sw.pos=add(sw.pos,scale(sub([x,bed+(rock?1.25:.12)+y,z],sw.pos),k));
      form.positions[j]=sw.pos;
    }
    // Tapped, it swims up from where it sits.
    form.settled=true; form.heading=[...pod.leader.dir];
  }

  private stageMotion(i:number,form:Formation,dt:number,f:Frame,disturb:Disturbance[]):void {
    const g=this.cast[i],id=g.id,school=this.schools[i-this.pods.length];
    if(i>=this.controlCount) {
      const lane=i-this.controlCount;
      if(lane>=6) this.flank(school,lane-6,form.time,dt,f);
      else this.crossing(lane,form,school,dt,f);
      return;
    }
    const place=this.places[i];
    const guided=this.hand?.groups.includes(i)?this.hand:place?undefined:this.settling.get(i)?.hand;
    if(g.role==='garden'||id==='rockfish' && this.soloist!==i && !guided && !place) return this.rooted(i,form,dt);
    const pod=this.pods[i], L=(pod??school).leader, intent=form.intent!, style=intent.style;
    const sdt=dt*this.tempoScale*(this.hover===i && !guided ? this.lively?.5:.15 : 1), sp=(pod??school).sp;
    const length=school?3:L.size*sp.length;
    // The home range follows the shape of the window, never the camera, so looking around moves you, not them.
    const reach=clamp(25/f.proj[0],5.5,18);
    form.left=scale(form.left,Math.exp(-sdt/11));
    const C=add(this.home(i),form.left);
    this.draw(i,form,sdt,f);
    if(place) this.seat(i,school?9:length,dt,f);
    const right:V3=[f.view[0],f.view[4],f.view[8]], upward:V3=[f.view[1],f.view[5],f.view[9]];
    intent.advance(sdt);
    const muted=this.muted.has(i)||this.levelOf(i)===0;
    // On a phone a resting part waits at the side of the channel. Its
    // instrument can still be played before its entrance in the score.
    const channel=f.proj[0]>1.8 && !f.proof;
    const outside=(!place && !channel && !f.proof && this.waiting.includes(g.voice));
    const held=muted?undefined:guided??(this.star?.groups.includes(i)?this.star:undefined);
    const inHand=!!held;
    const lives=place && !muted && !held;
    // The soloist swims its circle at its own speed. Only a moving hand makes anyone sprint.
    const solo=inHand && held===this.star;
    // Under the mouse an animal slows down, so it is easy to take.
    const calm=this.hover===i && !inHand ? .4 : 1;
    if(place || this.selected!==i && (!school || !this.trail || this.elapsed>this.trail.until)) L.target=null;
    const rate=intent.rate(reach);
    const carrot=intent.route(C,reach,rate*1.7);
    let goal=carrot, chase=0, drawnTo:V3|undefined;
    if(!form.settled){
      form.settled=true;
      const from=lives?this.berth(i,0,1+(pod?.members.length??0),length,0,f):outside?add(C,[(i%2?1:-1)*(reach*2+(style.kind==='flit'?12:26)),0,0]):this.wet(intent.route(C,reach),length);
      L.pos=channel && !lives ? this.channel(from,length,i,f) : [...from]; L.speed=style.speed;
      L.dir=norm(outside?[i%2?-1:1,0,.1]:sub(carrot,from));
      form.heading=[...L.dir];
      pod?.members.forEach((m,j)=>{
        m.sw.pos=lives?this.berth(i,j+1,pod.members.length+1,length,0,f):style.kind==='flit'?this.spot(i,j+1,intent,C,reach,form.time):add(L.pos,this.place(form.heading,j+1,length,style.kind,m,form.time));
        m.sw.dir=[...L.dir]; m.sw.speed=style.speed;
      });
      if(school) this.reseed(school);
    }
    let gap=len(sub(carrot,L.pos)), wheel=0;
    if(muted){
      const way=this.away.get(i)??[i%2?-1:1,.12] as const, out=(68/f.proj[0]+length*.7);
      goal=add(add(f.cam,scale(f.fwd,36)),add(scale(right,way[0]*out),scale(upward,way[1]*out*Math.max(1,f.proj[0]/f.proj[5]))));
      chase=1;
    } else if(held){ goal=this.around(held,i,0,school?1:pod.members.length+1,school?9:length,style.speed,f); chase=held===this.star?.35:1; }
    else if(lives) {
      // One small loop round its place. A big swimmer takes its time, and it slows to listen.
      const width=.1*dot(sub(L.pos,f.cam),f.fwd)/f.proj[0];
      wheel=Math.min(.42,style.turn*.75,style.speed*.6/Math.max(1.3,width,length*.35))*intent.pace;
      intent.angle+=wheel*sdt;
    }
    else if(outside) goal=add(C,[(i%2?1:-1)*(reach*2+(style.kind==='flit'?12:26)),0,0]);
    else if(L.target){ goal=L.target; chase=1; }
    else {
      goal=add(goal,this.drawn(goal,length,f));
      const lean=this.listening(goal,i,f);
      goal=add(goal,lean);
      if(this.bond && (this.bond.a===i || this.bond.b===i)){
        const company=this.beside(i,goal,f);
        drawnTo=sub(company.to,goal); goal=company.to; chase=company.haste;
      }
      gap=Math.max(0,gap-len(lean)-(drawnTo?1.3*len(drawnTo):0)); // leaning over, or being with someone, is not falling behind
      intent.angle+=rate*intent.pace*sdt*clamp(1.7-gap/(style.speed*3.4+length*.45));
      chase=Math.max(chase,.8*clamp((gap-style.speed*3-length*.3)/9));
      if(this.lively) chase=Math.max(chase,.5*this.lure.k*clamp(len(sub(goal,L.pos))/14));
    }
    const free=!muted&&(!outside||inHand);
    if(free && !L.target && this.surfaceStage) intent.launch();
    const bodies=pod?[L,...pod.members.map(m=>m.sw)]:[L];
    const family=style.kind!=='flit' && style.kind!=='drift' && free && !held && !lives && !L.target && form.figure<.02 && !this.still;
    form.frolic??=new Frolic(this.castSeed+i*7);
    form.frolic.step(form.time,Math.min(bodies.length,form.visible)-1,family,this.gentle,()=>this.rnd.next());
    const flat=norm([L.dir[0],0,L.dir[2]]);
    form.heading=norm(add(form.heading,scale(sub(flat,form.heading),1-Math.exp(-sdt*1.1))));
    for(let j=0;j<bodies.length;j++){
      const sw=bodies[j], own=j?sw.size*sp.length:length, m=j?pod.members[j-1]:null;
      if(lives){
        const n=bodies.length;
        let loop=this.berth(i,j,n,own,0,f);
        // It keeps its place, but leans well out of it toward the finger.
        if(this.lively) loop=add(loop,scale(this.drawn(loop,own,f),.45));
        if(style.kind==='drift') this.floatBody(sw,loop,j,own,form,.12,sdt,id);
        else {
          const along=scale(sub(this.berth(i,j,n,own,.06,f),loop),wheel/.06);
          const look=this.caller(i,sw.pos);
          if(look) for(const k of [0,1,2]) along[k]=along[k]*.35+look[k]*.5;
          // Its own kin already have their seats on the loop; only others need room.
          loop=add(loop,scale(this.yielding(i,j,sw.pos,own,false),.6));
          dwell(sw,this.wet(loop,own*.6),along,Math.max(5,style.speed*1.6),style.turn,own,sdt);
        }
        this.flourish(sw,j,own,form,intent,style.kind,sdt,f);
        form.positions[j]=add(sw.pos,[0,sw.lift,0]);
        continue;
      }
      sw.vel=undefined;
      let to=goal, hurry=chase, pace=Math.max(style.speed,held?(solo?2.6:4.4)+.6*len(held.v)/(1+own*.35):chase?3:0)*(free?intent.pace:1)*calm, arrive=inHand?2.2:Math.max(1.2,style.speed*1.7);
      if(held){
        if(j) to=this.around(held,i,j,bodies.length,length,style.speed,f);
        hurry=solo?clamp(.12+len(sub(to,sw.pos))/30):clamp(.4+len(sub(to,sw.pos))/9);
      } else if(style.kind==='flit' && free && !L.target){
        to=this.spot(i,j,intent,C,reach,form.time);
        to=add(to,this.drawn(to,own,f));
        to=add(to,this.listening(to,i,f));
        // Little fish keep their own threads, and the whole cloud of them goes along.
        // At a stroll: nobody sprints to a friend.
        if(drawnTo){ to=add(to,scale(drawnTo,.85)); hurry=Math.min(hurry,.12); pace=Math.min(pace,style.speed*1.4); }
        // Small fish dart, then coast.
        pace*=.5+1.25*Math.max(0,drift(j*7+i,form.time*.7))+.5*intent.energy;
        arrive=1.1;
      } else if(m){
        to=add(L.pos,this.place(form.heading,j,length,style.kind,m,form.time));
        if(form.frolic.k && form.frolic.who===j) to=add(scale(to,1-form.frolic.k),scale(form.frolic.spot({pos:L.pos,heading:form.heading,speed:0,own:length},own),form.frolic.k));
        const lag=len(sub(to,sw.pos));
        // Aim past the slot, so a companion swims alongside instead of stopping on it.
        to=add(to,scale(form.heading,L.speed*1.2));
        pace=Math.max(style.speed*.8,L.speed*1.04); arrive=Math.max(1.2,L.speed*1.2);
        hurry=Math.max(chase*.8,.6*clamp((lag-own*.7)/14));
      }
      if(pod && form.figure>.02 && free && !held && !L.target){
        // Aim a little ahead on the ring, so they swim along it instead of stopping on it.
        const ring=this.onRing(i,j,bodies.length,form.time+1.4,f);
        to=add(scale(to,1-form.figure),scale(ring,form.figure));
        pace=Math.max(pace,2.2*form.figure); hurry=Math.max(hurry,.4*form.figure*clamp((len(sub(ring,sw.pos))-4)/12));
      }
      const habit=free && !held && !L.target && intent.leap<0 ? form.habit : undefined;
      if(!habit) form.habit?.end();
      if(habit && habit.weight>0) to=this.habitGoal(id,j,sw,to,own,habit);
      // Startled by something bigger it darts, and it noses into the way it is slipping.
      if(free && !held && sw.shy>=0){
        const fear=this.shy.fear[sw.shy], k=sw.shy*3;
        pace*=1+.8*fear; hurry=Math.max(hurry,.3*fear);
        to=add(to,scale([this.shy.slip[k],this.shy.slip[k+1],this.shy.slip[k+2]],.9));
      }
      // A gathered group already has its own places, a push would only knock them out of it.
      if(free && !held) to=add(to,this.yielding(i,j,sw.pos,own));
      if(free && style.kind!=='cruise' && style.kind!=='drift') to=add(to,this.startle(sw.pos,own,disturb,f));
      if(free && (!held || solo) && !L.target){
        const seen=this.within(to,sw,own,f);
        to=seen.to; hurry=Math.max(hurry,seen.about);
        // Its circle has to fit the screen, so once it is there a slow turner also swims slowly while it leads.
        const wide=solo?len(sub(held.p,f.cam))/f.proj[0]:1, gap=len(sub(to,sw.pos));
        const most=solo?mix(Math.min(seen.fast,style.turn*.55*wide),clamp(seen.fast,4,40),smooth(1,1.9,gap/wide)):seen.fast;
        pace=Math.min(pace,most/clamp(gap/arrive,.32,1.7+4.2*hurry));
      }
      if(form.habit && free && !held && !L.target) pace*=form.habit.swim[2]*(.65+.35*form.habit.drive);
      if(free) to=this.clearOfLens(this.wet(to,own),own,f,1);
      if(habit && habit.weight>0){
        const w=habit.weight;
        if(id==='spermWhale'||id==='angler'||id==='seal'||id==='manta'){
          pace*=1-w*(id==='manta'?.87:.99);
          hurry*=1-w;
        } else if(id==='blueWhale') pace*=1+.48*habit.middle;
        else if(id==='wrasse') pace+=w*1.8;
        else pace*=1-.48*habit.middle;
      }
      if(channel && L.target && !j && !held)pace=Math.max(pace,5);
      if(channel && free && !held && !L.target && !j) {
        to=this.channel(to,own,i,f);
        pace=Math.min(pace,Math.max(1.6,style.speed));
      }
      if(free && !held && !L.target && intent.leap<0 && !habit?.weight){
        // Left to themselves nobody races, however far behind: `most` is the speed that pace and hurry come to together.
        const most=Math.max(this.gentle?4.5:8,style.speed*(this.gentle?1.5:2));
        pace=Math.min(pace,most/1.7); hurry=Math.min(hurry,Math.max(0,(most/pace-1.7)/4.2));
      }
      if(style.kind==='drift') this.floatBody(sw,to,j,own,form,hurry,sdt,id);
      else swim(sw,to,pace,style.turn*(j?1.15:1),own,sdt,hurry,arrive,
        free && !held && !L.target && (id==='wrasse'||id==='butterflyfish'));
      if(held && !solo) sw.pos=add(sw.pos,this.tow(held,sub(to,sw.pos),own,sdt));
      if(free && this.surfaceStage){
        const top=this.surfaceAt(sw.pos)-.7-.17*own;
        if(sw.pos[1]>top) sw.pos[1]+=(top-sw.pos[1])*(1-Math.exp(-sdt*5));
      }
      if(free) sw.pos=this.clearOfLens(sw.pos,own,f,1-Math.exp(-sdt*2.2));
      if(channel && free && !held && !L.target && !j){
        // Large swimmers need room for the turn even after the nose
        // has passed the goal. Ease back in during that outward leg.
        const delta=sub(sw.pos,f.cam), z=dot(delta,f.fwd);
        const edge=Math.abs(dot(delta,right))*f.proj[0]/Math.max(1,z);
        const turn=smooth(.52,.92,edge);
        if(turn)sw.pos=add(sw.pos,scale(sub(this.channel(sw.pos,own,i,f),sw.pos),turn*(1-Math.exp(-sdt*5))));
      }
      this.flourish(sw,j,own,form,intent,style.kind,sdt,f);
      sw.loop=0;
      if(form.habit && form.habit.weight>0) this.habitPose(id,sw,own,form.habit);
      const drawn=add(sw.pos,[0,sw.lift,0]);
      form.positions[j]=sw.loop ? add(drawn,scale(form.heading,own*.33*Math.sin(sw.loop))) : drawn;
    }
    if(school){
      const wide=(lives?.5:inHand?.82:1.06)-.22*intent.energy*(lives?.4:1)+.13*drift(i+30,form.time*.12)-.12*this.rise;
      form.spread+=(wide-form.spread)*(1-Math.exp(-dt*1.6));
      form.housed+=((lives?1:0)-form.housed)*(1-Math.exp(-dt*1.2));
    }
  }

  // A habit moves the same steering target as a route. The hand, exits and
  // leaps keep priority. A cleaner follows a moving shell, never a fixed mark.
  private habitGoal(id:string,j:number,sw:Swimmer,to:V3,own:number,h:Habit):V3 {
    const w=h.weight, m=h.middle, t=h.age, side=j%2?1:-1;
    const towards=(p:V3)=>add(to,scale(sub(p,to),w));
    const [x,y,z]=sw.pos;
    switch(id){
      case 'clownfish': {
        const home=this.formations[this.cast.findIndex(g=>g.id==='anemone')];
        if(!home) break;
        const p=home.positions[j%home.capacity];
        const peek=smooth(5,7,t)*(1-smooth(8,10,t));
        return towards(add(p,[side*(.6+peek*1.7),1.1+1.5*peek,.4+peek]));
      }
      case 'wrasse': {
        const turtle=this.pods.find(p=>p.sp.id==='turtle');
        if(!turtle) break;
        const host=turtle.leader, span=host.size*turtle.sp.length;
        const along=scale(host.dir,span*(.14-.13*j)+host.speed*.7);
        const offset=scale(norm(cross(host.dir,[0,1,0])),side*span*.18);
        return towards(add(add(host.pos,along),add(offset,[0,span*.17+.48*Math.cos(t*3+j),0])));
      }
      case 'sailfish': {
        const prey=this.pods.find(p=>p.sp.id==='flyingFish')?.leader;
        if(prey) return towards(add(prey.pos,[0,-own*.46,-2]));
        break;
      }
      case 'garibaldi':
        return towards([side*4+3*Math.cos(t*.78),this.origin[1]-6+Math.sin(t),6+3*Math.sin(t*.78)]);
      case 'blueWhale': case 'lantern': case 'jelly':
        to[1]+=w*(id==='lantern'?8:id==='blueWhale'?5:3); break;
      case 'combJelly': return add(to,scale(sw.dir,-4*w));
      case 'dolphin': case 'flyingFish': case 'seal':
        to[1]+=w*5; break;
      case 'siphonophore': case 'seaOtter': return towards([x,y+.16,z]);
      case 'parrotfish': case 'butterflyfish': {
        const rock=this.rocks[j%2];
        if(!rock) break;
        const edge=rock.r+own*.36;
        return towards(add(rock.p,[-Math.sign(rock.p[0])*edge*.64,edge*.91,(j-1)*1.4]));
      }
      case 'tang':
        return towards([-8+side*2,this.origin[1]-6,10]);
      case 'angler': case 'spermWhale':
        return towards(add(sw.pos,scale(sw.dir,2)));
      case 'batRay': case 'eagleRay':
        return towards(add(sw.pos,scale(sw.dir,own*(.6-.24*m))));
    }
    return to;
  }

  private habitPose(id:string,sw:Swimmer,own:number,h:Habit):void {
    const w=h.weight, m=h.middle, t=h.age;
    const pitch=Math.asin(clamp(sw.dir[1],-1,1));
    const setPitch=(a:number)=>{ sw.tilt+=(a-pitch-sw.tilt)*w; };
    // Ended early, a full turn goes on to the nearer upright.
    const k=smooth(0,1,h.hold), turn=(a:number)=>mix(a>Math.PI?2*Math.PI:0,a,k);

    switch(id){
      case 'spermWhale': setPitch(1.33); break;
      case 'seal': setPitch(1.1); break;
      case 'babyHumpback': sw.twist+=turn(2*Math.PI*smooth(1,11,t)); break;
      case 'seaOtter':
        // The model is already lying belly up, paws above the chest.
        sw.twist=sw.twist*(1-w)+.22*w*Math.sin(t*1.4);
        setPitch(.13); break;
      case 'manta':
        sw.loop=turn(2*Math.PI*smooth(0,12,t));
        sw.lift=own*.33*(1-Math.cos(sw.loop));
        sw.twist*=1-w;
        break;
      case 'turtle': case 'humpback': {
        const turtle=id==='turtle';
        setPitch(turtle?.55:.24);
        if(this.surfaceStage){
          const top=this.surfaceAt(sw.pos)-own*(turtle?.22:.15);
          sw.lift+=(top-sw.pos[1])*smooth(0,5,t)*(1-smooth(7,12,t))*k;
        }
        break;
      }
      case 'batRay': case 'eagleRay': {
        const dig=smooth(0,5,t)*(1-smooth(7,12,t))*k;
        sw.lift=dig*(this.bed(sw.pos[0],sw.pos[2])+own*.17-sw.pos[1]);
        setPitch(id==='batRay'?-.12:-.23);
        sw.twist=sw.twist*(1-w)+.14*m*Math.sin(3*t);
        break;
      }
      case 'butterflyfish': case 'parrotfish': case 'wrasse':
        sw.tilt-=m*(.27+.17*Math.cos(t*(id==='butterflyfish'?4:3))); break;
      case 'flyingFish': setPitch(.04); sw.twist*=1-w; break;
      case 'seaLion': sw.tilt+=.35*m; break;
      case 'dolphin': sw.twist+=.6*w*Math.sin(t*1.3); break;
    }
  }

  /** A companion's slot behind the leader: a loose echelon that keeps stretching and closing. */
  private place(heading:V3,j:number,length:number,kind:string,m:{offset:V3;phase:number},t:number):V3 {
    if(kind==='drift') return add(scale(m.offset,1+.22*drift(m.phase,t*.05)),[1.8*drift(m.phase+1,t*.07),2.4*drift(m.phase+2,t*.08),1.5*drift(m.phase+3,t*.06)]);
    const row=Math.ceil(j/2), sign=j%2?1:-1, side=norm(cross(heading,[0,1,0])), breathe=1+.3*drift(m.phase,t*.07);
    return add(scale(heading,-row*length*(.62+.4*drift(m.phase+5,t*.06))),
      add(scale(side,sign*row*length*.6*breathe),[0,sign*length*.3*drift(m.phase+9,t*.05)-row*length*.16,0]));
  }

  /** Where a small reef fish wants to be: its own thread through the group's range, or its own anemone. */
  private spot(i:number,j:number,intent:Intent,C:V3,reach:number,t:number):V3 {
    const n=i*13+j*5.3, tight=intent.shape.tight;
    if(this.cast[i].id==='clownfish'){
      let x=(j%2?1:-1)*Math.ceil(j/2)*1.55, z=7-j;
      const bed=this.bed(x,z);
      if(this.enhanced){ x+=-1.6+(j%2?1:-1)*1.45; z+=4; }
      return [x+2.5*tight*drift(n,t*.34),bed+3.3+(j%2)*1.1+1.5*drift(n+1,t*.29)+.8*intent.energy,z+2.2*drift(n+2,t*.31)];
    }
    const p=intent.route(C,reach,intent.rate(reach)*1.4-j*.42*tight);
    return add(p,[2.4*tight*drift(n,t*.21),2*tight*drift(n+1,t*.19),2.2*drift(n+2,t*.17)]);
  }

  /**
   * Keeps an animal in the picture, whole, with room for its own length. On a narrow screen it also comes about
   * before it reaches the edge, and never crosses faster than a thumb can follow.
   */
  private channel(p:V3,length:number,i:number,f:Frame):V3{
    const r:V3=[f.view[0],f.view[4],f.view[8]], u:V3=[f.view[1],f.view[5],f.view[9]];
    const d=sub(p,f.cam), z=clamp(dot(d,f.fwd),Math.max(18,length*f.proj[0]*.69),52*this.back);
    const width=z/f.proj[0], height=z/f.proj[5];
    const room=Math.max(width*.31,width*.75-length*.38);
    const x=room*Math.tanh(dot(d,r)/room);
    const lane=i===0?.15:i%2?-.14:.02;
    const y=clamp(.64*dot(d,u)+lane*height,-.31*height,.4*height);
    return this.wet(add(f.cam,add(scale(f.fwd,z),add(scale(r,x),scale(u,y)))),length);
  }

  private within(to:V3,sw:Swimmer,own:number,f:Frame):{to:V3;fast:number;about:number} {
    const narrow=smooth(1.9,3.4,f.proj[0]);
    const right:V3=[f.view[0],f.view[4],f.view[8]], upward:V3=[f.view[1],f.view[5],f.view[9]];
    const d=sub(to,f.cam), deep=dot(d,f.fwd);
    // Far enough back to see most of a big one, and to turn it round in the space there is.
    const depth=Math.max(deep,own*f.proj[0]*mix(.62,.42,narrow),9), wide=depth/f.proj[0], tall=depth/f.proj[5];
    const soft=(x:number,lo:number,hi:number)=>{ const c=(lo+hi)/2, h=(hi-lo)/2; return c+h*Math.tanh((x-c)/h); };
    const x=dot(d,right), y=dot(d,upward), room=mix(Math.max(wide*.4,wide*.96-own*.45),wide*FRAME.side,narrow);
    const nx=soft(x,-room,room), ny=soft(y,-tall*mix(.56,FRAME.low,narrow),tall*FRAME.high);
    const here=sub(sw.pos,f.cam), at=Math.max(6,dot(here,f.fwd));
    // Near the edge and still heading out: come about harder, not faster.
    const edge=dot(here,right)*f.proj[0]/at, out=dot(sw.dir,right)*Math.sign(edge);
    return {
      to:add(to,add(add(scale(right,nx-x),scale(upward,ny-y)),scale(f.fwd,depth-deep))),
      fast:narrow?mix(40,at/f.proj[0]*FRAME.fast/Math.max(1,this.tempoScale),narrow):Infinity,
      about:.8*narrow*smooth(.4,.85,Math.abs(edge))*smooth(-.3,.3,out),
    };
  }

  /** Big animals pass in front of you, never through you. */
  private clearOfLens(p:V3,own:number,f:Frame,k:number):V3 {
    const d=sub(p,f.cam), dist=len(d), near=4+own*1.35;
    return dist<near && dist>1e-3 ? add(p,scale(d,k*(near-dist)/dist)) : p;
  }

  /** Keeps a goal under the surface and off the sand. */
  private wet(p:V3,own:number):V3 {
    let y=p[1];
    if(this.surfaceStage) y=Math.min(y,this.surfaceAt(p)-.9-.19*own);
    if(this.floor) y=Math.max(y,this.bed(p[0],p[2])+1+own*.2);
    return [p[0],y,p[2]];
  }

  /** The groups in your hand. They wheel around it while it rests and stream behind it while it moves. */
  private hand?:Hand;
  // One destination per player. Released hands keep no touch capture or glow.
  private settling=new Map<number,{hand:Hand;until:number}>();
  gather(groups:number[],p:V3):void {
    const g=groups.filter(i=>i<this.controlCount && this.canGather(i));
    if(!g.length) return;
    for(const i of g) this.settling.delete(i);
    if(!this.hand) this.hand={groups:g,p:[...p],to:[...p],v:[0,0,0],turn:0,path:new Trail()};
    this.hand.groups=g; this.hand.to=[...p];
  }
  canGather(i:number):boolean { return !!this.cast[i] && this.cast[i].role!=='garden'; }
  /** The spot the gathered groups are swimming to, while there are any. */
  get handAt():V3|null { return this.hand?.p ?? null; }
  /** Lets the gathered groups go. A quick hand sends them off with a leap or a roll. */
  release(linger=false):void {
    const hand=this.hand;
    this.hand=undefined;
    if(!hand) return;
    if(linger) {
      for(const i of hand.groups) this.settling.set(i,{hand,until:this.elapsed+4.5});
    } else this.sendHome(hand);
  }
  private sendHome(hand:Hand):void {
    for(const i of hand.groups){
      const form=this.formations[i];
      form.left=sub(hand.p,this.home(i));
      if(len(hand.v)>7) form.intent?.perform();
    }
  }
  private moveHand(h:Hand|undefined,dt:number,ease=15):void {
    if(!h) return;
    const before=h.p;
    h.p=add(h.p,scale(sub(h.to,h.p),1-Math.exp(-dt*ease)));
    h.v=add(h.v,scale(sub(scale(sub(h.p,before),1/Math.max(dt,1e-3)),h.v),1-Math.exp(-dt*5)));
    h.turn+=dt; h.path.push(h.p);
  }
  /** The water your hand drags along carries whoever falls behind; close to the hand they swim on their own. */
  private tow(h:Hand,d:V3,own:number,dt:number):V3 {
    const gap=len(d), behind=gap-.45-own*.065;
    if(behind<=0) return [0,0,0];
    return scale(d,Math.min(behind*(this.lively?12:8)/(1+own*.07),this.lively?60:42)*smooth(0,this.lively?.1:.34,h.turn)*dt/gap);
  }
  /** Where body j of a gathered group wants to be. */
  private around(h:Hand,i:number,j:number,n:number,length:number,speed:number,f:Frame):V3 {
    // Keep the leader near the marked height. Companions can still circle it.
    if(!j && h!==this.star){
      const side:V3=[f.view[0],f.view[4],f.view[8]];
      return add(h.p,add(scale(side,.8*Math.sin(h.turn)),[0,.23*Math.sin(h.turn*1.4),0]));
    }
    const slot=h.groups.indexOf(i), way=slot%2?-1:1;
    const wide=len(sub(h.p,f.cam))/f.proj[0];
    const room=clamp(length*(.3+.13*n),1.7,7), R=Math.min(room,h===this.star?wide*.42:7)+slot*1.9;
    // A narrow screen has no room for the whole ring, so the group winds up it like a spiral stair.
    const stair=h===this.star?((j+.5)/n-.5)*Math.min((room-R)*5,wide*1.7):0;
    // The longer the animal, the slower it can turn: a whale in a small circle must not spin on the spot.
    const heavy=h===this.star?Math.min(1,R/(length*.42))**1.5:1;
    const a=way*(h.turn*Math.min(1.5,Math.max(3.4,speed)/R)*heavy+.75)+slot*2.1+j*2*Math.PI/n;
    const right:V3=[f.view[0],f.view[4],f.view[8]], tilt=(h===this.star?.16:.42)*Math.sin(h.turn*.23+slot*1.7);
    const wheel=add(h.p,add(scale(right,Math.cos(a)*R*1.15),add(scale(f.fwd,Math.sin(a)*R*.8),[0,stair+R*(tilt*Math.cos(a)+(h===this.star?.14:.3)*Math.sin(a*2+j)),0])));
    const quick=smooth(2.5,9,len(h.v));
    if(quick<=0) return wheel;
    const back=h.path.at(h.p,norm(add(h.v,[1e-3,0,0])),(j+slot*1.4)*Math.min(length*.5,3.4));
    const across=norm(cross(back.dir,[0,1,0])), s=h.turn*1.5+j*2.2+slot;
    const stream=add(back.p,add(scale(across,Math.sin(s)*length*.2),[0,Math.cos(s)*length*.2,0]));
    return add(scale(wheel,1-quick),scale(stream,quick));
  }

  /** Room for one another: a gentle lean away from any body in the way. Fish of one group keep about a body length. */
  private yielding(i:number,j:number,p:V3,own:number,kin=true):V3 {
    let push:V3=[0,0,0];
    for(const o of this.crowd){
      if(o.i===i && (o.j===j || !kin)) continue;
      const d=sub(p,o.p), dist=len(d), mate=o.i===i, room=(o.r+own)*(mate?.6:.44);
      if(dist<room && dist>1e-3) push=add(push,scale(d,(1-dist/room)*room*(mate?1.5:.9)/dist));
    }
    return push;
  }

  /** A sharp touch scatters the quick ones; a gentle one draws them in. */
  private startle(p:V3,own:number,disturb:Disturbance[],f:Frame):V3 {
    const d=disturb[disturb.length-1];
    if(!d || f.time-d.t>1.6 || own>7) return [0,0,0];
    const delta=sub(p,d.p), away=sub(delta,scale(f.fwd,dot(delta,f.fwd))), dist=len(away);
    return dist<10 && dist>1e-3 ? scale(away,(d.s>.5?9:-3)*(1-dist/10)*Math.exp(-(f.time-d.t)*1.4)/dist) : [0,0,0];
  }

  /** Jellies ride the water: each pulse of the bell lifts them, then they sink and lean with the drift. */
  private floatBody(sw:Swimmer,to:V3,j:number,own:number,form:Formation,chase:number,dt:number,id:string):void {
    const before=sw.pos, k=1-Math.exp(-dt*(.42*(form.habit?.swim[2]??1)+3.6*chase));
    sw.pos=add(sw.pos,scale(sub(to,sw.pos),k));
    if(id!=='siphonophore') sw.pos[1]+=.42*Math.cos(form.stroke*2.6+j*1.7)*dt;
    const v=scale(sub(sw.pos,before),1/Math.max(dt,1e-4)), yaw=.25+.9*drift(j+40,form.time*.045);
    const long=id==='siphonophore';
    const want=norm([Math.cos(yaw),long?.75+.4*drift(3,form.time*.05):clamp(v[1]*.05,-.12,.12),Math.sin(yaw)]);
    sw.dir=norm(add(sw.dir,scale(sub(want,sw.dir),1-Math.exp(-dt*.8))));
    const lean=clamp(-.16*v[0],-.5,.5)+.16*drift(j+44,form.time*.09);
    sw.roll+=(lean-sw.roll)*(1-Math.exp(-dt*.9));
    sw.speed=len(v); sw.effort=.9;
    void own;
  }

  /** Leaps, barrel rolls and the lean that shows a ray's back. */
  private flourish(sw:Swimmer,j:number,own:number,form:Formation,intent:Intent,kind:string,dt:number,f:Frame):void {
    const spin=intent.roll<1?clamp(intent.roll*1.35-j*.12):1;
    // Only the ones that roll in the sea go all the way round. A turtle or a whale shark leans over once and comes back.
    let twist=spin<=0||spin>=1?0:intent.style.acts.includes('roll')?Math.PI*2*(spin*spin*(3-2*spin)):.8*Math.sin(Math.PI*spin)**2;
    if(kind==='soar') twist+=present(sw.dir,sw.pos,f.cam,.62);
    else if(kind==='cruise') twist+=present(sw.dir,sw.pos,f.cam,.2)+.07*drift(j+intent.seed,form.time*.1);
    sw.tilt=0;
    const top=this.surfaceAt(sw.pos), before=sw.pos[1]+sw.lift-top, jump=intent.style.leap;
    sw.lift=0;
    const whale=own>9;
    if(jump && intent.leap>=0 && !(whale && j)){
      const age=intent.leap-j*.24, h=arc(age,jump.seconds), next=arc(age+.04,jump.seconds);
      // A whale is too heavy to fly like a dolphin: it stands up out of the sea, tail still in it, and falls on its side.
      const ease=(a:number,b:number)=>{ const x=clamp((age/jump.seconds-a)/(b-a)); return x*x*(3-2*x); };
      if(whale) twist+=1.35*ease(.34,.8)*(1-ease(1,1.24));
      if(h>0||next>0){
        const rise=(whale?own*.17:jump.rise*.72)+top-sw.pos[1];
        sw.lift=rise*h;
        if(whale) sw.tilt=1.05*ease(0,.3)*(1-ease(.5,.86));
        else sw.tilt=clamp(Math.atan2(rise*(next-h)/.04,Math.max(2.2,sw.speed)),-1.15,1.15)*clamp(age*3+.2)*clamp((jump.seconds-age)*2.5);
      }
      const now=sw.pos[1]+sw.lift-top;
      if(before*now<0) this.splashes.push({p:[sw.pos[0],top,sw.pos[2]],s:clamp(own/12,.1,1)});
    }
    sw.twist=twist;
    void dt;
  }

  private pendingStage?:Stage;
  configureStage(stage:Stage):void { this.pendingStage=stage; }

  populateCast(cast: readonly CastMember[], origin: V3, seed:number, detail:number):void {
    const stage=this.pendingStage;
    this.pendingStage=undefined;
    this.clear();
    this.staged=true;
    this.origin=[...origin]; this.castSeed=seed;
    this.population=undefined;
    this.rnd=new Rand(seed);
    this.history=[];this.picked=-1;
    this.passing=this.selected=this.hover=-1;
    const r=this.rnd;
    // Storage is pods followed by instanced schools. Each cast id stays attached to its part.
    const players=cast.filter(c=>c.role!=='scenery' && c.count>0)
      .slice(0,5)
      .sort((a,b)=>Number(a.role==='school')-Number(b.role==='school'));
    const realm=stage?.world;
    this.surfaceStage=realm==='coral';
    this.gentle=realm==='abyss';
    this.orbiting=stage?.id==='odyssey';
    const layout=stage && environmentFor(stage);
    this.floor=layout?.floor;
    this.rocks=(layout?.rocks??[]).map(([x,z,r])=>({p:[x,this.bed(x,z)-.15*r,z],r}));
    // The central island and the two near flanks use the same locations
    // across stages. Allow for the upper end of the random flank radii.
    if(this.floor){
      for(const [x,z,r] of [[-9,-12,8],[24,18,11],[-24,13,11]]){
        const y=this.bed(x,z)+(x===-9?-.12:.15)*r;
        this.rocks.push({p:[x,y,z],r:1.4*r});
      }
    }
    const habitat=gardenData.realms[realm as keyof typeof gardenData.realms];
    const controls=players.length;
    // The small life around the players sings with them, each group with one of this song's own parts.
    const parts=players.map(c=>c.part);
    const visitors=habitat ? habitatShoals(habitat.school,6) : [];
    const density=realm==='abyss'?.54:realm==='kelp'?.82:realm==='coral'?.74:1;
    for(const species of visitors) players.push({
      species,role:'school',part:'arp',instrument:'piano',plays:'',count:Math.round(24*density*habitat.schoolSize)
    });
    if(visitors.length){
      // Match the maximum round-4 six-school allocation at this quality
      // level. Divide residents into packs to bound neighbor search cost.
      const fish=detail>=.99?128:detail>=.79?104:detail>=.54?84:64;
      const capacity=Math.ceil(Math.round(fish*habitat.schoolSize)*3.45)+5*116;
      const native=habitatShoals(habitat.school,15).filter(id=>!!SCHOOLS[id]);
      const front=players.slice(controls).reduce((n,c)=>n+c.count,0);
      const packs=Math.ceil((capacity-front)/32);
      for(let j=0;j<packs;j++){
        const count=Math.floor((j+1)*(capacity-front)/packs)-Math.floor(j*(capacity-front)/packs);
        players.push({...players[controls],species:native[(6+j)%native.length],count});
      }
      players.slice(controls).forEach((c,j)=>{ c.part=parts[j%parts.length]; });
    }
    this.elapsed=this.arrivals=0;
    for(const [index,c] of players.entries()){
      const id=c.species, school=c.role==='school', hero=c.role==='hero';
      const background=index>=controls;
      const sp=(background?SCHOOLS[id]:SPECIES[id])??SCHOOLS[id]??(id==='flyingFish'?SCHOOLS.silverside:undefined);
      if(!sp) continue;
      const n=c.count;
      const name=id.replace(/([A-Z])/g,m=>' '+m.toLowerCase());
      const title=id==='babyHumpback'?'Humpback calf':id==='combJelly'?'Comb jelly':id==='jelly'?'Moon jellies':name[0].toUpperCase()+name.slice(1);
      const label=title+' · '+(c.part==='bass'?'low ':'')+c.instrument;
      this.cast.push({id,voice:c.part,visible:n,school,role:c.role,species:id,part:c.part,instrument:c.instrument,label});
      const form=new Formation(n);
      form.settle();this.formations.push(form);
      if(index<controls) {
        if(gait[id]) form.habit=new Habit(gait[id],Math.imul(seed+17,2654435761)^Math.imul(index+1,1013904223));
        form.intent=new Intent(styleOf(id,school),(seed%97)*.31+index*2.7,storyOf(stage?.id,id));
        form.draws=FIGURES[stage?.id??'']?.[id];
      }
      const y=id==='angler'?-5:id==='seaLion'?1:id==='babyHumpback'?-1:id==='siphonophore'?2:id==='garibaldi'?-6:hero?6.5:school?2:id==='butterflyfish'?3:id==='wrasse'?-4:id==='jelly'?1:id==='clownfish'?-2:c.role==='garden'?-4:0;
      const centre=add(origin,[0,y,id==='angler'?-5:7]);
      const route=makeRoute(centre,5,2,.8,sp.speed,1,0,false);
      const length=background?r.range(.91,1.55):id==='humpback'?16:id==='blueWhale'?20:id==='spermWhale'?19:id==='babyHumpback'?12:id==='combJelly'?6:id==='jelly'?7.8:id==='mola'?10:id==='manta'?11:id==='anemone'?6.8:hero?(n===1?17:n===2?11: n===3?8:4):school?2:n===1?7:n<=2?6:3.6;
      const scaleFactor=this.enhanced ? (id==='manta'?1.14:id==='clownfish'?1.24:id==='parrotfish'?1.12:1) : 1;
      const leader=new Swimmer(centre,[1,0,0],length*scaleFactor/sp.length);
      const mind=newMind(()=>r.next());
      const real=this.real(sp), mesh=real?this.bare():buildCreature(this.gl,sp,school?.22:detail);
      for(let j=0;j<n;j++) form.positions[j]=[...centre];
      if(school){
        const pos=new Float32Array(n*3),vel=pos.slice(),off=pos.slice(),phase=new Float32Array(n);
        const bufPos=new Float32Array(n*4),bufDir=bufPos.slice(),bufCol=bufPos.slice();
        for(let j=0;j<n;j++){
          off.set([(j/n-.5)*12,r.range(-1.45,1.45),r.range(-2,2)],3*j);
          pos.set(add(centre,[off[j*3],off[j*3+1],off[j*3+2]]),3*j);
          phase[j]=r.next()*6;
          bufPos[j*4+3]=leader.size*r.range(.71,1.1);
          bufCol.set([r.next(),0,r.range(.86,1.14),1],4*j);
        }
        const inst=this.instanceMesh(mesh,bufPos,bufDir,bufCol);
        const s:School={sp,mesh,leader,mind,route,n,pos,vel,off,phase,bufPos,bufDir,bufCol,inst,trail:new Trail()};
        this.schools.push(s); if(real) this.sculptSchool(s,background?.06:n>16?.2:.32,background?176:detail>.7?448:320);
      } else {
        const members:Pod['members']=[];
        for(let j=1;j<n;j++){
          const offset:V3=id==='jelly'?[Math.cos(j*2.4)*Math.sqrt(j)*4,Math.sin(j*2.4)*Math.sqrt(j)*3,-j*.68]:[(j%2?1:-1)*Math.ceil(j/2)*length*.81,(j%2?1:-1)*length*.36,-j];
          members.push({sw:new Swimmer(add(centre,offset),leader.dir,leader.size*(id==='humpback'?.57:r.range(.58,.81))),offset,phase:r.next()*6});
        }
        const coarse=!real&&detail>.45?buildCreature(this.gl,sp,.12):undefined;
        const pod:Pod={sp,mesh,coarse,leader,mind,route,members,role:roleOf(sp,hero,false)};
        this.pods.push(pod); if(real) this.sculptPod(pod,detail);
      }
    }
    this.controlCount=this.cast.length-(players.length-controls);
    this.flash=this.cast.map(()=>0);
    this.singing=[]; this.singUntil=[];
    this.settlePlaces();
  }

  /** Fills the water with today's animals and the realm's school fish. */
  populate(species: string[], schoolKind: string, schoolCount: number, origin: V3, seed: number, detail: number): void {

    this.population = [species, schoolKind, schoolCount, origin, seed, detail];
    this.clear();
    this.rnd = new Rand(seed);
    const r = this.rnd;
    this.born = -1; this.passing = -1; this.nextPass = 7; this.lastVisitor = -1;
    this.flash = [];
    const ssp = SCHOOLS[schoolKind];
    const hasSchool = !!ssp && schoolCount > 0;
    const animals = species.filter(id => SPECIES[id]).slice(0, hasSchool ? Math.max(1, Math.min(3, this.active.length - 2)) : Math.min(4,this.active.length));
    const roles = animals.map((id, i) => roleOf(SPECIES[id], i === 0, false));
    if (hasSchool) roles.push('arp');
    const voices = assignParts(roles, this.active);
    animals.forEach((id, si) => {
      const sp = SPECIES[id];
      if (!sp) return;
      const real = this.real(sp), m = real ? this.bare() : buildCreature(this.gl, sp, detail);
      const slot = si % 3;
      const route = groupRoute(origin, slot, slot === 0 ? voices.length > animals.length : animals.length > 2, sp.speed);
      if (si === 0) {
        route.c[1] = origin[1] + 5;
        route.c[2] += 15;
      }
      const start = routeAt(route, 0), dir = norm(sub(routeAt(route, 0.1), start));
      // Keep small animals legible and leave room for a whale to turn inside a phone frame.
      const length = sp.id === 'cell' ? 2.2 : sp.swim === 'wing' ? 6.8
        : sp.swim === 'paddle' || sp.swim === 'drift' ? 6.2 : 8.5;
      const size = clamp(sp.length, length, 11.8) / sp.length;
      const leader = new Swimmer(start, dir, size);

      const n = sp.id === 'freediver' ? 1 : Math.max(sp.id === 'octopus' || sp.id === 'narwhal' || sp.id === 'mola' ? 3 : 5, Math.min(sp.id === 'cell' ? 24 : 10, 2 * Math.round(r.range(sp.group[0], sp.group[1]))));
      const members: Pod['members'] = [];
      for (let i = 1; i < n; i++) {
        // Alternate above and below the leader so a broadside pod reads as
        // separate silhouettes. Spread the first cells into a loose spiral.
        const spacing = Math.min(6.5, size * sp.length);
        const row = Math.ceil(i / 2), side = i % 2 ? 1 : -1;
        const off: V3 = sp.id === 'cell'
          ? [Math.cos(i * 2.4) * Math.sqrt(i) * 2.2, Math.sin(i * 2.4) * Math.sqrt(i) * 1.35, r.range(-2, 2)]
          : [-Math.sqrt(row) * spacing * r.range(.58, 1.15), side * spacing * (0.12 + Math.sqrt(row) * 0.51), -side * spacing * r.range(0.4, 0.85)];
        const sw = new Swimmer(formation(leader, off, 0), dir, size * r.range(0.47, 0.76) * Math.min(1, 9 / (size * sp.length)));
        members.push({ sw, offset: off, phase: r.range(0, 10) });
      }
      this.cast.push({ id, voice: voices[si], school: false, visible: 0 });
      this.formations.push(new Formation(n));
      const pod: Pod = { sp, mesh: m, leader, members, role: roleOf(sp, si === 0, false), mind: newMind(() => r.next()), route };
      this.pods.push(pod); if (real) this.sculptPod(pod, detail);
    });
    this.foreground = this.preferredVisitor();
    // Bring the first large animal into the foreground before the first visit.
    const foreground = this.pods[this.foreground];
    if (foreground && this.foreground !== 0) {
      const first = this.pods[0];
      [first.route.c, foreground.route.c] = [foreground.route.c, first.route.c];
      const old = first.leader.pos;
      first.leader.pos = foreground.leader.pos;
      foreground.leader.pos = old;
      for (const pod of [first, foreground]) for (const member of pod.members) {
        member.sw.pos = formation(pod.leader, member.offset, 0);
      }
    }
    // Each additional layer gets a different native shoal.
    this.controlCount = Math.min(voices.length,animals.length+Number(hasSchool));
    this.kelpSchools = schoolKind === 'sardine' && origin[1] > -34;
    const controls = Math.max(0,voices.length-animals.length);
    const pool = habitatShoals(schoolKind, controls);
    // Journey eras before fish have no native shoal: keep their own school or none, never borrowed modern fish.
    const stock = pool.length ? pool : hasSchool && controls > 0 ? [schoolKind] : [];
    for (const [si,id] of stock.entries()) {
      const j = animals.length + si;
      const voice = voices[j] ?? 'sea';
      const main = si === 0 && hasSchool;
      const ssp = SCHOOLS[id];
      const n = si >= controls ? 24 : main ? Math.ceil(schoolCount * 3.45) : 116;
      if(n<=0) break;
      const slot = 3 + j - animals.length;
      const route = si >= controls
        ? makeRoute(add(origin, [(si%2 ? -1 : 1)*(7+(si%3)*1.7),[-5,4,13,18,-8,8][si%6],13]), 3.1,2,1,ssp.speed,si%2 ? 1 : -1,si*.89,false)
        : slot === 3 ? groupRoute(origin, slot, true, ssp.speed)
        : swarmRoute(origin, slot - 4, ssp.speed);
      this.cast.push({ id: ssp.id, voice, school: true, visible: 0 });
      this.formations.push(new Formation(n));
      const start = routeAt(route, 0), dir = norm(sub(routeAt(route, 0.1), start));
      const leader = new Swimmer(start, dir);
      const pos = new Float32Array(n * 3), vel = new Float32Array(n * 3), off = new Float32Array(n * 3), phase = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        // A tapered ribbon. Start in formation, avoiding a burst as the scene opens.
        const x = r.range(-1, 1), a = r.range(0, Math.PI * 2);
        const radius = Math.sqrt(r.next() * (1 - x * x));
        const offset: V3 = [x * (7.6 + .9 * Math.cos(a)), radius * Math.sin(a) * 4.2 + 2.1 * Math.sin(x * 3), radius * Math.cos(a) * 4.6];
        // Keep the first, pickable fish near the centre even when muted.
        if (!i) offset.fill(0);
        off.set(offset, i * 3);
        pos.set(formation(leader, offset, 0), i * 3);
        phase[i] = r.range(0, 20);
      }
      const real = this.real(ssp), fm = real ? this.bare() : buildCreature(this.gl, ssp, detail * 0.32);
      const bufPos = new Float32Array(n * 4), bufDir = new Float32Array(n * 4), bufCol = new Float32Array(n * 4);
      const silhouette = Math.max(...ssp.body.map(([,w,h])=>Math.max(w,h)));
      const residentScale = si >= controls ? 1.22 + .28 * clamp((.11-silhouette)/.075) : 1;
      for (let i = 0; i < n; i++) {
        bufCol[i * 4] = r.next(); bufCol[i * 4 + 2] = r.range(0.85, 1.2);
        bufPos[i * 4 + 3] = ssp.pattern === 47 ? r.range(3.4, 4.6) : ssp.pattern === 24 ? r.range(2.4, 3.5) : r.range(2.25, 3.9) * residentScale;
      }
      const inst = this.instanceMesh(fm, bufPos, bufDir, bufCol);
      const s: School = { sp: ssp, mesh: fm, leader, n, mind: newMind(() => r.next()), route, pos, vel, off, phase, inst, bufPos, bufDir, bufCol };
      this.schools.push(s); if (real) this.sculptSchool(s, .06, 176);
    }
  }

  /** Does this animal have a modelled body, and is there someone to model it? */
  private real(sp: Species): boolean { return canSculpt() && !!formOf(sp.id); }
  /** Nothing yet: what stands in for an animal while it is being modelled. */
  private bare(): Mesh { return mesh(this.gl, [{ loc: 0, size: 3, data: new Float32Array(9) }, { loc: 1, size: 3, data: new Float32Array(9) }, { loc: 2, size: 2, data: new Float32Array(6) }], new Uint32Array([0, 0, 0])); }

  private sculptPod(pod: Pod, detail: number): void {
    pod.fresh = 0;
    const wave = this.wave, form = formOf(pod.sp.id)!;
    model(pod.sp.id, [.08 + .5 * detail, .08], ([near, far]) => this.arriving.push(() => {
      if (wave !== this.wave) return;
      const m = dress(this.gl, form, near, pod.sp.length, detail > .9 ? 640 : detail > .7 ? 512 : 384);
      meshRadius.set(m, near.reach * pod.sp.length * 1.05);
      freeMesh(this.gl, pod.mesh);
      pod.mesh = m; pod.coarse = dress(this.gl, form, far, pod.sp.length, 0, m); pod.fresh = .001;
    }));
  }

  private sculptSchool(s: School, detail: number, wide: number): void {
    s.fresh = 0;
    const wave = this.wave, form = formOf(s.sp.id)!;
    model(s.sp.id, [detail], ([body]) => this.arriving.push(() => {
      if (wave !== this.wave) return;
      const gl = this.gl, m = dress(gl, form, body, s.sp.length, wide), old = s.inst;
      freeMesh(gl, s.mesh); s.mesh = m;
      s.inst = this.instanceMesh(m, s.bufPos, s.bufDir, s.bufCol);
      for (const loc of [4, 5, 6]) gl.deleteBuffer(old.buffers[loc]);
      gl.deleteVertexArray(old.vao);
      s.fresh = .001;
    }));
  }

  /** A second vertex array over the fish mesh's buffers, with per-fish data added. */
  private instanceMesh(base: Mesh, p: Float32Array, d: Float32Array, c: Float32Array): Mesh {
    const gl = this.gl;
    const vao = gl.createVertexArray()!;
    gl.bindVertexArray(vao);
    for (const loc of [0, 1, 2, 3]) {
      if (!base.buffers[loc]) continue;
      gl.bindBuffer(gl.ARRAY_BUFFER, base.buffers[loc]);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, loc === 2 ? 2 : 3, gl.FLOAT, false, 0, 0);
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, base.index!);
    const buffers: Record<number, WebGLBuffer> = {};
    for (const [loc, data] of [[4, p], [5, d], [6, c]] as [number, Float32Array][]) {
      const b = gl.createBuffer()!;
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 4, gl.FLOAT, false, 0, 0);
      gl.vertexAttribDivisor(loc, 1);
      buffers[loc] = b;
    }
    gl.bindVertexArray(null);
    return { vao, count: base.count, index: base.index, indexType: base.indexType, buffers };
  }

  /** Every group in the water, pods first, then schools, with the part each one plays now. */
  get groups(): Group[] { return this.cast.slice(0,this.controlCount); }
  enhanced=false;
  private controlCount = 0;

  setMix(layers: LayerTrims, trims: LayerTrims, parts: Parts, keep = false): void {
    this.trims = trims;
    this.shapes = parts;
    this.settlePlaces();
    const active = PARTS.filter(v => (layers[v] ?? 0) > 0);
    if (active.join() === this.active.join()) return;
    this.active = active;
    if (this.population && !keep) this.populate(...this.population);
  }

  private leaderOf(i: number): Swimmer | null {
    return i < this.pods.length ? this.pods[i]?.leader ?? null : this.schools[i - this.pods.length]?.leader ?? null;
  }

  /** How loud group i's part plays (your trim on it), 1 as composed. */
  levelOf(i: number): number {
    const g = this.cast[i];
    return g && i < this.controlCount ? this.trims[g.voice] ?? 1 : 1;
  }

  /** Group i's mood now: what it feels like doing, which colours its part of the music. */
  moodOf(i: number): string {
    const g = i < this.pods.length ? this.pods[i] : this.schools[i - this.pods.length];
    return !g ? 'roam' : this.selected === i ? 'curious' : g.mind.mood;
  }

  /**
   * The animals' small say in the music: a part swells a few percent as its animals swim the near side
   * of their loop and fades on the far side, and sounds from the side they are on.
   * It follows the route, so it comes back every lap like a slow breath, never at random.
   */
  lives(viewProj: Float32Array | null): Lives {
    const sum: Partial<Record<Voice, { lift: number; pan: number; n: number }>> = {};
    const all = [...this.pods, ...this.schools];
    this.groups.forEach((g, i) => {
      const voice = g.voice as Voice;
      if (!VOICES.includes(voice)) return;
      const s = viewProj ? this.screenOf(viewProj, i) : null;
      const r = all[i].route, p = all[i].leader.pos;
      const dc = len(sub(p, this.lastCam)), dm = len(sub(r.c, this.lastCam));
      const near = clamp((dm - dc) / Math.max(4, r.rx), -1, 1);
      const a = (sum[voice] ??= { lift: 0, pan: 0, n: 0 });
      a.lift += 1 + 0.16 * near;
      a.pan += s ? clamp(s.x, -1, 1) * 0.3 : 0;
      a.n++;
    });
    const out: Lives = {};
    for (const [v, a] of Object.entries(sum)) out[v as Voice] = { lift: a!.lift / a!.n, pan: a!.pan / a!.n };
    if(this.staged && viewProj){
      let background=0,total=0;
      const m=viewProj;
      for(const s of this.schools.slice(this.controlCount-this.pods.length)){
        total+=s.n;
        if(s.hidden) continue;
        for(let j=0;j<s.pos.length;j+=3){
          const x=s.pos[j],y=s.pos[j+1],z=s.pos[j+2];
          const w=m[3]*x+m[7]*y+m[11]*z+m[15];
          if(Math.abs(m[0]*x+m[4]*y+m[8]*z+m[12])<w && Math.abs(m[1]*x+m[5]*y+m[9]*z+m[13])<w) background++;
        }
      }
      Object.assign(out,{background,total,arrivals:this.arrivals});
    }
    return out;
  }

  /** Where group i is, for leading it. */
  // A negative index on a drawn stroke borrows the nearest passing school
  // without adding it to the pickable cast.
  private follower():number {
    if(this.trail && this.elapsed<this.trail.until) return this.trail.i;
    let best=-1,distance=Infinity;
    for(let j=this.controlCount;j<this.cast.length;j++){
      const leader=this.leaderOf(j);
      if(!leader)continue;
      const d=len(sub(leader.pos,this.origin));
      if(d<distance){distance=d;best=j;}
    }
    return best;
  }
  groupPos(i: number): V3 | null {
    const L=this.leaderOf(i<0?this.follower():i);
    return L ? L.lift ? add(L.pos,[0,L.lift,0]) : L.pos : null;
  }

  /** Where group i is on screen (-1..1, y up) and how far its reach goes, or null when it is behind you. */
  screenOf(viewProj: Float32Array, i: number): { x: number; y: number; r: number } | null {
    const L = this.leaderOf(i);
    if (!L) return null;
    const form = this.formations[i];
    if (!form?.visible) return null;
    const p = form.positions[0], m = viewProj;
    const w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15];
    if (w < 0.5) return null;
    const x = (m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12]) / w;
    const y = (m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13]) / w;
    if (!this.muted.has(i) && (Math.abs(x) > 1.2 || Math.abs(y) > 1.2)) return null;
    const size = i < this.pods.length ? this.pods[i].sp.length * L.size : 9;
    return { x, y, r: clamp(size / w, 0.12, 0.24) };
  }

  private handX=0; private handY=0; private guideUntil=0;
  private offsetX=0; private offsetY=0;
  private duetAt=-20; private choirAt=-20; private trickAt=-20;
  guide(x:number,y:number){this.handX=x;this.handY=y;this.guideUntil=this.elapsed+.25;}
  playPose(kind:'choir'|'duet'){
    if(kind==='duet')this.duetAt=this.elapsed;
    else this.choirAt=this.elapsed;
  }
  private closeLight=0;
  private pets=new Map<number,Pet>();
  /** 0..1: called right up to the glass. */
  nearer=0;
  private portraits=new Map<number,Portrait>();
  private facing:number[]=[];
  /** How far each player is into the close view, as lead and as partner. */
  private near:[number,number][]=[];
  private nearFrom:[number,number][]=[];
  private nearest=-1;

  /** Interpolate image position and angular size, then unproject. Linear
   * world travel would accelerate sharply at the near end of the glide. */
  framePlayers(f:Frame,current:number,t:number,zoom:number){
    this.closeLight=zoom;
    this.portraits.clear();
    if(!zoom){this.pets.clear();this.facing.length=this.near.length=0;this.nearest=-1;return;}
    // A new choice may come mid glide, so each glide starts from where the last one is.
    if(current!==this.nearest){this.nearFrom=this.near.map(n=>[...n]);this.nearest=current;}
    const right:V3=[f.view[0],f.view[4],f.view[8]], up:V3=[f.view[1],f.view[5],f.view[9]];
    const age=this.elapsed-this.trickAt;
    const trick=Math.sin(Math.PI*clamp(age/1.6))**2;
    const visit=(start:number)=>smooth(0,.85,this.elapsed-start)*(1-smooth(4,5.5,this.elapsed-start));
    const duet=visit(this.duetAt), choir=visit(this.choirAt);
    const hand=this.elapsed<this.guideUntil, ease=1-Math.exp(-f.dt*5);
    this.offsetX=mix(this.offsetX,hand?this.handX*.25:0,ease);
    this.offsetY=mix(this.offsetY,hand?this.handY*.29:0,ease);
    for(let i=0;i<this.controlCount;i++){
      const from=this.nearFrom[i]??[0,0];
      const lead=mix(from[0],+(i===current),t);
      const partner=mix(from[1],+(current>=0 && i!==current && i===(current+1)%this.controlCount),t);
      this.near[i]=[lead,partner];
      const weight=lead+partner;
      if(!weight){this.pets.delete(i);continue;}
      const side=partner/weight;
      const pod=this.pods[i], school=this.schools[i-this.pods.length], form=this.formations[i];
      const sp=(pod??school).sp, wing=sp.swim==='wing';
      const count=Math.min(form.visible,school?5:choir && !side?3:1);
      const sizes:number[]=[];
      let pet:Pet|undefined;
      if(this.lively){
        const L=(pod??school).leader;
        pet=this.pets.get(i);
        if(!pet){ this.pets.set(i,pet=new Pet(sp.swim,dot(L.dir,right),i)); if(i===current) pet.greet(); }
        const mine=i===current;
        pet.step(f.dt,{hand:mine && hand?[this.handX,this.handY]:undefined,aspect:f.proj[5]/f.proj[0],top:f.shore?Math.max(.08,this.top-.12):.7,near:mine?this.nearer:0,still:this.still});
        // It really swims: the strokes come faster as it does, and its back bends into the turn.
        form.stroke+=f.dt*1.5*pet.effort*weight;
        if(pod){ L.bend=mix(L.bend,pet.bend,weight); L.effort=mix(L.effort,.8+.7*pet.effort,weight); }
      }
      for(let j=0;j<count;j++){
        const w=weight*(j?(pod?choir:1-side):1);
        const k=j*4, sw=pod && (j?pod.members[j-1].sw:pod.leader), size=sw?.size??school.bufPos[k+3];
        const dir:V3=sw?.dir??[school.bufDir[k],school.bufDir[k+1],school.bufDir[k+2]];
        const delta=sub(form.positions[j],f.cam), depth=Math.max(1,dot(delta,f.fwd));
        const sign=this.facing[i]??=dot(dir,right)<0?-1:1;
        const drift=Math.sin(f.time*.54+i);
        const show=trick*(1-side);
        // By the shore the partner sits low, so the second mate moves in.
        let x=j ? (j%2?-.49:j===2 && f.shore?.08:.49) : mix(.026*drift+this.offsetX-.15*duet,.66-.49*duet,side);
        const partnerY=f.shore?.17:.32;
        let y=j ? (j>2?-.19:f.shore?.12:.21)+.015*drift :
          mix(.014*drift+(f.shore?Math.min(.06,this.offsetY+.13*show):this.offsetY+.13*show)*(1-duet)-.17*duet,mix(partnerY,this.surfaceStage?.13:.19,duet),side);
        let width=j ? .17 : mix(wing?.52:sp.id==='angler'?.5:['jelly','combJelly','anemone'].includes(sp.id)?.57:.66,.205+.23*duet,side);
        if(pet){
          const px=pet.x-.15*duet, py=pet.y*(1-duet)-.17*duet, big=wing?.52:sp.id==='angler'?.5:['jelly','combJelly','anemone'].includes(sp.id)?.57:.66;
          if(!j){ x=mix(px,.66-.49*duet,side); y=mix(py,mix(partnerY,this.surfaceStage?.13:.19,duet),side); width=mix(big*pet.grow,.205+.23*duet,side); }
          else {
            // The others swim along with it, a little behind, and burst apart when it plays its trick.
            const out=1+.7*pet.burst, lag=j*.05;
            x=px*(.9-lag)-pet.vx*lag+(j%2?-.36:.36)*out+.02*Math.sin(f.time*.9+j*2);
            y=py*(.9-lag)-pet.vy*lag+(j>2?-.15:.15)*out+.02*Math.sin(f.time*1.1+j);
            if(f.shore) y=Math.min(y,Math.max(.12,this.top-.08));
            width*=mix(1,pet.grow,.6);
          }
        }
        const z=1/mix(1/depth,1/(j?10:side*2+7),w);
        const px=mix(dot(delta,right)/depth,x/f.proj[0],w);
        const py=mix(dot(delta,up)/depth,y/f.proj[5],w);
        const p=add(f.cam,scale(add(f.fwd,add(scale(right,px),scale(up,py))),z));
        form.positions[j]=p;
        const heading=pet?norm(add(add(scale(right,Math.cos(pet.yaw)),scale(f.fwd,-Math.sin(pet.yaw))),scale(up,Math.tan(clamp(pet.pitch,-1.1,1.1))+.05*drift)))
          :norm(add(scale(right,sign),add(scale(f.fwd,-.19),scale(up,.09*drift+.55*show*Math.cos(age*3)))));
        const pose:Portrait={dir:norm(add(scale(dir,1-w),scale(heading,w))),weight:w,
          size:z*mix(size/depth,2*width/(sp.length*f.proj[0]),w),bank:w*((wing?.85:.06)+show*(wing?.48:sp.swim==='vertical'?.18:1.1))*sign};
        // Which side is up follows the way it faces, so a turn has no snap in it.
        if(pet){ pose.bank=w*((wing?.85:.06)*Math.cos(pet.yaw)+pet.bank); pose.loop=w*pet.loop; }
        if(sw || !j)this.portraits.set(i+j*100,pose);
        if(!sw) {
          school.bufPos.set(p,k);school.bufPos[k+3]=pose.size;school.bufDir.set(pose.dir,k);
          sizes.push(size);
        }
      }
      if(school){
        update(this.gl,school.inst,4,school.bufPos,count*4);
        update(this.gl,school.inst,5,school.bufDir,count*4);
        sizes.forEach((size,j)=>school.bufPos[j*4+3]=size);
      }
    }
  }

  private picked = -1;
  private member = 0;
  private history: {x:number;y:number;t:number}[][] = [];

  outline(m:Float32Array,i:number,width:number,height:number) {
    const form=this.formations[i], pod=this.pods[i], school=this.schools[i-this.pods.length];
    if(!form?.visible) return null;
    const j=!this.portraits.has(i) && this.picked===i && this.member<form.visible ? this.member : 0;
    const sw=pod && (j?pod.members[j-1].sw:pod.leader);
    const [x,y,z]=form.positions[j], w=m[3]*x+m[7]*y+m[11]*z+m[15];
    if(w<.5)return null;
    const pose=this.portraits.get(i+j*100);
    const axis=sw ? sw.model(form.positions[j],pose) : school.bufDir.subarray(j*4,j*4+3);
    const [a,b,c]=norm([axis[0],axis[1],axis[2]]);
    const dx=(m[0]*a+m[4]*b+m[8]*c)*width, dy=-(m[1]*a+m[5]*b+m[9]*c)*height;
    const size=sw ? (pose?.size??sw.size)*pod.sp.length : school.sp.length*(pose?.size??school.bufPos[j*4+3]);
    const radius=size*Math.hypot(m[1],m[5],m[9])*height/(4*w);
    const wing=pod?.sp.swim==='wing', upright=pod?.sp.swim==='vertical';
    const bell=pod && ['jelly','combJelly','anemone'].includes(pod.sp.id);
    const heightScale=bell?1.02:wing?(pod?.sp.id==='manta'?1.5:1.2):pod?.sp.id==='angler'?.8:upright?.38:.48;
    const span=bell?.8:wing?1.25:pose && upright?1.16:upright?.96:.65;
    return {x:width*.5*(1+(m[0]*x+m[4]*y+m[8]*z+m[12])/w),
      y:height*.5*(1-(m[1]*x+m[5]*y+m[9]*z+m[13])/w),
      rx:Math.max(26,12+Math.max(radius*span,bell?0:size*Math.hypot(dx,dy)/(3.5*w))),
      ry:Math.max(21,12+radius*heightScale),angle:bell?0:Math.atan2(dy,dx)};
  }

  /** Compare visible bodies in CSS pixels. A direct body hit beats a nearby
   * thumb target. At an overlap, prefer the nearer swimmer. */
  groupAt(m: Float32Array, nx: number, ny: number, width: number, height: number, reach = 18): number {
    const found=this.bodyUnder(m,nx,ny,width,height,reach,i=>i<this.controlCount && !this.muted.has(i));
    let best=found.who, score=found.score;
    // Only bridge a miss, never steal a present body hit. Cap extrapolation
    // in screen space so even a fast crossing leaves open water.
    if(best<0 && reach>=32) this.history.forEach((trail,i)=>{
      if(this.muted.has(i)||!trail.length)return;
      const a=trail[0], b=trail[trail.length-1], dt=b.t-a.t;
      if(dt<=0 || this.elapsed-b.t>.25)return;
      const dx=b.x-a.x,dy=b.y-a.y;
      const x=(nx-b.x)*width*.5,y=(ny-b.y)*height*.5;
      const u=clamp((x*dx*width*.5+y*dy*height*.5)/((dx*width*.5)**2+(dy*height*.5)**2||1),-1,.25/dt);
      const d=Math.hypot(x-u*dx*width*.5,y-u*dy*height*.5);
      if(Math.hypot(x,y)<85 && d<reach && d<score){score=d;best=i;}
    });
    this.picked=best;this.member=found.member;
    return best;
  }

  /** The closest body among some of the groups, and which of its members. */
  private bodyUnder(m:Float32Array,nx:number,ny:number,width:number,height:number,reach:number,among:(i:number)=>boolean) {
    let best=-1, member=0, candidate=0, score=Infinity;
    const focal=Math.hypot(m[1],m[5],m[9])*height*.5;
    const project=(p:V3)=>{
      const [x,y,z]=p, w=m[3]*x+m[7]*y+m[11]*z+m[15];
      const dx=((m[0]*x+m[4]*y+m[8]*z+m[12])/w-nx)*width*.5;
      const dy=((m[1]*x+m[5]*y+m[9]*z+m[13])/w-ny)*height*.5;
      return {x:dx,y:dy,w};
    };
    type Point=ReturnType<typeof project>;
    const hit=(i:number,a:Point,b:Point,radius:number)=>{
      if(a.w<.5 || b.w<.5) return;
      const dx=b.x-a.x, dy=b.y-a.y;
      const t=clamp(-(a.x*dx+a.y*dy)/(dx*dx+dy*dy||1));
      const d=Math.hypot(a.x+t*dx,a.y+t*dy), depth=mix(a.w,b.w,t);
      const body=clamp(focal*radius/depth,3,46);
      const gap=Math.max(0,d-body);
      if(gap>reach || d>Math.max(reach,body+12)) return;
      // A slim animal over a big glassy one is the one you mean.
      const cost=gap>0?gap+.15*d:d/body*.2+depth*.01+body*.006;
      if(cost<score){score=cost;best=i;member=candidate;}
    };
    this.pods.forEach((pod,i)=>{
      if(!among(i)) return;
      const form=this.formations[i];
      for(let j=0;j<form.visible;j++){
        if(form.alpha[j]<.2) continue;
        const sw=j?pod.members[j-1].sw:pod.leader;
        const pos=form.positions[j], length=sw.size*pod.sp.length;
        candidate=j;
        const centre=project(pos);
        hit(i,centre,centre,length*.08);
        let prev:Point|undefined, r=0;
        for(const [u,w,h,lift] of pod.sp.body){
          const p=add(pos,scale(sw.dir,(.5-u)*length));
          p[1]+=lift*length;
          const at=project(p), next=Math.max(w,h)*length;
          if(prev) hit(i,prev,at,(next+r)*.45);
          prev=at; r=next;
        }
        if(pod.sp.swim==='wing'){
          const model=sw.model(pos);
          const span=scale([model[8],model[9],model[10]],pod.sp.length*.73);
          const shoulder=add(pos,scale(sw.dir,length*.2));
          hit(i,project(sub(shoulder,span)),project(add(shoulder,span)),length*.08);
        }
      }
    });
    this.schools.forEach((school,j)=>{
      const i=this.pods.length+j, form=this.formations[i];
      if(!among(i) || school.hidden) return;
      for(let k=0;k<form.visible;k++) if(form.alpha[k]>=.2){
        candidate=k;
        const p=project(form.positions[k]);
        hit(i,p,p,school.sp.length*school.bufPos[k*4+3]*.15);
      }
    });
    return {who:best,member,score};
  }

  rememberBodies(m:Float32Array) {
    for(let i=0;i<this.controlCount;i++){
      const p=this.screenOf(m,i), trail=this.history[i]??=[];
      while(trail.length && this.elapsed-trail[0].t>.26)trail.shift();
      if(p && (!trail.length || this.elapsed-trail[trail.length-1].t>.035))trail.push({x:p.x,y:p.y,t:this.elapsed});
    }
  }

  /** A note of this part sounded: every group playing it lights up without accelerating. */
  note(voice: Part): void { this.cast.forEach((g, i) => { if(i>=this.controlCount && g.voice===voice) this.flash[i]=Math.max(this.flash[i]??0,.45); if (i < this.controlCount && g.voice === voice) { this.flash[i] = 1; this.singUntil[i]=this.elapsed+2.6; this.formations[i].note++; this.formations[i].age=0;
      this.formations[i].intent?.note(); } }); }
  /** Group i starts and darts apart, then finds its place again. */
  scatter(i:number):void { this.flash[i]=1; this.formations[i]?.intent?.perform(false); }
  /** The background animal under a screen point lights up: any part of its body, or a thumb's width beside it.
   * Where it is and the part it sings, or undefined over open water. */
  poke(m:Float32Array,nx:number,ny:number,width:number,height:number,reach=34):{at:V3;part:Part}|undefined {
    const {who,member}=this.bodyUnder(m,nx,ny,width,height,reach,i=>i>=this.controlCount);
    if(who<0) return;
    this.flash[who]=1;
    return {at:this.formations[who].positions[member],part:this.cast[who].voice as Part};
  }
  perform(i:number):void { this.trickAt=this.elapsed; this.pets.get(i)?.trick(); this.formations[i]?.intent?.perform(); if(this.cast[i]) this.flash[i]=1; }
  flashOf(i: number): number { return this.flash[i] ?? 0; }

  /** Leads group i toward a point: it follows your finger, then swims back to its route when you let go. */
  lead(i: number, p: V3): void {
    if(i<0 && this.staged){
      this.trail={i:this.follower(),p,until:this.elapsed+.35};
      return;
    }
    const g = i < this.pods.length ? this.pods[i] : this.schools[i - this.pods.length];
    if (!g) return;
    if(this.staged && i>=this.pods.length)this.trail={i,p,until:this.elapsed+.35};
    g.leader.target = p;
  }

  /** Only one visitor owns the camera at a time. */
  passing = -1;
  private foreground = 0;
  private kelpSchools = false;
  private lastVisitor = -1;
  private approach: V3 = [0, 0, 0];
  private passDepth = 0;
  private passForward: V3 = [0, 0, -1];
  private approachDirection: V3 = [1, 0, 0];

  private preferredVisitor(): number {
    for (const id of CLOSE_VISITORS) {
      const index = this.pods.findIndex(pod => pod.sp.id === id);
      if (index >= 0) return index;
    }
    return 0;
  }

  private visit(): void {
    const first = this.lastVisitor < 0;
    const other = this.pods.map((_, i) => i).filter(i => i !== this.lastVisitor);
    this.call(first ? this.preferredVisitor() : other[Math.floor(this.rnd.next() * other.length)] ?? 0);
    this.nextPass = this.rnd.range(18, 24);
  }
  private nextPass = 8;
  private sincePass = 0;
  private axis: V3 = [1, 0, 0];
  private centre: V3 = [0, 0, 0];
  private atPass = false;

  call(index = 0): string {
    const pod = this.pods[index];
    if (!pod) return '';
    this.passing = index;
    this.lastVisitor = index;
    this.sincePass = 0;
    this.nextPass = 20;
    this.atPass = false;
    // In the Journey some visitors have no part of their own.
    const part = this.groups[index]?.voice;
    if (part) this.note(part);
    return pod.sp.id;
  }

  glance(): V3 | null {
    const p = this.pods[this.passing];
    if (!p || !this.atPass) return null;
    const weight = Math.sin(Math.PI * this.sincePass / PASS_LENGTH) ** 2;
    return scale(sub(p.leader.pos, this.centre), .55 * weight);
  }

  private born = -1;
  private clock = 0;
  private lastCam: V3 = [0, 0, 0];

  /** Nominal home ranges for the path overlay. */
  routes(): Route[] { return [...this.pods.map((p) => p.route), ...this.schools.map((s) => s.route)]; }
  /** How far into its route each group is right now, seconds since the routes began. */
  get routeTime(): number { return this.born < 0 ? 0 : this.clock - this.born; }

  update(dt: number, f: Frame, disturb: Disturbance[]): void {
    this.arriving.shift()?.();
    for (const g of [...this.pods, ...this.schools]) if (g.fresh) g.fresh = Math.min(1, g.fresh + dt * 1.1);
    if (this.born < 0) this.born = f.time;
    this.clock = f.time; this.lastCam = f.cam;
    if(this.staged){
      this.elapsed+=dt;
      this.occupied.length=0;
      this.shore=f.shore; this.crowd=this.pods.flatMap((pod,i)=>i<this.controlCount && !this.muted.has(i) && this.cast[i].role!=='garden'
        ? [pod.leader,...pod.members.map(m=>m.sw)].map((sw,j)=>({i,j,p:sw.pos,r:sw.size*pod.sp.length})) : []);
      this.moveHand(this.hand,dt);
      if(this.settling.size) for(const [i,{hand,until}] of this.settling){
        if(this.elapsed>=until || this.muted.has(i)){
          this.sendHome(hand);
          this.settling.delete(i);
        }else this.moveHand(hand,dt);
      }
      if(this.star){
        // Centre stage: close enough to fill the view, far enough to see all of it.
        const i=this.soloist, pod=this.pods[i], own=pod?pod.leader.size*pod.sp.length:6;
        // Big ones need room to turn, and stay above the reef.
        const big=smooth(5,10,own), far=clamp(own*f.proj[0]*(1.25+.35*big),Math.max(6.5,4.6+own*(1.4+.8*big)),42), lift=f.shore && !this.surfaceStage ? -.05 : .06+.1*big;
        const at=add(f.cam,add(scale(f.fwd,far),[f.view[1]*far*lift,f.view[5]*far*lift,f.view[9]*far*lift]));
        this.star.to=this.wet(at,own);
        if(this.muted.has(i)) this.feature(-1);
      }
      this.moveHand(this.star,dt,1.3);
      if(this.star) this.star.v=[0,0,0];
      const hushed=this.elapsed<this.hushUntil;
      this.rise+=((hushed?-1.4:this.climb)-this.rise)*(1-Math.exp(-dt*(hushed?1.1:.7)));
      if(f.shore){
        // Where the waterline is on the glass, about as far out as a place.
        const s=f.shore, out=add(f.cam,scale(f.fwd,30)), up=s.eye[1]+s.slope*Math.max(6,dot(sub(out,s.eye),s.ahead))-out[1];
        this.top+=(clamp(up*f.view[5]*f.proj[5]/30-.08,.1,.44)-this.top)*(this.elapsed<=dt?1:1-Math.exp(-dt*.8));
      } else this.top=.44;
      if(this.top!==this.rows[0]) this.rows=rowsUnder(this.top);
      this.meet(dt,f);
      const lure=this.lure;
      lure.ray=norm(add(lure.ray,scale(sub(lure.to,lure.ray),1-Math.exp(-dt*(this.lively?9:3.2)))));
      lure.k+=((this.elapsed<lure.until && !this.hand?1:0)-lure.k)*(1-Math.exp(-dt*(this.elapsed<lure.until?this.lively?4:1.1:.5)));
      this.formations.forEach((form,i)=>{
        form.time+=dt*this.tempoScale;
        if(form.intent) form.intent.rise=this.rise;
        if((this.joins[i]??Infinity)<=this.elapsed){
          this.joins[i]=Infinity; this.flash[i]=1;
          // From a low place the surface is too far: it turns over where it is.
          form.intent?.celebrate(!((this.places[i]?.pitch??1)<0));
        }
        const h=form.habit;
        h?.advance(dt,form.time,!this.muted.has(i) && !this.hand?.groups.includes(i) &&
          i!==this.soloist && i!==this.selected && !this.places[i] && !this.waiting.includes(this.cast[i].voice));
        form.stroke+=dt*this.tempoScale*(form.intent ? .72+.62*form.intent.energy+.16*this.rise : 1+.22*this.rise)
          *(h ? h.swim[0]*h.drive : 1);
        this.stageMotion(i,form,dt,f,disturb);
        const pod=this.pods[i];
        if(pod && this.cast[i].role!=='garden'){
          for(let j=0;j<form.visible;j++){
            const sw=j?pod.members[j-1].sw:pod.leader;
            const at=form.positions[j], [x,y,z]=at;
            this.reserve(at,sw.size*pod.sp.length*.16);
            // Its own path gives way too. Left inside a rock it would be whipped round it.
            if(at!==sw.pos){ const k=1-Math.exp(-dt*6); sw.pos=[sw.pos[0]+(at[0]-x)*k,sw.pos[1]+(at[1]-y)*k,sw.pos[2]+(at[2]-z)*k]; }
          }
        }
        form.age+=dt;
        this.flash[i]*=Math.exp(-dt*2.2);
        this.singing[i]=mix(+((this.singUntil[i]??0)>this.elapsed),this.singing[i]??0,Math.exp(-dt/1.8));
        const lead=this.soloist, bright=lead<0?1:lead===i?1.18:.62;
        this.shade[i]=(this.shade[i]??1)+(bright-(this.shade[i]??1))*(1-Math.exp(-dt*1.6));
        const school=this.schools[i-this.pods.length];
        if(school && i>=this.controlCount){
          form.thin(this.full,(i-this.controlCount)*.37,dt);
          form.spread+=(1-.16*this.rise-form.spread)*(1-Math.exp(-dt*.6));
        }
        if(school) { if(!school.hidden)this.stepSchool(school,this.hover===i ? dt*.15 : dt,f,disturb,form); }
      });
      this.giveWay(dt);
      return;
    }
    const fade = Math.exp(-dt * 2.6);
    this.nextPass -= dt;
    if (this.nextPass <= 0 && this.selected < 0) this.visit();
    this.sincePass += dt;
    if (this.sincePass >= PASS_LENGTH || this.selected === this.passing) this.passing = -1;
    const pass = this.pods[this.passing];
    if (pass && !this.atPass) {
      this.atPass = true;
      const right = norm(cross(f.fwd, [0, 1, 0]));
      this.axis = scale(right, dot(sub(pass.leader.pos, f.cam), right) > 0 ? -1 : 1);
      this.passDepth = pass.sp.length * pass.leader.size * apparentLength(pass.sp) * f.proj[0] / 1.12;
      this.passForward = f.fwd;
      this.centre = add(add(f.cam, scale(f.fwd, this.passDepth)), [0, -.05 * this.passDepth, 0]);
      this.approach = pass.leader.pos;
      this.approachDirection = pass.leader.dir;
    }
    const touch = disturb[disturb.length - 1];
    const right = norm(cross(f.fwd, [0, 1, 0]));
    const live = (g: Pod | School, i: number) => {
      this.flash[i] = (this.flash[i] ?? 0) * fade;
      think(g.mind, dt, () => this.rnd.next(), this.selected === i ? 1.5 : 1);
      const group = this.cast[i], form = this.formations[i], shape = i < this.controlCount ? this.shapes[group.voice] : undefined;
      const previousPitch = form.pitch;
      form.advance(dt, this.levelOf(i), shape?.busy ?? 1, shape?.pitch ?? 0,
        i < this.controlCount && this.waiting.includes(group.voice), group.school ? .34 : .45);
      group.visible = form.visible;
      g.route.c[1] += (form.pitch - previousPitch) * 4;
      const school = i - this.pods.length;
      let goal: V3 | undefined;
      if (pass && i === this.passing) {
        const crossing = clamp((this.sincePass - CROSSING_START) / (CROSSING_END - CROSSING_START));
        const across = (crossing - .5) * this.passDepth * .61;
        const depth = this.passDepth * (.29 * (2 * crossing - 1) ** 2);
        const exit = clamp((this.sincePass - CROSSING_END) / (PASS_LENGTH - CROSSING_END));
        const position = add(this.centre, add(scale(this.axis, across + exit * 5), scale(this.passForward, depth + exit * 10)));
        const approaching = clamp(this.sincePass / CROSSING_START);
        const ease = approaching ** 2 * (3 - 2 * approaching);
        const from = add(this.approach, scale(this.approachDirection, approaching * 2));
        const direction = norm(add(scale(this.axis, 1), scale(this.passForward, (crossing - .5) * .52)));
        g.leader.crossNearCamera(add(scale(from, 1 - ease), scale(position, ease)), direction, this.sincePass, dt, pass.sp.swim === 'vertical');
        return form;
      } else if (school < 0 && touch && f.time - touch.t < 2.1 && i === 0) {
        goal = add(touch.p, [0, 3, 0]);
        g.mind.mood = 'curious';
      } else if (!g.leader.target && (
        (!pass && i === this.foreground) ||
        (pass && this.sincePass > 8.8 && i === (this.passing + 1) % this.pods.length)
      )) {
        const depth = g.leader.size * g.sp.length * f.proj[0] * 1.48; // a school can lead too, e.g. in eras with no large animals
        goal = add(f.cam, add(scale(f.fwd, depth), add(scale(right, Math.sin(f.time * .31) * depth * .24), [0, -depth * .12, 0])));
      } else if (school === 0 && pass) {
        // The bait ball gathers in the path, then the stragglers draft in its wake.
        goal = this.sincePass < 6.4 ? add(this.centre, scale(this.passForward, 11)) : add(pass.leader.pos, scale(this.axis, -8));
      } else if (school === 1) {
        const tide = (f.time - this.born) % 17;
        if (tide > 2.5 && tide < 7.5) goal = add(this.schools[0].leader.pos, [-6, -5, -1]);
      } else if (i === (this.passing + 1) % this.pods.length && pass && this.sincePass > 4) {
        goal = add(pass.leader.pos, add(scale(this.axis, -9), [0, -8, -7]));
      }
      if (school >= 0 && this.kelpSchools && !goal) {
        const lateral = dot(sub(g.route.c,f.cam),right);
        const depth = dot(sub(g.route.c,f.cam),f.fwd);
        const edge = Math.max(5,depth / f.proj[0] * .59);
        const inward = clamp(lateral,-edge,edge) - lateral;
        goal = add(g.route.c,add(scale(right,inward),[0, 2.6 + Math.sin(form.time*.44 + school)*1.9, 3.4]));
      }
      g.leader.follow(g.route, form.time, dt, this.selected === i, this.rnd, g.mind.mood, goal, this.passing === i);
      return form;
    };
    this.pods.forEach((pod, i) => {
      const form = live(pod, i);
      const L = pod.leader;
      if (pod.sp.swim === 'wing') L.roll += pod.sp.id === 'eagleRay'
        ? -.53 + .30 * Math.sin(form.time*.62 + i)
        : .33 * Math.sin(form.time * .52 + i * 2);
      if (pod.sp.id === 'mola') {
        const near = clamp((29 - len(sub(L.pos,f.cam))) / 13);
        const towardCamera = norm(sub(f.cam,L.pos));
        const broadside = norm(cross([0,1,0],towardCamera));
        // Preserve the crossing direction as the camera pans. End-on poses stay at depth.
        const heading = scale(broadside, dot(L.dir,broadside) < 0 ? -1 : 1);
        const presentation = near * near * (3 - 2 * near);
        L.dir = norm(add(scale(L.dir,1-presentation),scale(heading,presentation)));
        L.roll = .12 * Math.sin(form.time*.61+.52) * (1-.80*presentation);
      }
      form.place(0, L.pos, 0, f, L.dir);
      let j = 0;
      for (const m of pod.members) {
        const lag = Math.sin(form.time * (.32 + .035 * j) + m.phase);
        const offset = scale(m.offset, form.spread);
        offset[0] *= (pod.sp.id === 'octopus' || pod.sp.id === 'narwhal' ? 1.65 : 1.05) + .22 * lag;
        offset[1] += (i === this.passing ? -2.7 * (j + 1) : 0) + lag;
        offset[2] += 1.4 * Math.cos(form.time * .48 + m.phase);
        const want = formation(L, offset, Math.sin(form.time * 0.62 + m.phase) * 0.78);
        if (i === this.passing) for (let k = 0; k < 3; k++) want[k] += f.fwd[k] * (8 + 2.8 * j);
        // Roll the far end of the pod back into the viewing channel.
        const lateral = (want[0] - f.cam[0]) * f.view[0] + (want[2] - f.cam[2]) * f.view[8];
        const margin = Math.max(2, dot(sub(want, f.cam), f.fwd) / f.proj[0] - 3);
        const correction = clamp(lateral, -margin, margin) - lateral;
        want[0] += f.view[0] * correction * .86;
        want[2] += f.view[8] * correction * .86;
        const to = sub(want, m.sw.pos);
        const k = 1 - Math.exp(-dt * (.82 + .095 * (j % 5)));
        m.sw.pos = add(m.sw.pos, scale(to, k));
        const dir = norm(add(add(L.dir, [0, 0, .31 * Math.sin(form.time * .7 + m.phase)]), scale(to, 0.45)));
        m.sw.dir = norm(add(m.sw.dir, scale(sub(dir, m.sw.dir), k)));
        form.place(++j, m.sw.pos, 0, f, m.sw.dir);
        m.sw.bend = L.bend; m.sw.roll = L.roll;
      }
    });
    const up = norm(cross(right, f.fwd));
    const collision: CollisionSphere[] = [];
    const priority = this.pods.map((_,i)=>i);
    if (this.passing >= 0) priority.unshift(...priority.splice(this.passing,1));
    const collect = (i: number, j: number) => {
      const pod = this.pods[i], form = this.formations[i];
      const sw = j === 0 ? pod.leader : pod.members[j-1].sw;
      const position = form.positions[j];
      const radius = (meshRadius.get(pod.mesh) ?? pod.sp.length*.58)*sw.size;
      if ((i !== this.passing || j > 0) && collision.length && this.passing >= 0) {
        const hero = collision[0], depth = dot(sub(position,f.cam), f.fwd);
        const heroDepth = dot(sub(hero.position,f.cam), f.fwd);
        if (depth > 3 && heroDepth > 3) {
          const onPlane = sub(position, add(f.cam,scale(sub(hero.position,f.cam),depth/heroDepth)));
          const x = dot(onPlane,right),y = dot(onPlane,up);
          const need = hero.radius*depth/heroDepth*.74 + radius*.72;
          const outside = Math.hypot(x,y);
          if (outside < need) {
            const side = j === 0 && i % 2 === 0 && pod.sp.id !== 'octopus' ? 1 : -1;
            const clearance = side * Math.sqrt(Math.max(0,need*need-x*x));
            for (let k=0;k<3;k++) position[k] += up[k] * (clearance-y);
          }
        }
      }
      collision.push({position,radius});
    };
    for (const i of priority) if (this.formations[i].visible) collect(i,0);
    for (const i of priority) for (let j=1;j<this.formations[i].visible;j++) collect(i,j);
    separateAnimals(collision,right,up,f.fwd);
    this.schools.forEach((s, i) => {
      const form = live(s, this.pods.length + i);
      this.stepSchool(s, dt, f, disturb, form);
    });
  }

  private stepSchool(s: School, dt: number, f: Frame, disturb: Disturbance[], form: Formation): void {
    const L = s.leader;
    // Individual fish yield to large animals without pulling the whole route away.
    const big = this.pods.filter((p) => p.sp.length >= 3).map((p) => ({ p: p.leader.pos, R: p.sp.length * p.leader.size * 0.65 + 3 }));
    const fw = L.dir, up: V3 = [0, 1, 0], side = norm(cross(fw, up));
    const t = f.time;
    const spread = form.spread;
    const groupIndex=this.pods.length+this.schools.indexOf(s);
    // A staged shoal breathes with the phrase; it never pumps on the beat.
    const beat = this.staged ? 0 : f.beat * Math.min(1.5,this.levelOf(groupIndex));
    const trail = this.staged ? s.trail : undefined;
    trail?.push(L.pos);
    const burst = this.passing >= 0 && s === this.schools[0]
      ? Math.exp(-(((this.sincePass - 5.8) / .88) ** 2)) : 0;
    const width = 0.85 + 0.6 * Math.sqrt(form.visible / form.capacity);
    const speed = s.route.len / s.route.lap;
    // In your hand the whole school keeps up with it.
    const led = this.hand?.groups.includes(groupIndex) || this.settling.has(groupIndex);
    const k = 1 - Math.exp(-dt * (led ? 7 : 2.2)), damp = Math.exp(-dt * (led ? 5 : 1.5));
    // How many swimmers of a playing shoal are out follows how full the song is. They come and go one by one.
    const playing = this.staged && groupIndex < this.controlCount;
    if (playing) form.out += (clamp(.1 + 1.3 * this.full) * s.n - form.out) * (1 - Math.exp(-dt * .9));
    const out = playing ? Math.max(form.out, led ? s.n * .6 : 1) : s.n;
    const ring = form.draws === 'ring' ? form.figure : 0, rows = form.draws === 'rows' ? form.figure : 0;
    for (let i = 0; i < s.n; i++) {
      const i3 = i * 3;
      const tight = (1 - 0.26 * beat + burst * .47) * spread * width;
      let ox = s.off[i3] * tight, oz = s.off[i3 + 2] * tight;
      let oy = s.off[i3 + 1] * tight;
      const ribbon = Math.sin(ox * .32 + form.time * .68);
      oy += 1.85 * ribbon + ((i % 7 === 3) ? 5.5 * (1 - form.housed) : 0);

      oy += Math.sin(form.time * 0.7 + s.phase[i]) * (s.sp.pattern === 47 ? .74 : .34);
      if(form.housed>.01) oy*=1-.55*form.housed;
      const h=form.habit;
      if(h && !led && h.weight>0){
        const id=this.cast[groupIndex].id;
        if(id==='sardine'){
          oy=oy*(1-.63*h.weight)+(i%2?1:-1)*4*h.middle;
          oz*=1-.45*h.weight;
        } else if(id==='silverside'){
          oy*=1-.61*h.weight; oz*=1-.48*h.weight;
        } else if(id==='tang') oy+=.55*h.middle*Math.cos(form.time*2.7+i);
        else if(id==='fireflySquid') ox+=5*h.middle;
      }
      if (rows) {
        // Three lines, evenly spaced, with one slow wave through all of them.
        const file = Math.floor(i / 3), row = i % 3 - 1, long = Math.ceil(s.n / 3);
        ox += ((long * .5 - file - .5) * 2.5 - row * .8 - ox) * rows;
        oy += (row * 2.1 + .7 * Math.sin(file * .8 - form.time * 1.1) - oy) * rows;
        oz += (row * 1.1 - oz) * rows;
      }
      // Two independent stragglers outside each background ribbon.
      const stray=this.staged && groupIndex>=this.controlCount && i<2;
      if(stray) oy+=6*Math.sin(t*.29+s.phase[i]);
      // Each fish swims the water its leader swam, so the shoal bends through a turn like a river.
      const bend = trail?.at(L.pos, fw, 6*(1-form.housed) - ox);
      const across = bend ? norm(cross(bend.dir, up)) : side;
      let wx = bend ? (stray?9*Math.cos(t*.2+s.phase[i]):0)+bend.p[0]+across[0]*oz : (stray?9*Math.cos(t*.2+s.phase[i]):0)+L.pos[0] + fw[0] * ox + up[0] * oy + side[0] * oz;
      let wy = bend ? bend.p[1]+oy : L.pos[1] + (fw[1] + beat * .42) * ox + up[1] * oy + side[1] * oz;
      let wz = bend ? bend.p[2]+across[2]*oz : L.pos[2] + fw[2] * ox + up[2] * oy + side[2] * oz;
      let along: V3 | undefined;
      if (ring > .02) {
        const seat = this.onRing(groupIndex, i, Math.max(6, out), form.time, f), next = this.onRing(groupIndex, i, Math.max(6, out), form.time + .3, f);
        along = norm(sub(next, seat));
        wx += (seat[0] - wx) * ring; wy += (seat[1] - wy) * ring; wz += (seat[2] - wz) * ring;
      }
      let vx = s.vel[i3] * damp + (wx - s.pos[i3]) * k * 3;
      let vy = s.vel[i3 + 1] * damp + (wy - s.pos[i3 + 1]) * k * 3;
      let vz = s.vel[i3 + 2] * damp + (wz - s.pos[i3 + 2]) * k * 3;
      // Fan out around the passing body, opening a channel through the middle.
      vy += (i % 2 ? 1 : -1) * burst * dt * 34;
      // Neighbour separation and velocity matching around the moving ribbon.
      if(this.staged && !stray) for(let j=0;j<s.n;j++){
        if(i===j) continue;
        const k3=3*j,dx=s.pos[i3]-s.pos[k3],dy=s.pos[i3+1]-s.pos[k3+1],dz=s.pos[i3+2]-s.pos[k3+2];
        const d2=dx*dx+dy*dy+dz*dz;
        if(d2>9)continue;
        const d=Math.sqrt(d2);
        const repulse=Math.max(0,1.55-d)*12*dt/(d+.02);
        vx+=dx*repulse+(s.vel[k3]-vx)*dt*.24;
        vy+=dy*repulse+(s.vel[k3+1]-vy)*dt*.24;
        vz+=dz*repulse+(s.vel[k3+2]-vz)*dt*.24;
      }
      if(this.staged && !led) {
        const n=this.nudge;
        this.shy.part(s.pos[i3],s.pos[i3+1],s.pos[i3+2],n);
        vx+=n[0]*dt; vy+=n[1]*dt; vz+=n[2]*dt;
      } else for (const b of big) {
        const dx = s.pos[i3] - b.p[0], dy = s.pos[i3 + 1] - b.p[1], dz = s.pos[i3 + 2] - b.p[2];
        const dd = Math.hypot(dx, dy, dz);
        if (dd < b.R && dd > 1e-3) {
          const push = (1 - dd / b.R) * 32 * dt;
          vx += (dx / dd) * push; vy += (dy / dd) * push; vz += (dz / dd) * push;
        }
      }
      for (let di = Math.max(0, disturb.length - 4); di < disturb.length; di++) {
        const d = disturb[di];
        const age = t - d.t;
        if (age > 3) continue;
        // Measure in the touch plane so depth does not shield fish beneath the fingertip.
        const delta = sub([s.pos[i3], s.pos[i3 + 1], s.pos[i3 + 2]], d.p);
        const [dx, dy, dz] = sub(delta, scale(f.fwd, dot(delta, f.fwd)));
        const dd = Math.hypot(dx, dy, dz);
        const curious=this.staged && d.s<=.35;
        const R = curious?10:12*d.s;
        if (dd < R && dd > 1e-3) {
          const push = (1 - dd / R) * (curious?-16:135*d.s) * Math.exp(-age * 1.5) * dt;
          vx += (dx / dd) * push; vy += (dy / dd) * push; vz += (dz / dd) * push;
        }
      }
      s.vel[i3] = vx; s.vel[i3 + 1] = vy; s.vel[i3 + 2] = vz;
      if(this.surfaceStage && this.staged) vy-=Math.max(0,s.pos[i3+1]+1)*dt*23;
      s.pos[i3] += vx * dt; s.pos[i3 + 1] += vy * dt; s.pos[i3 + 2] += vz * dt;
      const sp = Math.hypot(vx, vy, vz);
      // fish face where they swim; when nearly still they face the school's way
      const blend = clamp(sp / (speed + 0.1));
      let dx = fw[0] * (1 - blend) + (vx / (sp || 1)) * blend, dy = (fw[1] * (1 - blend) + (vy / (sp || 1)) * blend) * 0.6;
      let dz = fw[2] * (1 - blend) + (vz / (sp || 1)) * blend;
      if (along) { dx += (along[0] - dx) * ring; dy += (along[1] - dy) * ring; dz += (along[2] - dz) * ring; }
      if (i >= form.visible) continue;
      if(playing && !led && !i && (f.proj[0]>1.8 || form.housed>.5) && !f.proof){
        // Keep a scout close to the head of the ribbon while its tail
        // streams past the margins.
        const k=1-Math.exp(-dt*3);
        for(let a=0;a<3;a++)s.pos[a]=mix(s.pos[a],L.pos[a],k);
      }
      const drawn=form.place(i,s.pos,i3,f,L.dir);
      if(playing && i<out) this.reserve(drawn,s.sp.length*s.bufPos[i*4+3]*.15);
      s.bufPos.set(drawn,i*4);
      s.bufCol[i * 4 + 3] = form.alpha[i] * clamp(out - i) * (s.fresh ?? 1);
      s.bufDir[i * 4] = dx; s.bufDir[i * 4 + 1] = dy; s.bufDir[i * 4 + 2] = dz; s.bufDir[i * 4 + 3] = s.phase[i];
      s.bufCol[i * 4 + 1] = L.bend * 0.5 + beat * .43 * Math.sin(s.phase[i]);
    }
    if (form.visible) update(this.gl, s.inst, 4, s.bufPos, form.visible * 4);
    if (form.visible) update(this.gl, s.inst, 5, s.bufDir, form.visible * 4);
    if (form.visible) update(this.gl, s.inst, 6, s.bufCol, form.visible * 4);
  }

  private setSpecies(p: Program, sp: Species, glow: number): void {
    const gl = this.gl;
    gl.uniform1f(p.u.uLen, sp.length);
    gl.uniform4f(p.u.uSwim, STYLE[sp.swim], sp.freq * 0.64, sp.amp, sp.wave);
    gl.uniform3fv(p.u.uTopC, hex(sp.top));
    gl.uniform3fv(p.u.uBellyC, hex(sp.belly));
    gl.uniform3fv(p.u.uAccentC, hex(sp.accent));
    gl.uniform1i(p.u.uPattern, sp.pattern);
    gl.uniform1f(p.u.uGlow, glow);
    gl.uniform1f(p.u.uShine, sp.pattern >= 20 ? 1.0 : 0.6);
    const e = [40,70,71,72,73,74,75,77].includes(sp.pattern)?[0,0,0,0]:eyeOf(sp);
    gl.uniform4f(p.u.uEye, e[0], e[1], e[2], e[3]);
    gl.uniform1f(p.u.uMouth, station(sp, .02)[2]);
    gl.uniform1f(p.u.uFish, SCALED.has(sp.pattern) ? 1 : 0);
  }

  /** With `aloft`, only the bodies that are above the water now. */
  render(f: Frame, glow: number, shadow = false, aloft = false): void {
    const gl = this.gl;
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    let p = shadow ? this.depthHero : this.hero;
    const music = (i: number) => {
      const form = this.formations[i];
      const joining = this.cast[i].voice === this.joining;
      gl.uniform1f(p.u.uBrightness,i>=this.controlCount ? (import.meta.env.DEV && f.debug===8 ? -1 : .76+.12*this.rise+.5*this.flashOf(i)) : this.brightness(i)*(1+.1*this.rise));
      const h=form.habit;
      const reach=h ? h.swim[1]*h.drive : 1;
      gl.uniform1f(p.u.uReach,reach);
      gl.uniform3f(p.u.uHabit,h?.weight??0,h?.middle??0,h?.age??0);
      if(h && this.cast[i].school){
        const sp=this.schools[i-this.pods.length].sp;
        gl.uniform4f(p.u.uSwim,STYLE[sp.swim],sp.freq*.64,sp.amp*reach,sp.wave);
      }
      gl.uniform1f(p.u.uClock, this.staged ? form.stroke : form.time);
      gl.uniform1f(p.u.uGhost, this.levelOf(i) === 0 && form.visible === 1 ? 1 : 0);
      const id=this.cast[i].id;
      const batch=id==='butterflyfish'?2:['lantern','rockfish','jelly'].includes(id)?1:0;
      const slot=Math.max(0,form.note-1)%Math.ceil(form.capacity/(batch||1));
      const progress=clamp(form.age/(['spermWhale','manta','batRay','whaleShark','humpback'].includes(id)?1.8:.54));
      // Fins and bells follow the phrase in one long stroke. Light still answers every note.
      const stroke=form.intent ? form.intent.stroke : id==='anemone' ? Math.max(.6*Math.sin(Math.PI*progress),clamp(f.breath)) : Math.sin(Math.PI*progress);
      gl.uniform3f(p.u.uAction,stroke,form.age*.65,batch);
      const pulse = import.meta.env.DEV && f.proof ? Number(f.debug===9) : Math.max(joining ? .48 : 0,this.flashOf(i));
      gl.uniform3f(p.u.uMusic, form.pitch,pulse,slot);
      return form;
    };
    const ready = new Set<Program>();
    const take = (q: Program) => { p = q; p.use(); if (!ready.has(p)) { ready.add(p); applyCommon(gl, p, f); } };
    take(p);
    const glowOf = (i: number) => {
      if (import.meta.env.DEV && f.proof) return glow + (f.debug===9 ? .28 : 0);
      const lv = this.levelOf(i);
      // a hushed part goes dark; a note lights its group; the one under the mouse or the finger shines
      if (lv < 0.05) return glow * 0.04 + (this.selected === i || this.hand?.groups.includes(i) ? 0.5 : this.hover === i ? 0.3 : 0);
      // The one string of light in the deep swells and dims with its drone.
      const swell = this.cast[i].id === 'siphonophore' ? .4 + 1.25 * this.full : 1;
      return swell * glow * (0.6 + 0.4 * Math.min(2, lv)) + .28 * this.flashOf(i) + (this.selected === i ? 1.2 : this.hand?.groups.includes(i) ? .8 : this.hover === i ? 0.6 : 0);
    };
    const up = (sw: Swimmer) => sw.lift > 0 && sw.pos[1]+sw.lift > this.surfaceAt(sw.pos)-sw.size*2;
    for (const [pi, pod] of this.pods.entries()) {
      if (aloft && ![pod.leader,...pod.members.map(m=>m.sw)].some(up)) continue;
      if (pod.fresh === 0) continue;
      const coat = shadow ? undefined : coatOf(pod.mesh);
      take(shadow ? this.depthHero : coat ? this.fleshHero : this.hero);
      this.setSpecies(p, pod.sp, glowOf(pi));
      if (coat) wear(gl, p, coat);
      const form = music(pi);
      const glass=[70,71,77].includes(pod.sp.pattern);
      const order=Array.from({length:form.visible},(_,j)=>j);
      if(glass){
        order.sort((a,b)=>dot(sub(form.positions[b],form.positions[a]),f.fwd));
        gl.depthMask(false); gl.blendFunc(gl.SRC_ALPHA,gl.ONE);
      }
      for (const j of order) {
        const sw = j ? pod.members[j - 1].sw : pod.leader;
        if (aloft && !up(sw)) continue;
        const pose=this.portraits.get(pi+j*100);
        // Up close, everyone but the players recedes into the water.
        const alpha=form.alpha[j]*clamp(1-this.closeLight+(pose?.weight??0))*(pod.fresh??1);
        if(alpha<.01) continue;
        gl.uniform2f(p.u.uMember, alpha, j);
        gl.uniformMatrix4fv(p.u.uModel, false, sw.model(form.positions[j],pose));
        gl.uniform1f(p.u.uPhase, j ? pod.members[j - 1].phase : pi * 2.7);
        gl.uniform1f(p.u.uBend, sw.bend);
        // Glide on a small stroke, sprint on a full one.
        if(this.staged) gl.uniform4f(p.u.uSwim, STYLE[pod.sp.swim], pod.sp.freq*.64, pod.sp.amp*(form.habit ? form.habit.swim[1]*form.habit.drive : 1)*clamp(.5+.62*sw.effort,.6,1.5), pod.sp.wave);
        const depth=dot(sub(form.positions[j],f.cam),f.fwd);
        const pixels=f.height*f.proj[5]*sw.size*pod.sp.length/(2*Math.max(.1,depth));
        if(depth+sw.size*pod.sp.length>0)draw(gl,pixels<(coat?170:112) && pod.coarse?pod.coarse:pod.mesh,gl.TRIANGLES);
      }
      if(glass){gl.depthMask(true);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA); }
    }
    if (aloft) { gl.disable(gl.BLEND); return; }
    take(shadow ? this.depthFish : this.fish);
    for (const [si, s] of this.schools.entries()) {
      if(s.hidden || s.fresh===0)continue;
      const coat = shadow ? undefined : coatOf(s.mesh);
      take(shadow ? this.depthFish : coat ? this.fleshFish : this.fish);
      this.setSpecies(p, s.sp, glowOf(this.pods.length + si) );
      if (coat) wear(gl, p, coat);
      const form = music(this.pods.length + si);
      if (form.visible) draw(gl, s.inst, gl.TRIANGLES, form.visible);
    }
    gl.disable(gl.BLEND);
  }

  /** Where the main animal is, for the camera to glance at. */
  heroPos(): V3 | null { return this.pods[0]?.leader.pos ?? null; }

  clear(): void {
    const gl = this.gl;
    this.wave++; this.arriving.length = 0;
    for (const p of this.pods) { freeCoat(gl, p.mesh); freeMesh(gl, p.mesh); if(p.coarse) freeMesh(gl,p.coarse); }
    for (const s of this.schools) {
      for (const loc of [4, 5, 6]) gl.deleteBuffer(s.inst.buffers[loc]);
      gl.deleteVertexArray(s.inst.vao);
      freeCoat(gl, s.mesh); freeMesh(gl, s.mesh);
    }
    this.muted.clear(); this.away.clear(); this.attenuation.clear(); this.splashes=[];
    this.trail=undefined; this.hand=undefined; this.settling.clear();
    this.bond=undefined; this.joins=[]; this.places=[]; this.nextMeet=this.elapsed+8;
    this.staged=false;
    this.pods = []; this.schools = []; this.cast = []; this.formations = [];
  }
}
