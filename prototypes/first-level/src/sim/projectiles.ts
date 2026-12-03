import { hurtHero } from './damage';
import { enemyHitBy, enemyHittable, enemyTargetable, sweepDeadEnemies } from './enemies';
import { emit } from './events';
import { px } from './fixed';
import type { Hero } from './hero';
import { T, tileAt, type TileMap } from './level';
import { isOneWayTile, overlaps, solidOverlap, TILE, type Body, type Rect } from './physics';
import { propHit } from './props';
import {
  FLASK_AIR_VX,
  FLASK_AIR_VY,
  FLASK_BURN,
  FLASK_BURN_H,
  FLASK_BURN_INTERVAL,
  FLASK_BURN_W,
  FLASK_SIZE,
  FLASK_SPREAD_W,
  FLASK_VX,
  FLASK_VY,
  CHANDELIER_DAMAGE,
  GOLDEN_PIERCE,
  GOLDEN_STUCK_TICKS,
  GRAVITY,
  HERO_H,
  KNIFE_COOLDOWN,
  KNIFE_H,
  KNIFE_LIFE,
  KNIFE_SPREAD_VY,
  KNIFE_SPEED,
  LURE_BOUNCE_KEEP,
  LURE_COOLDOWN,
  LURE_MAX_BOUNCES,
  LURE_MIN_BOUNCE_VY,
  LURE_PICKUP_DELAY,
  LURE_SIZE,
  LURE_VX,
  LURE_VY,
  KNIFE_W,
  MAX_FALL,
  HERO_THROW_RANGE,
  MAX_HERO_PROJECTILES,
  SICKLE_SIZE,
  SICKLE_LIFE,
  SICKLE_OUT,
  SICKLE_SPEED,
  SPEAR_H,
  SPEAR_SPEED,
  SPEAR_STUCK_TICKS,
  SPEAR_W,
  THROW_COOLDOWN,
} from './tuning';
import type { World } from './world';

export const WEAPON_KINDS = ['spear', 'knives', 'flask', 'sickle', 'golden'] as const;
export type WeaponKind = (typeof WEAPON_KINDS)[number];

/** Everything that flies: the hero's weapons, the Censer's embers, the Bell Warden's shockwaves and shards. */
export const PROJECTILE_KINDS = [...WEAPON_KINDS, 'ember', 'shockwave', 'shard', 'arrow', 'rock', 'chandelier', 'lure'] as const;
export type ProjectileKind = (typeof PROJECTILE_KINDS)[number];

export const PROJECTILE_STATES = ['fly', 'stuck', 'burn', 'return', 'rest'] as const;
export type ProjectileState = (typeof PROJECTILE_STATES)[number];

/** Who sent a projectile: the hero, an enemy or the boss, or a trap of the level. Only grows at the end (it feeds the hash). */
export const PROJECTILE_OWNERS = ['hero', 'enemy', 'trap'] as const;
export type ProjectileOwner = (typeof PROJECTILE_OWNERS)[number];

export interface Projectile {
  /** From `World.nextId`, so the renderer can follow a projectile from tick to tick. */
  id: number;
  kind: ProjectileKind;
  body: Body;
  dir: 1 | -1;
  state: ProjectileState;
  /** Ticks left in the current state, where the state has a limit. */
  timer: number;
  owner: ProjectileOwner;
  /** Id of the first projectile of the same throw (a knife fan shares one); a lone projectile has its own id. */
  volley: number;
  /**
   * Ids of the enemies (and the boss) this projectile skips: those it has hit already (the sickle hits
   * each only once per way) and, for a knife, those another knife of its fan has hit.
   */
  hits: number[];
  /** Only for the lure: ground contacts so far, and the `timer` value (ticks since the throw) of the first one, -1 before. */
  lure?: { bounces: number; landedAt: number };
}

