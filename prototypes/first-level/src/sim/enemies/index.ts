import { PICKUP_LETTERS, revealBellRelic, revealThiefDrop } from '../damage';
import { emit } from '../events';
import type { Level } from '../level';
import { px } from '../fixed';
import { overlaps, type Body } from '../physics';
import { lureInPlay, type Projectile } from '../projectiles';
import {
  BELLBAT_SCORE,
  CENSER_SCORE,
  FIEND_SCORE,
  GUARDIAN_SCORE,
  HIT_FLASH_TICKS,
  HOLLOW_COOLDOWN,
  HOLLOW_SCORE,
  LURE_LOOK,
  LURE_NOTICE,
  LURE_RANGE_X,
  LURE_RANGE_Y,
  MIMIC_SCORE,
  THIEF_SCORE,
} from '../tuning';
import type { World } from '../world';
import { createBellbat, isSwarmBat, SWARM_OF, touchBellbat, updateBellbat } from './bellbat';
import { censerVulnerable, createCenser, embersTouchHero, updateCenser } from './censer';
import { createFiend, touchFiend, updateFiend } from './fiend';
import { createGuardian, touchGuardian, updateGuardian } from './guardian';
import { createMimic, touchMimic, updateMimic } from './mimic';
import { createThief, updateThief } from './thief';
import {
  hollowHarmful,
  lureHollow,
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
  /** Index into `World.spawners`; -1 for a placed enemy. */
  spawner: number;
  /** Index into `World.placed` for a placed enemy, -1 for one a spawner made. */
  placed: number;
  /** Centre height of a Bellbat's wave, in sub-units (its swoop swings around it; a summoned one starts there). */
  originY: number;
  /** Ticks of hit flash left; set when a hit damages the enemy. */
  flash: number;
  /** Kind-specific integers (the Fiend's timers, target and velocity); hashed. */
  aux: number[];
  /**
   * Only after the lure was noticed: ticks left that a Censer, Bellbat or Spire Fiend keeps facing `dir` (towards the
   * lure) although its own AI turns it to the hero. Only the facing; hashed only while set.
   */
  look?: { left: number; dir: 1 | -1 };
}

/** A level entity that is an enemy from the start (Bellbat `v`, Censer `c`, Fiend `F`). */
export interface PlacedEnemy {
  kind: 'bellbat' | 'censer' | 'fiend' | 'mimic' | 'guardian' | 'thief';
  tx: number;
  ty: number;
  /** Killed since the last respawn; a respawn recreates every placed enemy that is not (see `RespawnState`). */
  killed: boolean;
  /** A thief that ran off screen: gone for good, also after a respawn (the one exception to the respawn rule). Hashed. */
  fled: boolean;
  /** Index into `World.pickups` of a thief's hidden drop, -1 for the other kinds. */
  drop: number;
}

export interface Spawner {
  kind: string;
  tx: number;
  ty: number;
  cooldown: number;
  spawned: number;
  alive: number;
}

export const ENEMY_KINDS = ['hollow', 'bellbat', 'censer', 'fiend', 'mimic', 'guardian', 'thief'] as const;
export const ENEMY_STATES = ['rise', 'walk', 'hang', 'swoop', 'closed', 'opening', 'open', 'closing', 'perch', 'hover', 'dodge', 'windup', 'dive', 'recover', 'pass', 'drop', 'dazed', 'sleep', 'hop', 'run'] as const;

const PLACED_KINDS: Record<string, PlacedEnemy['kind']> = { v: 'bellbat', c: 'censer', F: 'fiend', M: 'mimic', T: 'guardian', j: 'thief' };

export function createSpawners(level: Level): Spawner[] {
  const spawners: Spawner[] = [];
  for (const e of level.entities) {
    if (e.kind === 'h') {
      spawners.push({ kind: 'hollow', tx: e.tx, ty: e.ty, cooldown: 0, spawned: 0, alive: 0 });
    }
  }
  return spawners;
}

export function createPlaced(level: Level): PlacedEnemy[] {
  const placed: PlacedEnemy[] = [];
  // The thieves' drops are the pickups after the level's own, in entity order.
  let drops = level.entities.filter((e) => PICKUP_LETTERS.includes(e.kind)).length;
  for (const e of level.entities) {
    const kind = PLACED_KINDS[e.kind];
    if (kind !== undefined) placed.push({ kind, tx: e.tx, ty: e.ty, killed: false, fled: false, drop: kind === 'thief' ? drops++ : -1 });
  }
  return placed;
}

