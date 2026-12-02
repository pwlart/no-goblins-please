import { hurtHero } from '../damage';
import { px } from '../fixed';
import { T, tileAt } from '../level';
import { isOneWayTile, moveBody, TILE, type Body } from '../physics';
import { GRAVITY, GUARDIAN_H, GUARDIAN_HP, GUARDIAN_SPEED, GUARDIAN_W, MAX_FALL } from '../tuning';
import type { World } from '../world';
import type { Enemy } from './index';

const W_SUB = px(GUARDIAN_W);
const H_SUB = px(GUARDIAN_H);
const NO_PLATFORMS: never[] = [];

/** A guardian standing on tile (tx, ty), centred, facing right. */
export function createGuardian(id: number, tx: number, ty: number, placed: number): Enemy {
  const body: Body = {
    x: tx * TILE + ((TILE - W_SUB) >> 1),
    y: (ty + 1) * TILE - H_SUB,
    w: W_SUB,
    h: H_SUB,
    vx: 0,
    vy: 0,
    onGround: true,
    onLadder: false,
  };
  return { id, kind: 'guardian', body, dir: 1, state: 'walk', timer: 0, hp: GUARDIAN_HP, spawner: -1, placed, originY: body.y, flash: 0, aux: [] };
}

/** True when the tile under the point just ahead of the leading foot can hold him. */
function groundAhead(w: World, b: Body, dir: 1 | -1): boolean {
  const fx = dir === 1 ? b.x + b.w + px(1) : b.x - px(1);
  const tx = Math.floor(fx / TILE);
  const ty = Math.floor((b.y + b.h + px(1)) / TILE);
  return tileAt(w.map, tx, ty) === T.Solid || isOneWayTile(w.map, tx, ty);
}

/** Walks, turns at a wall and before an edge, so it never leaves its room. Always returns true. */
export function updateGuardian(w: World, e: Enemy): boolean {
  const b = e.body;
  if (b.onGround && !groundAhead(w, b, e.dir)) e.dir = e.dir === 1 ? -1 : 1;
  b.vx = e.dir * GUARDIAN_SPEED;
  b.vy = Math.min(b.vy + GRAVITY, MAX_FALL);
  const r = moveBody(w.map, b, { dropThrough: false, platforms: NO_PLATFORMS });
  if (r.hitWall) e.dir = e.dir === 1 ? -1 : 1;
  return b.y <= w.map.h * TILE;
}

export function touchGuardian(w: World, e: Enemy): void {
  hurtHero(w, e.body.x + (e.body.w >> 1));
}
