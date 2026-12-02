import { hurtHero } from '../damage';
import { px } from '../fixed';
import { TILE, type Body } from '../physics';
import { inFlight, type Projectile } from '../projectiles';
import { nextInt } from '../rng';
import {
  FIEND_DAZED,
  FIEND_DIVE_MIN,
  FIEND_DIVE_SPEED,
  FIEND_DIVE_SPREAD,
  FIEND_DIVE_TICKS,
  FIEND_DODGE_COOLDOWN,
  FIEND_DODGE_RANGE,
  FIEND_DODGE_SPEED,
  FIEND_DODGE_TICKS,
  FIEND_H,
  FIEND_HOVER_ABOVE,
  FIEND_HOVER_BESIDE,
  FIEND_HOVER_SPEED,
  FIEND_HP,
  FIEND_PERCH_RANGE,
  FIEND_W,
  FIEND_WINDUP,
} from '../tuning';
import type { World } from '../world';
import type { Enemy } from './index';

/** Layout of `Enemy.aux` for a Fiend. */
const DIVE_IN = 0; // ticks of hovering left until the next windup
const DODGE_CD = 1; // ticks until another dodge may start
const TARGET_X = 2; // dive target (hero centre at windup start), sub-units
const TARGET_Y = 3;
const VX = 4; // dive or dodge velocity
const VY = 5;

const W_SUB = px(FIEND_W);
const H_SUB = px(FIEND_H);

const centreX = (b: Body): number => b.x + (b.w >> 1);
const centreY = (b: Body): number => b.y + (b.h >> 1);

/** A Fiend perched on tile (tx, ty), centred, standing on the tile's bottom edge. */
export function createFiend(id: number, tx: number, ty: number, placed: number): Enemy {
  const body: Body = {
    x: tx * TILE + ((TILE - W_SUB) >> 1),
    y: (ty + 1) * TILE - H_SUB,
    w: W_SUB,
    h: H_SUB,
    vx: 0,
    vy: 0,
    onGround: false,
    onLadder: false,
  };
  return {
    id,
    kind: 'fiend',
    body,
    dir: 1,
    state: 'perch',
    timer: 0,
    hp: FIEND_HP,
    spawner: -1,
    placed,
    originY: body.y,
    flash: 0,
    aux: [0, 0, 0, 0, 0, 0],
  };
}

const clamp = (v: number, lim: number): number => (v > lim ? lim : v < -lim ? -lim : v);

/** Moves by (dx, dy), at most `speed` on each axis, and records the velocity. */
function moveBy(e: Enemy, dx: number, dy: number, speed: number): void {
  const b = e.body;
  b.vx = clamp(dx, speed);
  b.vy = clamp(dy, speed);
  b.x += b.vx;
  b.y += b.vy;
}

function drawDiveCountdown(w: World, e: Enemy): void {
  e.aux[DIVE_IN] = FIEND_DIVE_MIN + nextInt(w.rng, FIEND_DIVE_SPREAD);
}

/** A hero projectile in flight within FIEND_DODGE_RANGE px (Chebyshev, centres) and moving towards the Fiend's centre. */
function approachingProjectile(w: World, e: Enemy): Projectile | null {
  const cx = centreX(e.body);
  const cy = centreY(e.body);
  const range = px(FIEND_DODGE_RANGE);
  for (let i = 0; i < w.projectiles.length; i++) {
    const p = w.projectiles[i];
    if (p.owner !== 'hero' || !inFlight(p)) continue;
    const dx = cx - centreX(p.body);
    if (Math.abs(dx) > range || Math.abs(cy - centreY(p.body)) > range) continue;
    if (dx * p.body.vx > 0) return p;
  }
  return null;
}

/** Up when the projectile is at or below the Fiend's centre, otherwise horizontally away from it. */
function startDodge(e: Enemy, p: Projectile): void {
  const cx = centreX(e.body);
  const pcx = centreX(p.body);
  e.state = 'dodge';
  e.timer = FIEND_DODGE_TICKS;
  e.aux[DODGE_CD] = FIEND_DODGE_COOLDOWN;
  if (centreY(p.body) >= centreY(e.body)) {
    e.aux[VX] = 0;
    e.aux[VY] = -FIEND_DODGE_SPEED;
  } else {
    const away = cx === pcx ? e.dir : cx > pcx ? 1 : -1;
    e.aux[VX] = away * FIEND_DODGE_SPEED;
    e.aux[VY] = 0;
  }
}