const SPEAR_W_SUB = px(SPEAR_W);
const SPEAR_H_SUB = px(SPEAR_H);
/** How far the tip of a stuck spear reaches into the wall. */
const TIP_DEPTH = px(4);
/** Spawn height below the top of the standing and of the crouching body. */
const CHEST = px(10);
const CROUCH_CHEST = px(6);

/** The spear and its golden twin: they fly, stick and carry the hero alike. */
function isSpearLike(kind: ProjectileKind): boolean {
  return kind === 'spear' || kind === 'golden';
}

/** The stuck spears (golden ones too) as one-way platforms: the spear body, 16 px wide and 3 px high. */
export function stuckSpearPlatforms(w: World): Rect[] {
  const rects: Rect[] = [];
  for (let i = 0; i < w.projectiles.length; i++) {
    const p = w.projectiles[i];
    if (isSpearLike(p.kind) && p.state === 'stuck') {
      rects.push({ x: p.body.x, y: p.body.y, w: p.body.w, h: p.body.h });
    }
  }
  return rects;
}

/** Top of a projectile the hero throws now: his chest, standing or crouching. In sub-units. */
export function throwY(h: Hero): number {
  return h.body.y + (h.state === 'crouch' ? CROUCH_CHEST : CHEST);
}

/**
 * Centre height of a level throw from the standing chest: the feet minus the standing height, plus
 * the chest offset and half the spear's 3 px height (rounded to 1 px). Does not depend on crouching.
 */
export function chestLineY(h: Hero): number {
  return chestLineAt(h.body.y + h.body.h);
}

/** The same line for a standing hero whose feet are at `feetY` (sub-units). */
export function chestLineAt(feetY: number): number {
  return feetY - px(HERO_H) + CHEST + px(1);
}

interface Launch {
  w: number;
  h: number;
  vx: number;
  vy: number;
  cooldown: number;
}

/** Size, start velocity and cooldown of what the hero throws, by weapon (the flask drops steeply from the air). */
function launchOf(kind: WeaponKind, dir: 1 | -1, airborne: boolean): Launch {
  switch (kind) {
    case 'knives':
      return { w: px(KNIFE_W), h: px(KNIFE_H), vx: dir * KNIFE_SPEED, vy: 0, cooldown: KNIFE_COOLDOWN };
    case 'flask': {
      const vx = airborne ? dir * FLASK_AIR_VX : dir * FLASK_VX;
      const vy = airborne ? FLASK_AIR_VY : FLASK_VY;
      return { w: px(FLASK_SIZE), h: px(FLASK_SIZE), vx, vy, cooldown: THROW_COOLDOWN };
    }
    case 'sickle':
      return { w: px(SICKLE_SIZE), h: px(SICKLE_SIZE), vx: dir * SICKLE_SPEED, vy: -SICKLE_SPEED, cooldown: THROW_COOLDOWN };
    case 'spear':
    case 'golden':
      return { w: SPEAR_W_SUB, h: SPEAR_H_SUB, vx: dir * SPEAR_SPEED, vy: 0, cooldown: THROW_COOLDOWN };
    default: {
      const unreachable: never = kind;
      throw new Error(`Unhandled weapon kind: ${String(unreachable)}`);
    }
  }
}

function isAirborne(h: Hero): boolean {
  return h.state === 'jump' || h.state === 'fall';
}

/** The body a throw of `kind` would have if the hero threw it now: in front of him at chest height. */
export function launchBody(h: Hero, kind: WeaponKind): Body {
  const b = h.body;
  const l = launchOf(kind, h.facing, isAirborne(h));
  return {
    x: h.facing === 1 ? b.x + b.w : b.x - l.w,
    y: throwY(h),
    w: l.w,
    h: l.h,
    vx: l.vx,
    vy: l.vy,
    onGround: false,
    onLadder: false,
  };
}

