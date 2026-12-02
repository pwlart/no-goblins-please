import { spawnPlaced, type Enemy } from './enemies';
import { emit } from './events';
import { px } from './fixed';
import { killHero } from './hero';
import { isOneWayTile, overlaps, TILE, type Rect } from './physics';
import { parseThief, T, tileAt } from './level';
import { KEPT_PROPS, propTileCode, setPropTiles, type PropState } from './props';
import type { WeaponKind } from './projectiles';
import { ARMOUR_FULL_SCORE, ARMOUR_MAX, BELL_TOLLS, CHICKEN_SCORE, COIN_SCORE, INVULN_TICKS, KNOCKBACK_VX, KNOCKBACK_VY, PICKUP_SIZE, RELIC_SCORE } from './tuning';
import { takeWeapon } from './weapons';
import type { World } from './world';

export interface Pickup {
  /** From `World.nextId`, like an enemy's. */
  id: number;
  kind: 'armour' | 'chicken' | 'chicken2' | 'relic' | 'coin' | 'key' | 'golden' | WeaponKind;
  /** Top left of the 12x12 px box, in sub-units. */
  x: number;
  y: number;
  taken: boolean;
  /** Where the pickup was placed; it differs from `x`, `y` only for a thief's drop. */
  homeX: number;
  homeY: number;
  /** A hidden pickup cannot be taken (and is not drawn) until something reveals it. */
  hidden: boolean;
}

/** Pickup kinds a respawn leaves taken: what the hero has won stays won. */
export const KEPT_PICKUPS: ReadonlySet<Pickup['kind']> = new Set<Pickup['kind']>(['relic', 'key', 'chicken', 'chicken2']);

/**
 * What a respawn restores: the state of the level at the moment the checkpoint was reached.
 * Pickups taken before the checkpoint stay taken, all others come back. The hero keeps
 * the weapon he had at the checkpoint. Spawners return to their state, spawned enemies are removed
 * and placed enemies come back unless they were killed before the checkpoint.
 * Projectiles are always cleared. Props reset or stay as `KEPT_PROPS` says.
 */
export interface RespawnState {
  taken: boolean[];
  /** Hidden flag and position of every pickup (`World.pickups` order); the kept kinds are not restored from here. */
  pickups: { hidden: boolean; x: number; y: number }[];
  weapon: WeaponKind;
  spare: WeaponKind | null;
  /** Spawner state, in `World.spawners` order. */
  spawners: { cooldown: number; spawned: number }[];
  /**
   * Which placed enemies (`World.placed` order) were already killed at the checkpoint. Those stay
   * dead; all others are recreated in their initial state with new ids.
   */
  placedKilled: boolean[];
  /**
   * State, timer and hit points of every prop (`World.props` order). A respawn restores them for the props
   * that reset and leaves the kept ones (`KEPT_PROPS`) as the hero left them.
   */
  props: { state: PropState; timer: number; hp: number }[];
}

const PICKUP_KINDS: Record<string, Pickup['kind']> = {
  A: 'armour',
  k: 'knives',
  f: 'flask',
  s: 'sickle',
  R: 'chicken',
  $: 'relic',
  '*': 'coin',
  K: 'key',
  Y: 'golden',
};

/** The level letters that make a pickup. */
export const PICKUP_LETTERS = Object.keys(PICKUP_KINDS).join('');

const PICKUP_SIZE_SUB = px(PICKUP_SIZE);

/** Pickups stand on their tile, centred, with the box bottom on the tile bottom. */
export function createPickups(w: World): Pickup[] {
  const pickups: Pickup[] = [];
  const put = (kind: Pickup['kind'], tx: number, ty: number, hidden: boolean): void => {
    const x = tx * TILE + ((TILE - PICKUP_SIZE_SUB) >> 1);
    const y = (ty + 1) * TILE - PICKUP_SIZE_SUB;
    pickups.push({ id: w.nextId++, kind, x, y, homeX: x, homeY: y, taken: false, hidden });
  };
  // The `R` further right (then lower) is the second rubber chicken, so one high up at the end of the level
  // never takes the first one's place in reading order.
  const chickenAt = w.level.entities.filter((e) => PICKUP_KINDS[e.kind] === 'chicken').sort((a, b) => a.tx - b.tx || a.ty - b.ty);
  for (const e of w.level.entities) {
    let kind = PICKUP_KINDS[e.kind];
    if (kind === undefined) continue;
    if (kind === 'chicken' && chickenAt.indexOf(e) > 0) kind = 'chicken2';
    put(kind, e.tx, e.ty, false);
  }
  // Every thief carries a drop: created hidden, revealed where he stands when he is hit.
  const drop = parseThief(w.level);
  for (const e of w.level.entities) {
    if (e.kind !== 'j') continue;
    if (drop === null) throw new Error('The level has a thief "j" but no "thief:" header');
    put(drop, e.tx, e.ty, true);
  }
  // Every bell carries a relic, created hidden and revealed when the last bat of its swarm dies.
  for (const g of w.level.props) if (g.kind === 'bell') put('relic', g.tx, g.ty, true);
  return pickups;
}

