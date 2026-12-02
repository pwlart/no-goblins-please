/**
 * The default follow-up of the planner bot: a closed-loop controller that plays every tick of a plan
 * after its macro (see `bot.ts`).
 *
 * Away from the boss it walks towards the goal, jumps at the last moment before a pit and against a
 * step, takes a ladder when a wall blocks the way, keeps climbing in the held direction once on a
 * ladder, and waits in front of an enemy that becomes hittable within a few ticks (a rising Hollow) and
 * for an awake Bellbat ahead, which swoops down onto the throwing line in front of a hero who stands.
 * An enemy that stays immune longer (a closed Censer) is no reason to wait; the planner's macros decide
 * whether to pass, retreat or wait.
 *
 * In the boss fight it faces the boss and jumps the shockwaves; the planner's macros do the rest.
 *
 * Everywhere it throws when the throw would hit a target: the path of the current weapon (straight
 * for the spear and the knives, an arc for the flask, a diagonal out-and-back line for the sickle) is predicted
 * tick by tick against the targets, and a solid tile on the way blocks the throw. A Bellbat is predicted along
 * its drop and wave (a copy of it plays the simulation's own update, with the hero where he is now); every
 * other target is taken where it is now.
 */
import { bossFightRunning, weakSpot, type Boss } from '../sim/boss';
import { enemyEmerging, enemyHittable, type Enemy } from '../sim/enemies';
import { updateBellbat } from '../sim/enemies/bellbat';
import { px } from '../sim/fixed';
import { A } from '../sim/input';
import { T, tileAt, type TileMap } from '../sim/level';
import { isOneWayTile, overlaps, solidOverlap, TILE, type Body, type Rect } from '../sim/physics';
import { heroThrowsInPlay, launchBody, type WeaponKind } from '../sim/projectiles';
import { GRAVITY, MAX_FALL, MAX_HERO_PROJECTILES, SICKLE_LIFE, SICKLE_OUT, WALK } from '../sim/tuning';
import type { World } from '../sim/world';

/** Straight throws (spear, knives) count only for targets up to this far, in sub-units. */
const THROW_RANGE = px(128);
/** Ticks an arc (flask) is predicted for. */
const ARC_TICKS = 90;
/** Targets further away than this from the hero's centre, in sub-units, are not considered. */
const TARGET_RANGE = px(240);
/** The follow-up waits this far, in sub-units, in front of an enemy that becomes hittable shortly. */
const WAIT_RANGE = px(48);
/** The follow-up stands while an awake Bellbat's centre is at most this far ahead of the hero's, in sub-units. */
const BAT_WAIT_RANGE = px(128);
/** In the boss fight, a shockwave this close (free space, in sub-units) makes the hero jump. */
const SHOCKWAVE_JUMP = px(24);

/**
 * The follow-up input for the current tick. `goal` is the x to head for, in sub-units; it is ignored
 * during the boss fight.
 */
export function followUp(w: World, goal: number): number {
  const boss = w.boss;
  const moveBits = boss !== null && bossFightRunning(boss) ? fight(w, boss) : move(w, goal);
  return moveBits | (throwReady(w) && throwHits(w) ? A.Throw : 0);
}

function move(w: World, goal: number): number {
  const h = w.hero;
  const b = h.body;
  if (h.state === 'climb') return h.prevInput & (A.Up | A.Down);
  const dir = goal >= centreX(b) ? 1 : -1;
  const walk = dir === 1 ? A.Right : A.Left;
  if (h.state !== 'stand' && h.state !== 'walk') return walk;
  if (emergingEnemyAhead(w, dir) || awakeBellbat(w, dir)) return 0;
  const nx = b.x + dir * WALK;
  const blocked = solidOverlap(w.map, nx, b.y, b.w, b.h);
  if (blocked && ladderAtCentre(w.map, b)) return A.Up;
  const canJump = (h.prevInput & A.Jump) === 0;
  if (canJump && (blocked || !supported(w.map, nx, b))) return walk | A.Jump;
  return walk;
}

