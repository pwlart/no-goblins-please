import { hurtHero } from './damage';
import { createSummonedBellbat } from './enemies/bellbat';
import { emit, type SimEventType } from './events';
import { px } from './fixed';
import { T, type Level } from './level';
import { moveBody, overlaps, TILE, type Body, type Rect } from './physics';
import { burnStrikes, ignite, inFlight, lureInPlay, shareFanHit, type Projectile } from './projectiles';
import {
  BOSS_DYING,
  BOSS_H,
  BOSS_HP,
  BOSS_IDLE,
  BOSS_INTRO,
  BOSS_INTRO_ROAR,
  BOSS_INTRO_TOLL,
  BOSS_KEEP_AWAY,
  BOSS_RECOVER,
  BOSS_SLAM_WINDUP,
  BOSS_SPEED,
  BOSS_STAGGER,
  BOSS_STAGGER_HITS,
  BOSS_SUMMON,
  BOSS_W,
  BOSS_WEAK_SIZE,
  BOSS_WEAK_Y,
  GRAVITY,
  HIT_FLASH_TICKS,
  LURE_STARE,
  MAX_FALL,
  SHARD_SIZE,
  SHARD_VX,
  SHARD_VY,
  SHOCKWAVE_H,
  SHOCKWAVE_SPEED,
  SHOCKWAVE_W,
} from './tuning';
import type { World } from './world';

export const BOSS_STATES = ['dormant', 'intro', 'idle', 'slam', 'shards', 'summon', 'stagger', 'dying', 'dead', 'stare'] as const;
export type BossState = (typeof BOSS_STATES)[number];

/** What the boss does after an idle; the attack cycle is slam, shards and, in phase 2, sometimes summon. */
export const BOSS_ACTIONS = ['slam', 'shards', 'summon'] as const;
export type BossAction = (typeof BOSS_ACTIONS)[number];

/** Where the fight takes place, from the level; fixed for the level. In sub-units. */
export interface Arena {
  /** Left edge of the `L` column: the hero's centre at or past it starts the intro. */
  lockX: number;
  /** Inner edges of the gates left and right of `W` (the map edges where a side has none). */
  left: number;
  right: number;
  /** Top of the highest gate tile (the map top without gates): summoned Bellbats appear in its corners. */
  top: number;
}

/** The Bell Warden, from the `W` entity. */
export interface Boss {
  /** From `World.nextId`, so a piercing sickle hits the boss only once. A reset gives a new id. */
  id: number;
  body: Body;
  hp: number;
  state: BossState;
  /** Ticks spent in the state; in a slam, first in the windup, then again from 0 in the recovery. */
  timer: number;
  /** 2 once the HP is below half. */
  phase: 1 | 2;
  /** Cycles of the attack cycle begun since the phase started. */
  cycle: number;
  /** Ticks of hit flash left. */
  flash: number;
  /** The action after the next idle. */
  next: BossAction;
  /** In a slam: the bell has struck and the boss recovers. */
  struck: boolean;
  /** The gates are closed: their tiles in `World.map` are solid. */
  locked: boolean;
  /** He has stared at a lure in this fight (once per fight; a fresh boss after a death starts with false). */
  stared: boolean;
  arena: Arena;
}

const W_SUB = px(BOSS_W);
const H_SUB = px(BOSS_H);
const WEAK_SUB = px(BOSS_WEAK_SIZE);
const SHOCKWAVE_W_SUB = px(SHOCKWAVE_W);
const SHOCKWAVE_H_SUB = px(SHOCKWAVE_H);
const SHARD_SUB = px(SHARD_SIZE);
const NO_PLATFORMS: Rect[] = [];

const centreX = (r: Rect): number => r.x + (r.w >> 1);