export function snapshotRespawn(w: World): RespawnState {
  return {
    taken: w.pickups.map((p) => p.taken),
    pickups: w.pickups.map((p) => ({ hidden: p.hidden, x: p.x, y: p.y })),
    weapon: w.weapon,
    spare: w.spare,
    spawners: w.spawners.map((s) => ({ cooldown: s.cooldown, spawned: s.spawned })),
    placedKilled: w.placed.map((p) => p.killed),
    props: w.props.map((p) => ({ state: p.state, timer: p.timer, hp: p.hp })),
  };
}

/**
 * A hit thief shows his drop on the ground: at his x, on the first solid or one-way tile top at or below his
 * feet. Over a pit (no ground below) it lies where he last stood on the ground (`Enemy.aux`: centre x, feet y).
 */
export function revealThiefDrop(w: World, e: Enemy): void {
  const p = w.pickups[w.placed[e.placed].drop];
  const b = e.body;
  let cx = b.x + (b.w >> 1);
  let bottom = b.y + b.h;
  const tx = Math.floor(cx / TILE);
  let ground = -1;
  for (let ty = Math.max(0, Math.floor(bottom / TILE)); ty < w.map.h; ty++) {
    if (tileAt(w.map, tx, ty) === T.Solid || isOneWayTile(w.map, tx, ty)) {
      ground = ty;
      break;
    }
  }
  if (ground >= 0) bottom = ground * TILE;
  else {
    cx = e.aux[0];
    bottom = e.aux[1];
  }
  p.x = cx - (PICKUP_SIZE_SUB >> 1);
  p.y = bottom - PICKUP_SIZE_SUB;
  p.hidden = false;
}

/** Index into `World.pickups` of the relic of the bell with prop id `bell`: the bells' relics are the last pickups, in bell order. */
function bellRelicIndex(w: World, bell: number): number {
  const bells = w.level.props.filter((g) => g.kind === 'bell').length;
  const ordinal = w.level.props.slice(0, bell).filter((g) => g.kind === 'bell').length;
  return w.pickups.length - bells + ordinal;
}

/**
 * The last bat of a bell's swarm has died: the bell is spent and its relic lies on the ground below the bat,
 * or at the hero's feet when the bat died in a wall or over a pit. A relic is never lost: it is a kept pickup.
 */
export function revealBellRelic(w: World, e: Enemy, bell: number): void {
  w.props[bell].state = 'open';
  const p = w.pickups[bellRelicIndex(w, bell)];
  const b = e.body;
  const cx = b.x + (b.w >> 1);
  const tx = Math.floor(cx / TILE);
  let x = cx - (PICKUP_SIZE_SUB >> 1);
  let y = -1;
  for (let ty = Math.max(0, Math.floor((b.y + b.h) / TILE)); ty < w.map.h; ty++) {
    if (tileAt(w.map, tx, ty) === T.Solid || isOneWayTile(w.map, tx, ty)) {
      y = ty * TILE - PICKUP_SIZE_SUB;
      break;
    }
  }
  if (y < 0 || inSolid(w, x, y)) {
    const h = w.hero.body;
    x = h.x + (h.w >> 1) - (PICKUP_SIZE_SUB >> 1);
    y = h.y + h.h - PICKUP_SIZE_SUB;
  }
  p.x = x;
  p.y = y;
  p.hidden = false;
}

function inSolid(w: World, x: number, y: number): boolean {
  for (let ty = Math.floor(y / TILE); ty <= Math.floor((y + PICKUP_SIZE_SUB - 1) / TILE); ty++) {
    for (let tx = Math.floor(x / TILE); tx <= Math.floor((x + PICKUP_SIZE_SUB - 1) / TILE); tx++) {
      if (tileAt(w.map, tx, ty) === T.Solid) return true;
    }
  }
  return false;
}