/**
 * Puts every placed enemy that is not killed into `w.enemies` in its initial state. Each gets a
 * NEW id from `w.nextId`, so ids stay unique across respawns.
 */
export function spawnPlaced(w: World): void {
  for (let i = 0; i < w.placed.length; i++) {
    const p = w.placed[i];
    if (p.killed || p.fled) continue;
    const id = w.nextId++;
    w.enemies.push(createPlacedEnemy(p, id, i));
  }
}

function createPlacedEnemy(p: PlacedEnemy, id: number, index: number): Enemy {
  switch (p.kind) {
    case 'bellbat':
      return createBellbat(id, p.tx, p.ty, index);
    case 'censer':
      return createCenser(id, p.tx, p.ty, index);
    case 'fiend':
      return createFiend(id, p.tx, p.ty, index);
    case 'mimic':
      return createMimic(id, p.tx, p.ty, index);
    case 'guardian':
      return createGuardian(id, p.tx, p.ty, index);
    case 'thief':
      return createThief(id, p.tx, p.ty, index);
  }
}

/**
 * Spawners first, then the enemies in index order. A Hollow spawned this tick is not updated
 * until the next one. Gone enemies free their spawner's slot. The spawners pause while the boss
 * is dying.
 */
export function updateEnemies(w: World): void {
  const before = w.enemies.length;
  const paused = w.boss !== null && w.boss.state === 'dying';
  for (let i = 0; i < w.spawners.length && !paused; i++) {
    if (w.spawners[i].kind === 'hollow') updateHollowSpawner(w, w.spawners[i], i);
  }
  const kept: Enemy[] = [];
  for (let i = 0; i < w.enemies.length; i++) {
    const e = w.enemies[i];
    if (e.flash > 0) e.flash--;
    if (i >= before || updateEnemy(w, e)) {
      keepLooking(e);
      kept.push(e);
    }
    else removeFromSpawner(w, e);
  }
  w.enemies = kept;
}

/**
 * The lure draws the eyes of enemies, once per throw. From LURE_NOTICE ticks after its first ground contact, every
 * awake enemy whose centre is within LURE_RANGE_X px horizontally and LURE_RANGE_Y px vertically of the lure
 * turns towards it (`dir`) and its id goes into the lure's `hits`, so it never reacts to the same throw twice.
 * A Hollow also walks to it (see `lureHollow`). Asleep (a Mimic), dead or still hidden enemies do not notice.
 * Called once per tick, after the enemies have moved.
 */
export function noticeLure(w: World): void {
  const lure = lureInPlay(w);
  if (lure === undefined || lure.lure === undefined) return;
  if (lure.lure.landedAt < 0 || lure.timer - lure.lure.landedAt < LURE_NOTICE) return;
  const lb = lure.body;
  const lx = lb.x + (lb.w >> 1);
  const ly = lb.y + (lb.h >> 1);
  for (let i = 0; i < w.enemies.length; i++) {
    const e = w.enemies[i];
    if (e.hp <= 0 || e.state === 'sleep' || (e.kind === 'hollow' && e.state === 'rise') || lure.hits.includes(e.id)) continue;
    const dx = lx - (e.body.x + (e.body.w >> 1));
    const dy = ly - (e.body.y + (e.body.h >> 1));
    if (Math.abs(dx) > px(LURE_RANGE_X) || Math.abs(dy) > px(LURE_RANGE_Y)) continue;
    // Only kinds whose facing is not their movement turn; a thief, a guardian and a swarm bat are left alone.
    if (e.kind !== 'hollow' && !canLook(e)) continue;
    lure.hits.push(e.id);
    if (dx !== 0) e.dir = dx > 0 ? 1 : -1;
    if (e.kind === 'hollow') lureHollow(e, lx);
    else if (dx !== 0) e.look = { left: LURE_LOOK, dir: dx > 0 ? 1 : -1 };
  }
}

/**
 * The kinds that turn to the hero every tick and so would undo the turn at once. A summoned or swarm Bellbat is
 * left out: it flies in the direction it faces, so its facing is its movement.
 */
function canLook(e: Enemy): boolean {
  if (e.kind === 'bellbat') return e.state !== 'pass' && !isSwarmBat(e);
  return e.kind === 'censer' || e.kind === 'fiend';
}

