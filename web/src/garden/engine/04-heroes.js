// ============================================================================
// Lull: the hero animals (whales, orcas, dolphins, mantas, turtles, jellies...), all built from code.
// Uses the Mesh class and scene shader code from Abyssal Garden (MIT); the animals themselves are new for Lull.
// Local frame: head toward +z, back toward +y, body length 1 from z = -0.5 (tail) to +0.5 (nose).
// aux (normal.w) marks the part: .3 body, .55 shell, .6 front fin, .65 rear flipper, .7 dorsal, .8 tail, .9 tusk / tentacle
// ============================================================================
const bump = (t, c, w) => exp(-(((t - c) / w) ** 2));

// lofted body: prof(t) -> [half width, half height above, half height below, centre y], t 0 at z0 .. 1 at z1
function hLoft(m, prof, z0, z1, NU, M, part) {
  const rings = [];
  for (let j = 0; j <= NU; j++) {
    const t = 0.5 - 0.5 * cos(j / NU * PI), [w, ht, hb, cy] = prof(t), z = z0 + (z1 - z0) * t, r = [];
    for (let k = 0; k < M; k++) { const a = k / M * TAU, s = sin(a); r.push(m.v(w * cos(a), cy + s * (s > 0 ? ht : hb), z, part)); }
    rings.push(r);
  }
  for (let j = 0; j < NU; j++) for (let k = 0; k < M; k++) { const k2 = (k + 1) % M; m.quad(rings[j][k], rings[j + 1][k], rings[j + 1][k2], rings[j][k2]); }
}
// flat fin from a root point along unit `dir`: chord along the body axis, thickness across both
function hFin(m, root, dir, len, cr, ct, sweep, th, part, droop = 0) {
  const NS = 7, M = 10, T = [dir[1], -dir[0], 0], tl = hypot(T[0], T[1]) || 1; T[0] /= tl; T[1] /= tl;
  const rings = [];
  for (let j = 0; j <= NS; j++) {
    const s = j / NS, c = (cr + (ct - cr) * s) * sqrt(max(1 - s ** 6, 0.03)), r = [];
    const cx = root[0] + dir[0] * len * s, cy = root[1] + dir[1] * len * s - droop * s * s, cz = root[2] + dir[2] * len * s - sweep * s;
    for (let k = 0; k < M; k++) {
      const a = k / M * TAU, along = c * 0.5 * cos(a), tk = th * c * sin(a) * (0.35 + 0.65 * (0.5 + 0.5 * cos(a)));
      r.push(m.v(cx + T[0] * tk, cy + T[1] * tk, cz + along + c * 0.12, part));
    }
    rings.push(r);
  }
  for (let j = 0; j < NS; j++) for (let k = 0; k < M; k++) { const k2 = (k + 1) % M; m.quad(rings[j][k], rings[j + 1][k], rings[j + 1][k2], rings[j][k2]); }
}
const norm3 = (v) => { const l = hypot(...v); return v.map((c) => c / l); };
// a whale-shaped body: width envelope W * sin(pi t^k)^e, peaking at t = 0.5^(1/k)
const env = (W, k, e) => (t) => W * pow(max(sin(PI * pow(t, k)), 0), e) + 0.004;