/** Returns the level state to the last checkpoint. The hero itself is rebuilt by the caller. */
export function restoreRespawn(w: World): void {
  for (let i = 0; i < w.pickups.length; i++) {
    const p = w.pickups[i];
    if (KEPT_PICKUPS.has(p.kind)) continue;
    const snap = w.respawn.pickups[i];
    p.taken = w.respawn.taken[i];
    p.hidden = snap.hidden;
    p.x = snap.x;
    p.y = snap.y;
  }
  w.weapon = w.respawn.weapon;
  w.spare = w.respawn.spare;
  w.projectiles = [];
  w.enemies = [];
  for (let i = 0; i < w.spawners.length; i++) {
    const s = w.spawners[i];
    s.cooldown = w.respawn.spawners[i].cooldown;
    s.spawned = w.respawn.spawners[i].spawned;
    s.alive = 0;
  }
  for (let i = 0; i < w.placed.length; i++) w.placed[i].killed = w.respawn.placedKilled[i];
  spawnPlaced(w);
  for (let i = 0; i < w.props.length; i++) {
    const p = w.props[i];
    if (p.kind === 'bell') {
      // A swarm that was out is gone with the bats; the bell goes back one toll, so one more toll releases a new one.
      if (p.state === 'triggered') {
        p.state = 'idle';
        p.hp = BELL_TOLLS - 1;
      }
    }
    if (KEPT_PROPS.has(p.kind)) continue;
    const snap = w.respawn.props[i];
    p.state = snap.state;
    p.timer = snap.timer;
    p.hp = snap.hp;
    setPropTiles(w, p, propTileCode(p));
  }
}

/**
 * The hero is hit by something at `fromX` (sub-units). With armour he loses a layer and is thrown
 * away from the source; without he dies. Ignored while invulnerable, when not playing and while
 * the boss is dying (a death then would restart the fight that is already won).
 * Emits `hit`, and `armourBreak` or `death`.
 */
export function hurtHero(w: World, fromX: number, trap = false): void {
  const h = w.hero;
  if (w.mode !== 'play' || h.invuln > 0 || (w.boss !== null && w.boss.state === 'dying')) return;
  const b = h.body;
  emit(w, 'hit', b.x + (b.w >> 1), b.y + (b.h >> 1));
  if (h.armour <= 0) {
    killHero(w, trap);
    return;
  }
  h.armour--;
  h.invuln = INVULN_TICKS;
  h.state = 'hurt';
  h.animTick = 0;
  b.vx = b.x + (b.w >> 1) < fromX ? -KNOCKBACK_VX : KNOCKBACK_VX;
  b.vy = KNOCKBACK_VY;
  b.onGround = false;
  b.onLadder = false;
  emit(w, 'armourBreak', b.x + (b.w >> 1), b.y + (b.h >> 1), h.armour);
}

/** Pickups, checkpoints and the level end, checked after the hero has moved. */
export function updateTriggers(w: World): void {
  const body: Rect = w.hero.body;
  for (let i = 0; i < w.pickups.length; i++) {
    const p = w.pickups[i];
    if (p.taken || p.hidden) continue;
    if (!overlaps(body, { x: p.x, y: p.y, w: PICKUP_SIZE_SUB, h: PICKUP_SIZE_SUB })) continue;
    p.taken = true;
    if (p.kind === 'armour') {
      if (w.hero.armour < ARMOUR_MAX) w.hero.armour++;
      else w.score += ARMOUR_FULL_SCORE;
    }
    else if (p.kind === 'chicken' || p.kind === 'chicken2') {
      if (p.kind === 'chicken') w.chicken = true;
      else w.chicken2 = true;
      w.score += CHICKEN_SCORE;
    } else if (p.kind === 'relic') takeRelic(w);
    else if (p.kind === 'coin') w.score += COIN_SCORE;
    else if (p.kind === 'key') w.key = true;
    else takeWeapon(w, p.kind);
    emit(w, 'pickup', p.x, p.y, p.kind === 'chicken' ? -1 : p.kind === 'chicken2' ? -2 : i);
  }

  for (const [n, area] of w.secrets) {
    if (overlaps(body, area)) foundPlace(w, n);
  }

  const entities = w.level.entities;
  for (let i = 0; i < entities.length; i++) {
    const e = entities[i];
    if (e.kind !== 'S' && e.kind !== 'E') continue;
    // Full-height trigger column: only the horizontal overlap counts.
    const left = e.tx * TILE;
    if (body.x >= left + TILE || left >= body.x + body.w) continue;
    if (e.kind === 'E') {
      w.mode = 'won';
      emit(w, 'levelEnd', left, (e.ty + 1) * TILE, i);
      return;
    }
    if (w.checkpointsReached.includes(i)) continue;
    w.checkpointsReached.push(i);
    w.checkpoint = { tx: e.tx, ty: e.ty };
    w.respawn = snapshotRespawn(w);
    emit(w, 'checkpoint', left, (e.ty + 1) * TILE, i);
  }
}

/** A relic counts and pays, whether it lay on the floor or in a chest. */
export function takeRelic(w: World): void {
  w.relics++;
  w.score += RELIC_SCORE;
}

/** Marks hidden place `n` (1 to 13) as found and says so, the first time only. */
export function foundPlace(w: World, n: number): void {
  const bit = 1 << (n - 1);
  if ((w.found & bit) !== 0) return;
  w.found |= bit;
  const b = w.hero.body;
  emit(w, 'found', b.x + (b.w >> 1), b.y + (b.h >> 1), n);
}