/** Distinct throws of the hero in play: a fan counts once; burning fire and stuck spears not at all. */
export function heroThrowsInPlay(w: World): number {
  const seen: number[] = [];
  for (let i = 0; i < w.projectiles.length; i++) {
    const p = w.projectiles[i];
    if (p.owner !== 'hero' || p.kind === 'lure' || p.state === 'burn' || p.state === 'stuck') continue;
    if (!seen.includes(p.volley)) seen.push(p.volley);
  }
  return seen.length;
}

/**
 * Throws the hero's current weapon if the cooldown and the limit allow it, with a `throw` event whose
 * data is the kind's index in WEAPON_KINDS. Returns whether it was thrown.
 */
export function throwWeapon(w: World): boolean {
  const h = w.hero;
  if (h.throwCooldown > 0) return false;
  if (heroThrowsInPlay(w) >= MAX_HERO_PROJECTILES) return false;

  const body = launchBody(h, w.weapon);
  const volley = w.nextId;
  const spreads = w.weapon === 'knives' ? [0, -KNIFE_SPREAD_VY, KNIFE_SPREAD_VY] : [body.vy];
  for (let i = 0; i < spreads.length; i++) {
    const b = { ...body, vy: spreads[i] };
    const timer = w.weapon === 'knives' ? KNIFE_LIFE : 0;
    w.projectiles.push({ id: w.nextId++, kind: w.weapon, body: b, dir: h.facing, state: 'fly', timer, owner: 'hero', volley, hits: [] });
  }
  h.throwCooldown = launchOf(w.weapon, h.facing, isAirborne(h)).cooldown;
  // The kind thrown rides along: a Swap in the same tick has already changed the weapon in hand.
  emit(w, 'throw', h.facing === 1 ? body.x : body.x + body.w, body.y, WEAPON_KINDS.indexOf(w.weapon));
  return true;
}

/** The lure in play, if any (there is at most one). */
export function lureInPlay(w: World): Projectile | undefined {
  return w.projectiles.find((p) => p.kind === 'lure');
}

/**
 * Tosses the rubber chicken ahead of the hero as a lure, if he carries it, none is out and the cooldown is over.
 * It is no weapon: it does not count towards MAX_HERO_PROJECTILES. Emits `lure` 1 on every bounce later on.
 */
export function throwLure(w: World): boolean {
  const h = w.hero;
  if (!w.chicken || h.throwCooldown > 0 || lureInPlay(w) !== undefined) return false;
  const size = px(LURE_SIZE);
  const b = h.body;
  const y = throwY(h);
  let x = h.facing === 1 ? b.x + b.w : b.x - size;
  // Pressed against a wall the spot ahead is solid: toss it from the hero's own column instead of into the wall.
  if (solidOverlap(w.map, x, y, size, size)) x = b.x + ((b.w - size) >> 1);
  const body: Body = { x, y, w: size, h: size, vx: h.facing * LURE_VX, vy: -LURE_VY, onGround: false, onLadder: false };
  const id = w.nextId++;
  w.projectiles.push({ id, kind: 'lure', body, dir: h.facing, state: 'fly', timer: 0, owner: 'hero', volley: id, hits: [], lure: { bounces: 0, landedAt: -1 } });
  h.throwCooldown = LURE_COOLDOWN;
  return true;
}

/** Whether something solid or a one-way top supports a resting lure from below. */
function lureSupported(map: TileMap, b: Body): boolean {
  const below = { ...b, y: b.y + 1 };
  return touchesSolid(map, below) || landsOnOneWay(map, below, b.y + b.h);
}

/**
 * The lure: a short toss with gravity that bounces up to LURE_MAX_BOUNCES times and then rests. `timer` counts
 * the ticks since the throw. A resting lure is taken back when the hero touches it after LURE_PICKUP_DELAY ticks.
 * Falling out of the map gives it back (event 3).
 */