// one builder per species; each returns a Mesh
const HERO_MESH = {
  blueWhale() {
    const m = new Mesh(), w = env(0.072, 1.36, 0.55);
    hLoft(m, (t) => [w(t) * (1 + 0.12 * sstep(0.8, 1, t)), w(t) * (0.92 - 0.25 * sstep(0.82, 1, t)), w(t) * 1.06, -0.004 * bump(t, 0.85, 0.1)], -0.5, 0.5, 64, 18, 0.3);
    hFin(m, [0, w(0.25) * 0.8, -0.24], [0, 1, 0], 0.028, 0.06, 0.012, 0.035, 0.14, 0.7);
    for (const s of [-1, 1]) hFin(m, [s * w(0.72) * 0.75, -0.03, 0.2], norm3([s * 0.85, -0.45, -0.2]), 0.13, 0.05, 0.014, 0.04, 0.12, 0.6);
    for (const s of [-1, 1]) hFin(m, [0, 0, -0.47], norm3([s, 0, -0.12]), 0.11, 0.075, 0.02, 0.07, 0.11, 0.8);
    return m;
  },
  humpback() {
    const m = new Mesh(), w = env(0.105, 1.25, 0.5);
    hLoft(m, (t) => [w(t), w(t) * (0.95 - 0.2 * sstep(0.85, 1, t)), w(t) * 1.12, 0], -0.5, 0.5, 60, 18, 0.3);
    hFin(m, [0, w(0.3) * 0.85, -0.2], [0, 1, 0], 0.03, 0.07, 0.02, 0.03, 0.2, 0.7);
    for (const s of [-1, 1]) hFin(m, [s * w(0.74) * 0.8, -0.05, 0.22], norm3([s * 0.8, -0.5, -0.3]), 0.32, 0.065, 0.035, 0.06, 0.13, 0.6, 0.04);
    for (const s of [-1, 1]) hFin(m, [0, 0, -0.47], norm3([s, 0, -0.18]), 0.14, 0.085, 0.025, 0.08, 0.1, 0.8);
    return m;
  },
  orca() {
    const m = new Mesh(), w = env(0.1, 1.3, 0.5);
    hLoft(m, (t) => [w(t), w(t) * 1.05, w(t) * 1.0, 0], -0.5, 0.5, 56, 18, 0.3);
    hFin(m, [0, w(0.5) * 0.9, 0.02], [0, 1, 0], 0.17, 0.13, 0.02, 0.05, 0.12, 0.7);
    for (const s of [-1, 1]) hFin(m, [s * w(0.7) * 0.75, -0.05, 0.2], norm3([s * 0.75, -0.55, -0.2]), 0.11, 0.08, 0.06, 0.03, 0.12, 0.6);
    for (const s of [-1, 1]) hFin(m, [0, 0, -0.47], norm3([s, 0, -0.15]), 0.12, 0.08, 0.02, 0.07, 0.11, 0.8);
    return m;
  },
  beluga() {
    const m = new Mesh(), w = env(0.12, 1.15, 0.45);
    hLoft(m, (t) => [w(t), w(t) + 0.035 * bump(t, 0.9, 0.06), w(t) * 1.0, 0], -0.5, 0.5, 56, 18, 0.3);
    hFin(m, [0, w(0.5) * 0.98, 0.0], [0, 1, 0], 0.015, 0.25, 0.1, 0.02, 0.15, 0.7);
    for (const s of [-1, 1]) hFin(m, [s * w(0.75) * 0.8, -0.04, 0.22], norm3([s * 0.8, -0.5, -0.15]), 0.1, 0.06, 0.04, 0.02, 0.13, 0.6);
    for (const s of [-1, 1]) hFin(m, [0, 0, -0.47], norm3([s, 0, -0.15]), 0.11, 0.07, 0.02, 0.06, 0.11, 0.8);
    return m;
  },
  narwhal() {
    const m = new Mesh(), w = env(0.105, 1.2, 0.48);
    hLoft(m, (t) => [w(t), w(t) * 1.02, w(t), 0], -0.5, 0.5, 56, 18, 0.3);
    hFin(m, [0, w(0.45) * 0.98, -0.02], [0, 1, 0], 0.012, 0.3, 0.1, 0.02, 0.15, 0.7);
    for (const s of [-1, 1]) hFin(m, [s * w(0.75) * 0.8, -0.04, 0.22], norm3([s * 0.8, -0.5, -0.2]), 0.08, 0.05, 0.03, 0.02, 0.13, 0.6);
    for (const s of [-1, 1]) hFin(m, [0, 0, -0.47], norm3([s, 0, -0.05]), 0.12, 0.07, 0.025, 0.09, 0.1, 0.8);
    const pts = []; for (let i = 0; i <= 24; i++) pts.push([0.006 * sin(i * 0.9), 0.006 * cos(i * 0.9) + 0.005, 0.47 + i / 24 * 0.52]);
    m.tube(pts, (k) => 0.013 * (1 - k / 26), 7, true, () => 0.9);
    return m;
  },
  dolphin() {
    const m = new Mesh(), w = env(0.09, 1.35, 0.5);
    const beak = (t) => 1 - 0.58 * sstep(0.86, 0.93, t);
    hLoft(m, (t) => [w(t) * beak(t), w(t) * beak(t) * 1.05 + 0.022 * bump(t, 0.86, 0.04), w(t) * beak(t), -0.01 * sstep(0.86, 0.95, t)], -0.5, 0.5, 60, 18, 0.3);
    hFin(m, [0, w(0.5) * 0.92, 0.0], norm3([0, 1, -0.25]), 0.1, 0.11, 0.015, 0.07, 0.12, 0.7);
    for (const s of [-1, 1]) hFin(m, [s * w(0.72) * 0.75, -0.04, 0.2], norm3([s * 0.75, -0.55, -0.25]), 0.1, 0.05, 0.012, 0.05, 0.12, 0.6);
    for (const s of [-1, 1]) hFin(m, [0, 0, -0.47], norm3([s, 0, -0.2]), 0.11, 0.075, 0.018, 0.08, 0.1, 0.8);
    return m;
  },
  whaleShark() {
    const m = new Mesh(), w = env(0.1, 1.4, 0.55);
    hLoft(m, (t) => [w(t) * (1 + 0.18 * sstep(0.75, 1, t)), w(t) * (0.95 - 0.3 * sstep(0.7, 1, t)), w(t) * (0.9 - 0.15 * sstep(0.75, 1, t)), 0], -0.5, 0.5, 60, 18, 0.3);
    hFin(m, [0, w(0.45) * 0.85, -0.05], norm3([0, 1, -0.35]), 0.11, 0.12, 0.03, 0.07, 0.1, 0.7);
    hFin(m, [0, w(0.2) * 0.85, -0.3], norm3([0, 1, -0.35]), 0.04, 0.05, 0.015, 0.03, 0.1, 0.7);
    for (const s of [-1, 1]) hFin(m, [s * w(0.65) * 0.8, -0.05, 0.12], norm3([s, -0.35, -0.1]), 0.18, 0.1, 0.03, 0.08, 0.1, 0.6);
    hFin(m, [0, 0.005, -0.47], norm3([0, 1, -0.7]), 0.22, 0.1, 0.03, 0.1, 0.09, 0.8);
    hFin(m, [0, -0.005, -0.47], norm3([0, -1, -0.5]), 0.12, 0.08, 0.025, 0.06, 0.09, 0.8);
    return m;
  },
  manta() {
    // Abyssal Garden's manta, scaled to a unit wingspan
    const m = meshManta();
    for (let k = 0; k < m.p.length; k++) m.p[k] *= 0.5;
    for (let k = 0; k < m.aux.length; k++) m.aux[k] = 0.3;
    return m;
  },
  turtle() {
    const m = new Mesh();
    hLoft(m, (t) => { const s = sin(PI * t); return [0.3 * pow(max(s, 0), 0.5) + 0.01, 0.16 * pow(max(s, 0), 0.6) + 0.005, 0.06 * pow(max(s, 0), 0.5) + 0.005, 0]; }, -0.33, 0.25, 36, 24, 0.55);
    hLoft(m, (t) => { const s = 0.05 * pow(max(sin(PI * pow(t, 0.7)), 0), 0.5) + 0.004; return [s * 1.05, s, s * 0.85, 0.005]; }, 0.12, 0.47, 24, 12, 0.3);
    for (const s of [-1, 1]) hFin(m, [s * 0.24, -0.02, 0.1], norm3([s, -0.08, 0.12]), 0.48, 0.14, 0.03, 0.2, 0.1, 0.6);
    for (const s of [-1, 1]) hFin(m, [s * 0.17, -0.03, -0.25], norm3([s * 0.7, -0.08, -0.7]), 0.14, 0.1, 0.04, 0.04, 0.12, 0.65);
    hLoft(m, (t) => { const s = 0.025 * sin(PI * pow(t, 0.6)) + 0.003; return [s, s, s, 0]; }, -0.42, -0.3, 8, 8, 0.3);
    return m;
  },
  jelly() {
    // bell (diameter 1) opening downward, trailing tentacles and frilled oral arms below
    const m = new Mesh(), M = 28, NV = 14, rings = [];
    for (let j = 0; j <= NV; j++) {
      const v = j / NV, ph = v * 1.45, r = 0.5 * sin(ph) / sin(1.45) * (1 + 0.06 * sstep(0.85, 1, v)), y = 0.32 * cos(ph) - 0.04 - 0.05 * sstep(0.8, 1, v), ring = [];
      for (let k = 0; k < M; k++) { const a = k / M * TAU, sc = 1 + 0.035 * cos(a * 8) * v; ring.push(m.v(r * sc * cos(a), y, r * sc * sin(a), 0.3)); }
      rings.push(ring);
    }
    for (let j = 0; j < NV; j++) for (let k = 0; k < M; k++) { const k2 = (k + 1) % M; m.quad(rings[j][k], rings[j][k2], rings[j + 1][k2], rings[j + 1][k]); }
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * TAU, pts = [];
      for (let k = 0; k <= 16; k++) { const s = k / 16; pts.push([0.46 * cos(a) * (1 - 0.2 * s), -0.06 - s * 1.9, 0.46 * sin(a) * (1 - 0.2 * s)]); }
      m.tube(pts, 0.006, 3, false, () => 0.9);
    }
    for (let i = 0; i < 4; i++) {
      const a = i / 4 * TAU + 0.4, pts = [];
      for (let k = 0; k <= 14; k++) { const s = k / 14; pts.push([0.08 * cos(a) + 0.06 * sin(s * 9 + i) * s, -0.05 - s * 0.95, 0.08 * sin(a) + 0.06 * cos(s * 8 + i) * s]); }
      m.tube(pts, (k) => 0.035 * (1 - k / 16) + 0.006, 5, true, () => 0.9);
    }
    return m;
  },
};
// species: index (shader id), length in m, cruising speed m/s, tail beats per second, beat amplitude, group size,
// how far apart a group swims, orbit radius around the scene's focus, glow at night
const HERO = {
  blueWhale: { id: 0, len: 24, speed: 2.2, freq: 0.13, amp: 0.05, n: 1, gap: 0, orbit: 30, glow: 0.5 },
  humpback: { id: 1, len: 14, speed: 1.9, freq: 0.18, amp: 0.06, n: 1, gap: 0, orbit: 22, glow: 0.6, calf: 0.38 },
  orca: { id: 2, len: 7, speed: 3, freq: 0.45, amp: 0.06, n: 3, gap: 7, orbit: 14, glow: 0.6 },
  beluga: { id: 3, len: 4.5, speed: 1.6, freq: 0.4, amp: 0.07, n: 2, gap: 5, orbit: 10, glow: 0.9 },
  narwhal: { id: 4, len: 4.5, speed: 1.8, freq: 0.42, amp: 0.06, n: 3, gap: 5, orbit: 10, glow: 0.8 },
  dolphin: { id: 5, len: 2.6, speed: 4, freq: 1.1, amp: 0.07, n: 5, gap: 3.2, orbit: 10, glow: 0.8 },
  whaleShark: { id: 6, len: 11, speed: 1.4, freq: 0.22, amp: 0.09, n: 1, gap: 0, orbit: 18, glow: 0.7 },
  manta: { id: 7, len: 5, speed: 1.5, freq: 0.16, amp: 0.16, n: 2, gap: 7, orbit: 11, glow: 0.9 },
  turtle: { id: 8, len: 1.3, speed: 0.7, freq: 0.22, amp: 0.55, n: 1, gap: 0, orbit: 5, glow: 0.8 },
  jelly: { id: 9, len: 0.7, speed: 0.12, freq: 0.5, amp: 1, n: 14, gap: 5, orbit: 7, glow: 1.6 },
};
const HERO_NAMES = Object.keys(HERO);

