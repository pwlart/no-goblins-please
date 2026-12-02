import { hurtHero } from '../damage';
import { px } from '../fixed';
import { chestLineY } from '../projectiles';
import { TILE, type Body } from '../physics';
import { isin } from '../trig';
import {
  BELL_SWARM,
  BELL_SWARM_DESCENT,
  BELL_SWARM_PHASE,
  BELL_SWARM_TURN,
  BELL_SWARM_SPREAD,
  BELLBAT_DESPAWN,
  BELLBAT_DROP,
  BELLBAT_H,
  BELLBAT_HP,
  BELLBAT_PASS_PHASE_TICKS,
  BELLBAT_PHASE_TICKS,
  BELLBAT_SPEED,
  BELLBAT_SWING,
  BELLBAT_SWOOP_PHASE,
  BELLBAT_TRIGGER,
  BELLBAT_W,
} from '../tuning';
import type { World } from '../world';
import type { Enemy } from './index';

/** Layout of `Enemy.aux` for a Bellbat (empty while it hangs). */
const DROP_FROM = 0; // hanging height the drop starts from, sub-units
/** A swarm bat of a bell carries the bell's prop id + 1 here (0 or absent: not a swarm bat). */
export const SWARM_OF = 1;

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
 * A Bellbat the boss summons at the top of tile (tx, ty): it flies one `pass` in the direction of the
 * hero's side at this moment.
 */
export function createSummonedBellbat(w: World, id: number, tx: number, ty: number): Enemy {
  const e = createBellbat(id, tx, ty, -1);
  e.state = 'pass';
  e.dir = heroCentreX(w) >= centreX(e) ? 1 : -1;
  return e;
}

/** A bat of a bell's swarm: awake, no spawner, no placement, never despawns. */
export function isSwarmBat(e: Enemy): boolean {
  return e.kind === 'bellbat' && e.aux.length > SWARM_OF && e.aux[SWARM_OF] > 0;
}

/**
 * Bat number `i` of the swarm of the bell with prop id `bell`, released at (`cx`, `cy`) (sub-units): awake in
 * `swoop`, spread sideways and along its wave, flying towards the hero's side. It sinks from the bell to its
 * wave (see `updateBellbat`). The wave's lowest point is `waveY`, a throwing line fixed by the bell, not by
 * where the hero happens to be when the thirteenth toll comes.
 */
export function createSwarmBellbat(w: World, id: number, cx: number, cy: number, i: number, bell: number, waveY: number): Enemy {
  const e = createBellbat(id, 0, 0, -1);
  e.body.x = cx - (W_SUB >> 1) + (((2 * i - (BELL_SWARM - 1)) * px(BELL_SWARM_SPREAD)) >> 1);
  e.body.y = cy - (H_SUB >> 1);
  e.state = 'swoop';
  e.dir = heroCentreX(w) >= centreX(e) ? 1 : -1;
  e.timer = i * BELL_SWARM_PHASE;
  e.originY = waveY - (H_SUB >> 1) - 256 * BELLBAT_SWING;
  e.aux = [0, bell + 1];
  return e;
}

/**
 * Hangs still until the hero is within BELLBAT_TRIGGER px horizontally. Then it drops straight down
 * for BELLBAT_DROP ticks to the lowest point of its wave, which puts its centre on the hero's throwing
 * line (measured as it wakes), and from there it swoops for good: BELLBAT_SPEED towards the hero's
 * current side, and a vertical swing of `isin(phase) * BELLBAT_SWING` sub-units around `originY`. The
 * swoop's phase starts at BELLBAT_SWOOP_PHASE (the lowest point, where the drop ended) and advances
 * every BELLBAT_PHASE_TICKS ticks; `timer` counts the swoop ticks. It ignores tiles. Returns false when
 * it is more than BELLBAT_DESPAWN px from the hero.
 *
 * A summoned Bellbat (`pass`) swings from phase 0 around its start height without a drop, keeps its
 * direction, and is gone once its body has left the boss arena.
 */
export function updateBellbat(w: World, e: Enemy): boolean {
  const b = e.body;
  const dx = heroCentreX(w) - centreX(e);
  if (e.state === 'hang') {
    if (Math.abs(dx) > px(BELLBAT_TRIGGER)) return true;
    // The wave is centred so that its lowest point (isin === 256) puts the body on the throwing line.
    e.aux[DROP_FROM] = b.y;
    e.originY = chestLineY(w.hero) - (H_SUB >> 1) - 256 * BELLBAT_SWING;
    e.state = 'drop';
    e.timer = 0;
  }
  if (e.state === 'drop' && e.timer >= BELLBAT_DROP) {
    e.state = 'swoop';
    e.timer = 0;
  }
  if (e.state === 'drop') {
    e.timer++;
    const from = e.aux[DROP_FROM];
    const to = e.originY + isin(BELLBAT_SWOOP_PHASE) * BELLBAT_SWING;
    const y = from + Math.trunc(((to - from) * e.timer) / BELLBAT_DROP);
    b.vx = 0;
    b.vy = y - b.y;
    b.y = y;
    return Math.abs(centreX(e) - heroCentreX(w)) <= px(BELLBAT_DESPAWN);
  }
  // A swarm bat flies on past the hero and turns only BELL_SWARM_TURN px beyond him, so the six cannot pile up on his head
  // where no thrown weapon reaches them; they cross his throwing line in a stream instead.
  const turn = isSwarmBat(e) ? px(BELL_SWARM_TURN) : 0;
  if (e.state === 'swoop' && Math.abs(dx) > turn) e.dir = dx > 0 ? 1 : -1;
  b.vx = e.dir * BELLBAT_SPEED;
  b.x += b.vx;
  const phase =
    e.state === 'pass' ? Math.floor(e.timer / BELLBAT_PASS_PHASE_TICKS) : BELLBAT_SWOOP_PHASE + Math.floor(e.timer / BELLBAT_PHASE_TICKS);
  let y = e.originY + isin(phase) * BELLBAT_SWING;
  const swarm = isSwarmBat(e);
  // A swarm bat sinks from the bell to its wave instead of jumping there.
  if (swarm) y = b.y + Math.max(-BELL_SWARM_DESCENT, Math.min(BELL_SWARM_DESCENT, y - b.y));
  b.vy = y - b.y;
  b.y = y;
  e.timer++;
  if (swarm) return true;
  const arena = w.boss?.arena;
  if (e.state === 'pass' && arena !== undefined) return b.x + b.w > arena.left && b.x < arena.right;
  return Math.abs(centreX(e) - heroCentreX(w)) <= px(BELLBAT_DESPAWN);
}

export function touchBellbat(w: World, e: Enemy): void {
  hurtHero(w, centreX(e));
}