function updateLure(w: World, p: Projectile): boolean {
  const b = p.body;
  const info = p.lure!;
  p.timer++;
  // Safety net: a lure that lies inside solid could never be reached, so it goes back to the hero.
  if (p.state === 'rest' && touchesSolid(w.map, b)) {
    emit(w, 'lure', b.x + (b.w >> 1), b.y + b.h, 3);
    return false;
  }
  if (p.state === 'rest') {
    if (lureSupported(w.map, b)) {
      if (p.timer >= LURE_PICKUP_DELAY && w.hero.state !== 'dead' && overlaps(b, w.hero.body)) {
        emit(w, 'lure', b.x + (b.w >> 1), b.y + b.h, 3);
        return false;
      }
      return true;
    }
    p.state = 'fly';
  }
  b.vy = Math.min(b.vy + GRAVITY, MAX_FALL);
  b.x += b.vx;
  if (touchesSolid(w.map, b)) {
    b.x -= b.vx;
    b.vx = -Math.trunc(b.vx / 2);
  }
  const prevBottom = b.y + b.h;
  b.y += b.vy;
  let landed = false;
  if (touchesSolid(w.map, b)) {
    if (b.vy > 0) {
      b.y = Math.floor((b.y + b.h - 1) / TILE) * TILE - b.h;
      landed = true;
    } else {
      b.y -= b.vy;
      b.vy = 0;
    }
  } else if (b.vy > 0 && landsOnOneWay(w.map, b, prevBottom)) {
    b.y = Math.floor((b.y + b.h) / TILE) * TILE - b.h;
    landed = true;
  }
  if (landed && touchesSolid(w.map, b)) {
    emit(w, 'lure', b.x + (b.w >> 1), b.y + b.h, 3);
    return false;
  }
  if (landed) {
    const impact = b.vy;
    if (info.landedAt < 0) info.landedAt = p.timer;
    if (info.bounces < LURE_MAX_BOUNCES && impact > LURE_MIN_BOUNCE_VY) {
      info.bounces++;
      b.vy = -Math.trunc((impact * LURE_BOUNCE_KEEP) / 4);
      b.vx = Math.trunc(b.vx / 2);
      emit(w, 'lure', b.x + (b.w >> 1), b.y + b.h, 1);
    } else {
      info.bounces++;
      b.vx = 0;
      b.vy = 0;
      b.onGround = true;
      p.state = 'rest';
      emit(w, 'lure', b.x + (b.w >> 1), b.y + b.h, 2);
    }
  }
  if (leftMap(w.map, b)) {
    emit(w, 'lure', b.x + (b.w >> 1), Math.min(b.y + b.h, w.map.h * TILE), 3);
    return false;
  }
  return true;
}

/** Moves the projectiles by one tick. Survivors are collected in order into a new array. */
export function updateProjectiles(w: World): void {
  const kept: Projectile[] = [];
  for (let i = 0; i < w.projectiles.length; i++) {
    const p = w.projectiles[i];
    let alive: boolean;
    switch (p.kind) {
      case 'knives':
        alive = updateKnife(w, p);
        break;
      case 'flask':
        alive = updateFlask(w, p);
        break;
      case 'sickle':
        alive = updateSickle(w, p);
        break;
      case 'spear':
      case 'golden':
        alive = updateSpear(w, p);
        break;
      case 'ember':
      case 'shard':
        alive = updateEmber(w, p);
        break;
      case 'shockwave':
        alive = updateShockwave(w, p);
        break;
      case 'arrow':
        alive = updateArrow(w, p);
        break;
      case 'rock':
        alive = updateRock(w, p);
        break;
      case 'chandelier':
        alive = updateChandelier(w, p);
        break;
      case 'lure':
        alive = updateLure(w, p);
        break;
      default: {
        // A new kind must be handled above; this fails the typecheck until it is.
        const unreachable: never = p.kind;
        throw new Error(`Unhandled projectile kind: ${String(unreachable)}`);
      }
    }
    // A spear and a flask check props themselves (before they stick or burst). The others do it here, also
    // when they were just spent on the solid tile of the prop (a cracked wall is solid).
    if (!isSpearLike(p.kind) && p.kind !== 'flask' && inFlight(p) && propHit(w, p)) alive = false;
    // A flying throw that has left the range around the hero is gone, so a miss frees its slot.
    if (alive && p.owner === 'hero' && p.kind !== 'lure' && p.state === 'fly' && outOfThrowRange(w, p)) alive = false;
    if (alive && p.owner === 'trap' && w.mode === 'play' && overlaps(p.body, w.hero.body)) {
      // A trap projectile hurts the hero (as a trap) and is spent on him.
      hurtHero(w, p.body.x + (p.body.w >> 1), true);
      // A chandelier keeps falling through the hero; the others are spent on him.
      if (p.kind === 'rock') emit(w, 'rockShatter', p.body.x, p.body.y + p.body.h);
      if (p.kind !== 'chandelier') alive = false;
    }
    if (alive) kept.push(p);
  }
  w.projectiles = kept;
}

