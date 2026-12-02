import type { Hero } from '../sim/hero';
import type { SimEvent } from '../sim/events';
import type { Body } from '../sim/physics';
import { toPx } from '../sim/fixed';
import type { SheetMeta } from './sprites';

/** Which hero animation plays, since which world tick, and which sheet it is read from. */
export interface HeroAnimState {
  name: string;
  /** World tick at which the animation started. Frames are `animFrame(anim, tick - startTick)`. */
  startTick: number;
  variant: 'armour' | 'shirt';
}

export const INITIAL_HERO_ANIM: HeroAnimState = { name: 'idle', startTick: 0, variant: 'armour' };

/** Length of the throw animations in ticks when the sheet does not say (3 frames at 15 fps, 2 at 12 fps). */
const THROW_TICKS: Record<string, number> = { throw: 12, 'crouch-throw': 10 };

function isThrow(name: string): boolean {
  return name === 'throw' || name === 'crouch-throw';
}

/** Animation the hero's state asks for, before any throw overlay. */
function stateAnimation(h: Hero): string {
  switch (h.state) {
    case 'walk':
      return 'run';
    case 'jump':
    case 'fall':
      return h.body.vy < 0 ? 'jump-up' : 'jump-down';
    case 'crouch':
      return 'crouch';
    case 'climb':
      return 'climb';
    case 'hurt':
      return 'hurt';
    case 'dead':
      return 'death';
    default:
      return 'idle';
  }
}

/** Ticks a throw animation runs, from the sheet when it describes it. */
function throwTicks(name: string, meta?: SheetMeta): number {
  const a = meta?.animations[name];
  return a ? Math.ceil((a.frames.length * 60) / a.fps) : THROW_TICKS[name];
}

/**
 * The hero animation after one tick. Call once per simulation tick, with that tick's events and the
 * world tick, so frames stay tied to simulation time.
 *  - A `throw` event plays `throw` (`crouch-throw` while crouching) for its duration, then the state's animation returns.
 *  - Climbing frames only advance while the hero moves: the start tick is pushed back while he hangs still.
 *  - The sheet follows `armour`; a dead hero always uses the shirt (the armour is gone by then).
 */
export function heroAnimation(
  h: Hero,
  events: SimEvent[],
  prev: HeroAnimState,
  tick: number,
  meta?: SheetMeta,
): HeroAnimState {
  const variant = h.state === 'dead' || h.armour <= 0 ? 'shirt' : 'armour';
  const base = stateAnimation(h);
  const canThrow = h.state !== 'climb' && h.state !== 'hurt' && h.state !== 'dead';

  if (canThrow && events.some((e) => e.type === 'throw')) {
    return { name: h.state === 'crouch' ? 'crouch-throw' : 'throw', startTick: tick, variant };
  }
  if (canThrow && isThrow(prev.name) && tick - prev.startTick < throwTicks(prev.name, meta)) {
    return { name: prev.name, startTick: prev.startTick, variant };
  }
  if (base !== prev.name) return { name: base, startTick: tick, variant };
  if (base === 'climb' && h.body.vy === 0) return { name: base, startTick: prev.startTick + 1, variant };
  return { name: base, startTick: prev.startTick, variant };
}

/**
 * Top left of the sprite cell in layer pixels: the sheet's anchor sits on the bottom centre of the
 * body. Facing left mirrors the cell around that anchor point. `density` is the layer pixels per
 * world pixel; `scale` enlarges a sheet drawn for the lower density (1 when the sheet matches).
 */
export function heroSpriteOrigin(
  meta: SheetMeta,
  body: Body,
  facing: 1 | -1,
  density = 1,
  scale = 1,
): { x: number; y: number } {
  const ax = toPx(body.x + (body.w >> 1)) * density;
  const ay = toPx(body.y + body.h) * density;
  const anchorX = (facing === 1 ? meta.anchor[0] : meta.cell[0] - meta.anchor[0]) * scale;
  return { x: ax - anchorX, y: ay - meta.anchor[1] * scale };
}
