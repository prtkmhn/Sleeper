import { describe, expect, it } from 'vitest';
import { Contact, History, inView, Resolution, triangles } from './performance';
import { FramePace } from '../pace';
import { bellStrips } from './bell-strips';
import { Ground } from './ground';
import { BED } from './layers';

describe('the ocean frame budget', () => {
  it('counts all instances and omits non-triangle shapes', () => {
    expect(triangles(4, 17, 6)).toBe(30);
    expect(triangles(5, 30, 12)).toBe(336);
    expect(triangles(6, 12, 4)).toBe(40);
    expect(triangles(0, 400, 1)).toBe(0);
  });
  it('keeps the nearest-rank p95 over just the most recent window', () => {
    const h = new History(20);
    h.add(2000);
    for (let i=1; i<=20; i++) h.add(i);
    expect(h.percentile(.95)).toBe(19);
    expect(h.percentile(1)).toBe(20);
    h.add(40);
    expect(h.percentile(.95)).toBe(20);
    h.reset();
    h.add(7);
    expect(h.percentile(.95)).toBe(7);
  });
  it('keeps the visible edges of a body even with its centre outside the frame', () => {
    const V = [1,0,0,0,1,0,0,0,1];
    expect(inView(V, 0,0,2,1,.5,1.6)).toBe(false);
    expect(inView(V, 3.5,0,-10,.6,.5,1.6)).toBe(true);
    expect(inView(V, 4.5,0,-10,.6,.5,1.6)).toBe(false);
    expect(inView(V, 0,5,-3,.5,1,1.6)).toBe(false);
    expect(inView(V, 7,0,-10,.6,1.6,1.6)).toBe(true);
    expect(inView(V, 0,0,0,.3,.5,1.6)).toBe(true);
  });
  it('wakes at once, holds two fingers independently and returns to idle cadence', () => {
    const hand = new Contact(), pace = new FramePace(1,false);
    const a = { pointerId:1 } as PointerEvent, b = { pointerId:2 } as PointerEvent;
    const begin = performance.now();
    expect(hand.active(begin)).toBe(false);
    hand.on(a); hand.on(b); hand.off(b);
    let count = 0;
    for (let i=0; i<240; i++) if (pace.due(begin+i*1000/120,hand.active(begin+2000),30)) count++;
    expect(count).toBe(120);
    hand.off(a);
    expect(hand.active(performance.now())).toBe(true);
    const idle = performance.now()+3000;
    count = 0;
    for (let i=0; i<240; i++) if (pace.due(idle+i*1000/120,hand.active(idle),30)) count++;
    expect(count).toBe(60);
    hand.on(a);
    hand.reset();
    expect(hand.active(performance.now())).toBe(false);
  });
  it('changes resolution only in spaced, small steps under pressure and recovers gradually', () => {
    const res = new Resolution();
    let px = 1.8, changed = -1000;
    for (let t=0; t<10000; t+=25) {
      const next = res.step(t,t<2000 ? 1.8 : 1.35,1000/60,false);
      if (next !== px) {
        expect(Math.abs(next/px-1)).toBeLessThan(.041);
        expect(t-changed).toBeGreaterThanOrEqual(1000);
        changed=t;
      }
      px=next;
    }
    expect(px).toBeLessThan(1.3);
    for (let t=10000; t<160000; t+=16) px=res.step(t,1.8,1000/60,false);
    expect(px).toBeCloseTo(1.8);
    for (let t=160000; t<180000; t+=32) expect(res.step(t,2,1000/60,true)).toBe(2);
  });
});


it('keeps the strips for every arm, filament and shell separate', () => {
  for (const near of [true,false]) {
    const { indices, grid } = bellStrips(26, true, near);
    const starts = [0,0,0];
    let before = -1;
    for (const v of indices) {
      if (v === 65535) { before = -1; continue; }
      const tissue = v >> 14, id = v >> 7;
      if (before === -1) starts[tissue]++;
      else if (id !== before) throw new Error('A strip crossed from one part to another');
      before = id;
    }
    // Four arms, each of them two strips from its rib to its lips.
    expect(starts).toEqual([grid[0]*2,8,26]);
  }
});
it('keeps the same camera clearances as the exact seabed across habitats', () => {
  const g = new Ground(Float32Array.from({length: 256*256*4}, (_,i) => (i*17%113)/112));
  for (const name of ['lullaby','fire','ice','focus','study']) {
    g.world = name;
    for (let i = 0; i<400; i++) {
      const x = i*.731-93, z = 42-i*3.18, h = g.land(x,z);
      for (const y of [h-.002,h+.002,BED+3.51,BED+6,2])
        expect(g.aboveLand(x,z,y)).toBe(h<y);
    }
  }
});