/** The boss standing on the bottom of the `W` tile, centred, dormant; null when the level has no `W`. */
export function createBoss(w: World): Boss | null {
  const entities = w.level.entities;
  const start = entities.find((e) => e.kind === 'W');
  if (!start) return null;
  const lock = entities.find((e) => e.kind === 'L');
  if (!lock) throw new Error('Level has a boss "W" but no lock line "L"');
  const body: Body = {
    x: start.tx * TILE + (TILE >> 1) - (W_SUB >> 1),
    y: (start.ty + 1) * TILE - H_SUB,
    w: W_SUB,
    h: H_SUB,
    vx: 0,
    vy: 0,
    onGround: false,
    onLadder: false,
  };
  // With zero velocity the move only probes the ground.
  moveBody(w.map, body, { dropThrough: false, platforms: NO_PLATFORMS });
  return {
    id: w.nextId++,
    body,
    hp: BOSS_HP,
    state: 'dormant',
    timer: 0,
    phase: 1,
    cycle: 0,
    flash: 0,
    next: 'slam',
    struck: false,
    locked: false,
    stared: false,
    arena: arenaOf(w.level, start.tx, lock.tx),
  };
}

function arenaOf(level: Level, bossTx: number, lockTx: number): Arena {
  let left = 0;
  let right = level.w * TILE;
  let top = -1;
  for (const e of level.entities) {
    if (e.kind !== 'G') continue;
    if (e.tx < bossTx) left = Math.max(left, (e.tx + 1) * TILE);
    else right = Math.min(right, e.tx * TILE);
    if (top < 0 || e.ty < top) top = e.ty;
  }
  return { lockX: lockTx * TILE, left, right, top: Math.max(top, 0) * TILE };
}

/** After the hero's respawn: the gates open and a fresh boss waits dormant at `W` again. */
export function resetBoss(w: World): void {
  if (w.boss === null) return;
  setGates(w, T.Empty);
  w.boss = createBoss(w);
}

/** The world's copy of the gate tiles; the shared level stays as it is. */
function setGates(w: World, tile: number): void {
  const entities = w.level.entities;
  for (let i = 0; i < entities.length; i++) {
    const e = entities[i];
    if (e.kind === 'G') w.map.tiles[e.ty * w.map.w + e.tx] = tile;
  }
}

/** The 16x16 px weak spot: projectiles that touch the body at its height do damage. */
export function weakSpot(b: Boss): Rect {
  return {
    x: b.body.x + ((b.body.w - WEAK_SUB) >> 1),
    y: b.body.y + px(BOSS_WEAK_Y) - (WEAK_SUB >> 1),
    w: WEAK_SUB,
    h: WEAK_SUB,
  };
}

/** From the lock until the last hit; the HUD shows the HP bar meanwhile. */
export function bossFightRunning(b: Boss): boolean {
  return b.state !== 'dormant' && b.state !== 'dying' && b.state !== 'dead';
}

/** Hits count only after the intro and until the last hit. */
function vulnerable(b: Boss): boolean {
  return b.hp > 0 && b.state !== 'intro' && bossFightRunning(b);
}

/** Phase 2 waits and windups are 3/4 as long. */
function wait(b: Boss, ticks: number): number {
  return b.phase === 2 ? (ticks * 3) >> 2 : ticks;
}

/**
 * One tick of the boss, after the enemies:
 *   dormant  until the hero's centre reaches the `L` column; then the gates close and the intro starts
 *   intro    BOSS_INTRO ticks, `bossIntro` at its ticks 0 (data 0), BOSS_INTRO_TOLL (1) and BOSS_INTRO_ROAR (2)
 *   idle     walks towards the hero; then the next action. The cycle: slam, shards, and in phase 2
 *            every second cycle a summon, each after an idle
 *   slam     `bossWindup` and the windup, then `bossSlam` and two shockwaves along the floor, then recovery
 *   shards   three shards towards the hero's side, then recovery
 *   summon   two Bellbats in the upper corners of the arena, each flying one pass across it; skipped
 *            while summoned Bellbats are still alive
 *   stare    once per fight, from idle, when a lure lies at rest in the arena: LURE_STARE ticks, `lure` 4, then idle
 *   stagger  after every BOSS_STAGGER_HITS-th hit; then idle, and the cycle goes on
 *   dying    from the last hit; after BOSS_DYING ticks `dead`, and the level is won
 * Gravity always holds the boss on the floor; it moves sideways only while idle, never out of the arena.
 */
