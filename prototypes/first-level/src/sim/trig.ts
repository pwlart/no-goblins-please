/**
 * Sine table for the simulation (no Math.sin at run time): one full wave in 64 steps, scaled
 * to +-256. Generated once as round(256 * sin(2 * PI * i / 64)).
 */
export const SIN64 = new Int16Array([
  0, 25, 50, 74, 98, 121, 142, 162,
  181, 198, 213, 226, 237, 245, 251, 255,
  256, 255, 251, 245, 237, 226, 213, 198,
  181, 162, 142, 121, 98, 74, 50, 25,
  0, -25, -50, -74, -98, -121, -142, -162,
  -181, -198, -213, -226, -237, -245, -251, -255,
  -256, -255, -251, -245, -237, -226, -213, -198,
  -181, -162, -142, -121, -98, -74, -50, -25,
]);

/** Sine of `phase` (64 steps per turn, any integer) scaled to +-256. */
export function isin(phase: number): number {
  return SIN64[phase & 63];
}