/**
 * Whether the centre of `p` is farther than HERO_THROW_RANGE from the hero's centre, on either axis. A flask
 * only counts horizontally: it always ends in a burst, however far down it falls.
 */
function outOfThrowRange(w: World, p: Projectile): boolean {
  const range = px(HERO_THROW_RANGE);
  const a = p.body;
  const b = w.hero.body;
  if (Math.abs(a.x + (a.w >> 1) - (b.x + (b.w >> 1))) > range) return true;
  return p.kind !== 'flask' && Math.abs(a.y + (a.h >> 1) - (b.y + (b.h >> 1))) > range;
}

/** A projectile of a trap of the level (an arrow or a rock), flying with the given velocity from `body`. */
export function spawnTrapProjectile(w: World, kind: 'arrow' | 'rock' | 'chandelier', body: Body, dir: 1 | -1): void {
  const id = w.nextId++;
  w.projectiles.push({ id, kind, body, dir, state: 'fly', timer: 0, owner: 'trap', volley: id, hits: [] });
}

/**
 * Falls with gravity as one block; every enemy it overlaps takes CHANDELIER_DAMAGE hits, once. It crashes
 * (`chandelierCrash`) on a solid tile or a one-way surface, and is gone outside the map.
 */
function updateChandelier(w: World, p: Projectile): boolean {
  const b = p.body;
  b.vy = Math.min(b.vy + GRAVITY, MAX_FALL);
  const prevBottom = b.y + b.h;
  b.y += b.vy;
  for (let j = 0; j < w.enemies.length; j++) {
    const e = w.enemies[j];
    if (!enemyTargetable(e) || p.hits.includes(e.id) || !overlaps(b, e.body)) continue;
    p.hits.push(e.id);
    for (let i = 0; i < CHANDELIER_DAMAGE && e.hp > 0; i++) enemyHitBy(w, e, null);
  }
  sweepDeadEnemies(w);
  if (touchesSolid(w.map, b)) {
    b.y -= b.vy;
    emit(w, 'chandelierCrash', b.x, b.y + b.h);
    return false;
  }
  if (landsOnOneWay(w.map, b, prevBottom)) {
    emit(w, 'chandelierCrash', b.x, b.y + b.h);
    return false;
  }
  return !leftMap(w.map, b);
}

/** Flies straight; gone at a wall or the map edge. */
function updateArrow(w: World, p: Projectile): boolean {
  const b = p.body;
  b.x += b.vx;
  return !touchesSolid(w.map, b) && !leftMap(w.map, b);
}

/** Falls with gravity; shatters on a solid tile or a one-way surface (`rockShatter`). */
function updateRock(w: World, p: Projectile): boolean {
  const b = p.body;
  b.vy = Math.min(b.vy + GRAVITY, MAX_FALL);
  const prevBottom = b.y + b.h;
  b.y += b.vy;
  if (touchesSolid(w.map, b)) {
    b.y -= b.vy;
    emit(w, 'rockShatter', b.x, b.y + b.h);
    return false;
  }
  if (landsOnOneWay(w.map, b, prevBottom)) {
    emit(w, 'rockShatter', b.x, b.y + b.h);
    return false;
  }
  return !leftMap(w.map, b);
}

