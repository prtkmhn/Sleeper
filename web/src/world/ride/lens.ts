// Stand-in until the real lens arrives: the picture goes straight to the glass.
import type { GL, Paint } from './gl';
export interface LensLook { focus: number; sharp: number; near: number; far: number; glow: number; speed: number; centre: readonly [number, number]; shade: number }
export const LENS_SHADERS: Record<string, [string, string]> = {};
export class Lens {
  constructor(private gl: GL, _paint: Record<string, Paint>, _half: boolean) {}
  begin(w: number, h: number, _tier: number): void { const { gl } = this; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT); }
  end(_look: LensLook, _time: number): void {}
  free(): void {}
}
