import type { Part } from '../../core/types';
import { type V3, add, clamp, cross, dot, norm, scale, sub } from '../math';

export type SceneryHit = {
  kind: 'kelp' | 'coral' | 'anemone' | 'sponge' | 'rock' | 'sand' | 'crystal' | 'surface' | 'water';
  x: number; y: number; strength: number;
  /** It was an animal: the part it sings. */
  part?: Part;
};
type Kind = SceneryHit['kind'];
const materials: Kind[] = ['rock', 'sand', 'coral', 'crystal', 'rock', 'coral', 'sponge'];

// Reuse the upload arrays. Consecutive triangles usually belong to one
// small feature, so bounds per 64 triangles prune most of the seabed.
export class GardenRay {
  private boxes: number[] = [];
  constructor(private xyz: Float32Array, private indices: Uint32Array,
    private mat: Float32Array, private plants: number[][]) {
    for (let start = 0; start < indices.length; start += 192) {
      let x0=Infinity, y0=Infinity, z0=Infinity;
      let x1=-Infinity, y1=-Infinity, z1=-Infinity;
      const end = Math.min(start + 192, indices.length);
      for (let k = start; k < end; k++) {
        const i = 3*indices[k];
        const x=xyz[i], y=xyz[i+1], z=xyz[i+2];
        x0=Math.min(x0,x); y0=Math.min(y0,y); z0=Math.min(z0,z);
        x1=Math.max(x1,x); y1=Math.max(y1,y); z1=Math.max(z1,z);
      }
      this.boxes.push(x0,y0,z0,x1,y1,z1);
    }
  }

  cast(origin: V3, ray: V3, surfaceY?: number, time = 0, current: V3 = [0,0,0], breath = 0) {
    let nearest = 130, kind: Kind = 'water';
    const surface = surfaceY == null ? Infinity : (surfaceY - origin[1]) / ray[1];
    if (ray[1] > 0 && surface > 0 && surface < nearest) {
      nearest = surface;
      kind = 'surface';
    }
    const { boxes, indices, xyz } = this;
    const vertex = (i: number): V3 => {
      const k = indices[i] * 3;
      return [xyz[k], xyz[k + 1], xyz[k + 2]];
    };
    for (let b = 0; b < boxes.length; b += 6) {
      let enter = 0, exit = nearest;
      for (let j = 0; j < 3; j++) {
        const inv = 1 / (ray[j] || 1e-12);
        const a = (boxes[b+j] - origin[j]) * inv, z = (boxes[b+j+3] - origin[j]) * inv;
        enter = Math.max(enter, Math.min(a,z));
        exit = Math.min(exit, Math.max(a,z));
      }
      if (exit < enter) continue;
      // Two-sided Möller–Trumbore, like the unculled terrain pass.
      const start = b * 32;
      for (let i = start; i < Math.min(start + 192, indices.length); i += 3) {
        const a = vertex(i), e = sub(vertex(i+1), a), f = sub(vertex(i+2), a);
        const p = cross(ray,f), det = dot(e,p);
        if (Math.abs(det) < 1e-8) continue;
        const s = sub(origin,a), u = dot(s,p) / det;
        if (u < 0 || u > 1) continue;
        const q = cross(s,e), v = dot(ray,q) / det;
        if (v < 0 || u+v > 1) continue;
        const t = dot(f,q) / det;
        if (t > .1 && t < nearest) {
          nearest = t;
          kind = materials[this.mat[indices[i]]] ?? 'rock';
        }
      }
    }
    // Flexible strips use a capsule along the planted axis, allowing for sway.
    const [base,dir,look] = this.plants;
    for (let i = 0; i < base.length; i += 4) {
      const form = look[i+2];

      let axis = norm([dir[i],dir[i+1],dir[i+2]]);
      let delta = sub([base[i],base[i+1],base[i+2]],origin);
      let length = base[i+3];
      if (form > 5) {
        // Match the shader's moving attachment and azimuth. The narrow
        // ruffled edge is approximated by the width of the blade.
        const turn = Math.floor(look[i+3]), t = look[i+3]-turn, phase = dir[i+3];
        const side = norm(cross(axis,Math.abs(axis[1])>.9 ? [1,0,0] : [0,1,0]));
        const factor = t**1.5 * (.94+.22*breath) * length*.2;
        const swell = time*.46 - base[i]*.052 - base[i+2]*.031 - t*1.7;
        const surge = .55 * (Math.sin(swell) + .36*Math.sin(swell*1.73+phase));
        const drift = scale(current,.6+.4*Math.sin(time*.28+phase+t*2));
        const bend = scale(add(add(drift,scale(side,.3*Math.sin(time*.37+phase*1.7+t*2.6))),[surge*.8,0,surge*.44]),factor);
        bend[1] -= Math.hypot(...bend)*.3;
        delta = add(delta,add(scale(axis,t*length),bend));
        const angle = turn*Math.PI/8;
        const out = add(scale(side,Math.cos(angle)),scale(cross(axis,side),Math.sin(angle)));
        axis = norm(add(out,scale(axis,form===7 ? .1 : .81/.71)));
        length = look[i]*(form===7 ? 6.8 : 5.4);
      }
      const c = dot(ray,axis);
      const h = clamp((c*dot(delta,ray)-dot(delta,axis))/Math.max(1e-6,1-c*c),0,length);
      const center = add(delta,scale(axis,h)), t = dot(center,ray);
      const radius = form === 5 ? 1.8 : look[i]+.18;
      if (t > .1 && t < nearest && dot(center,center)-t*t < radius*radius) {
        nearest = t;
        kind = form === 1 ? 'anemone' : 'kelp';
      }
    }
    return { kind, p: add(origin,scale(ray,kind === 'water' ? 10 : nearest)) };
  }
}
