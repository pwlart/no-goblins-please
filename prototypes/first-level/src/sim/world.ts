import {
  createPickups,
  restoreRespawn,
  snapshotRespawn,
  updateTriggers,
  type Pickup,
  type RespawnState,
} from './damage';
import { BOSS_ACTIONS, BOSS_STATES, bossTouchesHero, createBoss, hitBoss, resetBoss, updateBoss, type Boss } from './boss';
import { createPlaced, createSpawners, spawnPlaced, ENEMY_KINDS, ENEMY_STATES, enemiesTouchHero, noticeLure, updateEnemies, type Enemy, type PlacedEnemy, type Spawner } from './enemies';
import type { SimEvent } from './events';
import { Hasher } from './hash';
import { createHero, HERO_STATES, updateHero, type Hero } from './hero';
import { parseSecrets, type ChestContent, type Level, type TileMap } from './level';
import { TILE, type Body, type Rect } from './physics';
import { createChests, createProps, PROP_STATES, updateProps, type Prop } from './props';
import {
  PROJECTILE_KINDS,
  PROJECTILE_OWNERS,
  PROJECTILE_STATES,
  hitEnemies,
  updateProjectiles,
  WEAPON_KINDS,
  type Projectile,
  type WeaponKind,
} from './projectiles';
import { createRng, type Rng } from './rng';
import {
  BOSS_HP,
  HIT_STOP_ARMOUR_BREAK,
  HIT_STOP_BOSS_EVERY,
  HIT_STOP_BOSS_HIT,
  HIT_STOP_ENEMY_DIE,
  START_LIVES,
} from './tuning';

export interface SimOptions {
  jumpMode: 'fixed' | 'air';
}

/** The value hashed for a boss that has stared at the lure (hashed only then, so other fights hash as before). */
const BOSS_STARED_MARK = 12;

export const WORLD_MODES = ['play', 'dying', 'gameover', 'won'] as const;
export type WorldMode = (typeof WORLD_MODES)[number];

export interface World {
  tick: number;
  rng: Rng;
  /** Shared and never changed; collision reads `map`. */
  level: Level;
  /**
   * The world's own tiles: a copy of the level's, so closing the arena gates changes only this world.
   * The tiles differ from the level's only by the gates (closed while `boss.locked`) and the props' tiles.
   */
  map: TileMap;
  options: SimOptions;
  hero: Hero;
  /** Events of the last tick only. */
  events: SimEvent[];
  lives: number;
  score: number;
  /** The rubber chicken has been found. */
  chicken: boolean;
  /** The second rubber chicken has been found. */
  chicken2: boolean;
  /** Relics taken, kept through a respawn. */
  relics: number;
  /** The hero holds the key; a door takes it. Kept through a respawn. */
  key: boolean;
  /** Hidden places found: bit n-1 is place n. Kept through a respawn. */
  found: number;
  /** The trigger area of every hidden place in sub-units, by place number. Read from the header at creation. */
  secrets: Map<number, Rect>;
  /** The content of every chest by prop id. Read from the header at creation. */
  chests: Map<number, ChestContent>;
  /** Index into `DEATH_LINES` of the latest death, -1 before the first. */
  deathLine: number;
  /** The latest death was caused by a trap: `deathLine` then indexes `TRAP_LINES`. */
  deathByTrap: boolean;
  /** Respawn point in tile coordinates. */
  checkpoint: { tx: number; ty: number };
  mode: WorldMode;
  modeTimer: number;
  projectiles: Projectile[];
  weapon: WeaponKind;
  /** The weapon in the second slot, or null. */
  spare: WeaponKind | null;
  pickups: Pickup[];
  /** The level's stateful objects, in `Level.props` order; they own tiles of `map`. */
  props: Prop[];
  enemies: Enemy[];
  /** Id for the next enemy, boss, projectile or pickup created. */
  nextId: number;
  spawners: Spawner[];
  /** Enemies the level places (Bellbats, Censers), in entity order. */
  placed: PlacedEnemy[];
  /** Indices into `level.entities` of the checkpoints touched so far. */
  checkpointsReached: number[];
  /** Level state a respawn returns to; taken at the last checkpoint (or the start). */
  respawn: RespawnState;
  /** The Bell Warden, when the level has a `W`. */
  boss: Boss | null;
  /** Ticks left of the freeze after an impact (see `hitStopOf`): while above 0, `step` only counts it down. */
  hitStop: number;
  /** Buttons that went down during a freeze: they count as a press on the first tick that plays again. */
  pressLatch: number;
}

