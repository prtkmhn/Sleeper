import { COAST } from './coast';
// The water and sky behind everything: one full-screen pass drawn before the reef and the animals.
// Round 5: the sky lane owns this file. Each stage (core/stage.ts) can have its own backdrop look.
import type { GL, Program } from '../gl';
import { STAGE_WORLDS } from '../../core/stage';
import { COMMON } from './common';
import { setStageSky, STAGE_LOOK } from './sky-look';
import { STAGE_SURFACE } from './sky-surface';
import { STAGE_LIGHTING } from './sky-light';
import { SPECIAL_SKIES } from './sky-special';

/** What the backdrop knows each frame besides the common uniforms (applyCommon). */
export interface BackdropState {
  realm: string;
  /** The stage id (mode id), '' when none. */
  stage: string;
  sky: number; dawn: number; time: number; beat: number; breath: number;
}

/** Sets this pass's own uniforms. Called after applyCommon, before the draw. */
export function setBackdrop(gl: GL, p: Program, s: BackdropState): void {
  gl.uniform1f(p.u.uKelpCanopy, s.realm === 'kelp' ? 1 : 0);
  if (p.u.uSky) gl.uniform1f(p.u.uSky, s.sky);
  if (p.u.uDawn) gl.uniform1f(p.u.uDawn, s.dawn);
  // Journey eras borrow audio mode IDs from stages but use their own scenery
  // and original realm sky. The shown realm distinguishes the two.
  const inStageWorld = STAGE_WORLDS.some(world => world === s.realm);
  setStageSky(gl, p, inStageWorld ? s.stage : '');
}

