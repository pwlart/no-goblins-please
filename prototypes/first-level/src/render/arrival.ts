/**
 * The arrival: when a run starts from the title the screen is white for a moment, clears over `ARRIVAL_TICKS`,
 * and the hero steps out of it. Render-only: the world starts as it always did, and nothing here is ever written to it.
 */

/** Ticks the white takes to clear. */
export const ARRIVAL_TICKS = 30;
/** Ticks at the start in which the hero is not drawn: he appears out of the flash. */
export const ARRIVAL_HERO_HIDDEN = 8;
/** The flash's colour (opaque white, the alpha comes from `arrivalLevel`). */
export const ARRIVAL_RGB = 0xffffff;

/** How white the screen is `age` ticks after the arrival began: 1 at once, falling straight to 0 at `ARRIVAL_TICKS`. */
export function arrivalLevel(age: number): number {
  return Math.min(1, Math.max(0, 1 - age / ARRIVAL_TICKS));
}

/** True while the hero's sprite is skipped; `undefined` is no arrival at all. */
export function arrivalHeroHidden(age: number | undefined): boolean {
  return age !== undefined && age < ARRIVAL_HERO_HIDDEN;
}