/** Overlaps a solid tile. Above the top of the map is open air here, so a high arc does not hit "the ceiling". */
function touchesSolid(map: TileMap, b: Body): boolean {
  if (b.y + b.h <= 0) return false;
  const y = Math.max(b.y, 0);
  return solidOverlap(map, b.x, y, b.w, b.h - (y - b.y));
}

/** Left, right or below the map (above it is allowed). */
function leftMap(map: TileMap, b: Body): boolean {
  return b.x < 0 || b.x + b.w > map.w * TILE || b.y >= map.h * TILE;
}

/** Embers and bell shards fall with gravity; gone on any solid tile or outside the map (above it is open). */
function updateEmber(w: World, p: Projectile): boolean {
  const b = p.body;
  b.vy = Math.min(b.vy + GRAVITY, MAX_FALL);
  b.x += b.vx;
  b.y += b.vy;
  return !touchesSolid(w.map, b) && !leftMap(w.map, b);
}

/** Runs straight along the floor; gone at a wall or a closed gate, or once it is not fully inside the arena. */
function updateShockwave(w: World, p: Projectile): boolean {
  const b = p.body;
  b.x += b.vx;
  const arena = w.boss?.arena;
  const inArena = arena !== undefined && b.x >= arena.left && b.x + b.w <= arena.right;
  return inArena && !touchesSolid(w.map, b);
}

/** Flies on its fan line for KNIFE_LIFE ticks; gone on the first wall, at the map edge or when the time is up. */
function updateKnife(w: World, p: Projectile): boolean {
  const b = p.body;
  b.x += b.vx;
  b.y += b.vy;
  return --p.timer > 0 && !touchesSolid(w.map, b) && !outsideMap(w.map, b);
}

/**
 * Flies diagonally up and forward for SICKLE_OUT ticks, turns and comes back along the same line (its hits
 * are cleared, so each enemy can be hit again). Gone on any solid tile, outside the map, after SICKLE_LIFE
 * ticks, or when it overlaps the hero on the way back (he catches it).
 */
function updateSickle(w: World, p: Projectile): boolean {
  const b = p.body;
  b.x += b.vx;
  b.y += b.vy;
  p.timer++;
  if (p.timer === SICKLE_OUT) {
    p.state = 'return';
    b.vx = -b.vx;
    b.vy = -b.vy;
    p.hits = [];
  }
  if (p.timer >= SICKLE_LIFE || touchesSolid(w.map, b) || leftMap(w.map, b)) return false;
  return !(p.state === 'return' && overlaps(b, w.hero.body));
}

/** A hero projectile that can hit things: flying out or, for the sickle, coming back. The lure never hits anything. */
export function inFlight(p: Projectile): boolean {
  return (p.state === 'fly' || p.state === 'return') && p.kind !== 'lure';
}

/**
 * In flight: an arc that turns into fire on a floor or wall. Burning: counts down while the fire spreads
 * linearly from FLASK_BURN_W to FLASK_SPREAD_W by its last tick, around a fixed centre.
 */
function updateFlask(w: World, p: Projectile): boolean {
  if (p.state === 'burn') {
    if (--p.timer <= 0) return false;
    spreadFire(p);
    return true;
  }
  const b = p.body;
  b.vy = Math.min(b.vy + GRAVITY, MAX_FALL);
  b.x += b.vx;
  if (touchesSolid(w.map, b)) {
    // A flask that bursts on a prop counts as one hit there and still burns.
    propHit(w, p);
    b.x -= b.vx;
    return ignite(w, p);
  }
  const prevBottom = b.y + b.h;
  b.y += b.vy;
  if (touchesSolid(w.map, b)) {
    if (b.vy > 0) propHit(w, p);
    b.y -= b.vy;
    if (b.vy > 0) return ignite(w, p);
    b.vy = 0;
  } else if (b.vy > 0 && landsOnOneWay(w.map, b, prevBottom)) {
    return ignite(w, p);
  } else if (propHit(w, p)) {
    return ignite(w, p);
  }
  return !leftMap(w.map, b);
}