export function updateBoss(w: World): void {
  const b = w.boss;
  if (b === null || b.state === 'dead') return;
  if (b.flash > 0) b.flash--;
  if (b.state === 'dormant') {
    if (centreX(w.hero.body) >= b.arena.lockX) enter(w, b, 'intro');
  } else {
    b.timer++;
    advance(w, b);
  }
  move(w, b);
}

function advance(w: World, b: Boss): void {
  switch (b.state) {
    case 'intro':
      if (b.timer === BOSS_INTRO_TOLL) bossEvent(w, b, 'bossIntro', 1);
      else if (b.timer === BOSS_INTRO_ROAR) bossEvent(w, b, 'bossIntro', 2);
      if (b.timer >= BOSS_INTRO) enter(w, b, 'idle');
      break;
    case 'idle':
      if (!b.stared && lureInArena(w, b)) enter(w, b, 'stare');
      else if (b.timer >= wait(b, BOSS_IDLE)) enter(w, b, b.next);
      break;
    case 'stare':
      if (b.timer >= LURE_STARE) enter(w, b, 'idle');
      break;
    case 'slam':
      if (!b.struck && b.timer >= wait(b, BOSS_SLAM_WINDUP)) strike(w, b);
      else if (b.struck && b.timer >= wait(b, BOSS_RECOVER)) enter(w, b, 'idle');
      break;
    case 'shards':
      if (b.timer >= wait(b, BOSS_RECOVER)) enter(w, b, 'idle');
      break;
    case 'summon':
      if (b.timer >= BOSS_SUMMON) enter(w, b, 'idle');
      break;
    case 'stagger':
      if (b.timer >= BOSS_STAGGER) enter(w, b, 'idle');
      break;
    case 'dying':
      if (b.timer >= BOSS_DYING) enter(w, b, 'dead');
      break;
    case 'dormant':
    case 'dead':
      break;
  }
}

/**
 * Starts a state with its timer at 0 and does what happens at its start. Actions advance `next`
 * as they begin, so a stagger in a windup skips that action.
 */
function enter(w: World, b: Boss, state: BossState): void {
  b.state = state;
  b.timer = 0;
  switch (state) {
    case 'intro':
      setGates(w, T.Solid);
      b.locked = true;
      bossEvent(w, b, 'bossIntro', 0);
      break;
    case 'stare':
      b.stared = true;
      bossEvent(w, b, 'lure', 4);
      break;
    case 'slam':
      b.struck = false;
      b.next = 'shards';
      bossEvent(w, b, 'bossWindup');
      break;
    case 'shards':
      throwShards(w, b);
      if (b.phase === 2 && b.cycle % 2 === 1 && !summonedAlive(w)) b.next = 'summon';
      else endCycle(b);
      break;
    case 'summon':
      summonBellbats(w, b);
      endCycle(b);
      break;
    case 'dying':
      bossEvent(w, b, 'bossDie');
      w.enemies = [];
      w.projectiles = w.projectiles.filter((p) => p.owner === 'hero');
      break;
    case 'dead':
      w.mode = 'won';
      emit(w, 'levelEnd', centreX(b.body), b.body.y + b.body.h, w.level.entities.findIndex((e) => e.kind === 'W'));
      break;
    default:
      break;
  }
}

/** A lure lies at rest inside the arena. */
function lureInArena(w: World, b: Boss): boolean {
  const lure = lureInPlay(w);
  if (lure === undefined || lure.state !== 'rest') return false;
  const x = centreX(lure.body);
  return x >= b.arena.left && x < b.arena.right;
}