export const BACKDROP_FS = `#version 300 es
${COMMON}
${STAGE_LOOK}
${SPECIAL_SKIES}
${STAGE_SURFACE}
${STAGE_LIGHTING}
uniform mat4 uInvViewProj;
uniform float uKelpCanopy;
uniform float uSky;   // 0..1: how much of the world above shows through the surface
uniform float uDawn;  // 0 deep night .. 1 sunrise

// The world above, seen through Snell's window: every direction in the sky squeezed into a circle overhead.
// d is the direction out of the water (y up). Night fades into dawn; on the far shore a city glows, a lighthouse
// turns, a satellite crosses and now and then a star falls.
vec3 skyAbove(vec3 d) {
  float el = max(d.y, 0.0);
  float az = atan(d.z, d.x);
  vec3 night = mix(vec3(0.010, 0.016, 0.045), vec3(0.03, 0.05, 0.12), 1.0 - el);
  vec3 dawnTop = vec3(0.18, 0.32, 0.62), dawnLow = vec3(1.0, 0.55, 0.28);
  float sunAz = 0.6;
  float toSun = 0.5 + 0.5 * cos(az - sunAz);
  vec3 dawn = mix(dawnLow * (0.55 + 0.6 * toSun), dawnTop, smoothstep(0.0, 0.55, el));
  vec3 c = mix(night, dawn, uDawn);
  // the sun coming up, a soft disc on the horizon
  vec3 sunD = normalize(vec3(cos(sunAz), mix(-0.08, 0.06, uDawn), sin(sunAz)));
  float s = max(dot(d, sunD), 0.0);
  c += vec3(1.0, 0.7, 0.4) * (pow(s, 90.0) * 2.5 + pow(s, 8.0) * 0.35) * smoothstep(0.2, 0.9, uDawn);
  // stars and the moon, fading as the sky brightens
  float dark = 1.0 - smoothstep(0.15, 0.75, uDawn);
  vec3 sp = d * 150.0, cell = floor(sp), f = fract(sp) - 0.5;
  float h = hash1(cell);
  c += vec3(0.85, 0.9, 1.0) * step(0.985, h) * smoothstep(0.38, 0.0, length(f)) * (0.6 + 0.4 * sin(uTime * (1.0 + h * 3.0) + h * 50.0)) * dark * smoothstep(0.05, 0.3, el) * 1.6;
  vec3 moonD = normalize(vec3(-0.5, 0.62, -0.6));
  float m = dot(d, moonD);
  c += vec3(0.95, 0.93, 0.85) * (smoothstep(0.9993, 0.9996, m) * (0.85 + 0.15 * vnoise(d * 300.0)) * 1.6 + pow(max(m, 0.0), 40.0) * 0.12) * (0.35 + 0.65 * dark);
  // a satellite sliding across
  float st = fract(uTime / 70.0);
  vec3 satD = normalize(vec3(cos(st * 3.0 - 1.5), 0.5 + 0.35 * sin(st * 3.14), sin(st * 3.0 - 1.5)));
  c += vec3(1.0) * smoothstep(0.99996, 1.0, dot(d, satD)) * dark * 3.0;
  // a falling star: one thin scratch of light about every 40 seconds, gone in little more than a second
  float turn = floor(uTime / 41.0), age = (uTime / 41.0 - turn) * 41.0;
  if (age < 1.3 && dark > 0.0) {
    float k = age / 1.3, way = hash1(vec3(turn, 1.0, 7.0));
    vec2 fall = normalize(vec2(way < 0.5 ? 0.2 : -0.2, -0.12));
    vec2 off = vec2(az, el) - vec2(-2.2 + 0.45 * way, 0.5 - 0.14 * hash1(vec3(turn, 5.0, 2.0))) - fall * k * 0.26;
    float behind = clamp(-dot(off, fall), 0.0, 0.13);
    c += vec3(0.88, 0.94, 1.0) * smoothstep(0.004, 0.0, length(off + fall * behind)) * (1.0 - behind / 0.13) * sin(k * 3.1416) * dark * 2.0;
  }
  // the far shore: hills, and a city along the water
  float land = 0.035 + 0.05 * fbm(vec3(az * 2.2, 0.0, 1.0)) + 0.03 * smoothstep(0.4, 0.9, sin(az * 1.3 + 0.7));
  if (uSurf < 4.) land *= .55+.24*sin(27.*az)+.17*sin(63.*az);
  float under = 1.0 - smoothstep(land - 0.004, land, el);
  vec3 hill = mix(vec3(0.004, 0.006, 0.014), vec3(0.09, 0.07, 0.09), uDawn);
  c = mix(c, hill, under);
  float cityBand = smoothstep(0.2, 0.75, cos(az + 2.5));
  vec2 g = vec2(az * 260.0, el * 420.0);
  float lit = step(0.91, hash1(vec3(floor(g), 3.0))) * under * step(el, land * 0.9) * cityBand;
  lit *= 0.7 + 0.3 * sin(uTime * 0.5 + hash1(vec3(floor(g), 9.0)) * 30.0);
  c += vec3(1.0, 0.72, 0.38) * lit * (1.2 - uDawn * 0.8);
  c += vec3(1.0, 0.6, 0.3) * cityBand * exp(-el * 30.0) * 0.12 * (1.0 - uDawn * 0.5);
  // the lighthouse on its point, its beam sweeping round
  float lhAz = uSky > .9 && uSurf < 4. ? -2.21 : 1.9;
  float lh = smoothstep(0.012, 0.0, abs(az - lhAz)) * step(el, land + 0.02) * (1.0 - under * 0.6);
  float beamA = uTime * 0.6;
  float facing = pow(max(cos(beamA - lhAz + 3.14159), 0.0), 18.0);
  c += vec3(1.0, 0.92, 0.7) * (lh * (0.8 + 2.0 * facing) + exp(-abs(az - lhAz) * 40.0) * exp(-el * 25.0) * facing * 0.8) * (1.0 - uDawn * 0.6);
  float sweep = pow(max(cos(az - (lhAz + sin(beamA) * 1.2)), 0.0), 120.0) * exp(-abs(el - land - 0.01) * 60.0);
  c += vec3(0.9, 0.85, 0.65) * sweep * 0.5 * (1.0 - uDawn);
  return c;
}

vec3 withSky(vec3 c, vec3 d) {
  float up = d.y;
  // the surface ripples, which bends the window's edge and shakes the picture through it
  float a = atan(d.z, d.x);
  vec2 rp = d.xz * 6.0;
  vec2 rip = vec2(vnoise(vec3(rp, uTime * 0.5)), vnoise(vec3(rp + 7.0, uTime * 0.5))) - 0.5;
  float rim = 0.012 * sin(a * 9.0 + uTime * 0.7) + 0.008 * sin(a * 23.0 - uTime * 1.3) + rip.x * 0.016;
  float u2 = up + rim;
  // Snell's window: the whole sky squeezed into a cone overhead, its rim at the critical angle
  float win = smoothstep(0.68, 0.715, u2);
  if (win <= 0.0) return c;
  // refraction, shaped so the horizon (shore, city, lighthouse) gets a band of its own just inside the rim
  vec2 hz = normalize(d.xz + rip * 0.08);
  float t = clamp((u2 - 0.70) / 0.30, 0.0, 1.0);
  float el = pow(t, 1.5) * 1.5707;
  vec3 air = vec3(hz.x * cos(el), sin(el), hz.y * cos(el));
  vec3 sky = skyAbove(air);
  // through a little water and a moving surface: a touch dimmer at the rim, bright ripples of light
  float edge = smoothstep(0.69, 0.95, up);
  sky *= 0.55 + 0.45 * edge;
  sky += vec3(0.7, 0.85, 1.0) * pow(max(rip.y + 0.3, 0.0), 3.0) * 0.18 * (0.3 + uDawn);
  float near = 1.0 - smoothstep(8.0, 30.0, uSurf);
  vec3 outc = mix(c, sky * 1.15, win * near * uSky) + vec3(0.25, 0.45, 0.6) * (1.0 - edge) * win * near * uSky * 0.12;
  // a small boat rocking on the surface overhead, dark against the bright window, its wake trailing behind
  vec2 hit = d.xz / max(d.y, 0.05) * uSurf;
  float ba = 0.45 + sin(uTime * 0.21) * 0.05;
  vec2 q = mat2(cos(ba), -sin(ba), sin(ba), cos(ba)) * (hit - vec2(0.24, -3.72) - vec2(sin(uTime * 0.13), cos(uTime * 0.11)) * 0.3);
  float hull = length(vec2(q.x / 0.93, q.y / (0.32 - 0.18 * smoothstep(0.35, 0.93, q.x))));
  // A squared stern and paired oars seen through the moving water.
  float boat = (1.0 - smoothstep(0.94, 1.0, hull)) * smoothstep(-0.73, -0.68, q.x);
  float span = abs(q.y);
  float stroke = q.x + 0.13 + span * (0.32 + 0.12 * sin(uTime * 0.9));
  float width = 0.016 + 0.046 * smoothstep(0.58, 0.69, span);
  float oars = (1.0 - smoothstep(width, width + 0.012, abs(stroke))) * (1.0 - smoothstep(0.84, 0.88, span));
  boat = max(boat, oars) * step(0.0, d.y);
  float trail = abs(abs(q.y) + 0.21 * q.x + 0.045 * sin(q.x * 15.0 + uTime * 1.8));
  float wake = (1.0 - smoothstep(0.0, 0.11, trail)) * smoothstep(0.7, 1.0, -q.x) * (1.0 - smoothstep(1.0, 3.2, -q.x));
  outc += vec3(0.6, 0.75, 0.85) * wake * 0.52 * near * uSky * win;
  return mix(outc, vec3(0.012, 0.02, 0.03), boat * near * uSky * 0.99);
}
// A rippled ceiling in perspective. Compress the waves into the horizon
// and let them dissolve underwater instead of drawing a hard waterline.
// Three broad openings in a drifting surface mat. Project rays along the
// sun vector, then feather them with narrow gaps between the canopy blades.
float kelpOpenings(float x) {
  return exp(-pow((x + 0.24) * 23.0, 2.0))
       + 0.78 * exp(-pow((x + 0.08) * 34.0, 2.0))
       + 0.65 * exp(-pow((x - 0.12) * 28.0, 2.0));
}
vec3 openWater(vec3 d) {
  vec3 c = water(d);
  float t = uTime;
  float reach = exp(-uSurf * 0.033);
  float facing = max(0.0, dot(uSunDir, d));
  float pool = pow(facing, 9.0);
  vec3 light = mix(uTop, vec3(0.88, 1.0, 0.98), 0.38);
  if (d.y > 0.10 && uRays > 0.2) {
    vec2 q = d.xz / max(0.1, d.y) * vec2(5.1, 8.5) + uCam.xz * 0.042;
    float swell = vnoise(vec3(q * 0.59, t * 0.075));
    q += vec2(1.4, 2.6) * swell;
    float waves = vnoise(vec3(q, t * 0.12)) * 0.66
                + vnoise(vec3(q * 2.34 + t * 0.055, 8.0)) * 0.23 + vnoise(vec3(q * 5.6, t * 0.14)) * 0.11;
    float lace = 1.0 - smoothstep(0.0, 0.088, abs(waves - 0.56));
    float sun = smoothstep(0.46, 0.78, waves);
    // Low sun through the shallow swell, with narrow broken reflections.
    float sunset = max(0.0, uTop.r - uTop.b) * reach;
    float glint = pow(max(0.0, dot(d, normalize(vec3(0.17, 0.42, -1.0)))), 96.0);
    c += vec3(1.0,0.68,0.27) * sunset * glint * (1.7 + 5.0 * lace + sun);
    float surface = smoothstep(0.1, 0.52, d.y) * reach;
    c *= 1.0 - surface * (0.6 - 0.55 * swell);
    c += light * surface * (0.14 + pool) * (0.12 + uLight)
        * (0.65 * sun + 0.38 * lace + 0.72 * smoothstep(0.67, 0.83, waves));
  }
  // A bundle of light seen through moving gaps in the swell. Project
  // perpendicular to the sun so each beam fans out from the same opening.
  if (uRays > 0.0) {
    float x = (d.x - d.y * uSunDir.x / uSunDir.y) / (1.18 - d.y * 0.86);
    float beam = vnoise(vec3(x * 13.0, t * 0.058, 5.0));
    float strands = vnoise(vec3(x * 55.0, t * 0.085, 1.0));
    float haze = smoothstep(-0.51, 0.45, d.y) * (0.15 + 0.85 * pool);
    c += light * haze * uRays * (0.04 + uLight) * beam * beam * (0.17 + strands * 0.58);
  }
  if (uKelpCanopy > 0.0) {
    float sway = sin(t * 0.19 + d.z * 4.0) * 0.021;
    float x = (d.x + 0.55 * d.y) / (0.87 - 0.43 * d.y) + sway;
    float beams = kelpOpenings(x);
    float filaments = 0.65 + 0.35 * sin(x * 171.0 + t * 0.54);
    float fade = smoothstep(-0.84, 0.44, d.y);
    c += mix(vec3(0.09, 0.56, 0.45), vec3(1.0, 0.92, 0.52), fade)
       * beams * filaments * fade * (0.12 + uLight * 0.66) * uKelpCanopy;
    if (d.y > 0.17) {
      vec2 mat = d.xz / d.y;
      float ribs = 0.5 + 0.5 * sin(mat.x * 23.0 + mat.y * 3.0 + sin(mat.y * 11.0 - t * 0.3));
      float blades = vnoise(vec3(mat * vec2(5.8, 2.1), t * 0.053));
      float cover = smoothstep(0.37, 0.66, blades * 0.73 + ribs * 0.27) * (1.0 - clamp(beams, 0.0, 1.0));
      c = mix(c, vec3(0.018, 0.052, 0.031) + ribs * vec3(0.046, 0.058, 0.021),
              cover * smoothstep(0.17, 0.47, d.y) * 0.85 * uKelpCanopy);
      c += vec3(1.0,0.83,0.45) * beams * pow(ribs, 12.0) * smoothstep(0.3, 0.75, d.y) * 0.46 * uKelpCanopy;
    }
  }
  if (uStars > 0.0) {
    // In deep water a slow veil of bioluminescence takes the place of sunlight.
    vec3 p = d * vec3(3.2, 5.0, 3.2) + vec3(0.0, 0.008 * t, 0.0);
    float veil = vnoise(p + 1.5 * vnoise(p * 0.56));
    float band = smoothstep(0.34, 0.87, veil) * smoothstep(-0.45, 0.46, d.y);
    c += mix(uTop, uAccent, 0.38) * band * uStars * (0.11 + 0.025 * uBreath);
    vec3 cell = d * 96.0;
    float h = hash1(floor(cell));
    float star = step(0.993, h) * (1.0 - smoothstep(0.0, 0.29, length(fract(cell) - 0.5)));
    c += uAccent * star * (0.28 + 0.09 * sin(t * 0.54 + h * 128.0)) * uStars;
  }
  return c;
}
// The slope of the surface seen from below, and how much slope is lost inside one pixel.
// Wind waves on many headings and lengths that never line up again, so no tile and no weave can show.
vec3 surfaceFromBelow(vec2 p,vec2 dx,vec2 dy) {
  vec3 sum = vec3(0.);
  float k = .8;
  // Gusts: some patches are ruffled, others lie smooth.
  float gust = .55+.95*vnoise(vec3(p*.16+uTime*.03,uTime*.05));
  // Wind never blows quite straight: it bends every crest a little, so short waves cannot line up in rows.
  p += 1.5*vec2(vnoise(vec3(p*.62,uTime*.06)),vnoise(vec3(p*.62+31.,uTime*.06)));
  p += .2*vec2(vnoise(vec3(p*2.3+11.,uTime*.13)),vnoise(vec3(p*2.3+57.,uTime*.13)));
  for (int i=0;i<8;i++) {
    float turn = .4+2.399*float(i);
    vec2 way = vec2(sin(turn),cos(turn));
    float a = k*dot(way,dx), b = k*dot(way,dy);
    float seen = exp(-.5*(a*a+b*b));
    float phase = k*dot(way,p)+uTime*sqrt(9.8*k)*.42+float(i)*1.7;
    float steep = (i<3 ? .10 : .125*gust);
    float slope = steep*cos(phase)*exp(sin(phase)-1.)*1.6;
    sum += vec3(way*slope*seen,steep*steep*.34*(1.-seen));
    // Small waves crowd onto the crests of the big ones.
    p -= way*slope*.55/k;
    k *= 1.55;
  }
  return sum;
}
${COAST}
in vec2 vUv; out vec4 o;
void main() {
  vec4 nearPoint = uInvViewProj * vec4(vUv * 2.0 - 1.0, -1.0, 1.0);
  // Subtract the camera in homogeneous coordinates. Normalization cancels
  // the perspective divide and the distance to the near plane.
  vec3 d = normalize(nearPoint.xyz - uCam * nearPoint.w);
  if(uEngine>.5) {
    vec3 sea = water(d);
    if (d.y>.08 && uCam.y>-58.) {
      // How far a step of one pixel moves along the surface.
      vec2 hit = uCam.xz + d.xz*max(8.,-uCam.y)/d.y;
      vec3 swell = surfaceFromBelow(hit,dFdx(hit),dFdy(hit));
      vec3 n = normalize(vec3(-swell.x,1.,-swell.y));
      float cosI = dot(n,d), blur = sqrt(swell.z);
      // Steep faces open to the sky. The others mirror the sea below, as water does past its critical angle.
      float open = smoothstep(.36-blur,.66+blur,cosI);
      vec3 below = mix(sea,water(reflect(d,n)),.55);
      // Inside the bright part, faces that lean to the sun are light and the others keep the colour of the water.
      float lean = .5+.5*clamp(dot(swell.xy,vec2(.35,-.94))*7.,-1.,1.);
      vec3 sky = mix(vec3(.02,.33,.47),vec3(.40,.86,.95),open*(.2+.8*lean))*seaTint;
      vec3 canopy = mix(below,sky,open*.86);
      // The sun, bent out of place by every wave: one broken disk, and glints around it.
      vec3 opening = normalize(vec3(uSunDir.x+.007,.478,-.88));
      float source = max(0.,dot(d,opening));
      float bent = max(0.,dot(normalize(d+vec3(swell.x,0.,swell.y)*1.3),opening));
      float tight = 1./(1.+60.*swell.z);
      canopy += vec3(.55,.97,1.)*seaTint*(pow(source,40.)*.10+pow(bent,60.)*.16+pow(bent,420.*tight)*1.5*tight);
      canopy += vec3(.9,1.,1.)*pow(bent,2600.*tight)*5.*tight;
      sea = mix(sea,canopy,smoothstep(.16,.50,d.y)*(1.-smoothstep(26.,58.,-uCam.y)));
    }
    if(uDebug>1. && uDebug<8. && uDebug!=5.) sea=vec3(0.);
    o = vec4(uDebug==1. ? vec3(1.) : sea,1.);
    return;
  }
  if (uSplit > 0.) { o = shoreline(vUv,d); return; }
  float stageWeight = uStageLight.w;
  vec3 c = vec3(0.0);
  if (stageWeight < 1.0) {
    c = openWater(d);
    if (uSky > 0.001) c = withSky(c, d);
  }
  if (stageWeight > 0.0) {
    vec3 stageColor = stageFog(d);
    if (uStageSurface.x > 0.0) stageColor = stageCeiling(stageColor, d);
    stageColor += stageShafts(d);
    if (uSky > 0.001) stageColor = withSky(stageColor, d);
    if (uStageSurface.x < 1.0) stageColor += abyssVeil(d) * (1.0 - uStageSurface.x);
    float dither = fract(0.7548777 * gl_FragCoord.x + 0.5698403 * gl_FragCoord.y) - 0.5;
    stageColor = max(vec3(0.0), stageColor + dither * (0.00006 + stageColor * 0.008));
    c = mix(c, stageColor, stageWeight);
  }
  o = vec4(c, 1.0);
}`;
