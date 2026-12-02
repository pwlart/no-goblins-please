import { hurtHero } from '../damage';
import { px } from '../fixed';
import { TILE, overlaps, type Body } from '../physics';
import type { Projectile } from '../projectiles';
import {
  CENSER_CLOSED,
  CENSER_CLOSING,
  CENSER_EMBER_INTERVAL,
  CENSER_H,
  CENSER_HP,
  CENSER_OPEN,
  CENSER_OPENING,
  CENSER_RANGE,
  CENSER_W,
  EMBER_FLIGHT,
  EMBER_MAX_VX,
  EMBER_SIZE,
  EMBER_VY,
} from '../tuning';
import type { World } from '../world';
import type { Enemy } from './index';

const W_SUB = px(CENSER_W);
const H_SUB = px(CENSER_H);
const EMBER_SUB = px(EMBER_SIZE);

const heroCentreX = (w: World): number => w.hero.body.x + (w.hero.body.w >> 1);
const centreX = (e: Enemy): number => e.body.x + (e.body.w >> 1);

/** A Censer standing on tile (tx, ty), centred, in `closed` with a full timer. */
export function createCenser(id: number, tx: number, ty: number, placed: number): Enemy {
  const body: Body = {
    x: tx * TILE + ((TILE - W_SUB) >> 1),
    y: (ty + 1) * TILE - H_SUB,
    w: W_SUB,
    h: H_SUB,
    vx: 0,
    vy: 0,
    onGround: true,
    onLadder: false,
  };
  return { id, kind: 'censer', body, dir: 1, state: 'closed', timer: CENSER_CLOSED, hp: CENSER_HP, spawner: -1, placed, originY: body.y, flash: 0, aux: [] };
}

/**
 * Cycles closed (CENSER_CLOSED ticks), opening, open, closing. The cycle only runs while the hero
 * is within CENSER_RANGE px horizontally; when he leaves, the Censer shuts and starts over from a
 * full `closed` once he is back. While open it lobs an ember when it opens and then every
 * CENSER_EMBER_INTERVAL ticks. Never removed.
 */
export function updateCenser(w: World, e: Enemy): boolean {
  const dx = heroCentreX(w) - centreX(e);
  if (Math.abs(dx) > px(CENSER_RANGE)) {
    e.state = 'closed';
    e.timer = CENSER_CLOSED;
    return true;
  }
  if (dx !== 0) e.dir = dx > 0 ? 1 : -1;
  if (e.state === 'open' && (CENSER_OPEN - e.timer) % CENSER_EMBER_INTERVAL === 0) lobEmber(w, e, dx);
  if (--e.timer > 0) return true;
  switch (e.state) {
    case 'closed':
      e.state = 'opening';
      e.timer = CENSER_OPENING;
      break;
    case 'opening':
      e.state = 'open';
      e.timer = CENSER_OPEN;
      break;
    case 'open':
      e.state = 'closing';
      e.timer = CENSER_CLOSING;
      break;
    default:
      e.state = 'closed';
      e.timer = CENSER_CLOSED;
  }
  return true;
}

/** Only an open Censer takes damage; hits in every other phase are blocked. */
export function censerVulnerable(e: Enemy): boolean {
  return e.state === 'open';
}

/** An ember from the top centre of the Censer, aimed at the hero's current x. `dx` in sub-units. */
function lobEmber(w: World, e: Enemy, dx: number): void {
  const vx = Math.max(-EMBER_MAX_VX, Math.min(EMBER_MAX_VX, Math.trunc(dx / EMBER_FLIGHT)));
  const body: Body = {
    x: centreX(e) - (EMBER_SUB >> 1),
    y: e.body.y,
    w: EMBER_SUB,
    h: EMBER_SUB,
    vx,
    vy: EMBER_VY,
    onGround: false,
    onLadder: false,
  };
  const id = w.nextId++;
  w.projectiles.push({ id, kind: 'ember', body, dir: vx < 0 ? -1 : 1, state: 'fly', timer: 0, owner: 'enemy', volley: id, hits: [] });
}

/** Embers that overlap the hero hurt him and are gone. */
export function embersTouchHero(w: World): void {
  const kept: Projectile[] = [];
  for (let i = 0; i < w.projectiles.length; i++) {
    const p = w.projectiles[i];
    if (p.kind === 'ember' && w.mode === 'play' && overlaps(p.body, w.hero.body)) {
      hurtHero(w, p.body.x + (p.body.w >> 1));
    } else {
      kept.push(p);
    }
  }
  w.projectiles = kept;
}