export function createWorld(level: Level, seed: number, options: SimOptions): World {
  const start = level.entities.find((e) => e.kind === 'P');
  if (!start) throw new Error('Level has no player start "P"');
  const map: TileMap = { w: level.w, h: level.h, tiles: level.tiles.slice() };
  const w: World = {
    tick: 0,
    rng: createRng(seed),
    level,
    map,
    options: { ...options },
    hero: createHero(map, start.tx, start.ty),
    events: [],
    lives: START_LIVES,
    score: 0,
    chicken: false,
    chicken2: false,
    relics: 0,
    key: false,
    found: 0,
    secrets: new Map(),
    chests: new Map(),
    deathLine: -1,
    deathByTrap: false,
    checkpoint: { tx: start.tx, ty: start.ty },
    mode: 'play',
    modeTimer: 0,
    projectiles: [],
    weapon: 'spear',
    spare: null,
    pickups: [],
    props: [],
    enemies: [],
    nextId: 1,
    spawners: createSpawners(level),
    placed: createPlaced(level),
    checkpointsReached: [],
    respawn: { taken: [], pickups: [], weapon: 'spear', spare: null, spawners: [], placedKilled: [], props: [] },
    boss: null,
    hitStop: 0,
    pressLatch: 0,
  };
  spawnPlaced(w);
  w.boss = createBoss(w);
  w.pickups = createPickups(w);
  w.props = createProps(w);
  w.chests = createChests(w);
  for (const [n, a] of parseSecrets(level)) w.secrets.set(n, { x: a.x * TILE, y: a.y * TILE, w: a.w * TILE, h: a.h * TILE });
  w.respawn = snapshotRespawn(w);
  return w;
}

/**
 * Advances the world by one tick. Order while playing: projectiles, hero, triggers (pickups,
 * checkpoints, level end), props, spawners and enemies, the boss, hero projectiles against enemies and then
 * the boss, then enemies and the boss against the hero.
 */
export function step(w: World, input: number): void {
  w.events = [];
  w.tick++;
  if (w.hitStop > 0) {
    w.hitStop--;
    // Latch presses that start and end inside the freeze, so a short tap is not lost.
    w.pressLatch |= input & ~w.hero.prevInput;
    w.hero.prevInput = input;
    return;
  }
  if (w.mode === 'play') {
    updateProjectiles(w);
    updateHero(w, input);
    if (w.mode === 'play') updateTriggers(w);
    if (w.mode === 'play') updateProps(w);
    if (w.mode === 'play') {
      updateEnemies(w);
      noticeLure(w);
      updateBoss(w);
      hitEnemies(w);
      hitBoss(w);
      enemiesTouchHero(w);
      bossTouchesHero(w);
    }
    if (w.mode === 'play') w.hitStop = hitStopOf(w.events);
    return;
  }
  if (w.mode === 'won') return;
  if (w.mode === 'dying' && --w.modeTimer <= 0) endDying(w);
  // Keep tracking held buttons, so a button held through a respawn is no new press.
  w.hero.prevInput = input;
}

/**
 * The freeze, in ticks, that this tick's events cause: 3 for an `enemyDie`, 5 for an `armourBreak`, 8
 * for every fifth `bossHit` (the boss's hits taken, `BOSS_HP` minus the HP left in the event); the longest wins.
 */
function hitStopOf(events: readonly SimEvent[]): number {
  let ticks = 0;
  for (let i = 0; i < events.length; i++) {
    const ev = events[i];
    if (ev.type === 'enemyDie') ticks = Math.max(ticks, HIT_STOP_ENEMY_DIE);
    else if (ev.type === 'armourBreak') ticks = Math.max(ticks, HIT_STOP_ARMOUR_BREAK);
    else if (ev.type === 'bossHit' && (BOSS_HP - ev.data) % HIT_STOP_BOSS_EVERY === 0) ticks = Math.max(ticks, HIT_STOP_BOSS_HIT);
  }
  return ticks;
}

/** One life fewer, then a respawn at the checkpoint with armour, or game over. */
function endDying(w: World): void {
  w.lives--;
  if (w.lives > 0) {
    respawn(w);
    w.mode = 'play';
  } else {
    w.mode = 'gameover';
  }
}

/** Back to the last checkpoint: its level state, a fresh boss behind open gates, the hero with armour. */
function respawn(w: World): void {
  restoreRespawn(w);
  resetBoss(w);
  w.hitStop = 0;
  w.pressLatch = 0;
  w.hero = createHero(w.map, w.checkpoint.tx, w.checkpoint.ty);
}

/**
 * "Just one more try": back to `play` with a full set of lives, at the last checkpoint with armour.
 * Score and the checkpoints reached stay.
 */