const W_HERO = S_B + /*wgsl*/`
struct HI { @location(0) p: vec3f, @location(1) n: vec4f, @location(2) a: vec4f, @location(3) q: vec4f, @location(4) s: vec4f, @location(5) e: vec4f };
struct HO { @builtin(position) cp: vec4f, @location(0) wp: vec3f, @location(1) n: vec3f, @location(2) op: vec3f, @location(3) on: vec3f, @location(4) @interpolate(flat) s: vec4f, @location(5) @interpolate(flat) e: vec4f, @location(6) part: f32 };
fn h3(p: vec3f) -> f32 { return fract(sin(dot(p, vec3f(127.1, 311.7, 74.7))) * 43758.5453); }
fn vn(p: vec3f) -> f32 {
  let i = floor(p); let f = fract(p); let u = f * f * (3. - 2. * f);
  return mix(mix(mix(h3(i), h3(i + vec3f(1., 0., 0.)), u.x), mix(h3(i + vec3f(0., 1., 0.)), h3(i + vec3f(1., 1., 0.)), u.x), u.y),
             mix(mix(h3(i + vec3f(0., 0., 1.)), h3(i + vec3f(1., 0., 1.)), u.x), mix(h3(i + vec3f(0., 1., 1.)), h3(i + vec3f(1., 1., 1.)), u.x), u.y), u.z);
}
fn spots(p: vec2f, r: f32) -> f32 { let c = floor(p); let o = vec2f(h3(vec3f(c, 1.)), h3(vec3f(c, 2.))) * .5 + .25; return ss(r, r * .55, length(p - c - o)); }
// distance to the nearest cell edge of a jittered grid (turtle scutes)
fn cells(p: vec2f) -> f32 {
  let c = floor(p); var d1 = 9.; var d2 = 9.;
  for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) {
    let q = c + vec2f(f32(x), f32(y)); let o = q + vec2f(h3(vec3f(q, 3.)), h3(vec3f(q, 4.))) * .7 + .15; let d = length(p - o);
    if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) { d2 = d; }
  } }
  return d2 - d1;
}
fn wave(z: f32, ph: f32, amp: f32) -> f32 { let u = sat((.22 - z) / .72); return amp * u * u * sin(ph - u * 2.6); }
@vertex fn vs(i: HI) -> HO {
  var o: HO; let sp = i.s.x; let ph = i.s.y; let amp = i.s.z; let bend = i.s.w;
  var p = i.p; var n = i.n.xyz; let part = i.n.w;
  if (sp < 6.5) {
    // whales and dolphins beat the tail up and down; a whale shark sweeps it side to side
    let off = wave(p.z, ph, amp); let sl = (wave(p.z + .01, ph, amp) - off) / .01;
    if (sp < 5.5) { p.y += off; n = normalize(n - vec3f(0., 0., 1.) * n.y * sl); } else { p.x += off * 1.3; n = normalize(n - vec3f(0., 0., 1.) * n.x * sl * 1.3); }
    let u = sat((.3 - p.z) / .8); p.x += bend * u * u * .3;
    if (abs(part - .6) < .03) { p.y += sin(ph * .5) * .03 * abs(p.x) * 4.; }
  } else if (sp < 7.5) {
    let ax = abs(p.x); p.y += amp * sin(ph - ax * 2.4) * pow(ax * 2., 1.5) * .45; p.x *= 1. - .06 * pow(ax * 2., 2.) * (.5 + .5 * sin(ph));
  } else if (sp < 8.5) {
    if (abs(part - .6) < .03) { let r = max(abs(p.x) - .2, 0.); p.y += sin(ph) * amp * r * 1.1; p.z += cos(ph) * amp * r * .45; }
    if (abs(part - .65) < .03) { let r = max(abs(p.x) - .14, 0.); p.y += sin(ph + 1.5) * amp * r * .8; }
  } else {
    // jelly: the bell squeezes, the tentacles trail and sway
    let c = .5 + .5 * sin(ph);
    if (part < .5) { let k = 1. - .14 * c * sat(.3 - p.y * 1.6); p.x *= k; p.z *= k; p.y += .04 * c * sat(-p.y * 4.); }
    else { let dd = -p.y; p.x += sin(ph * .5 + dd * 2.5 + i.e.z * 9.) * .08 * dd; p.z += cos(ph * .4 + dd * 2. + i.e.z * 7.) * .08 * dd; p.y += .05 * c * dd * .3; }
  }
  var w = i.a.xyz + qrot(i.q, p * i.a.w);
  if (i.a.w < 3.) { w += stir(w) * .5; }
  o.cp = g.vp * vec4f(w, 1.); o.wp = w; o.n = qrot(i.q, n); o.op = i.p; o.on = i.n.xyz; o.s = i.s; o.e = i.e; o.part = part;
  return o;
}
fn halb(sp: f32, part: f32, op: vec3f, on: vec3f) -> vec3f {
  let bel = ss(.05, -.45, on.y); let mt = vn(op * vec3f(40., 40., 22.)); let mt2 = vn(op * 140.);
  if (sp < .5) { // blue whale: mottled blue-grey, grooved pale throat
    var c = mix(vec3f(.25, .35, .46), vec3f(.47, .56, .64), ss(.45, .8, mt) * .8) * (.85 + .3 * mt2);
    c = mix(c, vec3f(.58, .62, .64), bel * .85);
    c *= 1. - .25 * bel * ss(0., .15, op.z) * ss(.4, .8, .5 + .5 * sin(op.x * 300.));
    return c;
  }
  if (sp < 1.5) { // humpback: near black back, white belly and long white flippers
    var c = vec3f(.06, .07, .085) * (.8 + .4 * mt2);
    c = mix(c, vec3f(.8, .82, .84) * (.8 + .25 * mt), bel * ss(.35, .65, mt + bel * .4));
    if (abs(part - .6) < .03) { c = mix(vec3f(.85, .87, .88), c, ss(.1, .9, on.y) * .5); }
    if (abs(part - .8) < .03 && on.y < 0.) { c = mix(c, vec3f(.88), ss(.4, .6, vn(op * 60.))); }
    return c;
  }
  if (sp < 2.5) { // orca: black, white belly, white eye patch, grey saddle
    var c = vec3f(.012, .014, .018) * (.9 + .2 * mt2);
    let fin = abs(part - .6) < .03 || part > .62;
    let belly = ss(-.05, -.35, on.y) * ss(-.32, -.14, op.z) * ss(.5, .38, op.z);
    let flank = ss(.1, -.15, on.y) * ss(.07, .03, abs(op.z + .2 + on.y * .06)) * ss(.02, .05, abs(op.x));
    let eye = ss(.03, .02, length(vec2f((op.z - .36) * .55, op.y - .028))) * ss(.01, .03, abs(op.x));
    if (!fin) { c = mix(c, vec3f(.92, .93, .94), sat(belly + flank + eye)); }
    if (part < .5) { c = mix(c, vec3f(.38, .4, .43), ss(.03, .07, op.y) * ss(.12, .0, abs(op.z + .04)) * .8); }
    return c;
  }
  if (sp < 3.5) { return vec3f(.88, .9, .9) * (.9 + .12 * mt) + vec3f(.04, .03, 0.) * bel; } // beluga
  if (sp < 4.5) { // narwhal: spotted grey, pale belly, spiral ivory tusk
    if (part > .85) { return vec3f(.86, .8, .66) * (.75 + .25 * sin(atan2(op.y - .005, op.x) + op.z * 160.)); }
    var c = mix(vec3f(.46, .48, .5), vec3f(.15, .16, .18), spots(op.zx * vec2f(60., 60.), .32) * (1. - bel));
    return mix(c, vec3f(.78, .79, .8), bel * .8);
  }
  if (sp < 5.5) { // dolphin: dark cape, grey flank, white belly
    var c = mix(vec3f(.5, .55, .6), vec3f(.2, .24, .3), ss(-.05, .35, on.y + .1 * sin(op.z * 18.)));
    return mix(c, vec3f(.9, .9, .92), bel);
  }
  if (sp < 6.5) { // whale shark: dark blue-grey with white spots and stripes
    var c = vec3f(.11, .17, .26) * (.85 + .3 * mt);
    let sx = op.z * 70.; let sy = atan2(op.y, op.x) * 6.;
    let sp2 = spots(vec2f(sx, sy), .3) * (1. - ss(-.2, -.5, on.y)) + ss(.08, .02, abs(fract(sx * .25) - .5)) * ss(0., .5, on.y) * .5;
    c = mix(c, vec3f(.85, .88, .88), sat(sp2));
    return mix(c, vec3f(.78, .8, .8), bel);
  }
  if (sp < 7.5) { // manta: black top with pale shoulder marks, white underside
    var c = vec3f(.035, .04, .05) * (.85 + .3 * mt2);
    c = mix(c, vec3f(.75, .76, .74), ss(.14, .05, length(vec2f(abs(op.x) - .14, (op.z - .12) * 1.6))) * ss(-.2, .2, on.y) * .8);
    let under = mix(vec3f(.88, .88, .86), vec3f(.1), spots(op.xz * 22., .25) * .8 + ss(.38, .5, abs(op.x)) * .6);
    return mix(c, under, ss(.1, -.25, on.y));
  }
  if (sp < 8.5) { // turtle: scuted shell, scaly olive skin
    if (abs(part - .55) < .03) {
      let e = cells(op.xz * 9.);
      var c = mix(vec3f(.36, .24, .1), vec3f(.22, .19, .08), mt) * (.75 + .5 * ss(.0, .25, e));
      c = mix(c, vec3f(.72, .64, .42), ss(-.1, -.5, on.y));
      return c * (.85 + .3 * vn(op * vec3f(200., 200., 30.)));
    }
    let sc = ss(.05, .2, cells(op.xz * 70. + op.y * 30.));
    return mix(vec3f(.16, .15, .08), vec3f(.48, .44, .26), sc) * (1. + .3 * bel);
  }
  return vec3f(.8);
}
// the animals are what the eye looks for: the water between camera and animal counts for a little less, so their
// markings (an orca's white patches, a whale shark's spots) read through the blue
fn hfog(c: vec3f, wp: vec3f, z: f32) -> vec3f {
  let v = wp - g.cam.xyz; let d = length(v) * .72; let rd = normalize(v);
  return c * exp(-sg(z) * d) + fogIn(g.cam.xyz, rd, d, z, g.sun.xyz) * (.58 + .42 * vol(g.cam.xyz + rd * min(d, 150.)).g);
}
@fragment fn fs(i: HO, @builtin(front_facing) ff: bool) -> @location(0) vec4f {
  var n = normalize(i.n); let V = normalize(g.cam.xyz - i.wp);
  if (i.part > .55 && i.part < .85 && dot(n, V) < 0.) { n = -n; }
  let L = g.sun.xyz; let z = zone(i.wp); let vv = vol(i.wp); let d = length(i.wp - g.cam.xyz);
  let alb = halb(i.s.x, i.part, i.op, i.on);
  let E = sunE(i.wp.y, z) * mix(1., shadow4(i.wp + n * .5), .8);
  let ca = caus2(i.wp, d);
  let ndv = sat(dot(n, V));
  let wrap = sat(dot(n, L) * .6 + .4);
  let bounce = vec3f(.1, .2, .24) * sat(-n.y) * (.4 + .6 * dl()) * length(E) * .35;
  var c = alb * (E * wrap * (.35 + ca * .9) + amb(i.wp, n, vv.g, z) * 1.5 + side(i.wp, n, 1., z) * .8 + bounce);
  c += E * pow(sat(dot(n, normalize(V + L))), 36.) * .3 + amb(i.wp, reflect(-V, n), vv.g, z) * pow(1. - ndv, 4.) * .5;
  // the aura: a soft glow along the silhouette that grows at night and with the music
  c += mix(vec3f(.25, .85, 1.), g.tn.rgb + .25, .45) * pow(1. - ndv, 3.) * (g.md.x * .3 + g.md.y * .12) * i.e.x;
  return fin(hfog(c, i.wp, z));
}
@fragment fn fsJelly(i: HO) -> @location(0) vec4f {
  let n = normalize(i.n); let V = normalize(g.cam.xyz - i.wp); let ndv = abs(dot(n, V)); let d = length(i.wp - g.cam.xyz);
  let hue = .5 + .5 * cos(TAU * (vec3f(0., .33, .67) + i.e.z));
  let col = mix(mix(hue, vec3f(.55, .8, 1.), .35), g.tn.rgb * 1.3 + .15, .3);
  let pulse = .65 + .35 * sin(i.s.y);
  let E = sunE(i.wp.y, zone(i.wp)).g;
  var c: vec3f;
  if (i.part < .5) {
    let rim = pow(1. - ndv, 2.2); let rib = ss(.7, 1., cos(atan2(i.op.z, i.op.x) * 8.)) * .4;
    c = col * (rim * 1.2 + .06 + rib * .3 + ss(.2, .32, i.op.y) * .4) * (.35 + .25 * E);
  } else {
    c = col * (.25 + .35 * E) * (.6 + .4 * sin(i.op.y * 30. - i.s.y * 2.));
  }
  c *= pulse * (1. + 2.6 * g.md.x + g.md.y) * i.e.x * exp(-SIG.g * d) * ss(.3, 1.5, d);
  return vec4f(min(c * .55, vec3f(6.)), 0.);
}
`;