/** Sets the burn width from the elapsed burn ticks (whole sub-units, even so the centre stays exact). */
function spreadFire(p: Projectile): void {
  const b = p.body;
  const start = px(FLASK_BURN_W);
  const lastHalf = (px(FLASK_SPREAD_W) - start) >> 1;
  const elapsed = FLASK_BURN - p.timer;
  const half = Math.floor((lastHalf * elapsed + ((FLASK_BURN - 1) >> 1)) / (FLASK_BURN - 1));
  const prevHalf = (b.w - start) >> 1;
  b.x += prevHalf - half;
  b.w = start + 2 * half;
}

/** A one-way surface whose top the flask's bottom just crossed from above. */
function landsOnOneWay(map: TileMap, b: Body, prevBottom: number): boolean {
  const bottom = b.y + b.h;
  const first = Math.floor(b.x / TILE);
  const last = Math.floor((b.x + b.w - 1) / TILE);
  for (let ty = Math.floor(prevBottom / TILE); ty <= Math.floor(bottom / TILE); ty++) {
    const top = ty * TILE;
    if (prevBottom > top || bottom <= top) continue;
    for (let tx = first; tx <= last; tx++) {
      if (isOneWayTile(map, tx, ty)) return true;
    }
  }
  return false;
}

/**
 * Turns the flask into fire on the first solid or one-way tile below its centre.
 * Returns false (the flask vanishes) when there is none.
 */
export function ignite(w: World, p: Projectile): boolean {
  const b = p.body;
  const cx = b.x + (b.w >> 1);
  const col = Math.floor(cx / TILE);
  let ty = Math.max(Math.floor((b.y + b.h - 1) / TILE), 0);
  while (ty < w.map.h && tileAt(w.map, col, ty) !== T.Solid && !isOneWayTile(w.map, col, ty)) ty++;
  if (ty >= w.map.h) return false;
  const bw = px(FLASK_BURN_W);
  const bh = px(FLASK_BURN_H);
  p.body = { x: cx - (bw >> 1), y: ty * TILE - bh, w: bw, h: bh, vx: 0, vy: 0, onGround: true, onLadder: false };
  p.state = 'burn';
  p.timer = FLASK_BURN;
  return true;
}

/** Returns false when the spear is gone. */
function updateSpear(w: World, p: Projectile): boolean {
  const b = p.body;
  if (p.state === 'stuck') return --p.timer > 0;
  if (p.state !== 'fly') return true;

  b.x += b.vx;
  // A prop it acts on spends the spear before it can stick (the prop's tile may be solid or empty).
  if (propHit(w, p)) return false;
  if (solidOverlap(w.map, b.x, b.y, b.w, b.h)) {
    b.x = stuckX(w.map, b, p.dir);
    b.vx = 0;
    if (outsideMap(w.map, b)) return false;
    p.state = 'stuck';
    p.timer = p.kind === 'golden' ? GOLDEN_STUCK_TICKS : SPEAR_STUCK_TICKS;
    emit(w, 'spearStick', p.dir === 1 ? b.x + b.w : b.x, b.y);
    return true;
  }
  return !outsideMap(w.map, b);
}

