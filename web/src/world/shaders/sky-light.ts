export const STAGE_LIGHTING = /* glsl */ `
vec3 stageShafts(vec3 d) {
  if (uStageLight.z <= 0.0) return vec3(0.0);
  float t = uTime;
  float up = d.y;
  // Above this elevation we see transmitted sky. End the underwater
  // scattering before it can wash over the sky and its critical-angle rim.
  float ceilingFade = 1.0 - uStageSurface.x * smoothstep(0.49, 0.77, up);
  if (ceilingFade <= 0.0) return vec3(0.0);
  float sun = max(dot(d, uSunDir), 0.0);
  float reach = smoothstep(-0.63, 0.56, up);
  // Integrate a projected surface mask at three depths. The footprint
  // broadens farther from the surface and the far slices contribute less.
  float lateral = d.x - (up + 0.04) * (uSunDir.x * 1.42 + 0.19);
  float x = lateral * (15.0 + 3.0 * uStageDetail.x) / (1.25 - up * 0.75);
  x += 0.83 * sin(dot(d.xz, vec2(2.28, 1.36)) - t * 0.79);
  float spread = (1.0 - up * 0.75) * 0.59;
  float envelope = 0.59 + 0.41 * cos(x * 0.42 + 0.4 * sin(t * 0.12));
  float phase = x + 0.81 * sin(x * 1.71 - t * 0.23);
  vec3 stripes = 0.5 + 0.5 * cos(phase + spread * vec3(0.0, 1.0, -1.3));
  float shafts = dot(stripes * stripes * stripes, vec3(0.52, 0.30, 0.18)) * envelope;
  float scatter = reach * (0.23 + 0.77 * sun * sun);
  vec3 tint = mix(uStagePalette[2], uStagePalette[3], 0.22 + uStageMood.w * 0.41);
  float canopy = exp(-abs(x + 3.4) * 0.32) + 0.63 * exp(-abs(x - 3.5) * 0.43);
  tint = mix(tint, mix(vec3(0.14, 0.37, 0.14), vec3(1.0, 0.84, 0.36), reach), uStageDetail.x);
  vec3 light = tint * shafts * scatter * uStageLight.z * uStageLight.x * 0.92;
  light *= 1.0 - 0.76 * max(-uStageMood.x, 0.0) * smoothstep(0.19, 0.70, up);
  light += tint * canopy * scatter * (0.07 + 0.62 * shafts) * uStageDetail.x;
  float fine = pow(max(0.,cos(4.7*x + sin(phase*2.4+t*.47))),8.);
  light += tint * fine * scatter * (.085+.42*shafts) * uStageLight.z
         * (1.+uStageMood.w*.52*sin(t*2.2+x));
  float sunbeam = exp(-abs(lateral+.05)*8.);
  light += vec3(1.,.65,.19) * uStageDetail.x * (.43+fine) * sunbeam * reach;
  return light * ceilingFade * (1.-uStageSurface.w*.66*(1.-sunriseProgress()));
}
`;
