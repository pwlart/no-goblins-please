import { emit } from '../events';
import type { Level } from '../level';
import { overlaps, type Body } from '../physics';
import type { Projectile } from '../projectiles';
import { HOLLOW_COOLDOWN, HOLLOW_SCORE } from '../tuning';
import type { World } from '../world';
import {
  hollowHarmful,
  hollowHittable,
  touchHollow,
  updateHollow,
  updateHollowSpawner,
} from './hollow';

export interface Enemy {
  /** Stable identity (from `World.nextId`); array indices change when enemies are removed. */
  id: number;
  kind: string;
  body: Body;
  dir: 1 | -1;
  state: string;
  timer: number;
  hp: number;
  /** Index into `World.spawners`. */
  spawner: number;
}

export interface Spawner {
  kind: string;
  tx: number;
  ty: number;
  cooldown: number;
  spawned: number;
  alive: number;
}

export const ENEMY_KINDS = ['hollow'] as const;
export const ENEMY_STATES = ['rise', 'walk'] as const;

export function createSpawners(level: Level): Spawner[] {
  const spawners: Spawner[] = [];
  for (const e of level.entities) {
    if (e.kind === 'h') {
      spawners.push({ kind: 'hollow', tx: e.tx, ty: e.ty, cooldown: 0, spawned: 0, alive: 0 });
    }
  }
  return spawners;
}

/**
 * Spawners first, then the enemies in index order. A Hollow spawned this tick is not updated
 * until the next one. Gone enemies free their spawner's slot.
 */
export function updateEnemies(w: World): void {
  const before = w.enemies.length;
  for (let i = 0; i < w.spawners.length; i++) {
    if (w.spawners[i].kind === 'hollow') updateHollowSpawner(w, w.spawners[i], i);
  }
  const kept: Enemy[] = [];
  for (let i = 0; i < w.enemies.length; i++) {
    const e = w.enemies[i];
    if (i >= before || (e.kind === 'hollow' ? updateHollow(w, e) : true)) kept.push(e);
    else removeFromSpawner(w, e);
  }
  w.enemies = kept;
}

function removeFromSpawner(w: World, e: Enemy): void {
  const s = w.spawners[e.spawner];
  s.alive--;
  s.cooldown = HOLLOW_COOLDOWN;
}

export function enemyHittable(e: Enemy): boolean {
  return e.hp > 0 && e.kind === 'hollow' && hollowHittable(e);
}

/**
 * Not hittable yet, but becomes hittable on its own within a few ticks: a Hollow still hidden while
 * it rises (at most HOLLOW_HIDDEN ticks). Long immune phases do not count.
 */
export function enemyEmerging(e: Enemy): boolean {
  return e.hp > 0 && e.kind === 'hollow' && !hollowHittable(e);
}

/** A hero projectile hits an enemy: one damage, `enemyHit` (data: hp left), and at 0 hp `enemyDie` and score. */
export function enemyHitBy(w: World, e: Enemy, _p: Projectile): void {
  const b = e.body;
  e.hp--;
  emit(w, 'enemyHit', b.x + (b.w >> 1), b.y + (b.h >> 1), Math.max(e.hp, 0));
  if (e.hp > 0) return;
  w.score += HOLLOW_SCORE;
  emit(w, 'enemyDie', b.x + (b.w >> 1), b.y + (b.h >> 1));
  removeFromSpawner(w, e);
}

/** Drops the enemies killed this tick. */
export function sweepDeadEnemies(w: World): void {
  w.enemies = w.enemies.filter((e) => e.hp > 0);
}

/** Harmful enemies that overlap the hero hurt him. */
export function enemiesTouchHero(w: World): void {
  for (let i = 0; i < w.enemies.length && w.mode === 'play'; i++) {
    const e = w.enemies[i];
    if (e.kind === 'hollow' && hollowHarmful(e) && overlaps(w.hero.body, e.body)) touchHollow(w, e);
  }
}