/** X of a spear that touches a wall: the tip reaches TIP_DEPTH into the first solid column. */
function stuckX(map: TileMap, b: Body, dir: 1 | -1): number {
  const first = Math.floor(b.x / TILE);
  const last = Math.floor((b.x + b.w - 1) / TILE);
  if (dir === 1) {
    for (let col = first; col <= last; col++) {
      if (solidColumn(map, b, col)) return col * TILE + TIP_DEPTH - b.w;
    }
  } else {
    for (let col = last; col >= first; col--) {
      if (solidColumn(map, b, col)) return (col + 1) * TILE - TIP_DEPTH;
    }
  }
  return b.x;
}

function solidColumn(map: TileMap, b: Body, col: number): boolean {
  const last = Math.floor((b.y + b.h - 1) / TILE);
  for (let ty = Math.floor(b.y / TILE); ty <= last; ty++) {
    if (tileAt(map, col, ty) === T.Solid) return true;
  }
  return false;
}

/** Any part of the body is outside the map. */
function outsideMap(map: TileMap, b: Body): boolean {
  return b.x < 0 || b.y < 0 || b.x + b.w > map.w * TILE || b.y + b.h > map.h * TILE;
}

/**
 * Hero projectiles against enemies. Spears and knives are spent on the first hit, the flask bursts
 * into fire, the sickle pierces (each enemy once, by id), burning fire hits every
 * FLASK_BURN_INTERVAL ticks. Stuck spears hit nothing. A fan of knives damages each target once:
 * the other knives of the fan skip it and fly on (a blocked knife shares nothing, so a closed Censer
 * stops every knife that reaches it).
 */
export function hitEnemies(w: World): void {
  const kept: Projectile[] = [];
  for (let i = 0; i < w.projectiles.length; i++) {
    const p = w.projectiles[i];
    let alive = true;
    if (p.owner === 'hero') {
      if (p.state === 'burn') hitBurning(w, p);
      else if (inFlight(p)) alive = hitFlying(w, p);
    }
    if (alive) kept.push(p);
  }
  w.projectiles = kept;
  sweepDeadEnemies(w);
}

/** Returns false when the projectile is spent. */
function hitFlying(w: World, p: Projectile): boolean {
  for (let j = 0; j < w.enemies.length; j++) {
    const e = w.enemies[j];
    if (!enemyTargetable(e) || p.hits.includes(e.id) || !overlaps(p.body, e.body)) continue;
    if (p.kind === 'sickle') {
      p.hits.push(e.id);
      enemyHitBy(w, e, p);
      continue;
    }
    if (p.kind === 'golden') {
      // The golden spear pierces: each enemy once, spent on the GOLDEN_PIERCE-th.
      p.hits.push(e.id);
      enemyHitBy(w, e, p);
      if (p.hits.length >= GOLDEN_PIERCE) return false;
      continue;
    }
    if (enemyHittable(e)) shareFanHit(w, p, e.id);
    enemyHitBy(w, e, p);
    return p.kind === 'flask' ? ignite(w, p) : false;
  }
  return true;
}

/**
 * A knife of a fan has damaged target `id` (an enemy or the boss): every other knife of its fan
 * still in play skips that target from now on. Does nothing for other kinds (only knives share a volley).
 */
export function shareFanHit(w: World, p: Projectile, id: number): void {
  if (p.kind !== 'knives') return;
  for (let i = 0; i < w.projectiles.length; i++) {
    const q = w.projectiles[i];
    if (q !== p && q.kind === 'knives' && q.owner === 'hero' && q.volley === p.volley && !q.hits.includes(id)) q.hits.push(id);
  }
}

/** Fire hits in the tick it starts burning and then every FLASK_BURN_INTERVAL ticks. */
export function burnStrikes(p: Projectile): boolean {
  return (FLASK_BURN - p.timer) % FLASK_BURN_INTERVAL === 0;
}

function hitBurning(w: World, p: Projectile): void {
  if (!burnStrikes(p)) return;
  for (let j = 0; j < w.enemies.length; j++) {
    const e = w.enemies[j];
    if (enemyTargetable(e) && overlaps(p.body, e.body)) enemyHitBy(w, e, p);
  }
}
