// Where everybody you see is made: sculpted beside the page, painted a little with every picture, so nothing ever waits for them.
// Your own animal comes first, then you; both are there in a rough shape after a moment, and the fine one slips in unseen.
// What was made is kept for the visit, as long as it fits into a small share of the memory.
import { freeMesh, type Mesh } from '../gl';
import type { V3 } from '../math';
import { clearBench, coatOf, freeCoat, model, pack, painter, sew } from '../parts/flesh';
import { castKey } from '../parts/model-cache';
import { formOf } from '../parts/forms';
import type { Cast, Fit } from '../parts/sculpt';
import { clamp, ease } from './sky';
import type { GL, Value } from './gl';

/** A sculpted animal in its painted skin, and what was measured on it. */
export interface Body {
  mesh: Mesh; low?: Mesh; born: number; skin: WebGLTexture; bump: WebGLTexture;
  /** What its shader is told. */
  wear: Record<string, Value>;
  /** The ends of its fins and of its tail, how wide each quarter of it is, and how high its back is. */
  tips: V3[]; wide: number[]; top(x: number): number;
  /** Pixels one body length was asked to have, whether this is the fine one, and what it weighs in bytes. */
  asked: number; fine: boolean; bytes: number;
}
/** Somebody who is needed. `details`: how finely it is modelled close by, and far away. `wide`: pixels for one body length. `most`: pixels of its whole sheet. */
export interface Need { id: string; details: number[]; fit?: Fit; wide: number; most?: number; /** Also in a rough shape, as soon as possible. */ rough?: Need }
interface Job { need: Need; fine: boolean }

/** What is made, in this order: the rough ones, then everything in the order it was asked for. */
export const order = (needs: readonly Need[]): Job[] => [...needs.flatMap((n) => n.rough ? [{ need: n.rough, fine: false }] : []), ...needs.map((need) => ({ need, fine: true }))];
/** Nothing is made twice, and nothing that is there already in as good a skin. */
export const lacks = (b: Pick<Body, 'fine' | 'asked'> | undefined, { need, fine }: Job) => !b || fine && (!b.fine || b.asked < need.wide * .8);

const weigh = (c: Cast) => c.pos.length / 3 * 56 + c.idx.length * 4;
/** Modelled shapes that are kept beside the graphics card, in bytes: coming back to a place then only takes the paint. */
const SHELF = 12e6, SHARPER = .6;

export class Workshop {
  readonly bodies = new Map<string, Body>();
  private jobs: Job[] = [];
  private out = 0;
  private pending = new Set<string>();
  private shelf = new Map<string, Cast[]>();
  private waiting: { job: Job; casts: Cast[]; ready: boolean }[] = [];
  private now?: { job: Job; casts: Cast[]; work: Generator<void, Mesh> };
  private easing = new Map<Body, { from: number; soft: number }>();
  private seen = new Map<string, number>(); private count = 0; private idle = 0; private dead = false;

  /** `twice`: skins are painted at twice their size, so that the finest lines lie still. `budget`: bytes on the graphics card. */
  constructor(private gl: GL, private o: { twice: boolean; budget: number; clock(): number; /** Pictures are being drawn. */ live(): boolean }) {}

  /** The two rough shapes can be on their way before the terrain exists. */
  prime(first: Need[]) {
    this.jobs = first.map(need => ({ need, fine: false }));
    this.pump();
  }

  /** These are needed now; whatever waited before them can wait or be forgotten. */
  want(needs: readonly Need[]): void {
    this.jobs = order(needs).filter((j) => lacks(this.bodies.get(j.need.id), j));
    for (const n of needs) this.seen.set(n.id, ++this.count);
    this.pump();
  }
  has(id: string): boolean { return this.bodies.has(id); }
  /** Nothing is on its way. */
  get done(): boolean { return !this.jobs.length && !this.out && !this.waiting.length && !this.now; }
  get bytes(): number { let n = 0; for (const b of this.bodies.values()) n += b.bytes; return n; }

  /** Two at a time go to the sculptor, so that it never waits for the page and the page can still change its mind. */
  private pump(): void {
    while (this.out < 2 && this.jobs.length) {
      const job = this.jobs.shift()!, { need } = job, key = castKey(need.id, need.details, need.fit), form = formOf(need.id);
      if (!form || this.pending.has(key) || !lacks(this.bodies.get(need.id), job)) continue;
      this.pending.add(key);
      // Link the skin program while the worker reads or sculpts the body.
      const ink = painter(this.gl, form.skin).catch(() => undefined);
      const one = { job, casts: [] as Cast[], ready: false }, kept = this.shelf.get(key);
      const go = (casts: Cast[]) => {
        if (this.dead || !casts.length) { this.pending.delete(key); return; }
        one.casts = casts; this.waiting.push(one);
        ink.then(() => { this.pending.delete(key); one.ready = true; if (!this.dead && !this.o.live()) while (this.now || this.waiting.some((w) => w.ready)) this.tick(1); });
      };
      if (kept) { this.shelf.delete(key); this.shelf.set(key, kept); go(kept); continue; }
      this.out++;
      model(need.id, need.details, (casts) => {
        this.out--; if (this.dead) return;
        if (casts.length) { this.shelf.set(key, casts); let n = 0; for (const c of this.shelf.values()) for (const x of c) n += weigh(x); for (const [k, c] of this.shelf) { if (n <= SHELF) break; this.shelf.delete(k); for (const x of c) n -= weigh(x); } }
        go(casts); this.pump();
      }, need.fit);
    }
  }

