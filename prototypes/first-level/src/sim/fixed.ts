/** Sub-units per world pixel. All simulation positions and velocities are integers in sub-units. */
export const SUB = 256;

/** World pixels to sub-units. */
export function px(n: number): number {
  return (n * SUB) | 0;
}

/** Sub-units to world pixels, rounding toward negative infinity. */
export function toPx(sub: number): number {
  return sub >> 8;
}
