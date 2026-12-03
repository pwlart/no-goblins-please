import { emit } from '../events';
import { px } from '../fixed';
import { hurtHero } from '../damage';
import { isOneWayTile, moveBody, TILE, type Body } from '../physics';
import { T, tileAt } from '../level';
import { nextInt } from '../rng';
import {
  GRAVITY,
  HOLLOW_DESPAWN,
  HOLLOW_FIRST_DELAY,
  HOLLOW_FIRST_SPREAD,
  HOLLOW_H,
  HOLLOW_HIDDEN,
  HOLLOW_HP,
  HOLLOW_MAX_ALIVE,
  HOLLOW_MAX_TOTAL,
  HOLLOW_RANGE,
  HOLLOW_RISE,
  HOLLOW_SPEED,
  HOLLOW_W,
  LURE_HOLD,
  MAX_FALL,
} from '../tuning';
import type { World } from '../world';
import type { Enemy, Spawner } from './index';

const NO_PLATFORMS: never[] = [];
const W_SUB = px(HOLLOW_W);
const H_SUB = px(HOLLOW_H);

const heroCentreX = (w: World): number => w.hero.body.x + (w.hero.body.w >> 1);
const enemyCentreX = (e: Enemy): number => e.body.x + (e.body.w >> 1);

/**
 * A hero within HOLLOW_RANGE (horizontal distance between the hero's centre and the centre of the
 * spawner tile) starts the first delay; later spawns wait for the cooldown that starts when the
 * previous Hollow is gone. Only counts down while in range.
 */
export function updateHollowSpawner(w: World, s: Spawner, index: number): void {
  if (s.alive >= HOLLOW_MAX_ALIVE || s.spawned >= HOLLOW_MAX_TOTAL) return;
  const sx = s.tx * TILE + (TILE >> 1);
  if (Math.abs(heroCentreX(w) - sx) > px(HOLLOW_RANGE)) return;
  if (s.cooldown === 0) s.cooldown = HOLLOW_FIRST_DELAY + nextInt(w.rng, HOLLOW_FIRST_SPREAD);
  if (--s.cooldown > 0) return;

  // Feet on the first solid or one-way tile at or below the spawner row (below the map if none).
  let ty = s.ty;
  while (ty < w.map.h && tileAt(w.map, s.tx, ty) !== T.Solid && !isOneWayTile(w.map, s.tx, ty)) ty++;
  const body: Body = {
    x: sx - (W_SUB >> 1),
    y: ty * TILE - H_SUB,
    w: W_SUB,
    h: H_SUB,
    vx: 0,
    vy: 0,
    onGround: true,
    onLadder: false,
  };
  const dir = heroCentreX(w) >= sx ? 1 : -1;
  w.enemies.push({ id: w.nextId++, kind: 'hollow', body, dir, state: 'rise', timer: HOLLOW_RISE, hp: HOLLOW_HP, spawner: index, placed: -1, originY: 0, flash: 0, aux: [] });
  s.alive++;
  s.spawned++;
  emit(w, 'enemySpawn', sx, body.y + body.h, index);
}

/** A Hollow that noticed the lure: `aux` is [ticks left, x of the lure in sub-units]; empty otherwise (and then not hashed). */
export function lureHollow(e: Enemy, lureX: number): void {
  e.aux = [LURE_HOLD, lureX];
}

/** Within this distance (sub-units) of the lure's centre a lured Hollow stands still. */
const LURE_STOP = px(2);

/**
 * Rises in place, then walks in its spawn direction with gravity. It turns around at a wall,
 * falls off ledges, and is removed below the map or when more than HOLLOW_DESPAWN px from the hero.
 * For LURE_HOLD ticks after it noticed the lure it faces and walks towards it instead (it stops on it, and a
 * wall does not turn it round); afterwards it walks on in the direction it faces, a wall turning it as usual.
 * Returns false when the Hollow is gone.
 */
export function updateHollow(w: World, e: Enemy): boolean {
  const b = e.body;
  if (e.state === 'rise') {
    if (--e.timer <= 0) e.state = 'walk';
  } else {
    const lured = e.aux.length > 0;
    let stop = false;
    if (lured) {
      const dx = e.aux[1] - enemyCentreX(e);
      stop = Math.abs(dx) <= LURE_STOP;
      if (!stop) e.dir = dx > 0 ? 1 : -1;
    }
    b.vx = stop ? 0 : e.dir * HOLLOW_SPEED;
    b.vy = Math.min(b.vy + GRAVITY, MAX_FALL);
    const r = moveBody(w.map, b, { dropThrough: false, platforms: NO_PLATFORMS });
    if (r.hitWall && !lured) e.dir = e.dir === 1 ? -1 : 1;
    if (lured && --e.aux[0] <= 0) e.aux = [];
  }
  if (b.y > w.map.h * TILE) return false;
  return Math.abs(enemyCentreX(e) - heroCentreX(w)) <= px(HOLLOW_DESPAWN);
}

export function hollowHittable(e: Enemy): boolean {
  return e.state === 'walk' || e.timer <= HOLLOW_RISE - HOLLOW_HIDDEN;
}

export function hollowHarmful(e: Enemy): boolean {
  return hollowHittable(e);
}

export function touchHollow(w: World, e: Enemy): void {
  hurtHero(w, enemyCentreX(e));
}
