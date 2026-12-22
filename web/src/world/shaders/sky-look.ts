import { STAGES, stageFor } from '../../core/stage';
import { hex } from '../frame';
import type { GL, Program } from '../gl';

const fogDensity: Record<string, number> = {
  clear: 0.009, light: 0.019, medium: 0.036, thick: 0.061, 'very thick': 0.095,
};
const neutral = new Float32Array(28);
const looks = new Map(Object.values(STAGES).map(({ id, world, look, ambience, sunrise }) => [
  id,
  new Float32Array([
    ...look.palette.flatMap(hex),
    look.light, fogDensity[look.fog.split(' (')[0]] ?? fogDensity.medium, look.rays, 1,
    world === 'abyss' ? 0 : 1, ambience.rain ?? 0, id === 'ocean' ? 1 : 0, sunrise ? 1 : 0,
    id === 'study' ? 1 : 0, id === 'lullaby' ? 1 : 0,
    id === 'odyssey' ? 1 : 0,
    id === 'sleep' ? 1 : 0,
    id === 'nature' ? 1 : id === 'skipping' ? -0.65 : 0, id === 'relax' ? 1 : 0,
    id === 'recovery' ? 1 : 0, id === 'uplift' ? 1 : 0,
  ]),
]));

interface Transition {
  id: string;
  start: number;
  sunriseStart: number | null;
  previous: Float32Array;
  target: Float32Array;
  shown: Float32Array;
}

const transitions = new WeakMap<Program, Transition>();

const fast = import.meta.env.DEV && typeof location !== 'undefined'
  && new URLSearchParams(location.search).get('debug') === 'sunrise';

/** How far the sun is up, 0..1, this many seconds into Wake Up. The song fills out along the same curve. */
export const sunrise = (age: number) => 1 - Math.exp(-age * (fast ? 32 : 1) / 150);

export function setStageSky(gl: GL, p: Program, id: string): void {
  const now = performance.now() * 0.001;

  const stage = stageFor(id);
  const target = (stage && looks.get(stage.id)) || neutral;
  let state = transitions.get(p);
  if (!state) {
    state = { id, start: now, sunriseStart: stage?.sunrise ? now : null, previous: target.slice(), target, shown: target.slice() };
    transitions.set(p, state);
  }
  if (state.id !== id) {
    // Keep the value actually visible, including during an interrupted transition.
    state.previous.set(state.shown);
    // Legacy colours belong to the original shader. Fade its contribution independently.
    if (state.shown[15] === 0) {
      state.previous.set(target);
      state.previous[15] = 0;
    }
    state.target = target === neutral ? state.previous.slice() : target;
    if (target === neutral) state.target[15] = 0;
    if (stage?.sunrise && (state.shown[19] === 0 || state.shown[15] === 0)) state.sunriseStart = now;
    state.id = id;
    state.start = now;
  }
  const t = Math.min(1, (now - state.start) / 2);
  const eased = t * t * (3 - 2 * t);
  for (let i = 0; i < state.shown.length; i++) {
    state.shown[i] = state.previous[i] + (state.target[i] - state.previous[i]) * eased;
  }
  gl.uniform3fv(p.u.uStagePalette, state.shown, 0, 12);
  gl.uniform4fv(p.u.uStageLight, state.shown, 12, 4);
  gl.uniform4fv(p.u.uStageSurface, state.shown, 16, 4);
  gl.uniform4fv(p.u.uStageDetail, state.shown, 20, 4);
  gl.uniform4fv(p.u.uStageMood, state.shown, 24, 4);
  const age = state.sunriseStart === null ? 0 : (now - state.sunriseStart) * (fast ? 32 : 1);
  gl.uniform1f(p.u.uSunriseAge, age);
  if (p.u.uDawn && stage?.sunrise) gl.uniform1f(p.u.uDawn, sunrise(now - (state.sunriseStart ?? now)));
}

export const STAGE_LOOK = /* glsl */ `
uniform vec3 uStagePalette[4];
uniform vec4 uStageLight;   // light, extinction (per metre), shaft strength, stage weight
uniform vec4 uStageSurface; // ceiling, rain, rolling swells, sunrise
uniform vec4 uStageDetail;  // canopy, moon, aurora, snow
uniform vec4 uStageMood;    // wind, dusk, pastel morning, sparkle
uniform float uSunriseAge;

float sunriseProgress() {
  return 1.0 - exp(-uSunriseAge / 150.0);
}

vec3 stageFog(vec3 d) {
  float up = d.y;
  vec3 deep = uStagePalette[0];
  vec3 mid = uStagePalette[1];
  vec3 top = uStagePalette[2];
  vec3 accent = uStagePalette[3];
  float source = max(dot(d, uSunDir), 0.0);
  float lit = smoothstep(-0.14, 0.89, up) * (0.16 + 0.54 * source * source);
  vec3 waterColor = mix(deep, mid, smoothstep(-0.64, 0.39, up));
  float haze = 1.0 - exp(-uStageLight.y * (9.0 + 20.0 * (1.0 - abs(up))));
  waterColor = mix(waterColor, mix(deep, mid, smoothstep(-0.1, 0.8, up)), haze * 0.55);
  waterColor = mix(waterColor, top, lit * (0.12 + 0.78 * uStageLight.x));
  if (uStageSurface.w > 0.0) {
    waterColor *= mix(vec3(1.0), vec3(0.30, 0.38, 0.68), uStageSurface.w * (1.0 - sunriseProgress()) * 0.75);
  }
  if (uStageMood.x < 0.0) {
    waterColor *= mix(vec3(1.0), vec3(0.57, 1.45, 0.73), -uStageMood.x);
  }
  // These light washes carry the time of day into the open water behind
  // the cast, where the window may be outside the current camera angle.
  if (uStageMood.y + uStageMood.z + uStageMood.w + uStageDetail.w > 0.0) {
    float upperWater = smoothstep(-0.35, 0.6, up);
    vec3 absorption = vec3(1.0)
                    - upperWater * (vec3(0.11, 0.36, 0.02) * uStageMood.y * 0.72
                                  + vec3(0.0, 0.32, 0.24) * uStageMood.z * 0.60);
    vec3 tint = vec3(0.30, 0.066, 0.37) * uStageMood.y * 0.32
              + vec3(0.53, 0.13, 0.23) * uStageMood.z * 0.33
              + accent * uStageMood.w * (0.07 + 0.16 * source * source)
              + top * uStageDetail.w * 0.17;
    waterColor = waterColor * absorption + tint * upperWater;
  }
  return waterColor + accent * lit * uStageLight.x * 0.055;
}
`;
