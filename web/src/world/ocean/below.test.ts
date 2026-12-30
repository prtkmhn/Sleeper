import { beforeAll, describe, expect, it } from 'vitest';
import { clouds, type GL } from '../ride/gl';
import { realmOf, slide, under } from './below';
import { Drive } from './drive';
import { around, Ground, GROUND, groundSource, homesFrom, isOf, KINDS, type Kind, PLACES, PLANT, type Stand, UP, wayTo } from './ground';
import { BED } from './layers';

// The floor of the ocean itself, out of the same numbers as in the app.
let g: Ground;
beforeAll(async () => {
  const frame = globalThis.requestAnimationFrame; globalThis.requestAnimationFrame = ((f: FrameRequestCallback) => setTimeout(() => f(0), 0)) as unknown as typeof requestAnimationFrame;
  const nothing = new Proxy({}, { get: () => () => ({}) }) as unknown as GL; await clouds(nothing, (a) => { g = new Ground(a); }); globalThis.requestAnimationFrame = frame;
}, 60000);
const all: Kind[] = [...KINDS, PLANT], spots = [...Object.values(PLACES).filter((p) => p.home !== 'sky').map((p) => [p.x, p.z]), [-20, 10], [-28, -45], [34, 14], [22, -30], [-36, 60], [215, 10], [285, 70]];

