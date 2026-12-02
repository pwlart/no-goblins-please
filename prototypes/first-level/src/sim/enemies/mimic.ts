import { hurtHero } from '../damage';
import { px } from '../fixed';
import { moveBody, TILE, type Body } from '../physics';
import { GRAVITY, MAX_FALL, MIMIC_H, MIMIC_HOP_TICKS, MIMIC_HOP_VX, MIMIC_HOP_VY, MIMIC_HP, MIMIC_W, MIMIC_WAKE, MIMIC_WAKE_Y } from '../tuning';
import type { World } from '../world';
import type { Enemy } from './index';

const W_SUB = px(MIMIC_W);
const H_SUB = px(MIMIC_H);
const NO_PLATFORMS: never[] = [];

/** A mimic asleep on tile (tx, ty): it stands on the tile's bottom edge, centred, and looks like a chest. */
export function createMimic(id: number, tx: number, ty: number, placed: number): Enemy {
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
  return { id, kind: 'mimic', body, dir: 1, state: 'sleep', timer: 0, hp: MIMIC_HP, spawner: -1, placed, originY: body.y, flash: 0, aux: [] };
}

/** Wakes when the hero is near, then hops at him every MIMIC_HOP_TICKS ticks it rests. Always returns true. */
export function updateMimic(w: World, e: Enemy): boolean {
  const b = e.body;
  const hb = w.hero.body;
  const dx = hb.x + (hb.w >> 1) - (b.x + (b.w >> 1));
  if (e.state === 'sleep') {
    const dy = hb.y + (hb.h >> 1) - (b.y + (b.h >> 1));
    if (Math.abs(dx) > px(MIMIC_WAKE) || Math.abs(dy) > px(MIMIC_WAKE_Y)) return true;
    e.state = 'hop';
    e.timer = 0;
  }
  if (b.onGround) {
    b.vx = 0;
    if (e.timer > 0) e.timer--;
    if (e.timer === 0) {
      e.dir = dx >= 0 ? 1 : -1;
      b.vx = e.dir * MIMIC_HOP_VX;
      b.vy = -MIMIC_HOP_VY;
      b.onGround = false;
      e.timer = MIMIC_HOP_TICKS;
    }
  }
  b.vy = Math.min(b.vy + GRAVITY, MAX_FALL);
  moveBody(w.map, b, { dropThrough: false, platforms: NO_PLATFORMS });
  return b.y <= w.map.h * TILE;
}

export function touchMimic(w: World, e: Enemy): void {
  if (e.state === 'hop') hurtHero(w, e.body.x + (e.body.w >> 1));
}
