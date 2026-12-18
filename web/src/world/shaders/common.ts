// GLSL shared by every Tide shader: noise, caustics, and the colour of open water seen in any direction.
// The water colour is the heart of the look: it is the backdrop, the fog every object fades into, and the light
// that falls on things, so a realm's mood comes mostly from the colours fed in here.

export const COMMON = /* glsl */ `
precision highp float;
uniform float uTime;
uniform vec3 uCam;
uniform vec3 uSunDir;
uniform vec3 uDeep;
uniform vec3 uMid;
uniform vec3 uTop;
uniform vec3 uAccent;
uniform float uLight;
uniform float uRays;
uniform float uStars;
uniform float uVent;
uniform float uFog;
uniform float uSurf;
uniform float uBeat;
uniform float uBreath;

float hash1(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
vec2 hash2(vec2 p) {
  p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
  return fract(sin(p) * 43758.5453);
}
float vnoise(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash1(i), hash1(i + vec3(1, 0, 0)), f.x), mix(hash1(i + vec3(0, 1, 0)), hash1(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hash1(i + vec3(0, 0, 1)), hash1(i + vec3(1, 0, 1)), f.x), mix(hash1(i + vec3(0, 1, 1)), hash1(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float fbm(vec3 p) {
  float a = 0.5, s = 0.0;
  for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = p * 2.03 + vec3(1.7, 9.2, 3.1); a *= 0.5; }
  return s;
}

// Caustics: the edges of slowly moving cells, where light focuses into bright threads.
float causticLayer(vec2 p, float t) {
  vec2 i = floor(p), f = fract(p);
  float d1 = 8.0, d2 = 8.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(float(x), float(y));
    vec2 o = hash2(i + g);
    o = 0.5 + 0.42 * sin(t * 0.8 + 6.2831 * o);
    float d = length(g + o - f);
    if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) { d2 = d; }
  }
  return pow(1.0 - smoothstep(0.0, 0.2, d2 - d1), 2.0);
}
float caustics(vec3 wp, float t) {
  vec2 p = wp.xz * 0.38 + wp.y * 0.07;
  return 0.62 * causticLayer(p + vec2(t * 0.04, 0.0), t) + 0.38 * causticLayer(p * 1.73 + 3.1, t * 1.21);
}

// The colour of open water along a direction, seen from the camera.
vec3 water(vec3 d) {
  float up = d.y;
  vec3 c = mix(uDeep, uMid, smoothstep(-0.9, 0.2, up));
  c = mix(c, uTop, pow(smoothstep(-0.05, 1.0, up), 1.3));
  float s = max(dot(d, uSunDir), 0.0);
  c += uTop * (pow(s, 6.0) * 0.32 + pow(s, 60.0) * 0.9) * uLight;
  // Snell's window: the sky squeezed into a bright circle overhead, near the surface
  float a = atan(d.z, d.x);
  float rim = 0.035 * sin(a * 9.0 + uTime * 0.7) + 0.02 * sin(a * 23.0 - uTime * 1.3);
  float win = smoothstep(0.64, 0.72, up + rim);
  float near = exp(-uSurf / 16.0);
  c += vec3(0.78, 0.96, 1.0) * win * near * 0.7 * uLight;
  // god rays fanning down
  float r = vnoise(vec3(a * 6.0, uTime * 0.1, 0.0)) * vnoise(vec3(a * 17.0, uTime * 0.17, 3.0));
  c += uTop * pow(r, 2.0) * smoothstep(-0.15, 0.9, up) * uRays * uLight * 1.5;
  // warm light from vents far below
  c += vec3(1.0, 0.42, 0.12) * uVent * pow(max(-up, 0.0), 2.0) * (0.75 + 0.25 * sin(uTime * 1.7));
  // the water opens into space: stars and slow nebulae
  if (uStars > 0.001) {
    vec3 sp = d * 110.0;
    vec3 cell = floor(sp);
    vec3 f = fract(sp) - 0.5;
    float h = hash1(cell);
    float star = step(0.982, h) * smoothstep(0.42, 0.0, length(f));
    star *= 0.55 + 0.45 * sin(uTime * (0.7 + h * 2.5) + h * 40.0);
    vec3 sc = mix(vec3(0.75, 0.88, 1.0), uAccent, fract(h * 13.0));
    float neb = fbm(d * 2.1 + vec3(0.0, uTime * 0.006, 0.0));
    vec3 nc = mix(uAccent, vec3(0.5, 0.28, 0.85), fbm(d * 3.0 + 7.0)) * pow(neb, 3.0) * 1.4;
    c += (sc * star * 2.2 + nc * 0.55) * uStars * (0.85 + 0.3 * uBreath);
  }
  return c;
}

// Fades a lit colour into the water with distance, and takes out the reds that water absorbs.
vec3 fogged(vec3 col, vec3 wp) {
  vec3 v = wp - uCam;
  float dist = length(v);
  float k = exp(-dist * uFog);
  col *= mix(vec3(0.62, 0.86, 1.0), vec3(1.0), k * 0.6 + 0.4 * uLight);
  return mix(water(v / max(dist, 1e-4)), col, k);
}

// Light that reaches a surface: sun and caustics from above, the water's glow around it.
vec3 underwaterLight(vec3 wp, vec3 n, float ao) {
  float sun = max(dot(n, uSunDir), 0.0);
  float c = caustics(wp, uTime) * smoothstep(-0.2, 0.7, n.y);
  vec3 hemi = mix(uDeep * 1.6, uTop * 0.9, n.y * 0.5 + 0.5);
  vec3 l = hemi * (0.55 + 0.45 * ao) + uTop * (sun * 0.75 + c * 1.6) * uLight * ao;
  l += vec3(1.0, 0.45, 0.15) * uVent * max(-n.y, 0.0) * 0.6;
  return l;
}
`;