export function continueGame(w: World): void {
  w.lives = START_LIVES;
  respawn(w);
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
  if (w.deathByTrap) hs.add(9);
  hs.add(w.hitStop);
  hs.add(w.pressLatch);
  hs.add(w.checkpoint.tx);
  hs.add(w.checkpoint.ty);
  hs.add(WEAPON_KINDS.indexOf(w.weapon));
  hs.add(w.spare === null ? -1 : WEAPON_KINDS.indexOf(w.spare));
  hs.add(w.pickups.length);
  for (let i = 0; i < w.pickups.length; i++) {
    hs.add(w.pickups[i].id);
    hs.add(w.pickups[i].taken ? 1 : 0);
    // The hidden flag and the checkpoint copy only count when set, so a level without hidden pickups hashes as before.
    if (w.pickups[i].hidden) hs.add(7);
    if (w.respawn.pickups[i].hidden) hs.add(8);
    // Positions only count once a pickup has moved from where it was placed (a thief's drop).
    const p = w.pickups[i];
    if (p.x !== p.homeX || p.y !== p.homeY) {
      hs.add(9);
      hs.add(p.x);
      hs.add(p.y);
    }
    const r = w.respawn.pickups[i];
    if (r.x !== p.homeX || r.y !== p.homeY) {
      hs.add(10);
      hs.add(r.x);
      hs.add(r.y);
    }
  }
  // Likewise the treasure state counts only once there is any.
  if (w.chicken2 || w.relics !== 0 || w.key || w.found !== 0) {
    hs.add(w.chicken2 ? 1 : 0);
    hs.add(w.relics);
    hs.add(w.key ? 1 : 0);
    hs.add(w.found);
  }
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
    // The look at the lure counts only while it lasts, so a world without a lure hashes as before.
    if (e.look !== undefined) {
      hs.add(e.look.left);
      hs.add(e.look.dir);
    }
  }
  for (let i = 0; i < w.placed.length; i++) {
    hs.add(w.placed[i].killed ? 1 : 0);
    if (w.placed[i].fled) hs.add(11);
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
  hs.add(w.respawn.spare === null ? -1 : WEAPON_KINDS.indexOf(w.respawn.spare));
  hs.add(w.projectiles.length);
  for (let i = 0; i < w.projectiles.length; i++) {
    const p = w.projectiles[i];
    hs.add(p.id);
    hs.add(PROJECTILE_KINDS.indexOf(p.kind));
    addBody(hs, p.body);
    hs.add(p.dir);
    hs.add(PROJECTILE_STATES.indexOf(p.state));
    hs.add(p.timer);
    hs.add(PROJECTILE_OWNERS.indexOf(p.owner));
    hs.add(p.volley);
    hs.add(p.hits.length);
    for (let j = 0; j < p.hits.length; j++) hs.add(p.hits[j]);
    // Only a lure carries extra state, so a world without one hashes as before.
    if (p.lure !== undefined) {
      hs.add(p.lure.bounces);
      hs.add(p.lure.landedAt);
    }
  }

  const h = w.hero;
  addBody(hs, h.body);
  hs.add(HERO_STATES.indexOf(h.state));
  hs.add(h.facing);
  hs.add(h.armour);
  hs.add(h.invuln);
  hs.add(h.jumpVx);
  hs.add(h.prevInput);
  hs.add(h.throwCooldown);
  hs.add(h.animTick);

  // `map` differs from the level's tiles by the gates and the props' tiles, both hashed through their state:
  // the gates are closed exactly while the boss is `locked`, a prop's tiles follow its state.
  for (let i = 0; i < w.props.length; i++) {
    const p = w.props[i];
    hs.add(PROP_STATES.indexOf(p.state));
    hs.add(p.timer);
    hs.add(p.hp);
    hs.add(p.seen ? 1 : 0);
    const snap = w.respawn.props[i];
    hs.add(PROP_STATES.indexOf(snap.state));
    hs.add(snap.timer);
    hs.add(snap.hp);
  }
  const b = w.boss;
  hs.add(b === null ? 0 : 1);
  if (b !== null) {
    hs.add(b.id);
    addBody(hs, b.body);
    hs.add(b.hp);
    hs.add(BOSS_STATES.indexOf(b.state));
    hs.add(b.timer);
    hs.add(b.phase);
    hs.add(b.cycle);
    hs.add(b.flash);
    hs.add(BOSS_ACTIONS.indexOf(b.next));
    hs.add(b.struck ? 1 : 0);
    hs.add(b.locked ? 1 : 0);
    hs.add(b.arena.lockX);
    hs.add(b.arena.left);
    hs.add(b.arena.right);
    hs.add(b.arena.top);
    // Only a boss that has stared at the lure counts, so a fight without one hashes as before.
    if (b.stared) hs.add(BOSS_STARED_MARK);
  }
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
