import { enemyHitBy, enemyHittable, sweepDeadEnemies } from './enemies';
import { emit } from './events';
import { px } from './fixed';
import type { Hero } from './hero';
import { T, tileAt, type Level } from './level';
import { overlaps, solidOverlap, TILE, type Body, type Rect } from './physics';
import {
  MAX_HERO_PROJECTILES,
  SPEAR_H,
  SPEAR_SPEED,
  SPEAR_STUCK_TICKS,
  SPEAR_W,
  THROW_COOLDOWN,
} from './tuning';
import type { World } from './world';

export const WEAPON_KINDS = ['spear', 'knives', 'flask', 'sickle'] as const;
export type WeaponKind = (typeof WEAPON_KINDS)[number];

export const PROJECTILE_STATES = ['fly', 'stuck', 'burn'] as const;
export type ProjectileState = (typeof PROJECTILE_STATES)[number];

export interface Projectile {
  kind: WeaponKind;
  body: Body;
  dir: 1 | -1;
  state: ProjectileState;
  /** Ticks left in the current state, where the state has a limit. */
  timer: number;
  owner: 'hero' | 'enemy';
}

const SPEAR_W_SUB = px(SPEAR_W);
const SPEAR_H_SUB = px(SPEAR_H);
/** How far the tip of a stuck spear reaches into the wall. */
const TIP_DEPTH = px(4);
/** Spawn height below the top of the standing and of the crouching body. */
const CHEST = px(10);
const CROUCH_CHEST = px(6);

/** The stuck spears as one-way platforms: the spear body, 16 px wide and 3 px high. */
export function stuckSpearPlatforms(w: World): Rect[] {
  const rects: Rect[] = [];
  for (let i = 0; i < w.projectiles.length; i++) {
    const p = w.projectiles[i];
    if (p.kind === 'spear' && p.state === 'stuck') {
      rects.push({ x: p.body.x, y: p.body.y, w: p.body.w, h: p.body.h });
    }
  }
  return rects;
}

/** Top of a projectile the hero throws now: his chest, standing or crouching. In sub-units. */
export function throwY(h: Hero): number {
  return h.body.y + (h.state === 'crouch' ? CROUCH_CHEST : CHEST);
}

/** Throws the hero's spear if the cooldown and the limit allow it. Returns whether it was thrown. */
export function throwSpear(w: World): boolean {
  const h = w.hero;
  if (h.throwCooldown > 0) return false;
  let count = 0;
  for (let i = 0; i < w.projectiles.length; i++) {
    if (w.projectiles[i].owner === 'hero') count++;
  }
  if (count >= MAX_HERO_PROJECTILES) return false;

  const b = h.body;
  const body: Body = {
    x: h.facing === 1 ? b.x + b.w : b.x - SPEAR_W_SUB,
    y: throwY(h),
    w: SPEAR_W_SUB,
    h: SPEAR_H_SUB,
    vx: h.facing * SPEAR_SPEED,
    vy: 0,
    onGround: false,
    onLadder: false,
  };
  w.projectiles.push({ kind: 'spear', body, dir: h.facing, state: 'fly', timer: 0, owner: 'hero' });
  h.throwCooldown = THROW_COOLDOWN;
  emit(w, 'throw', h.facing === 1 ? body.x : body.x + body.w, body.y);
  return true;
}

/** Moves the projectiles by one tick. Survivors are collected in order into a new array. */
export function updateProjectiles(w: World): void {
  const kept: Projectile[] = [];
  for (let i = 0; i < w.projectiles.length; i++) {
    const p = w.projectiles[i];
    if (p.kind !== 'spear' || updateSpear(w, p)) kept.push(p);
  }
  w.projectiles = kept;
}

/** Returns false when the spear is gone. */
function updateSpear(w: World, p: Projectile): boolean {
  const b = p.body;
  if (p.state === 'stuck') return --p.timer > 0;
  if (p.state !== 'fly') return true;

  b.x += b.vx;
  if (solidOverlap(w.level, b.x, b.y, b.w, b.h)) {
    b.x = stuckX(w.level, b, p.dir);
    b.vx = 0;
    if (outsideMap(w.level, b)) return false;
    p.state = 'stuck';
    p.timer = SPEAR_STUCK_TICKS;
    emit(w, 'spearStick', p.dir === 1 ? b.x + b.w : b.x, b.y);
    return true;
  }
  return !outsideMap(w.level, b);
}

/** X of a spear that touches a wall: the tip reaches TIP_DEPTH into the first solid column. */
function stuckX(level: Level, b: Body, dir: 1 | -1): number {
  const first = Math.floor(b.x / TILE);
  const last = Math.floor((b.x + b.w - 1) / TILE);
  if (dir === 1) {
    for (let col = first; col <= last; col++) {
      if (solidColumn(level, b, col)) return col * TILE + TIP_DEPTH - b.w;
    }
  } else {
    for (let col = last; col >= first; col--) {
      if (solidColumn(level, b, col)) return (col + 1) * TILE - TIP_DEPTH;
    }
  }
  return b.x;
}

function solidColumn(level: Level, b: Body, col: number): boolean {
  const last = Math.floor((b.y + b.h - 1) / TILE);
  for (let ty = Math.floor(b.y / TILE); ty <= last; ty++) {
    if (tileAt(level, col, ty) === T.Solid) return true;
  }
  return false;
}

/** Any part of the body is outside the map. */
function outsideMap(level: Level, b: Body): boolean {
  return b.x < 0 || b.y < 0 || b.x + b.w > level.w * TILE || b.y + b.h > level.h * TILE;
}

/** Flying hero spears that overlap a hittable enemy hit it and are removed. Stuck spears hit nothing. */
export function hitEnemies(w: World): void {
  const kept: Projectile[] = [];
  for (let i = 0; i < w.projectiles.length; i++) {
    const p = w.projectiles[i];
    let spent = false;
    if (p.owner === 'hero' && p.state === 'fly') {
      for (let j = 0; j < w.enemies.length && !spent; j++) {
        const e = w.enemies[j];
        if (enemyHittable(e) && overlaps(p.body, e.body)) {
          enemyHitBy(w, e, p);
          spent = true;
        }
      }
    }
    if (!spent) kept.push(p);
  }
  w.projectiles = kept;
  sweepDeadEnemies(w);
}
