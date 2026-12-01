import { SUB } from '../sim/fixed';
import type { World } from '../sim/world';

export interface Camera {
  x: number;
  y: number;
}

/** World pixels the camera looks ahead in the facing direction. */
const LOOKAHEAD = 48;
/** The camera follows vertically only beyond this distance from the view centre. */
const VERTICAL_SLACK = 40;
/** Share of the remaining distance covered per tick. */
const EASE = 1 / 8;

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

/** Clamps one axis to the level, or centres it when the level is smaller than the view. */
function clampAxis(v: number, levelPx: number, viewPx: number): number {
  return levelPx <= viewPx ? (levelPx - viewPx) / 2 : clamp(v, 0, levelPx - viewPx);
}

function heroCentre(w: World): Camera {
  const b = w.hero.body;
  return { x: (b.x + b.w / 2) / SUB, y: (b.y + b.h / 2) / SUB };
}

/**
 * Once the boss has woken (from his intro on), the camera frames his arena instead of following the
 * hero: centred on it when it fits the view, otherwise following the hero but kept inside it. Null
 * while there is no boss or he still sleeps. Render-side only: the simulation never reads the camera.
 */
function arenaTarget(w: World, viewW: number): number | null {
  const b = w.boss;
  if (b === null || b.state === 'dormant') return null;
  const left = b.arena.left / SUB;
  const right = b.arena.right / SUB;
  if (right - left <= viewW) return (left + right) / 2 - viewW / 2;
  const c = heroCentre(w);
  return clamp(c.x + w.hero.facing * LOOKAHEAD - viewW / 2, left, right - viewW);
}

/** The camera before any easing: hero in the middle of the view, clamped to the level. */
export function initialCamera(w: World, viewW: number, viewH: number): Camera {
  const c = heroCentre(w);
  return {
    x: clampAxis(c.x - viewW / 2, w.level.w * 16, viewW),
    y: clampAxis(c.y - viewH / 2, w.level.h * 16, viewH),
  };
}

/**
 * The camera for the next tick, in fractional world pixels (top left of the view).
 * Horizontally it eases towards the hero plus a lookahead in the facing direction.
 * Vertically it moves only when the hero is more than 40 px from the view centre.
 * It never shows anything outside the level.
 */
export function cameraFor(w: World, prev: Camera, viewW: number, viewH: number): Camera {
  const c = heroCentre(w);
  const targetX = arenaTarget(w, viewW) ?? c.x + w.hero.facing * LOOKAHEAD - viewW / 2;
  const x = prev.x + (targetX - prev.x) * EASE;

  let y = prev.y;
  const dy = c.y - (prev.y + viewH / 2);
  if (Math.abs(dy) > VERTICAL_SLACK) {
    const targetY = c.y - Math.sign(dy) * VERTICAL_SLACK - viewH / 2;
    y = prev.y + (targetY - prev.y) * EASE;
  }

  return {
    x: clampAxis(x, w.level.w * 16, viewW),
    y: clampAxis(y, w.level.h * 16, viewH),
  };
}