function endCycle(b: Boss): void {
  b.cycle++;
  b.next = 'slam';
}

function bossEvent(w: World, b: Boss, type: SimEventType, data = 0): void {
  emit(w, type, centreX(b.body), b.body.y + (b.body.h >> 1), data);
}

/** The bell hits the floor: `bossSlam` and a shockwave running outwards on each side. */
function strike(w: World, b: Boss): void {
  b.struck = true;
  b.timer = 0;
  const body = b.body;
  const y = body.y + body.h - SHOCKWAVE_H_SUB;
  emit(w, 'bossSlam', centreX(body), body.y + body.h);
  w.projectiles.push(
    enemyProjectile(w, 'shockwave', body.x - SHOCKWAVE_W_SUB, y, SHOCKWAVE_W_SUB, SHOCKWAVE_H_SUB, -SHOCKWAVE_SPEED, 0),
    enemyProjectile(w, 'shockwave', body.x + body.w, y, SHOCKWAVE_W_SUB, SHOCKWAVE_H_SUB, SHOCKWAVE_SPEED, 0),
  );
}

/** Three shards from the top centre, all towards the hero's side. */
function throwShards(w: World, b: Boss): void {
  const dir = centreX(w.hero.body) >= centreX(b.body) ? 1 : -1;
  const x = centreX(b.body) - (SHARD_SUB >> 1);
  for (let i = 0; i < SHARD_VX.length; i++) {
    w.projectiles.push(enemyProjectile(w, 'shard', x, b.body.y, SHARD_SUB, SHARD_SUB, dir * SHARD_VX[i], SHARD_VY));
  }
}

function enemyProjectile(
  world: World,
  kind: 'shockwave' | 'shard',
  x: number,
  y: number,
  w: number,
  h: number,
  vx: number,
  vy: number,
): Projectile {
  const id = world.nextId++;
  return {
    id,
    kind,
    body: { x, y, w, h, vx, vy, onGround: false, onLadder: false },
    dir: vx < 0 ? -1 : 1,
    state: 'fly',
    timer: 0,
    owner: 'enemy',
    volley: id,
    hits: [],
  };
}

/** Two Bellbats in the first tiles inside the gates, at the arena top; each flies one pass at once. */
function summonBellbats(w: World, b: Boss): void {
  const ty = (b.arena.top / TILE) | 0;
  const columns = [(b.arena.left / TILE) | 0, ((b.arena.right / TILE) | 0) - 1];
  for (let i = 0; i < columns.length; i++) w.enemies.push(createSummonedBellbat(w, w.nextId++, columns[i], ty));
}

/** A summoned Bellbat is still flying its pass. Only summons add them, so at most two are alive. */
function summonedAlive(w: World): boolean {
  for (let i = 0; i < w.enemies.length; i++) if (w.enemies[i].state === 'pass') return true;
  return false;
}

/** Gravity and, while idle, a walk towards the hero; clamped to the arena. */
function move(w: World, b: Boss): void {
  const body = b.body;
  body.vx = b.state === 'idle' ? approach(w.hero.body, body) : 0;
  body.vy = Math.min(body.vy + GRAVITY, MAX_FALL);
  moveBody(w.map, body, { dropThrough: false, platforms: NO_PLATFORMS });
  const x = Math.max(b.arena.left, Math.min(b.arena.right - body.w, body.x));
  if (x !== body.x) {
    body.x = x;
    body.vx = 0;
  }
}

/** At most BOSS_SPEED towards the hero, stopping when BOSS_KEEP_AWAY px are left between the bodies. */
function approach(hero: Body, body: Body): number {
  const keep = px(BOSS_KEEP_AWAY);
  const toRight = hero.x - (body.x + body.w);
  if (toRight > keep) return Math.min(BOSS_SPEED, toRight - keep);
  const toLeft = body.x - (hero.x + hero.w);
  if (toLeft > keep) return -Math.min(BOSS_SPEED, toLeft - keep);
  return 0;
}

