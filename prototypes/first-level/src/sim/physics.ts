import { px } from './fixed';
import { isClimbTile, T, tileAt, type TileMap } from './level';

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
export function solidOverlap(map: TileMap, x: number, y: number, w: number, h: number): boolean {
  const [x0, x1] = tileSpan(x, w);
  const [y0, y1] = tileSpan(y, h);
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      if (tileAt(map, tx, ty) === T.Solid) return true;
    }
  }
  return false;
}

/** One-way platforms and the top tile of each ladder or chain hold bodies that come from above. */
export function isOneWayTile(map: TileMap, tx: number, ty: number): boolean {
  const t = tileAt(map, tx, ty);
  return t === T.OneWay || (isClimbTile(t) && !isClimbTile(tileAt(map, tx, ty - 1)));
}

/**
 * Top edge of the highest one-way surface that a body moving its bottom from
 * `prevBottom` down to `newBottom` lands on, or null. The bottom must have been
 * at or above the surface top before the move.
 */
function oneWayLanding(
  map: TileMap,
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
      if (isOneWayTile(map, tx, ty) && (best === null || top < best)) best = top;
    }
  }
  for (const p of opts.platforms) {
    if (prevBottom > p.y || newBottom <= p.y) continue;
    if (b.x < p.x + p.w && p.x < b.x + b.w && (best === null || p.y < best)) best = p.y;
  }
  return best;
}

function moveX(map: TileMap, b: Body): boolean {
  let remaining = b.vx;
  while (remaining !== 0) {
    const step = Math.abs(remaining) > MAX_STEP ? Math.sign(remaining) * MAX_STEP : remaining;
    remaining -= step;
    const nx = b.x + step;
    if (solidOverlap(map, nx, b.y, b.w, b.h)) {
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
export function moveBody(map: TileMap, b: Body, opts: MoveOptions): MoveResult {
  const wasOnGround = b.onGround;
  const hitWall = moveX(map, b);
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
      if (solidOverlap(map, b.x, ny, b.w, b.h)) {
        landTop = Math.floor((newBottom - 1) / TILE) * TILE;
      }
      const oneWay = oneWayLanding(map, b, prevBottom, newBottom, opts);
      if (oneWay !== null && (landTop === null || oneWay < landTop)) landTop = oneWay;
      if (landTop !== null) {
        b.y = landTop - b.h;
        b.vy = 0;
        break;
      }
    } else if (solidOverlap(map, b.x, ny, b.w, b.h)) {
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
      solidOverlap(map, b.x, b.y + 1, b.w, b.h) ||
      oneWayLanding(map, b, bottom, bottom + 1, opts) !== null;
  }
  b.onGround = onGround;
  return { hitWall, hitCeiling, landed: !wasOnGround && onGround };
}
