import { SUB } from '../sim/fixed';
import type { Body } from '../sim/physics';
import type { Projectile } from '../sim/projectiles';
import type { World } from '../sim/world';

/**
 * Where projectiles are drawn between two ticks, render-side: the top left of each projectile's body
 * after the previous and after the current tick, mixed by the frame's alpha like the camera, so lights
 * on moving things keep up with them on displays faster than 60 Hz. Bodies are matched by identity
 * (the simulation moves a body in place; a new body, as when a flask ignites, starts where it is), and
 * a body that jumped more than `SNAP_DISTANCE` in one tick is not mixed. This mirrors Task 21's
 * `lerpDrawState` on the main branch, which interpolates the sprites the same way (by id): there a
 * `PlaceProjectile` reads its `DrawState`.
 */

/** A position in world pixels, as floats. */
export interface Point {
  x: number;
  y: number;
}

/** Where a projectile's body is drawn in the current frame: its top left, world px. */
export type PlaceProjectile = (p: Projectile) => Point;

/** The body where it is after the current tick. */
export const AT_TICK: PlaceProjectile = (p) => ({ x: p.body.x / SUB, y: p.body.y / SUB });

/** A body that moves further than this in one tick is not interpolated (as in Task 21). */
export const SNAP_DISTANCE = 32;

interface Track {
  /** Top left after the previous tick and after `tick`, world px. */
  px: number;
  py: number;
  x: number;
  y: number;
  tick: number;
}

export interface Motion {
  bodies: WeakMap<Body, Track>;
}

export function createMotion(): Motion {
  return { bodies: new WeakMap() };
}

/** Records where the projectiles are after the world's current tick. Call once per tick, after `step`. */
export function trackMotion(m: Motion, w: World): void {
  for (const p of w.projectiles) {
    const b = p.body;
    const x = b.x / SUB;
    const y = b.y / SUB;
    const t = m.bodies.get(b);
    if (t !== undefined && t.tick === w.tick - 1) {
      t.px = t.x;
      t.py = t.y;
    } else if (t === undefined) {
      m.bodies.set(b, { px: x, py: y, x, y, tick: w.tick });
      continue;
    } else {
      // Not seen in the previous tick: it starts where it is.
      t.px = x;
      t.py = y;
    }
    t.x = x;
    t.y = y;
    t.tick = w.tick;
  }
}

/**
 * The placement for a frame at `alpha` (0 the previous tick, 1 the current one) of the world's tick
 * `tick`: tracked bodies between their two positions, anything else (untracked, tracked at another
 * tick, jumped) where it is now.
 */
export function placeBetweenTicks(m: Motion, tick: number, alpha: number): PlaceProjectile {
  if (alpha >= 1) return AT_TICK;
  return (p) => {
    const t = m.bodies.get(p.body);
    if (t === undefined || t.tick !== tick) return AT_TICK(p);
    const dx = t.x - t.px;
    const dy = t.y - t.py;
    if (dx * dx + dy * dy > SNAP_DISTANCE * SNAP_DISTANCE) return { x: t.x, y: t.y };
    return { x: t.px + dx * alpha, y: t.py + dy * alpha };
  };
}