/** Chebyshev-normalised velocity: the larger of |dx|, |dy| becomes `speed`. */
function diveVelocity(dx: number, dy: number, speed: number): [number, number] {
  const m = Math.max(Math.abs(dx), Math.abs(dy));
  if (m === 0) return [0, 0];
  return [Math.trunc((dx * speed) / m), Math.trunc((dy * speed) / m)];
}

/**
 * `perch`: still until the hero is within FIEND_PERCH_RANGE px horizontally. `hover`: flies
 * towards a point whose centre is FIEND_HOVER_ABOVE px above the hero's top and FIEND_HOVER_BESIDE
 * px beside his centre, on the side the Fiend is on, at most FIEND_HOVER_SPEED per axis; after a
 * countdown of FIEND_DIVE_MIN + nextInt(FIEND_DIVE_SPREAD) hover ticks it winds up. `dodge`: from
 * hover or recover, away from an approaching hero projectile (at most one dodge per
 * FIEND_DODGE_COOLDOWN ticks), then back to hover. `windup`: still for FIEND_WINDUP ticks; the hero's
 * centre at its start is the dive target. `dive`: straight at the target at FIEND_DIVE_SPEED
 * (Chebyshev-normalised) for up to FIEND_DIVE_TICKS ticks, or until a step reaches the target.
 * `dazed`: still and hittable for FIEND_DAZED ticks after a dive, no dodging. `recover`: one tick of hover movement, then `hover`. Ignores tiles; never removed.
 */
export function updateFiend(w: World, e: Enemy): boolean {
  const b = e.body;
  const h = w.hero.body;
  const cx = centreX(b);
  const cy = centreY(b);
  b.vx = 0;
  b.vy = 0;
  if (e.aux[DODGE_CD] > 0) e.aux[DODGE_CD]--;

  if (e.state === 'perch') {
    if (Math.abs(centreX(h) - cx) > px(FIEND_PERCH_RANGE)) return true;
    e.state = 'hover';
    drawDiveCountdown(w, e);
  }

  if ((e.state === 'hover' || e.state === 'recover') && e.aux[DODGE_CD] === 0) {
    const p = approachingProjectile(w, e);
    if (p) startDodge(e, p);
  }

  switch (e.state) {
    case 'dodge':
      moveBy(e, e.aux[VX], e.aux[VY], FIEND_DODGE_SPEED);
      if (--e.timer <= 0) e.state = 'hover';
      break;
    case 'windup':
      if (--e.timer <= 0) {
        const [vx, vy] = diveVelocity(e.aux[TARGET_X] - cx, e.aux[TARGET_Y] - cy, FIEND_DIVE_SPEED);
        e.aux[VX] = vx;
        e.aux[VY] = vy;
        e.state = 'dive';
        e.timer = FIEND_DIVE_TICKS;
      }
      break;
    case 'dive': {
      const rx = e.aux[TARGET_X] - cx;
      const ry = e.aux[TARGET_Y] - cy;
      if (Math.max(Math.abs(rx), Math.abs(ry)) <= FIEND_DIVE_SPEED) {
        moveBy(e, rx, ry, FIEND_DIVE_SPEED);
        e.state = 'dazed';
        e.timer = FIEND_DAZED;
      } else {
        moveBy(e, e.aux[VX], e.aux[VY], FIEND_DIVE_SPEED);
        if (--e.timer <= 0) {
          e.state = 'dazed';
          e.timer = FIEND_DAZED;
        }
      }
      break;
    }
    case 'dazed':
      if (--e.timer <= 0) {
        e.state = 'recover';
        drawDiveCountdown(w, e);
      }
      break;
    default: {
      // hover and recover
      if (cx !== centreX(h)) e.dir = cx > centreX(h) ? 1 : -1;
      moveBy(e, centreX(h) + e.dir * px(FIEND_HOVER_BESIDE) - cx, h.y - px(FIEND_HOVER_ABOVE) - cy, FIEND_HOVER_SPEED);
      if (e.state === 'recover') {
        e.state = 'hover';
      } else if (--e.aux[DIVE_IN] <= 0) {
        e.state = 'windup';
        e.timer = FIEND_WINDUP;
        e.aux[TARGET_X] = centreX(h);
        e.aux[TARGET_Y] = centreY(h);
      }
    }
  }
  return true;
}

export function touchFiend(w: World, e: Enemy): void {
  hurtHero(w, centreX(e.body));
}
