export const SPECIAL_SKIES = /* glsl */ `
vec2 rainCenter(float seed) {
  return (fract(seed * vec2(4.31, 17.17)) - 0.5) * 0.56;
}

// The offset field is measured on the surface plane. A hashed time per cell
// keeps impacts asynchronous and each wave front expands radially from its drop.
vec4 rainImpact(vec2 p, vec3 ray, float t, float amount) {
  vec2 tile = floor(p);
  float seed = hash1(vec3(tile, 12.0));
  if (seed > amount) return vec4(0.0);
  vec2 offset = rainCenter(seed);
  vec2 delta = fract(p) - 0.5 - offset;
  float phase = fract(t * (0.63 + seed * 0.57) + seed * 9.0);
  float radius = length(delta);
  float wavefront = radius - phase * mix(0.26, 0.41, seed);
  float envelope = (1.0 - smoothstep(0.56, 0.93, phase))
                 * (1.0 - smoothstep(0.017, 0.073, abs(wavefront)))
                 * smoothstep(0.007, 0.036, radius);
  vec2 slope = delta / max(radius, 0.012) * cos(wavefront * 95.0) * envelope * 0.18;
  // Project a short segment below this impact, using the same cell clock
  // so the submerged stroke fades just after the initial surface dimple.
  float drops = 0.0;
  if (phase < 0.21) {
    vec2 segment = ray.xz * (mix(0.18, 0.33, fract(seed * 11.3)) / max(ray.y, 0.18));
    float along = clamp(dot(delta, segment) / max(dot(segment, segment), 0.001), 0.0, 1.0);
    float line = 1.0 - smoothstep(0.008, 0.025 - along * 0.011, length(delta - along * segment));
    drops = line * (1.0 - smoothstep(0.055, 0.21, phase));
  }
  return vec4(slope, envelope, drops);
}

vec3 sunriseAir(vec3 d) {
  float rise = sunriseProgress();
  float y = max(d.y, 0.0);
  vec3 upper = mix(vec3(0.047, 0.045, 0.18), vec3(0.22, 0.32, 0.59), rise);
  vec3 low = mix(vec3(0.57, 0.14, 0.22), vec3(1.0, 0.52, 0.22), rise);
  vec3 dawn = mix(low, upper, smoothstep(0.03, 0.68, y));
  float cloud = sin(d.x * 15.0 + sin(d.z * 8.0) + y * 17.0);
  dawn += vec3(0.38, 0.10, 0.19) * smoothstep(0.32, 0.94, cloud) * (1.0 - y);
  vec3 sunDir = normalize(vec3(-0.16, mix(0.015, 0.31, rise), -0.86));
  float sun = max(dot(d, sunDir), 0.0);
  return dawn + vec3(1.0, 0.65, 0.28) * (0.44 * pow(sun, 24.0) + 3.8 * pow(sun, 420.0));
}

vec3 abyssVeil(vec3 d) {
  float t = uTime;
  vec3 glow = vec3(0.0);
  if (uStageDetail.z > 0.0) {
    if (uStageDetail.z > .5) {
      vec2 q = vec2(d.x,d.y-.02);
      float angle = atan(q.y,q.x);
      float orbit = length(q) + .038*sin(3.*angle-t*.26) + .021*cos(angle*5.+t*.37);
      for(int i=0;i<5;i++) {
        float k=float(i);
        float path=orbit-.32-.043*k+.027*sin(angle*2.+k+t*.28);
        float tail = pow(.5+.5*cos(angle*2.+k*2.5-t*.81),3.);
        vec3 neon = mix(vec3(.49,.014,.94),vec3(.02,.73,1.),.5+.5*sin(k*4.+angle));
        glow += neon * (.055+tail)*(.65*exp(-abs(path)*380.)+.16*exp(-abs(path)*62.));
      }
      vec3 grid = d*143.;
      float star = step(.988,hash1(floor(grid))) * (1.-smoothstep(.04,.29,length(fract(grid)-.5)));
      glow += vec3(.38,.67,1.)*star;
    }
    float ridge = d.y - 0.25 - 0.25 * sin(d.x * 4.5 + d.z * 2.0 + t * 0.13);
    float fold = 0.48 + 0.52 * sin(d.x * 18.0 + d.z * 8.0 + t * 0.19);
    float ribbon = exp(-abs(ridge) * 9.4) * (0.31 + 0.69 * fold * fold);
    vec3 blueGreen = mix(vec3(0.015, 0.13, 0.31), vec3(0.16, 0.007, 0.37), fold);
    glow += blueGreen * ribbon * 0.34 * uStageDetail.z;
    glow += uStagePalette[3] * exp(-abs(ridge + 0.17) * 17.0) * 0.056 * uStageDetail.z;
  }
  if (uStageDetail.y > 0.0) {
    float moon = max(dot(d, normalize(vec3(-0.14, 0.51, -0.84))), 0.0);
    vec3 moonlight = uStagePalette[3] * (0.067 * pow(moon, 10.0) + 0.29 * pow(moon, 165.0));
    moonlight += vec3(0.33, 0.040, 0.29) * pow(moon, 5.0) * 0.23;
    glow += moonlight * uStageDetail.y * .54;
  }
  if (uStageDetail.w > 0.0) {
    vec3 cells = d * 52.0 + vec3(uCam.xz * 0.05, t * 0.28).xzy;
    float seed = hash1(floor(cells));
    float mote = (1.0 - smoothstep(0.045, 0.25, length(fract(cells) - 0.5)))
               * step(0.976, seed);
    glow += uStagePalette[3] * mote * 0.14 * uStageDetail.w;
  }
  return glow;
}
`;
