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

/** Spear flight speed: 4 px per tick. */
export const SPEAR_SPEED = 1024;
export const SPEAR_W = 16;
export const SPEAR_H = 3;
/** Ticks a spear stays stuck in a wall before it disappears. */
export const SPEAR_STUCK_TICKS = 120;
/** Ticks between two throws. */
export const THROW_COOLDOWN = 12;
/** Spears of the hero that may be in flight or stuck at once. */
export const MAX_HERO_PROJECTILES = 2;

/** Knockback when the hero loses his armour: 1.5 px per tick away from the source, then a hop. */
export const KNOCKBACK_VX = 384;
export const KNOCKBACK_VY = -640;
/** Ticks without damage after losing the armour. */
export const INVULN_TICKS = 90;
/** Edge length of the square pickup boxes, in world pixels. */
export const PICKUP_SIZE = 12;
