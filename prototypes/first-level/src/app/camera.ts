import { SUB } from '../sim/fixed';
import type { World } from '../sim/world';

export interface Camera {
  x: number;
  y: number;
}

/** World pixels the camera looks ahead in the facing direction. */
const LOOKAHEAD = 48;
/** The camera follows vertically only beyond this distance from the view centre. */
export const VERTICAL_SLACK = 40;
/** Share of the remaining distance covered per tick. */
export const EASE = 1 / 8;

/**
 * Level rows kept out of the vertical framing: since 1.1 level 1 has four rows above and three below
 * the area the camera showed in 1.0, so the main route is framed exactly as before. The extra rows
 * come into view only when the hero goes up or down into them far enough to need them.
 */
const CAMERA_TOP_ROW = 4;
const CAMERA_BOTTOM_ROWS = 3;
/** The band opens over this many px in front of its top and bottom edge (a hero farther inside stays in the 1.0 band; the main route's highest jump stays 40 px from the top). */
const EDGE_MARGIN = 32;

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

/** Clamps one axis to the level, or centres it when the level is smaller than the view. */
function clampAxis(v: number, levelPx: number, viewPx: number): number {
  return levelPx <= viewPx ? (levelPx - viewPx) / 2 : clamp(v, 0, levelPx - viewPx);
}

/** True when the level is tall enough to keep its extra top and bottom rows out of the vertical framing. */
function banded(levelH: number, viewH: number): boolean {
  return (levelH - CAMERA_BOTTOM_ROWS) * 16 - viewH >= CAMERA_TOP_ROW * 16;
}

/**
 * Vertical camera range [lo, hi]: the whole level, narrowed to the 1.0 band when that band still fills the view.
 * The band opens only for a hero whose centre is so high or so low that the camera, following him with its
 * slack, could not reach him inside the band (the hidden places above the roofs and below the floor). The main
 * route never does, so it is framed as in 1.0.
 */
function verticalRange(levelH: number, viewH: number, heroY: number): [number, number] {
  const fullHi = Math.max(0, levelH * 16 - viewH);
  if (!banded(levelH, viewH)) return [0, fullHi];
  const lo = CAMERA_TOP_ROW * 16;
  const hi = (levelH - CAMERA_BOTTOM_ROWS) * 16 - viewH;
  const half = viewH / 2;
  // The band opens gradually: not at all for a hero EDGE_MARGIN or more inside its top (bottom) edge, fully for a hero on the edge,
  // linearly between, so the limit moves with the hero and the camera never snaps.
  const openTop = clamp((lo + EDGE_MARGIN - heroY) / EDGE_MARGIN, 0, 1);
  const openBottom = clamp((heroY - (hi + viewH - EDGE_MARGIN)) / EDGE_MARGIN, 0, 1);
  const top = lo + (Math.min(lo, heroY - (half - VERTICAL_SLACK)) - lo) * openTop;
  const bottom = hi + (Math.max(hi, heroY - (half + VERTICAL_SLACK)) - hi) * openBottom;
  return [Math.max(0, top), Math.min(fullHi, bottom)];
}

/**
 * The map height the background is framed against: the level without the bottom rows the camera
 * never shows, so the backdrop sits where it did in 1.0.
 */
export function framedMapH(levelH: number, viewH: number): number {
  return banded(levelH, viewH) ? levelH - CAMERA_BOTTOM_ROWS : levelH;
}

function clampY(v: number, levelH: number, viewH: number, heroY: number): number {
  if (levelH * 16 <= viewH) return clampAxis(v, levelH * 16, viewH);
  const [lo, hi] = verticalRange(levelH, viewH, heroY);
  return clamp(v, lo, hi);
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
    y: clampY(c.y - viewH / 2, w.level.h, viewH, c.y),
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
    y: clampY(y, w.level.h, viewH, c.y),
  };
}
