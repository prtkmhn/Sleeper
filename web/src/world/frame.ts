// The per-frame values every shader shares (camera, water colours, light, music), and a helper that sends them.
import type { GL, Program } from './gl';
import type { M4, V3 } from './math';

/** Colours of the water, its glow toward the sun, the sun itself, and how fast each colour is lost with distance. */
export interface Sea { deep: V3; mid: V3; top: V3; glow: V3; sun: V3; murk: V3; way: number }

export interface Frame {
  staticVP?: M4;
  movingVP?: M4;
  engine: number;
  sea: Sea;
  level: number;
  debug: number;
  proof?: boolean;
  /** Where the painted waterline meets the water: its height grows with distance from the resting camera. */
  shore?: { eye: V3; ahead: V3; slope: number };
  time: number;
  dt: number;
  cam: V3;
  fwd: V3;
  view: M4;
  proj: M4;
  viewProj: M4;
  invViewProj: M4;
  sunDir: V3;
  deep: V3; mid: V3; top: V3; accent: V3;
  light: number;      // daylight that reaches this depth, 0..1
  rays: number; stars: number; vent: number; fog: number;
  surf: number;       // metres up to the surface
  beat: number; breath: number;
  /** 0 as lively as ever .. 1 a quiet sea, and the time its waves keep. */
  calm?: number; seaTime?: number;
  /** Your last tap on the glass (-1..1) and its time, and where the music is going, -1..1: what the small life of the background answers to. */
  poke?: readonly [number, number, number]; rise?: number;
  width: number; height: number;  // render target size in pixels
  pixelRatio: number;
  /** 0 in the wide view, 1 beside one animal. */
  close?: number;
}

export function applyCommon(gl: GL, p: Program, f: Frame): void {
  const u = p.u;
  if (u.uStaticVP && f.staticVP) gl.uniformMatrix4fv(u.uStaticVP,false,f.staticVP);
  if (u.uMovingVP && f.movingVP) gl.uniformMatrix4fv(u.uMovingVP,false,f.movingVP);
  if (u.uEngine) gl.uniform1f(u.uEngine, f.engine);
  if (u.uSeaDeep) gl.uniform3fv(u.uSeaDeep, f.sea.deep);
  if (u.uSeaMid) gl.uniform3fv(u.uSeaMid, f.sea.mid);
  if (u.uSeaTop) gl.uniform3fv(u.uSeaTop, f.sea.top);
  if (u.uSeaGlow) gl.uniform3fv(u.uSeaGlow, f.sea.glow);
  if (u.uSunCol) gl.uniform3fv(u.uSunCol, f.sea.sun);
  if (u.uMurk) gl.uniform3fv(u.uMurk, f.sea.murk);
  if (u.uQuality) gl.uniform1f(u.uQuality, f.level);
  if (import.meta.env.DEV && u.uDebug) gl.uniform1f(u.uDebug, f.debug);
  if (u.uTime) gl.uniform1f(u.uTime, f.time);
  if (u.uCalm) gl.uniform2f(u.uCalm, f.calm ?? 0, f.seaTime ?? f.time);
  if (u.uCam) gl.uniform3fv(u.uCam, f.cam);
  if (u.uSunDir) gl.uniform3fv(u.uSunDir, f.sunDir);
  if (u.uDeep) gl.uniform3fv(u.uDeep, f.deep);
  if (u.uMid) gl.uniform3fv(u.uMid, f.mid);
  if (u.uTop) gl.uniform3fv(u.uTop, f.top);
  if (u.uAccent) gl.uniform3fv(u.uAccent, f.accent);
  if (u.uLight) gl.uniform1f(u.uLight, f.light);
  if (u.uRays) gl.uniform1f(u.uRays, f.rays);
  if (u.uStars) gl.uniform1f(u.uStars, f.stars);
  if (u.uVent) gl.uniform1f(u.uVent, f.vent);
  if (u.uFog) gl.uniform1f(u.uFog, f.fog);
  if (u.uSurf) gl.uniform1f(u.uSurf, f.surf);
  if (u.uBeat) gl.uniform1f(u.uBeat, f.beat);
  if (u.uBreath) gl.uniform1f(u.uBreath, f.breath);
  if (u.uPoke) gl.uniform4f(u.uPoke, f.poke?.[0] ?? 0, f.poke?.[1] ?? 0, f.poke?.[2] ?? -99, f.proj[5] / f.proj[0]);
  if (u.uRise) gl.uniform1f(u.uRise, f.rise ?? 0);
  if (u.uViewProj) gl.uniformMatrix4fv(u.uViewProj, false, f.viewProj);
  if (u.uView) gl.uniformMatrix4fv(u.uView, false, f.view);
  if (u.uInvViewProj) gl.uniformMatrix4fv(u.uInvViewProj, false, f.invViewProj);
  if (u.uViewport) gl.uniform2f(u.uViewport, f.width, f.height);
}

export const hex = (h: string): V3 => {
  const n = parseInt(h.replace('#', ''), 16);
  // sRGB to linear, so colours mix the way light does
  const c = (v: number) => Math.pow(v / 255, 2.2);
  return [c((n >> 16) & 255), c((n >> 8) & 255), c(n & 255)];
};