// ---- the words of the shader, read as sums, so that both floors can be compared without a graphics card
type V = number | number[];
/** Just enough of GLSL for `GROUND`: numbers, vectors, their parts, sums, `?:`, `if`, and calls. */
function reader(source: string) {
  const T = source.replace(/#define L0.*\n/, '').match(/\d*\.\d+|\d+\.?|[A-Za-z_]\w*|[-+*\/<>=&|]=|&&|\|\||[-+*\/<>?:=(){};,.!]/g)!, fns = new Map<string, { names: string[]; at: number }>(), world = new Map<string, V>();
  const both = (a: V, b: V, f: (x: number, y: number) => number): V => typeof a === 'number' ? typeof b === 'number' ? f(a, b) : b.map((y) => f(a, y)) : a.map((x, i) => f(x, typeof b === 'number' ? b : b[i]));
  const each = (f: (...n: number[]) => number) => (...a: V[]): V => { const n = Math.max(...a.map((v) => typeof v === 'number' ? 0 : v.length)); return n ? Array.from({ length: n }, (_, i) => f(...a.map((v) => typeof v === 'number' ? v : v[i]))) : f(...a as number[]); };
  const make = (n: number) => (...a: V[]): V => { const v = a.flat(); return v.length === 1 ? Array(n).fill(v[0]) : v.slice(0, n); };
  const known: Record<string, (...a: V[]) => V> = {
    vec2: make(2), vec3: make(3), vec4: make(4), sin: each(Math.sin), cos: each(Math.cos), abs: each(Math.abs), floor: each(Math.floor), sqrt: each(Math.sqrt), min: each(Math.min), max: each(Math.max), mod: each((a, b) => a - b * Math.floor(a / b)),
    clamp: each((v, a, b) => Math.min(b, Math.max(a, v))), mix: each((a, b, t) => a + (b - a) * t), smoothstep: each((a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); }),
    length: (v) => Math.hypot(...[v].flat()), dot: (a, b) => (a as number[]).reduce((s, x, i) => s + x * (b as number[])[i], 0), L0: (u) => { const [x, y] = u as number[]; return [0, 1, 2, 3].map((c) => g.grain(x, y, c)); },
  };
  const part = (s: string) => [...s].map((c) => 'xyzwrgba'.indexOf(c) % 4);
  let p = 0, here = world, done: V | undefined;
  const eat = (t: string) => { if (T[p] !== t) throw new Error(`${t} expected, ${T.slice(p - 4, p + 4).join(' ')}`); p++; };
  const list = (): V[] => { const out: V[] = []; eat('('); while (T[p] !== ')') { out.push(sum()); if (T[p] === ',') p++; } p++; return out; };
  function one(): V {
    const t = T[p++]; let v: V;
    if (t === '-') return both(0, one(), (a, b) => a - b); if (t === '(') { v = sum(); eat(')'); }
    else if (/^[\d.]/.test(t)) v = Number(t); else if (T[p] === '(') v = call(t); else { const got = here.get(t) ?? world.get(t); if (got === undefined) throw new Error(`what is ${t}`); v = got; }
    while (T[p] === '.') { const i = part(T[p + 1]); p += 2; v = i.length > 1 ? i.map((k) => (v as number[])[k]) : (v as number[])[i[0]]; }
    return v;
  }
  const LEVELS: Record<string, (a: number, b: number) => number>[] = [{ '||': (a, b) => +(!!a || !!b) }, { '&&': (a, b) => +(!!a && !!b) }, { '<': (a, b) => +(a < b), '>': (a, b) => +(a > b), '<=': (a, b) => +(a <= b), '>=': (a, b) => +(a >= b) }, { '+': (a, b) => a + b, '-': (a, b) => a - b }, { '*': (a, b) => a * b, '/': (a, b) => a / b }];
  const level = (n: number): V => { if (n === LEVELS.length) return one(); let v = level(n + 1); for (let f = LEVELS[n][T[p]]; f; f = LEVELS[n][T[p]]) { p++; v = both(v, level(n + 1), f); } return v; };
  function sum(): V { const v = level(0); if (T[p] !== '?') return v; p++; const a = sum(); eat(':'); const b = sum(); return v ? a : b; }
  function call(name: string): V {
    const a = list(), f = fns.get(name); if (!f) return known[name](...a);
    const was = [p, here, done] as const; here = new Map(f.names.map((n, i) => [n, a[i]])); done = undefined; p = f.at; block(); const v = done!; [p, here, done] = was; return v;
  }
  const skip = () => { if (T[p] !== '{') { while (T[p] !== ';') p++; p++; return; } let n = 0; do { if (T[p] === '{') n++; if (T[p] === '}') n--; p++; } while (n); };
  function block() { eat('{'); while (T[p] !== '}' && done === undefined) line(); if (done === undefined) p++; }
  function line() {
    if (T[p] === '{') return block();
    if (T[p] === 'if') { p++; eat('('); const yes = sum(); eat(')'); if (yes) line(); else skip(); if (done === undefined && T[p] === 'else') { p++; if (yes) skip(); else line(); } return; }
    if (T[p] === 'return') { p++; done = sum(); return; }
    if (T[p] === 'const') p++;
    if (/^(float|vec[234])$/.test(T[p]) && T[p + 1] !== '(') { p++; do { const n = T[p++]; if (T[p] === '=') { p++; here.set(n, sum()); } } while (T[p] === ',' && ++p); eat(';'); return; }
    do {
      const n = T[p++], to = T[p] === '.' ? part(T[p + 1]) : null; if (to) p += 2; const op = T[p++], v = sum(), old = here.get(n)!, now = to ? to.length > 1 ? to.map((i) => (old as number[])[i]) : (old as number[])[to[0]] : old, sums = op === '=' ? v : both(now, v, LEVELS[op[0] === '+' || op[0] === '-' ? 3 : 4][op[0]]);
      here.set(n, to ? (old as number[]).map((x, i) => to.includes(i) ? [sums].flat()[to.indexOf(i)] : x) : sums);
    } while (T[p] === ',' && ++p); eat(';');
  }
  while (p < T.length) if (T[p] === 'const') line(); else { p++; const name = T[p++], names: string[] = []; eat('('); while (T[p] !== ')') { p++; names.push(T[p++]); if (T[p] === ',') p++; } p++; fns.set(name, { names, at: p }); skip(); }
  return (name: string, ...a: V[]) => { const f = fns.get(name)!; here = new Map(f.names.map((n, i) => [n, a[i]])); done = undefined; p = f.at; block(); return done!; };
}

