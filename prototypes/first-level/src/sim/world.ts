import {
  createPickups,
  restoreRespawn,
  snapshotRespawn,
  updateTriggers,
  type Pickup,
  type RespawnState,
} from './damage';
import { createPlaced, createSpawners, spawnPlaced, ENEMY_KINDS, ENEMY_STATES, enemiesTouchHero, updateEnemies, type Enemy, type PlacedEnemy, type Spawner } from './enemies';
import type { SimEvent } from './events';
import { Hasher } from './hash';
import { createHero, HERO_STATES, updateHero, type Hero } from './hero';
import type { Level } from './level';
import type { Body } from './physics';
import {
  PROJECTILE_KINDS,
  PROJECTILE_STATES,
  hitEnemies,
  updateProjectiles,
  WEAPON_KINDS,
  type Projectile,
  type WeaponKind,
} from './projectiles';
import { createRng, type Rng } from './rng';
import { START_LIVES } from './tuning';

export interface SimOptions {
  jumpMode: 'fixed' | 'air';
}

export const WORLD_MODES = ['play', 'dying', 'gameover', 'won'] as const;
export type WorldMode = (typeof WORLD_MODES)[number];

export interface World {
  tick: number;
  rng: Rng;
  level: Level;
  options: SimOptions;
  hero: Hero;
  /** Events of the last tick only. */
  events: SimEvent[];
  lives: number;
  score: number;
  /** The rubber chicken has been found. */
  chicken: boolean;
  /** Index into `DEATH_LINES` of the latest death, -1 before the first. */
  deathLine: number;
  /** Respawn point in tile coordinates. */
  checkpoint: { tx: number; ty: number };
  mode: WorldMode;
  modeTimer: number;
  projectiles: Projectile[];
  weapon: WeaponKind;
  pickups: Pickup[];
  enemies: Enemy[];
  /** Id for the next enemy spawned. */
  nextId: number;
  spawners: Spawner[];
  /** Enemies the level places (Bellbats, Censers), in entity order. */
  placed: PlacedEnemy[];
  /** Indices into `level.entities` of the checkpoints touched so far. */
  checkpointsReached: number[];
  /** Level state a respawn returns to; taken at the last checkpoint (or the start). */
  respawn: RespawnState;
}

export function createWorld(level: Level, seed: number, options: SimOptions): World {
  const start = level.entities.find((e) => e.kind === 'P');
  if (!start) throw new Error('Level has no player start "P"');
  const w: World = {
    tick: 0,
    rng: createRng(seed),
    level,
    options: { ...options },
    hero: createHero(level, start.tx, start.ty),
    events: [],
    lives: START_LIVES,
    score: 0,
    chicken: false,
    deathLine: -1,
    checkpoint: { tx: start.tx, ty: start.ty },
    mode: 'play',
    modeTimer: 0,
    projectiles: [],
    weapon: 'spear',
    pickups: [],
    enemies: [],
    nextId: 1,
    spawners: createSpawners(level),
    placed: createPlaced(level),
    checkpointsReached: [],
    respawn: { taken: [], weapon: 'spear', spawners: [], placedKilled: [] },
  };
  spawnPlaced(w);
  w.pickups = createPickups(w);
  w.respawn = snapshotRespawn(w);
  return w;
}

/**
 * Advances the world by one tick. Order while playing: projectiles, hero, triggers (pickups,
 * checkpoints, level end), spawners and enemies, hero projectiles against enemies, then enemies
 * against the hero.
 */
export function step(w: World, input: number): void {
  w.events = [];
  w.tick++;
  if (w.mode === 'play') {
    updateProjectiles(w);
    updateHero(w, input);
    if (w.mode === 'play') updateTriggers(w);
    if (w.mode === 'play') {
      updateEnemies(w);
      hitEnemies(w);
      enemiesTouchHero(w);
    }
    return;
  }
  if (w.mode === 'won') return;
  if (w.mode === 'dying' && --w.modeTimer <= 0) endDying(w);
  // Keep tracking held buttons, so a button held through a respawn is no new press.
  w.hero.prevInput = input;
}

/** One life fewer, then a respawn at the checkpoint with armour, or game over. */
function endDying(w: World): void {
  w.lives--;
  if (w.lives > 0) {
    w.hero = createHero(w.level, w.checkpoint.tx, w.checkpoint.ty);
    restoreRespawn(w);
    w.mode = 'play';
  } else {
    w.mode = 'gameover';
  }
}