  /** So many small steps of paint. True: something was done, and the graphics card is not as it was. */
  tick(steps: number): boolean {
    let did = false;
    for (const [b, { from, soft }] of this.easing) {
      const t = (this.o.clock() - from) / SHARPER, { gl } = this;
      gl.activeTexture(gl.TEXTURE0); did = true;
      for (const x of [b.skin, b.bump]) { gl.bindTexture(gl.TEXTURE_2D, x); gl.texParameterf(gl.TEXTURE_2D, gl.TEXTURE_MIN_LOD, t >= 1 ? -1000 : soft * (1 - ease(t))); }
      if (t >= 1) this.easing.delete(b);
    }
    for (; steps > 0; steps--) {
      if (!this.now) {
        const i = this.waiting.findIndex((w) => w.ready);
        if (i < 0) break;
        const { job, casts } = this.waiting.splice(i, 1)[0], { need } = job, c = casts[0];
        if (!lacks(this.bodies.get(need.id), job)) continue;
        // A sheet has only so many pixels: a tall rock does not need more than an animal.
        const wide = Math.min(need.wide, Math.sqrt((need.most ?? 4e6) / (c.sheet.w * c.sheet.h)));
        this.now = { job, casts, work: sew(this.gl, formOf(need.id)!, c, wide, this.o.twice && job.fine, !job.fine) };
      }
      did = true; this.idle = 0;
      const { job, casts, work } = this.now;
      try { const r = work.next(); if (r.done) { this.now = undefined; this.place(job, casts, r.value); } } catch (e) { this.now = undefined; if (!this.gl.isContextLost()) console.warn('ride', job.need.id, e); }
    }
    if (!did && this.done && ++this.idle === 90) clearBench(this.gl);
    return did;
  }

  private place({ need, fine }: Job, [c, far]: Cast[], mesh: Mesh): void {
    const { gl } = this, coat = coatOf(mesh)!, low = far && pack(gl, far), reach = [0, 0, 0, 0], tops = new Float32Array(24).fill(-9), tips: V3[] = [[0, 0, 0], [0, 0, 0], [9, 0, 0]];
    for (let i = 0; i < c.pos.length; i += 3) {
      const x = c.pos[i], y = c.pos[i + 1], z = c.pos[i + 2], q = x > .23 ? 0 : x > -.03 ? 1 : x > -.29 ? 2 : 3, at = clamp(Math.floor((x + .6) * 20), 0, 23);
      reach[q] = Math.max(reach[q], Math.abs(z));
      if (z > tips[0][2]) tips[0] = [x, y, z]; if (z < tips[1][2]) tips[1] = [x, y, z]; if (x < tips[2][0]) tips[2] = [x, y, z];
      if (Math.abs(z) < .045) tops[at] = Math.max(tops[at], y);
    }
    const old = this.bodies.get(need.id), bytes = coat.size[0] * coat.size[1] * 8 * 4 / 3 + [c, far].reduce((n, x) => n + (x ? x.pos.length / 3 * 32 + x.idx.length * 2 : 0), 0);
    const b: Body = {
      mesh, low, born: old?.born ?? this.o.clock(), tips, skin: coat.skin, bump: coat.bump, wear: { skin: coat.skin, bump: coat.bump, eye: coat.eye, look3: coat.look, iris: coat.iris, reach: c.reach }, wide: reach.map((v) => clamp(v * .8, .13, .36)),
      top: (x) => Math.max(.02, tops[clamp(Math.floor((x + .6) * 20), 0, 23)]), asked: need.wide, fine, bytes,
    };
    this.bodies.set(need.id, b);
    if (!old) return;
    // The fine skin begins as soft as the rough one was, and sharpens while you look.
    const soft = Math.log2(Math.max(1, coat.size[0] / coatOf(old.mesh)!.size[0]));
    if (soft > .2) { this.easing.set(b, { from: this.o.clock(), soft }); gl.activeTexture(gl.TEXTURE0); for (const x of [b.skin, b.bump]) { gl.bindTexture(gl.TEXTURE_2D, x); gl.texParameterf(gl.TEXTURE_2D, gl.TEXTURE_MIN_LOD, soft); } }
    this.free(old);
  }
  private free(b: Body): void { this.easing.delete(b); freeCoat(this.gl, b.mesh); for (const m of [b.mesh, b.low]) if (m) freeMesh(this.gl, m); }

  /** Whoever was not needed for longest goes, until the rest fits. These stay whatever they weigh. */
  keep(stay: ReadonlySet<string>): void {
    let n = this.bytes;
    for (const [id, b] of [...this.bodies].sort((p, q) => (this.seen.get(p[0]) ?? 0) - (this.seen.get(q[0]) ?? 0))) {
      if (n <= this.o.budget) return;
      if (stay.has(id)) continue;
      n -= b.bytes; this.bodies.delete(id); this.free(b);
    }
  }
  /** Nobody needs this one any more: its memory is given back now. */
  drop(id: string): void { const b = this.bodies.get(id); if (b) { this.bodies.delete(id); this.free(b); } }
  stop(): void { this.dead = true; this.jobs = []; this.waiting = []; this.shelf.clear(); clearBench(this.gl); }
}
