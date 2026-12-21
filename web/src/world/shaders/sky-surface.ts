export const STAGE_SURFACE = /* glsl */ `
const float WATER_IOR = 1.333;

// Differentiate crossing wave trains directly. Long swells and fine wind
// ripples move at independent speeds.
vec3 ceilingWave(vec2 p, float t, float swell) {
  vec4 phase = vec4(dot(p, vec2(0.57, 0.34)), dot(p, vec2(-0.28, 0.85)),
                    dot(p, vec2(2.17, 1.26)), dot(p, vec2(0.66, -3.23)))
             + t * vec4(-0.79, -1.09, -1.35, 1.72);
  vec4 slope = cos(phase) * vec4(0.072 + 0.15 * swell, 0.051,
                               0.035 + uStageMood.x * 0.041, 0.019 + uStageMood.x * 0.035);
  vec2 gradient = vec2(0.86, 0.51) * slope.x + vec2(-0.31, 0.95) * slope.y
                + vec2(0.86, 0.50) * slope.z + vec2(0.20, -0.98) * slope.w;
  return vec3(gradient, sin(phase.x));
}

vec3 stageAir(vec3 d) {
  float elevation = max(d.y, 0.0);
  vec3 sky = mix(uStagePalette[2] * vec3(0.68, 0.78, 0.83),
                 mix(vec3(0.035, 0.23, 0.57), uStagePalette[1], 0.25), sqrt(elevation));
  vec2 skyPlane = d.xz / (elevation + 0.32);
  float cloud = sin(skyPlane.x * 5.7 + sin(skyPlane.y * 4.6))
              + 0.53 * sin(skyPlane.y * 8.9 + 2.1 * sin(skyPlane.x * 3.2));
  sky += uStagePalette[2] * smoothstep(0.58, 1.48, cloud) * (0.46 - 0.28 * elevation);
  vec3 sunDir = normalize(vec3(uSunDir.x, 0.52, -0.86));
  float sun = max(dot(d, sunDir), 0.0);
  sky += (pow(sun, 16.0) * 0.22 + pow(sun, 280.0) * 1.7)
       * mix(uStagePalette[2], uStagePalette[3], 0.38) * uStageLight.x;
  sky = mix(sky, sky * vec3(0.63, 0.80, 0.85), uStageSurface.y);
  sky += vec3(0.30, 0.07, 0.17) * uStageMood.y * (1.0 - elevation);
  if (uStageSurface.w > 0.0) sky = mix(sky, sunriseAir(d), uStageSurface.w);
  return sky;
}

vec3 stageCeiling(vec3 waterColor, vec3 d) {
  float up = d.y;
  if (up <= 0.025) return waterColor;
  float depth = clamp(uSurf, 3.0, 28.0);
  float path = depth / max(up, 0.12);
  vec2 p = (uCam.xz + d.xz * path) * 0.64;
  vec3 wave = ceilingWave(p, uTime, uStageSurface.z);
  float overhead = smoothstep(0.025, 0.19, up);
  float detail = smoothstep(0.085, 0.30, up);
  vec3 rain = vec3(0.0);
  float drops = 0.0;
  if (uStageSurface.y > 0.0) {
    vec2 rainPlane = p * 0.54;
    rain = rainImpact(rainPlane, uTime, uStageSurface.y);
    drops = submergedRain(rainPlane, d.xz, up, uTime, uStageSurface.y);
    wave.xy += rain.xy;
  }
  vec3 n = normalize(vec3(wave.x * detail, -1.0, wave.y * detail));

  // Follow the ray from water to air. With a negative discriminant it stays in water.
  float facing = max(-dot(n, d), 0.0);
  float discriminant = 1.0 - WATER_IOR * WATER_IOR * (1.0 - facing * facing);
  vec3 bounce = reflect(d, n);
  float sunward = max(dot(d, uSunDir), 0.0);
  vec3 reflection = mix(stageFog(bounce), waterColor, 0.18 + 0.38 * sunward);
  float crest = abs(wave.x + 0.65 * wave.y);
  float glints = smoothstep(0.023, 0.15, crest);
  float lace = stageCaustics(vec3(p.x, 0.0, p.y) / 0.64, uTime, length(fwidth(p)));
  reflection += uStagePalette[2] * (0.045 + glints * 0.12 + lace * (0.52 + 0.35 * uStageMood.w)
                + rain.z * 0.92) * uStageLight.x * detail;
  reflection += uStagePalette[3] * drops * detail * 0.49;
  vec3 ceiling = reflection;
  if (discriminant > -0.014) {
    vec3 air = WATER_IOR * d + (WATER_IOR * facing - sqrt(max(0.0, discriminant))) * n;
    float edge = smoothstep(-0.014, 0.035, discriminant);
    float fresnel = 1.0 - edge * mix(0.34, 0.98, smoothstep(0.0, 0.21, discriminant));
    ceiling = mix(stageAir(air), reflection, fresnel);
  }
  if (uStageSurface.z > 0.0) ceiling *= 1.0 + (wave.z * 0.38 - 0.06) * uStageSurface.z;
  if (uStageDetail.x > 0.0) {
    float bracts = sin(p.x * 0.75 + sin(p.y * 0.7)) + 0.37 * sin(p.y * 2.1 + p.x * 0.8);
    float shade = smoothstep(-0.16, 0.76, bracts) * uStageDetail.x;
    ceiling *= 1.0 - shade * 0.52 * detail;
    ceiling += vec3(1.0, 0.72, 0.28) * (1.0 - shade) * sunward * sunward * detail * 0.16;
  }
  if (uStageSurface.w > 0.0) {
    float light = sunriseProgress();
    float horizon = smoothstep(0.07, 0.40, up) * (1.0 - smoothstep(0.55, 0.90, up));
    ceiling += mix(vec3(0.27, 0.046, 0.105), vec3(0.93, 0.35, 0.14), light)
             * horizon * (0.26 + lace * 0.71 + glints * 0.39);
  }
  float transmission = exp(-path * uStageLight.y * 0.43);
  return mix(waterColor, ceiling, overhead * transmission * uStageSurface.x);
}
`;