/** On the ground: jump a shockwave that is about to arrive, otherwise turn to the boss and stand. */
function fight(w: World, boss: Boss): number {
  const h = w.hero;
  if (h.state !== 'stand' && h.state !== 'walk' && h.state !== 'crouch') return 0;
  if ((h.prevInput & A.Jump) === 0 && shockwaveArriving(w)) return A.Jump;
  const toBoss = centreX(boss.body) >= centreX(h.body) ? 1 : -1;
  if (h.facing !== toBoss) return toBoss === 1 ? A.Right : A.Left;
  return 0;
}

/** A shockwave at the hero's feet that runs towards him and is at most SHOCKWAVE_JUMP away. */
function shockwaveArriving(w: World): boolean {
  const b = w.hero.body;
  for (let i = 0; i < w.projectiles.length; i++) {
    const p = w.projectiles[i];
    if (p.kind !== 'shockwave' || !overlapsY(p.body, b.y, b.h)) continue;
    const dir = p.body.vx > 0 ? -1 : 1;
    const gap = gapAhead(b, p.body, dir);
    if (gap >= 0 && gap <= SHOCKWAVE_JUMP) return true;
  }
  return false;
}

/** A Throw pressed now would throw: a new press, no cooldown left this tick, below the limit. */
function throwReady(w: World): boolean {
  const h = w.hero;
  if ((h.prevInput & A.Throw) !== 0 || h.throwCooldown > 1) return false;
  if (h.state === 'climb' || h.state === 'hurt' || h.state === 'dead') return false;
  return heroThrowsInPlay(w) < MAX_HERO_PROJECTILES;
}

/** Hittable enemies near the hero: a throw that touches one hurts it. */
function enemyTargets(w: World): Enemy[] {
  const cx = centreX(w.hero.body);
  const out: Enemy[] = [];
  for (let i = 0; i < w.enemies.length; i++) {
    const e = w.enemies[i];
    if (enemyHittable(e) && Math.abs(centreX(e.body) - cx) <= TARGET_RANGE) out.push(e);
  }
  return out;
}

/**
 * The bodies of `enemies` tick by tick from now, as far as the bot can tell: `next()` moves them one tick.
 * A Bellbat is a copy that plays the simulation's update (it only reads the world); the others stand still.
 */
function enemyFutures(w: World, enemies: readonly Enemy[]): { bodies: Rect[]; next: () => void } {
  const bats = enemies.map((e) => (e.kind === 'bellbat' ? structuredClone(e) : null));
  const bodies: Rect[] = enemies.map((e, i) => bats[i]?.body ?? e.body);
  return {
    bodies,
    next: () => {
      for (const bat of bats) if (bat !== null) updateBellbat(w, bat);
    },
  };
}

/** The boss while it can be hurt: a throw that first touches its body at the weak spot's height hurts it. */
function bossTarget(w: World): { body: Rect; weak: Rect } | null {
  const boss = w.boss;
  if (boss === null || !bossFightRunning(boss) || boss.state === 'intro') return null;
  return { body: boss.body, weak: weakSpot(boss) };
}

/** The current weapon thrown now would hurt a target on its predicted path before a solid tile. */
function throwHits(w: World): boolean {
  const enemies = enemyTargets(w);
  const boss = bossTarget(w);
  if (enemies.length === 0 && boss === null) return false;
  return pathHits(w.map, launchBody(w.hero, w.weapon), w.weapon, enemyFutures(w, enemies), boss);
}