/**
 * Hero projectiles against the boss, after those against the enemies. A projectile in flight is
 * judged when it first touches the body: at the weak spot's height (the core shows through the
 * armour all across the body) it does 1 damage, anywhere else it bounces off with `bossBlock` and
 * is gone. On a hit spears and knives are spent, a flask bursts into fire and a sickle pierces
 * (once per boss, by id). The other knives of a fan that hit skip the boss and fly on through it,
 * so a fan does 1 damage at most. Fire does not hurt the boss: it burns on the floor, far below the
 * weak spot (the burn check below only counts fire overlapping the weak spot, which never happens).
 * Before the fight, during the intro and once dying, projectiles pass. The last hit starts `dying`.
 */
export function hitBoss(w: World): void {
  const b = w.boss;
  if (b === null || !vulnerable(b)) return;
  const kept: Projectile[] = [];
  for (let i = 0; i < w.projectiles.length; i++) {
    const p = w.projectiles[i];
    if (p.owner === 'hero' && vulnerable(b) && !hitBy(w, b, p)) continue;
    kept.push(p);
  }
  w.projectiles = kept;
  if (b.hp <= 0) enter(w, b, 'dying');
}

/** Returns false when the projectile is spent. */
function hitBy(w: World, b: Boss, p: Projectile): boolean {
  const weak = weakSpot(b);
  if (p.state === 'burn') {
    if (burnStrikes(p) && overlaps(p.body, weak)) damage(w, b);
    return true;
  }
  if (!inFlight(p) || p.hits.includes(b.id) || !overlaps(p.body, b.body)) return true;
  if (atHeightOf(p.body, weak)) {
    damage(w, b);
    shareFanHit(w, p, b.id);
    if (p.kind !== 'sickle') return p.kind === 'flask' ? ignite(w, p) : false;
    p.hits.push(b.id);
    return true;
  }
  emit(w, 'bossBlock', centreX(p.body), p.body.y + (p.body.h >> 1));
  return false;
}

/** The two rectangles share some height. */
function atHeightOf(a: Rect, b: Rect): boolean {
  return a.y < b.y + b.h && b.y < a.y + a.h;
}

/** One damage: `bossHit` (data: HP left) and a flash; phase 2 below half HP; every 5th hit staggers. */
function damage(w: World, b: Boss): void {
  b.hp--;
  b.flash = HIT_FLASH_TICKS;
  const weak = weakSpot(b);
  emit(w, 'bossHit', centreX(weak), weak.y + (weak.h >> 1), b.hp);
  if (b.hp <= 0) return;
  if (b.phase === 1 && b.hp * 2 < BOSS_HP) {
    b.phase = 2;
    b.cycle = 0;
  }
  if ((BOSS_HP - b.hp) % BOSS_STAGGER_HITS === 0) enter(w, b, 'stagger');
}

/**
 * The body hurts the hero on contact until the boss is dying. Shockwaves and shards hurt him
 * where they overlap his body; a shard is gone when it touches him.
 */
export function bossTouchesHero(w: World): void {
  const b = w.boss;
  if (b === null) return;
  if (b.state !== 'dying' && b.state !== 'dead' && overlaps(w.hero.body, b.body)) hurtHero(w, centreX(b.body));
  const kept: Projectile[] = [];
  for (let i = 0; i < w.projectiles.length; i++) {
    const p = w.projectiles[i];
    if ((p.kind === 'shockwave' || p.kind === 'shard') && w.mode === 'play' && overlaps(p.body, w.hero.body)) {
      hurtHero(w, centreX(p.body));
      if (p.kind === 'shard') continue;
    }
    kept.push(p);
  }
  w.projectiles = kept;
}
