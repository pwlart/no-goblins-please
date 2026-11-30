import { hurtHero } from '../damage';
import { px } from '../fixed';
import { TILE, type Body } from '../physics';
import { isin } from '../trig';
import {
  BELLBAT_DESPAWN,
  BELLBAT_H,
  BELLBAT_HP,
  BELLBAT_PHASE_TICKS,
  BELLBAT_SPEED,
  BELLBAT_SWING,
  BELLBAT_TRIGGER,
  BELLBAT_W,
} from '../tuning';
import type { World } from '../world';
import type { Enemy } from './index';

const W_SUB = px(BELLBAT_W);
const H_SUB = px(BELLBAT_H);

const heroCentreX = (w: World): number => w.hero.body.x + (w.hero.body.w >> 1);
const centreX = (e: Enemy): number => e.body.x + (e.body.w >> 1);

/** A Bellbat hanging from the ceiling of tile (tx, ty), centred horizontally. */
export function createBellbat(id: number, tx: number, ty: number, placed: number): Enemy {
  const body: Body = {
    x: tx * TILE + ((TILE - W_SUB) >> 1),
    y: ty * TILE,
    w: W_SUB,
    h: H_SUB,
    vx: 0,
    vy: 0,
    onGround: false,
    onLadder: false,
  };
  return { id, kind: 'bellbat', body, dir: 1, state: 'hang', timer: 0, hp: BELLBAT_HP, spawner: -1, placed, originY: body.y, flash: 0, aux: [] };
}

/**
 * Hangs still until the hero is within BELLBAT_TRIGGER px horizontally; from then on it swoops for
 * good: BELLBAT_SPEED towards the hero's current side, and a vertical swing of
 * `isin(phase) * BELLBAT_SWING` sub-units around its start height (phase advances every
 * BELLBAT_PHASE_TICKS ticks, `timer` counts the swoop ticks). It ignores tiles. Returns false when
 * it is more than BELLBAT_DESPAWN px from the hero.
 */
export function updateBellbat(w: World, e: Enemy): boolean {
  const b = e.body;
  const dx = heroCentreX(w) - centreX(e);
  if (e.state === 'hang') {
    if (Math.abs(dx) > px(BELLBAT_TRIGGER)) return true;
    e.state = 'swoop';
    e.timer = 0;
  }
  if (dx !== 0) e.dir = dx > 0 ? 1 : -1;
  b.vx = e.dir * BELLBAT_SPEED;
  b.x += b.vx;
  const y = e.originY + isin(Math.floor(e.timer / BELLBAT_PHASE_TICKS)) * BELLBAT_SWING;
  b.vy = y - b.y;
  b.y = y;
  e.timer++;
  return Math.abs(centreX(e) - heroCentreX(w)) <= px(BELLBAT_DESPAWN);
}

export function touchBellbat(w: World, e: Enemy): void {
  hurtHero(w, centreX(e));
}
