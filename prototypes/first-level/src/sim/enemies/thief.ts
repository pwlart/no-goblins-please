import { px } from '../fixed';
import { moveBody, TILE, type Body } from '../physics';
import { GRAVITY, MAX_FALL, THIEF_GONE, THIEF_H, THIEF_SPEED, THIEF_WAKE, THIEF_W } from '../tuning';
import type { World } from '../world';
import type { Enemy } from './index';

const W_SUB = px(THIEF_W);
const H_SUB = px(THIEF_H);
const NO_PLATFORMS: never[] = [];

const b0x = (b: Body): number => b.x + (b.w >> 1);

/** A thief waiting on tile (tx, ty). His drop is the hidden pickup `World.placed[placed].drop`. */
export function createThief(id: number, tx: number, ty: number, placed: number): Enemy {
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
  return { id, kind: 'thief', body, dir: 1, state: 'perch', timer: 0, hp: 1, spawner: -1, placed, originY: body.y, flash: 0, aux: [b0x(body), body.y + body.h] };
}

/**
 * Waits until the hero is within THIEF_WAKE px, then runs away from him (turning at walls). Once he is
 * more than THIEF_GONE px away he has fled: `PlacedEnemy.fled` keeps him away for good, also after a
 * respawn. `aux` holds the centre x and feet y of the last ground he stood on (where a hit over a pit drops his
 * pickup). Returns false when he is gone.
 */
export function updateThief(w: World, e: Enemy): boolean {
  const b = e.body;
  const dx = w.hero.body.x + (w.hero.body.w >> 1) - (b.x + (b.w >> 1));
  if (e.state === 'perch') {
    if (Math.abs(dx) > px(THIEF_WAKE)) return true;
    e.state = 'run';
    e.dir = dx >= 0 ? -1 : 1;
  }
  b.vx = e.dir * THIEF_SPEED;
  b.vy = Math.min(b.vy + GRAVITY, MAX_FALL);
  const r = moveBody(w.map, b, { dropThrough: false, platforms: NO_PLATFORMS });
  if (b.onGround) {
    e.aux[0] = b0x(b);
    e.aux[1] = b.y + b.h;
  }
  if (r.hitWall) e.dir = e.dir === 1 ? -1 : 1;
  if (b.y > w.map.h * TILE) return false;
  if (Math.abs(dx) > px(THIEF_GONE) && e.placed >= 0) {
    w.placed[e.placed].fled = true;
    return false;
  }
  return true;
}
