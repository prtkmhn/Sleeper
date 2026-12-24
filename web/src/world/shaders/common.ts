// GLSL shared by every Tide shader: noise, caustics, and the colour of open water seen in any direction.
// The water colour is the heart of the look: it is the backdrop, the fog every object fades into, and the light
// that falls on things, so a realm's mood comes mostly from the colours fed in here.

import { PROJECT } from '../waves';

export const COMMON = /* glsl */ `
precision highp float;
#ifdef REEF_PASS
const float uEngine = 1.;
#else
uniform float uEngine;
#endif
uniform float uQuality;
${import.meta.env.DEV ? 'uniform float uDebug;' : 'const float uDebug = 0.0;'}
uniform float uTime;
uniform vec2 uCalm;   // 0 as lively as ever .. 1 a quiet sea, and the slower time its waves keep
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
uniform vec4 uPoke;   // your last tap: x, y on the glass, its time, the window's shape
uniform float uRise;  // where the music is going, -1..1
// The water and sun of the shown sound, for the full lighting path.
uniform vec3 uSeaDeep, uSeaMid, uSeaTop, uSeaGlow, uSunCol, uMurk;
#define seaTint (uSeaGlow/vec3(.43,.78,.73))

float hash1(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
vec2 hash2(vec2 p) {
  p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
  return fract(sin(p) * 43758.5453);
}
uniform highp sampler3D uNoise;
float vnoise(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return textureLod(uNoise,(i+f+.5)/128.,0.).r;
}
float fbm(vec3 p) {
  float a = 0.5, s = 0.0;
  for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = p * 2.03 + vec3(1.7, 9.2, 3.1); a *= 0.5; }
  return s;
}

${PROJECT}
// Two moving wave trains fold into lines of light. No neighbour search per fragment.
float caustics(vec3 wp, float t) {
  if(uEngine>.5) return net(wp,0.).g;
  vec2 p = wp.xz * 0.82 + wp.y * 0.07;
  p += 1.15 * sin(p.yx * 0.87 + t * vec2(0.18, -0.13));
  vec2 q = sin(p + sin(p.yx * 1.31 - t * 0.19));
  float ridge = abs(q.x + q.y * 0.81 + 0.3 * sin(p.x + p.y + t * 0.24));
  return 1.0 - smoothstep(0.0, 0.24, ridge);
}

// Round 5 projected caustics. Sample in world space at the receiving
// point, using the same sun-plane projection for the water and geometry.
float stageCaustics(vec3 wp, float t, float footprint) {
  if(uEngine>.5) return net(wp,0.).g;
  if (footprint >= 0.6) return 0.0;
  vec2 p = (wp.xz - wp.y * uSunDir.xz / max(uSunDir.y, 0.2)) * 0.95;
  vec2 lattice = p * 0.34 + t * vec2(-0.12, 0.14);
  vec2 cell = floor(lattice);
  vec2 f = fract(lattice);
  f = f * f * (3.0 - 2.0 * f);
  float warp = mix(
    mix(hash1(vec3(cell, 8.0)), hash1(vec3(cell + vec2(1.0, 0.0), 8.0)), f.x),
    mix(hash1(vec3(cell + vec2(0.0, 1.0), 8.0)), hash1(vec3(cell + 1.0, 8.0)), f.x),
    f.y
  );
  p += vec2(2.2, -1.8) * warp + 0.49 * sin(p.yx * 0.63 + vec2(0.31, -0.24) * t);
  vec2 fold = sin(p + 1.1 * sin(p.yx * 1.43 + t * vec2(-0.33, 0.26)));
  float ridge = abs(fold.x + 0.81 * fold.y + 0.24 * sin(p.x - p.y + t * 0.48));
  // Fade subpixel filaments at grazing angles to avoid shimmer.
  float filament = 1.0 - smoothstep(0.020, 0.145 + footprint, ridge);
  float focus = mix(0.56, 1.15, smoothstep(0.27, 0.70, warp));
  return filament * focus
       * (1.0 - smoothstep(0.13, 0.6, footprint));
}

// This low frequency part is shared with fog. Keep the detailed surface,
// shafts and suspended light in the backdrop, out of every material pass.
#define extinction uMurk
vec3 downLight(vec3 p) {
  return exp(-extinction*max(0.,-p.y)*.39/uSunDir.y);
}
vec3 water(vec3 d) {
  if (uEngine>.5) {
    float facing = max(dot(d,uSunDir),0.);
    vec3 sea = mix(uSeaDeep,uSeaMid,smoothstep(-.68,.29,d.y));
    sea += uSeaTop*smoothstep(.04,.64,d.y);
    return sea + uSeaGlow*pow(facing,7.);
  }
  float up = d.y;
  vec3 c = mix(uDeep, uMid, smoothstep(-0.64, 0.23, up));
  float source = max(dot(d, uSunDir), 0.0);
  float window = smoothstep(-0.03, 0.85, up);
  c = mix(c, uTop, window * (0.28 + 0.55 * source * source));
  c *= 0.69 + 0.31 * source;
  c += uTop * pow(source, 14.0) * (0.065 + 0.4 * uLight);
  c += vec3(0.046, 0.008, 0.002) * uVent * smoothstep(0.0, 0.85, -up);
  // Broad, projected bands also tint the distant haze between ridges.
  if (uRays > 0.2) {
    float x = (d.x * uSunDir.y - up * uSunDir.x) / (1.3 - up * 0.8);
    float drift = sin(9.0 * x + uTime * 0.09);
    float gap = 0.5 + 0.5 * sin(34.0 * x + 2.4 * drift + sin(x * 71.0 - uTime * 0.15));
    float beam = gap * gap * smoothstep(-0.38, 0.55, up);
    c += uTop * beam * uRays * uLight * (0.026 + 0.09 * source * source);
    if (up > 0.16 && uSurf < 30.0) {
      vec2 q = d.xz / up * vec2(9.0, 24.0) + uCam.xz * 0.15;
      float crest = sin(q.y + 1.8 * sin(q.x + uTime * 0.25) + uTime * 0.37)
                  + sin(q.x * 2.2 + q.y * 0.79 - uTime * 0.27);
      float glint = 1.0 - smoothstep(0.0, 0.22, abs(crest - 0.34));
      c += uTop * glint * smoothstep(0.16, 0.65, up) * uLight * (0.09 + 0.16 * source)
         * (1.0 - smoothstep(8.0, 30.0, uSurf));
    }
  }
  c *= 0.77 + 0.23 * smoothstep(-0.52, 0.16, up);
  return c;
}

vec3 fogged(vec3 col, vec3 wp) {
  vec3 v = wp - uCam;
  float dist = length(v);
  if(uEngine>.5) {
    vec3 sea = water(v/max(dist,.001));
    vec3 T = exp(-extinction*dist*(.64+.68*smoothstep(23.,68.,dist)));
    vec3 S = exp(-extinction*vec3(.94,.91,.78)*dist);
    if(uDebug==7.) return T;
    float occlusion = .47+.53*smoothstep(.005,.18,col.g);
    vec3 filtered = col*T + sea*(1.-S)*mix(occlusion,1.,smoothstep(35.,82.,dist));
    return mix(filtered,sea,smoothstep(54.,106.,dist));
  }
  // Hide the far edge of the terrain and soften the ridges behind the pods.
  float k = exp(-max(0.0, dist - 22.0) * uFog) * (1.0 - smoothstep(93.0, 183.0, dist));
  col *= mix(vec3(0.56, 0.86, 1.0), vec3(1.0), k * 0.6 + 0.4 * uLight);
  return mix(water(v / max(dist, 1e-4)), col, k);
}

precision highp sampler2DShadow;
uniform sampler2DShadow uStaticDepth, uMovingDepth;
uniform mat4 uStaticVP, uMovingVP;

float mapLight(sampler2DShadow tex, mat4 vp, vec3 wp, vec3 n, float span, float radius) {
  float pixel = 1./float(textureSize(tex,0).x);
  vec3 bias = n*span*pixel*(1.6-abs(dot(n,uSunDir)));
  vec3 p = (vp*vec4(wp+bias,1.)).xyz*.5+.5;
  float edge = max(abs(p.x-.5),abs(p.y-.5));
  if(edge>=.5) return 1.;
#if defined(FAN_PASS) || defined(REEF_PASS)
  // WebGL compare-linear already filters a 2x2 footprint on thin tissue.
  if (uQuality>.5) return mix(textureLod(tex,p,0.),1.,smoothstep(.43,.5,edge));
#endif
  int taps = uQuality<.5 ? 6 : uQuality<1.5 ? 4 : 1;
  float sum = 0.;
  // Few taps need one fixed pattern: turning it from point to point frays the edge.
  float angle = uQuality<.5 ? fract(dot(floor(wp.xz*50.),vec2(.75488,.56984)))*6.283 : .6;
  vec2 dir = vec2(cos(angle),sin(angle));
  for(int i=0;i<9;i++){
    if(i>=taps) break;
    vec2 offset = dir*pixel*radius*sqrt(float(i)/float(taps));
    sum += textureLod(tex,p+vec3(offset,0.),0.);
    dir = mat2(-.737,.676,-.676,-.737)*dir;
  }
  return mix(sum/float(taps),1.,smoothstep(.43,.5,edge));
}
float visibility(vec3 wp, vec3 n) {
  float s = mapLight(uStaticDepth,uStaticVP,wp,n,136.,1.35)
          // Water scatters light into the shade of a swimmer.
          * mix(.32,1.,mapLight(uMovingDepth,uMovingVP,wp,n,54.,3.6));
  return mix(s,1.,smoothstep(50.,95.,distance(wp,uCam)));
}

// Light that reaches a surface: sun and caustics from above, the water's glow around it.
// 0 in daylight, 1 when only the moon lights the sea.
float moonlit() { return 1.-smoothstep(.34,.62,uSunCol.r/max(uSunCol.b,.001)); }
vec3 underwaterLight(vec3 wp, vec3 n, float ao, float blur) {
  float sun = max(dot(n, uSunDir), 0.0);
  if(uEngine>.5) {
    vec3 sky = vec3(.36,.46,.51)*mix(vec3(1.),seaTint,.6)*(.52+.48*n.y);
    // Under the moon the whole sea takes the moon's colour, so sand and shells lose their gold.
    sky *= mix(vec3(1.),1.25*uSunCol/max(uSunCol.b,.001),moonlit());
    vec3 side = vec3(.045,.14,.16)*(1.-abs(n.y));
    vec3 bounce = vec3(.27,.23,.17)*max(0.,-n.y);
    return vec3(.012)+downLight(wp)*((sky+side+bounce)*ao
      + uSunCol*sun*visibility(wp,n)*mix(vec3(1.),net(wp,blur),.91-.22*blur));
  }
  float c = caustics(wp, uTime) * smoothstep(-0.2, 0.7, n.y);
  vec3 hemi = mix(uDeep * 1.6, uTop * 0.9, n.y * 0.5 + 0.5);
  vec3 l = hemi * (0.55 + 0.45 * ao) + uTop * (sun * 0.65 + c * 0.48) * uLight * ao;
  l += vec3(1.0, 0.45, 0.15) * uVent * max(-n.y, 0.0) * 0.6;
  return l;
}
vec3 underwaterLight(vec3 wp, vec3 n, float ao) {
  return underwaterLight(wp,n,ao,1.45);
}
`;
