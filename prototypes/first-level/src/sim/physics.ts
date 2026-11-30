import { px } from './fixed';
import { T, tileAt, type Level } from './level';

/** Axis-aligned rectangle in sub-units, `x` and `y` at the top left. */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Body extends Rect {
  vx: number;
  vy: number;
  onGround: boolean;
  onLadder: boolean;
}

export interface MoveOptions {
  dropThrough: boolean;
  platforms: Rect[];
}

export interface MoveResult {
  hitWall: boolean;
  hitCeiling: boolean;
  landed: boolean;
}

/** Tile size in sub-units. */
export const TILE = px(16);
const MAX_STEP = px(8);

export function overlaps(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

/** Inclusive first and last tile index covered by [start, start + size). */
function tileSpan(start: number, size: number): [number, number] {
  return [Math.floor(start / TILE), Math.floor((start + size - 1) / TILE)];
}

/** True when the rectangle overlaps a solid tile. */
export function solidOverlap(level: Level, x: number, y: number, w: number, h: number): boolean {
  const [x0, x1] = tileSpan(x, w);
  const [y0, y1] = tileSpan(y, h);
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      if (tileAt(level, tx, ty) === T.Solid) return true;
    }
  }
  return false;
}

/** One-way platforms and the top tile of each ladder hold bodies that come from above. */
export function isOneWayTile(level: Level, tx: number, ty: number): boolean {
  const t = tileAt(level, tx, ty);
  return t === T.OneWay || (t === T.Ladder && tileAt(level, tx, ty - 1) !== T.Ladder);
}

/**
 * Top edge of the highest one-way surface that a body moving its bottom from
 * `prevBottom` down to `newBottom` lands on, or null. The bottom must have been
 * at or above the surface top before the move.
 */
function oneWayLanding(
  level: Level,
  b: Body,
  prevBottom: number,
  newBottom: number,
  opts: MoveOptions,
): number | null {
  if (opts.dropThrough) return null;
  let best: number | null = null;
  const [x0, x1] = tileSpan(b.x, b.w);
  const [y0, y1] = tileSpan(prevBottom, newBottom - prevBottom + 1);
  for (let ty = y0; ty <= y1; ty++) {
    const top = ty * TILE;
    if (prevBottom > top || newBottom <= top) continue;
    for (let tx = x0; tx <= x1; tx++) {
      if (isOneWayTile(level, tx, ty) && (best === null || top < best)) best = top;
    }
  }
  for (const p of opts.platforms) {
    if (prevBottom > p.y || newBottom <= p.y) continue;
    if (b.x < p.x + p.w && p.x < b.x + b.w && (best === null || p.y < best)) best = p.y;
  }
  return best;
}

function moveX(level: Level, b: Body): boolean {
  let remaining = b.vx;
  while (remaining !== 0) {
    const step = Math.abs(remaining) > MAX_STEP ? Math.sign(remaining) * MAX_STEP : remaining;
    remaining -= step;
    const nx = b.x + step;
    if (solidOverlap(level, nx, b.y, b.w, b.h)) {
      if (step > 0) b.x = Math.floor((nx + b.w - 1) / TILE) * TILE - b.w;
      else b.x = (Math.floor(nx / TILE) + 1) * TILE;
      b.vx = 0;
      return true;
    }
    b.x = nx;
  }
  return false;
}

/** Moves the body by its velocity, X first then Y, and sets `onGround`. Gravity is the caller's job. */
export function moveBody(level: Level, b: Body, opts: MoveOptions): MoveResult {
  const wasOnGround = b.onGround;
  const hitWall = moveX(level, b);
  let hitCeiling = false;

  let remaining = b.vy;
  while (remaining !== 0) {
    const step = Math.abs(remaining) > MAX_STEP ? Math.sign(remaining) * MAX_STEP : remaining;
    remaining -= step;
    const ny = b.y + step;
    if (step > 0) {
      const prevBottom = b.y + b.h;
      const newBottom = ny + b.h;
      let landTop: number | null = null;
      if (solidOverlap(level, b.x, ny, b.w, b.h)) {
        landTop = Math.floor((newBottom - 1) / TILE) * TILE;
      }
      const oneWay = oneWayLanding(level, b, prevBottom, newBottom, opts);
      if (oneWay !== null && (landTop === null || oneWay < landTop)) landTop = oneWay;
      if (landTop !== null) {
        b.y = landTop - b.h;
        b.vy = 0;
        break;
      }
    } else if (solidOverlap(level, b.x, ny, b.w, b.h)) {
      b.y = (Math.floor(ny / TILE) + 1) * TILE;
      b.vy = 0;
      hitCeiling = true;
      break;
    }
    b.y = ny;
  }

  // Ground probe: would a 1 sub-unit move down be blocked?
  let onGround = false;
  if (b.vy >= 0) {
    const bottom = b.y + b.h;
    onGround =
      solidOverlap(level, b.x, b.y + 1, b.w, b.h) ||
      oneWayLanding(level, b, bottom, bottom + 1, opts) !== null;
  }
  b.onGround = onGround;
  return { hitWall, hitCeiling, landed: !wasOnGround && onGround };
}