/**
 * "Just one more try": back to `play` with a full set of lives, at the last checkpoint with armour.
 * Score and the checkpoints reached stay.
 */
export function continueGame(w: World): void {
  w.lives = START_LIVES;
  w.hero = createHero(w.level, w.checkpoint.tx, w.checkpoint.ty);
  restoreRespawn(w);
  w.mode = 'play';
  w.modeTimer = 0;
}

export function hashWorld(w: World): number {
  const hs = new Hasher();
  hs.add(w.tick);
  hs.add(w.rng.s);
  hs.add(WORLD_MODES.indexOf(w.mode));
  hs.add(w.modeTimer);
  hs.add(w.lives);
  hs.add(w.score);
  hs.add(w.chicken ? 1 : 0);
  hs.add(w.deathLine);
  hs.add(w.checkpoint.tx);
  hs.add(w.checkpoint.ty);
  hs.add(WEAPON_KINDS.indexOf(w.weapon));
  hs.add(w.pickups.length);
  for (let i = 0; i < w.pickups.length; i++) hs.add(w.pickups[i].taken ? 1 : 0);
  hs.add(w.nextId);
  hs.add(w.enemies.length);
  for (let i = 0; i < w.enemies.length; i++) {
    const e = w.enemies[i];
    hs.add(ENEMY_KINDS.indexOf(e.kind as (typeof ENEMY_KINDS)[number]));
    addBody(hs, e.body);
    hs.add(e.dir);
    hs.add(ENEMY_STATES.indexOf(e.state as (typeof ENEMY_STATES)[number]));
    hs.add(e.timer);
    hs.add(e.hp);
    hs.add(e.spawner);
    hs.add(e.id);
    hs.add(e.placed);
    hs.add(e.originY);
    hs.add(e.flash);
    hs.add(e.aux.length);
    for (let j = 0; j < e.aux.length; j++) hs.add(e.aux[j]);
  }
  for (let i = 0; i < w.placed.length; i++) {
    hs.add(w.placed[i].killed ? 1 : 0);
    hs.add(w.respawn.placedKilled[i] ? 1 : 0);
  }
  for (let i = 0; i < w.spawners.length; i++) {
    const s = w.spawners[i];
    hs.add(s.cooldown);
    hs.add(s.spawned);
    hs.add(s.alive);
    hs.add(w.respawn.spawners[i].cooldown);
    hs.add(w.respawn.spawners[i].spawned);
  }
  hs.add(w.checkpointsReached.length);
  for (let i = 0; i < w.checkpointsReached.length; i++) hs.add(w.checkpointsReached[i]);
  for (let i = 0; i < w.respawn.taken.length; i++) hs.add(w.respawn.taken[i] ? 1 : 0);
  hs.add(WEAPON_KINDS.indexOf(w.respawn.weapon));
  hs.add(w.projectiles.length);
  for (let i = 0; i < w.projectiles.length; i++) {
    const p = w.projectiles[i];
    hs.add(PROJECTILE_KINDS.indexOf(p.kind));
    addBody(hs, p.body);
    hs.add(p.dir);
    hs.add(PROJECTILE_STATES.indexOf(p.state));
    hs.add(p.timer);
    hs.add(p.owner === 'hero' ? 0 : 1);
    hs.add(p.hits.length);
    for (let j = 0; j < p.hits.length; j++) hs.add(p.hits[j]);
  }

  const h = w.hero;
  addBody(hs, h.body);
  hs.add(HERO_STATES.indexOf(h.state));
  hs.add(h.facing);
  hs.add(h.armour ? 1 : 0);
  hs.add(h.invuln);
  hs.add(h.jumpVx);
  hs.add(h.prevInput);
  hs.add(h.throwCooldown);
  hs.add(h.animTick);
  return hs.get();
}

function addBody(hs: Hasher, b: Body): void {
  hs.add(b.x);
  hs.add(b.y);
  hs.add(b.w);
  hs.add(b.h);
  hs.add(b.vx);
  hs.add(b.vy);
  hs.add(b.onGround ? 1 : 0);
  hs.add(b.onLadder ? 1 : 0);
}
