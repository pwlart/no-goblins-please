/**
 * Gameplay tuning. Later tuning changes only this file.
 * Speeds are in sub-units per tick, sizes in world pixels, durations in ticks.
 */

/** Walking speed: 1.25 px per tick. */
export const WALK = 320;
/** Added to `vy` every tick before the move. */
export const GRAVITY = 64;
/** Jump start speed. The hero rises for 18 ticks to 10224 sub-units (39.9 px), about 36 ticks of air time. */
export const JUMP_VY = -1176;
export const MAX_FALL = 1536;
export const CLIMB = 256;

export const HERO_W = 12;
export const HERO_H = 32;
export const HERO_CROUCH_H = 20;

export const START_LIVES = 3;
/** Ticks from a death to the respawn or the game over. */
export const DEATH_TICKS = 90;
