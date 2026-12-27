import type { V3 } from '../math';
const NONE2 = [0, 0];
/** As `curve` in the shader: where a point goes when the body bends into a turn. */
export const curves = ([x, y, z]: readonly number[], arc: readonly number[], bow: readonly number[] = NONE2): V3 => {
  const f = Math.max(0, x - arc[2]), b = Math.max(0, arc[2] - x), h = Math.max(0, y) ** 2;
  return [x - 2 * (arc[0] * f - arc[1] * b) * z + bow[0] * h, y, z + arc[0] * f * f + arc[1] * b * b + bow[1] * h];
};