/** After its own update: while the look lasts the enemy faces the lure again, whatever its AI turned it to. */
function keepLooking(e: Enemy): void {
  if (e.look === undefined) return;
  e.dir = e.look.dir;
  if (--e.look.left <= 0) delete e.look;
}

/** Returns false when the enemy is gone. */
function updateEnemy(w: World, e: Enemy): boolean {
  switch (e.kind) {
    case 'hollow':
      return updateHollow(w, e);
    case 'bellbat':
      return updateBellbat(w, e);
    case 'censer':
      return updateCenser(w, e);
    case 'fiend':
      return updateFiend(w, e);
    case 'mimic':
      return updateMimic(w, e);
    case 'guardian':
      return updateGuardian(w, e);
    case 'thief':
      return updateThief(w, e);
    default:
      return true;
  }
}

function removeFromSpawner(w: World, e: Enemy): void {
  if (e.spawner < 0) return;
  const s = w.spawners[e.spawner];
  s.alive--;
  s.cooldown = HOLLOW_COOLDOWN;
}

/** Can take damage now. */
export function enemyHittable(e: Enemy): boolean {
  if (e.hp <= 0) return false;
  if (e.kind === 'mimic') return e.state !== 'sleep';
  return e.kind === 'censer' ? censerVulnerable(e) : e.kind === 'hollow' ? hollowHittable(e) : true;
}

/** Stops a hero projectile: hittable, or a Censer that blocks the hit. */
export function enemyTargetable(e: Enemy): boolean {
  return e.hp > 0 && (e.kind === 'censer' || enemyHittable(e));
}

/**
 * Not hittable yet, but becomes hittable on its own within a few ticks: a Hollow still hidden while
 * it rises (at most HOLLOW_HIDDEN ticks). Long immune phases (the Censer) do not count.
 */
export function enemyEmerging(e: Enemy): boolean {
  return e.hp > 0 && e.kind === 'hollow' && !hollowHittable(e);
}

const SCORES: Record<string, number> = { hollow: HOLLOW_SCORE, bellbat: BELLBAT_SCORE, censer: CENSER_SCORE, fiend: FIEND_SCORE, mimic: MIMIC_SCORE, guardian: GUARDIAN_SCORE, thief: THIEF_SCORE };

/**
 * A hero projectile hits an enemy: one damage, `enemyHit` (data: hp left), and at 0 hp `enemyDie` and
 * score. A Censer that is not open blocks it: `enemyHit` with data 0 and no damage.
 */
export function enemyHitBy(w: World, e: Enemy, _p: Projectile | null): void {
  const b = e.body;
  const cx = b.x + (b.w >> 1);
  const cy = b.y + (b.h >> 1);
  if (e.kind === 'censer' && !censerVulnerable(e)) {
    emit(w, 'enemyHit', cx, cy, 0);
    return;
  }
  e.hp--;
  e.flash = HIT_FLASH_TICKS;
  emit(w, 'enemyHit', cx, cy, Math.max(e.hp, 0));
  if (e.hp > 0) return;
  w.score += SCORES[e.kind] ?? 0;
  emit(w, 'enemyDie', cx, cy);
  if (e.placed >= 0) w.placed[e.placed].killed = true;
  if (e.kind === 'thief') revealThiefDrop(w, e);
  if (isSwarmBat(e) && !w.enemies.some((o) => o !== e && o.hp > 0 && isSwarmBat(o) && o.aux[SWARM_OF] === e.aux[SWARM_OF])) revealBellRelic(w, e, e.aux[SWARM_OF] - 1);
  removeFromSpawner(w, e);
}

/** Drops the enemies killed this tick. */
export function sweepDeadEnemies(w: World): void {
  w.enemies = w.enemies.filter((e) => e.hp > 0);
}

/** Harmful enemies that overlap the hero hurt him, and so do embers. */
export function enemiesTouchHero(w: World): void {
  for (let i = 0; i < w.enemies.length && w.mode === 'play'; i++) {
    const e = w.enemies[i];
    if (!overlaps(w.hero.body, e.body)) continue;
    if (e.kind === 'hollow' && hollowHarmful(e)) touchHollow(w, e);
    else if (e.kind === 'bellbat') touchBellbat(w, e);
    else if (e.kind === 'fiend') touchFiend(w, e);
    else if (e.kind === 'mimic') touchMimic(w, e);
    else if (e.kind === 'guardian') touchGuardian(w, e);
  }
  embersTouchHero(w);
}