describe('one floor, drawn and swum over', () => {
  it('the shader and the app agree on it, everywhere', () => {
    const read = reader(GROUND); let n = 0;
    for (let x = -130; x < 380; x += 11.3) for (let z = -120; z < 120; z += 13.7) {
      const at = [x, z]; n++;
      for (const [name, mine] of [['wood', g.wood(x, z)], ['rift', g.rift(x, z)], ['lane', g.lane(x, z)], ['leaves', g.leaves(x, z)], ['land', g.land(x, z)]] as const) expect(Math.abs(read(name, at) as number - mine), `${name} at ${x} ${z}`).toBeLessThan(.02);
      if (Math.hypot(...wayTo('ice', x, z)) < 58) expect(Math.abs(read('roof', at) as number - g.roof(x, z)), `roof at ${x} ${z}`).toBeLessThan(.02);
    }
    expect(n).toBeGreaterThan(700);
  }, 60000);
  it('and in the world of the ice, which has a floor and a vault of its own', () => {
    const read = reader(groundSource('const float basin=4.;')), own = new Ground((g as unknown as { a: Float32Array }).a); own.world = 'ice'; let hall = 0, n = 0;
    for (let x = -130; x < 380; x += 17.3) for (let z = -120; z < 120; z += 19.7) { n++; expect(Math.abs(read('land', [x, z]) as number - own.land(x, z)), `land at ${x} ${z}`).toBeLessThan(.02); expect(Math.abs(read('roof', [x, z]) as number - own.roof(x, z)), `roof at ${x} ${z}`).toBeLessThan(.02); if (own.roof(x, z) - own.land(x, z) > 9) hall++; }
    expect(hall / n).toBeGreaterThan(.95);
  }, 60000);
  it('the world comes round again without a seam', () => { for (const [x, z] of spots) { expect(g.land(x + 1000, z)).toBeCloseTo(g.land(x, z), 2); expect(g.land(x, z - 1000)).toBeCloseTo(g.land(x, z), 2); } });
});

describe('the canyon', () => {
  it('every song lies as deep as it belongs', () => {
    for (const [id, p] of Object.entries(PLACES)) { const y = g.land(p.x, p.z);
      if (p.home === 'deep' || p.home === 'fire') { expect(y, id).toBeLessThan(-40); expect(p.y, id).toBeGreaterThan(y + 1); } else if (p.home !== 'sky') { expect(y, id).toBeGreaterThan(-9); expect(UP - y, id).toBeGreaterThan(5); } }
  });
  it('goes down to the deep all along, and from both sides there is a way down', () => {
    for (const m of [0, 250]) for (let z = -125; z < 125; z += 5) {
      if (m && Math.hypot(...wayTo('ice', m, z)) < 60) continue;
      let low = 0; for (let x = m - 40; x <= m + 40; x += 2) low = Math.min(low, g.land(x, z)); expect(low, `x ${m} z ${z}`).toBeLessThan(-42);
      // From the shelf on either side the floor only ever leads down: over the brink, and no basin holds you on the way.
      for (const side of [-1, 1]) { let y = g.land(m + side * 58, z), least = y; for (let x = 58; x >= 0; x -= 1) { y = g.land(m + side * x, z); least = Math.min(least, y); } expect(least, `side ${side} x ${m} z ${z}`).toBeLessThan(-40); }
    }
  });
  it('its rocks never hold you: from every place the way leads to every other', () => {
    for (const from in PLACES) for (const to in PLACES) { if (to === from) continue; const d = new Drive(); d.settle(from, g); d.go(to); for (let t = 0; t < 150 && d.going; t += .05) d.step(.05, { stick: null, cruise: 1.6, size: 3, beat: 1.2, pillars: [], still: 1, song: from, floor: g }); expect(d.going, `${from} to ${to}`).toBeNull(); }
  }, 60000);
  it('nothing stands in the air, not on the steepest wall', () => {
    for (const k of all) for (const [X, Z] of spots) for (const s of around(g, k, X, Z, 20)) {
      if (k.hang) { expect(s.y, k.id).toBeGreaterThan(g.roof(s.x, s.z) - .05); continue; }
      if (k.here?.some(([id, e, n]) => { const [dx, dz] = wayTo(id, s.x, s.z); return Math.hypot(dx + e, dz + n) < .5; })) { expect(s.y, k.id).toBeLessThan(g.land(s.x, s.z)); continue; }
      // What grows out of a wall is rooted in it: a hand further in there is rock.
      const e = .3, dx = g.land(s.x + e, s.z) - g.land(s.x - e, s.z), dz = g.land(s.x, s.z + e) - g.land(s.x, s.z - e), l = Math.hypot(dx, dz) || 1, r = k.wall ? .3 : 0;
      expect(s.y, `${k.id} at ${s.x.toFixed(1)} ${s.z.toFixed(1)}`).toBeLessThan(Math.max(g.land(s.x, s.z), g.land(s.x + dx / l * r, s.z + dz / l * r)) + .05);
    }
  }, 60000);
  it('wherever you swim there is something to look at within 15 metres', () => {
    let bare = 0, n = 0; for (let x = -118; x < 125; x += 17) for (let z = -120; z < 125; z += 17) {
      const y = g.land(x, z), kinds = all.filter((k) => isOf(k, homesFrom(g, x, Math.max(y, -40) + 2, z))); n++;
      const near = (s: Stand) => s.s > .7 && Math.hypot(s.x - x, s.z - z) < 15; if (!kinds.some((k) => around(g, k, x, z, 15).some(near))) bare++;
    }
    expect(bare / n).toBeLessThan(.02);
  }, 60000);
});

