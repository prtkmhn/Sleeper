/** Power shares at the normal slider position. The top always opens a
 * source fully. The inverse is used only when first choosing two voices. */
export const NATURE_REST = .4;
export const shareAtRest = (fraction: number) => .295 * Math.sqrt(fraction);
export function atPower(value: number, rest: number) {
  return value <= NATURE_REST ? value / NATURE_REST * rest
    : rest + (1 - rest) * (value - NATURE_REST) / (1 - NATURE_REST);
}
export function atFader(power: number, rest: number) {
  return power <= rest ? NATURE_REST * power / rest
    : NATURE_REST + (1 - NATURE_REST) * (power - rest) / (1 - rest);
}
