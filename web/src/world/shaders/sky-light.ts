export const STAGE_LIGHTING = /* glsl */ `
float shaftOpening(float x, float t) {
  float envelope = 0.56 + 0.44 * cos(x * 0.42 + 0.4 * sin(t * 0.12));
  float stripe = 0.5 + 0.5 * cos(x + 0.81 * sin(x * 1.71 - t * 0.23));
  return stripe * stripe * stripe * envelope;
}

vec3 stageShafts(vec3 d) {
  if (uStageLight.z <= 0.0) return vec3(0.0);
  float t = uTime;
  float up = d.y;
  float sun = max(dot(d, uSunDir), 0.0);
  float reach = smoothstep(-0.67, 0.68, up);
  // Integrate a projected surface mask at three depths. The footprint
  // broadens farther from the surface and the far slices contribute less.
  float lateral = d.x - (up + 0.04) * (uSunDir.x * 1.42 + 0.19);
  float x = lateral * 19.0 / (1.25 - up * 0.75);
  x += 0.9 * sin(d.z * 7.0 + d.x * 1.5 - t * 0.32);
  float spread = (1.0 - up * 0.75) * 0.83;
  float shafts = shaftOpening(x, t) * 0.52
               + shaftOpening(x + spread, t) * 0.30
               + shaftOpening(x - spread * 1.3, t) * 0.18;
  float scatter = reach * (0.19 + 0.81 * sun * sun);
  vec3 tint = mix(uStagePalette[2], uStagePalette[3], 0.22);
  return tint * shafts * scatter * uStageLight.z * uStageLight.x * 0.43;
}
`;