describe('the ice', () => {
  it('leaves the place of its song open, and the cave has room to swim in', () => {
    const p = PLACES.ice; expect(g.roof(p.x, p.z) - g.land(p.x, p.z)).toBeGreaterThan(5);
    const inside = g.roof(p.x + 1, p.z - 17 + 4) - g.land(p.x + 1, p.z - 17 + 4); expect(inside).toBeGreaterThan(4);
  });
  it('has open water, floes, and bergs that reach far down', () => {
    let open = 0, floe = 0, berg = 0; for (let x = -36; x <= 36; x += 1.5) for (let z = -36; z <= 36; z += 1.5) { const y = g.roof(PLACES.ice.x + x, PLACES.ice.z + z); if (y > UP) open++; else if (y > UP - 2.5) floe++; else if (y > -8) berg++; }
    const n = open + floe + berg; expect(open / n).toBeGreaterThan(.05); expect(floe / n).toBeGreaterThan(.3); expect(berg / n).toBeGreaterThan(.1);
  });
  it('you never swim into it, whichever way you set out', () => {
    for (let k = 0; k < 24; k++) { const p = PLACES.ice, d = { x: p.x, y: 1, z: p.z, way: k / 24 * 6.283 }; let least = 99;
      for (let t = 0; t < 40; t += .05) { d.x += Math.sin(d.way) * .15; d.z -= Math.cos(d.way) * .15; const x = d.x, z = d.z; slide(g, d, 3, .05); expect(Math.hypot(d.x - x, d.z - z)).toBeLessThan(.5); least = Math.min(least, g.roof(d.x, d.z) - g.land(d.x, d.z)); }
      expect(least, `way ${d.way}`).toBeGreaterThan(1.2); }
  });
  it('hides the light behind it', () => { let most = 0; for (let x = -20; x <= 20; x += 4) most = Math.max(most, under(g, PLACES.ice.x + x, 0, PLACES.ice.z - 16, [0, .9, -.4])); expect(most).toBe(1); expect(under(g, PLACES.uplift.x, 2, PLACES.uplift.z, [0, .9, -.4])).toBe(0); });
});

describe('only what can be seen is made', () => {
  const bodies = (homes: readonly string[]) => new Set(all.filter((k) => isOf(k, homes)).map((k) => k.as ?? k.id));
  it('in the sky nothing of the sea, on the shelf nothing of the deep, in the deep no garden of the shelf', () => {
    for (const [id, p] of Object.entries(PLACES)) {
      const homes = homesFrom(g, p.x, p.y, p.z);
      if (p.home === 'sky') { expect(homes, id).toEqual([]); continue; }
      if (p.home === 'deep' || p.home === 'fire') { expect(homes, id).not.toContain('reef'); expect(homes, id).not.toContain('kelp'); expect(homes, id).toContain(p.home); } else { expect(homes, id).not.toContain('deep'); expect(homes[0], id).toBe(p.home); }
      expect(bodies(homes).size, id).toBeLessThan(40);
    }
  });
  it('and never more stands than the picture has room for', () => {
    for (const [id, p] of Object.entries(PLACES)) { if (p.home === 'sky') continue; let n = 0; for (const k of all) if (isOf(k, homesFrom(g, p.x, p.y, p.z))) n += around(g, k, p.x, p.z, 40).length; expect(n, id).toBeGreaterThan(60); expect(n, id).toBeLessThan(9000); }
  });
  it('the light of each water comes and goes softly', () => {
    let was = realmOf(PLACES.ice.x, 0, PLACES.ice.z); for (let y = 0; y > BED; y -= .5) { const now = realmOf(PLACES.fire.x, y, PLACES.fire.z); if (y < 0) for (let i = 1; i < 4; i++) expect(Math.abs(now[i] - was[i])).toBeLessThan(.2); was = now; }
    expect(realmOf(0, -44, 30)[1]).toBeGreaterThan(.9); expect(realmOf(0, 0, 30)[1]).toBeLessThan(.05);
  });
});