function pathHits(
  map: TileMap,
  start: Body,
  kind: WeaponKind,
  enemies: { bodies: readonly Rect[]; next: () => void },
  boss: { body: Rect; weak: Rect } | null,
): boolean {
  const p: Rect = { x: start.x, y: start.y, w: start.w, h: start.h };
  const straight = kind === 'spear' || kind === 'golden' || kind === 'knives';
  const gravity = kind === 'flask' ? GRAVITY : 0;
  let vx = start.vx;
  let vy = start.vy;
  const ticks = straight ? Math.ceil(THROW_RANGE / Math.abs(start.vx)) : kind === 'sickle' ? SICKLE_LIFE : ARC_TICKS;
  // In the tick of the throw the enemies move after the hero, before the new projectile is judged.
  enemies.next();
  for (let t = 0; t <= ticks; t++) {
    if (t > 0) {
      vy = Math.min(vy + gravity, MAX_FALL);
      p.x += vx;
      p.y += vy;
      // The sickle turns and comes back along the same line.
      if (kind === 'sickle' && t === SICKLE_OUT) {
        vx = -vx;
        vy = -vy;
      }
      // As in a tick of the simulation: the projectiles move, then the enemies.
      enemies.next();
    }
    if (p.y + p.h > 0 && solidOverlap(map, p.x, Math.max(p.y, 0), p.w, p.h - Math.max(0, -p.y))) return false;
    for (let i = 0; i < enemies.bodies.length; i++) if (overlaps(p, enemies.bodies[i])) return true;
    if (boss !== null && overlaps(p, boss.body)) return overlapsY(p, boss.weak.y, boss.weak.h);
  }
  return false;
}

/** An enemy at the hero's height, at most WAIT_RANGE ahead, that becomes hittable shortly. */
function emergingEnemyAhead(w: World, dir: 1 | -1): boolean {
  const b = w.hero.body;
  for (let i = 0; i < w.enemies.length; i++) {
    const e = w.enemies[i];
    if (!enemyEmerging(e) || !overlapsY(e.body, b.y, b.h)) continue;
    const gap = gapAhead(b, e.body, dir);
    if (gap >= 0 && gap <= WAIT_RANGE) return true;
  }
  return false;
}

/**
 * A Bellbat that has woken (dropping or swooping) with its centre at most BAT_WAIT_RANGE from the hero's:
 * ahead in `dir`, or on either side for 0.
 */
function awakeBellbat(w: World, dir: 1 | -1 | 0): boolean {
  const cx = centreX(w.hero.body);
  for (let i = 0; i < w.enemies.length; i++) {
    const e = w.enemies[i];
    if (e.kind !== 'bellbat' || (e.state !== 'drop' && e.state !== 'swoop') || !enemyHittable(e)) continue;
    const dx = centreX(e.body) - cx;
    const ahead = dir === 0 ? Math.abs(dx) : dx * dir;
    if (ahead >= 0 && ahead <= BAT_WAIT_RANGE) return true;
  }
  return false;
}

/** Free space between `b` and `other` in direction `dir`, in sub-units; negative when they overlap. */
function gapAhead(b: Rect, other: Rect, dir: 1 | -1): number {
  return dir === 1 ? other.x - (b.x + b.w) : b.x - (other.x + other.w);
}

function overlapsY(b: Rect, y: number, h: number): boolean {
  return b.y < y + h && y < b.y + b.h;
}

/** A solid or one-way tile right below the feet of `b` moved to `x`. Off a tile top, assume yes. */
function supported(map: TileMap, x: number, b: Body): boolean {
  const feet = b.y + b.h;
  if (feet % TILE !== 0) return true;
  const ty = feet / TILE;
  const last = Math.floor((x + b.w - 1) / TILE);
  for (let tx = Math.floor(x / TILE); tx <= last; tx++) {
    if (tileAt(map, tx, ty) === T.Solid || isOneWayTile(map, tx, ty)) return true;
  }
  return false;
}

function ladderAtCentre(map: TileMap, b: Body): boolean {
  return tileAt(map, Math.floor(centreX(b) / TILE), Math.floor((b.y + (b.h >> 1)) / TILE)) === T.Ladder;
}

export function centreX(b: Rect): number {
  return b.x + (b.w >> 1);
}

/**
 * The hero stood still in the last tick: on the ground (also walking against a wall; `xBefore` is his
 * x before the tick), or on a ladder without climbing. The boss intro, when he cannot move, does not
 * count, and neither does waiting for an awake Bellbat nearby to swoop down onto the throwing line.
 */
export function idle(w: World, xBefore: number): boolean {
  const h = w.hero;
  if (w.boss !== null && w.boss.state === 'intro') return false;
  if (awakeBellbat(w, 0)) return false;
  if (h.state === 'walk') return h.body.x === xBefore;
  return h.state === 'stand' || h.state === 'crouch' || (h.state === 'climb' && h.body.vy === 0);
}
