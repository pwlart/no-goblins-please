import { SUB, toPx } from '../sim/fixed';
import type { World } from '../sim/world';

/** A position in world pixels, as floats. */
export interface Point {
  x: number;
  y: number;
}

/**
 * What the renderer needs of one tick to draw between two ticks: the top left of the hero's body and
 * of every body with an id (enemies, the boss, projectiles, pickups), and the camera. World pixels
 * as floats. Taken after every tick; a frame draws `lerpDrawState(prev, cur, alpha)`.
 */
export interface DrawState {
  hero: Point;
  byId: Map<number, Point>;
  cam: Point;
}

/** A body that moves further than this in one tick (a respawn, a teleport) is not interpolated. */
export const SNAP_DISTANCE = 32;

const at = (x: number, y: number): Point => ({ x: x / SUB, y: y / SUB });

/** Positions of the world as it is now, with the camera `cam` (world pixels). */
export function captureDrawState(w: World, cam: Point): DrawState {
  const byId = new Map<number, Point>();
  for (const e of w.enemies) byId.set(e.id, at(e.body.x, e.body.y));
  for (const p of w.projectiles) byId.set(p.id, at(p.body.x, p.body.y));
  for (const p of w.pickups) byId.set(p.id, at(p.x, p.y));
  if (w.boss !== null) byId.set(w.boss.id, at(w.boss.body.x, w.boss.body.y));
  return { hero: at(w.hero.body.x, w.hero.body.y), byId, cam: { x: cam.x, y: cam.y } };
}

function lerpPoint(prev: Point, cur: Point, alpha: number): Point {
  const dx = cur.x - prev.x;
  const dy = cur.y - prev.y;
  if (dx * dx + dy * dy > SNAP_DISTANCE * SNAP_DISTANCE) return { x: cur.x, y: cur.y };
  return { x: prev.x + dx * alpha, y: prev.y + dy * alpha };
}

/**
 * The state `alpha` (0 to 1) of the way from `prev` to `cur`. An id that `prev` lacks (just
 * spawned) stays at its current position, and so does anything that jumped further than
 * `SNAP_DISTANCE` in the tick. An id only `prev` has (gone) is dropped.
 */
export function lerpDrawState(prev: DrawState, cur: DrawState, alpha: number): DrawState {
  if (alpha >= 1) return cur;
  const byId = new Map<number, Point>();
  for (const [id, c] of cur.byId) {
    const p = prev.byId.get(id);
    byId.set(id, p === undefined ? c : lerpPoint(p, c, alpha));
  }
  return {
    hero: lerpPoint(prev.hero, cur.hero, alpha),
    byId,
    cam: lerpPoint(prev.cam, cur.cam, alpha),
  };
}

/**
 * The playfield's camera in whole world pixels, locked to the hero: the hero's drawn position
 * (`floor(hero)`, as the sprites are snapped) minus where the smooth camera has it on screen, rounded.
 * While the camera follows the hero the hero keeps one screen position and the world scrolls in whole
 * pixels; at the level's edges the camera stops and the hero walks across the screen.
 */
export function playfieldCamera(hero: Point, cam: Point): Point {
  return { x: Math.floor(hero.x) - Math.round(hero.x - cam.x), y: Math.floor(hero.y) - Math.round(hero.y - cam.y) };
}

/** Whole world pixels to add to a position drawn from the world's current tick. */
export interface Shift {
  dx: number;
  dy: number;
}

const NO_SHIFT: Shift = { dx: 0, dy: 0 };

function shiftTo(p: Point | undefined, x: number, y: number): Shift {
  if (p === undefined) return NO_SHIFT;
  return { dx: Math.floor(p.x) - toPx(x), dy: Math.floor(p.y) - toPx(y) };
}

/**
 * How far to move something drawn at the world's current tick (a body whose top left is at `x`, `y`
 * sub-units) to where `state` has it. Whole pixels, so sprites stay on the pixel grid. No state, an
 * unknown id and alpha 1 give no shift.
 */
export function entityShift(state: DrawState | undefined, id: number, x: number, y: number): Shift {
  return shiftTo(state?.byId.get(id), x, y);
}

/** The same for the hero's body. */
export function heroShift(state: DrawState | undefined, x: number, y: number): Shift {
  return shiftTo(state?.hero, x, y);
}
