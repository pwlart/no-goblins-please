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

/** One tick of the hero as the renderer saw it, kept for the mirror (render side only). */
export interface HeroSnap {
  tick: number;
  /** The animation playing, the tick it started and the sheet it is read from. */
  name: string;
  startTick: number;
  variant: 'armour' | 'shirt';
  facing: 1 | -1;
  /** World px: the middle of his body and his feet. */
  x: number;
  y: number;
}

/** How many ticks of the hero the trail keeps (the mirror looks back 12). */
export const TRAIL_LENGTH = 16;
/** The mirror shows the hero this many ticks late. */
export const MIRROR_DELAY = 12;

/**
 * Adds the hero of `tick` to `trail` (oldest first, at most `TRAIL_LENGTH` entries). A tick seen twice
 * replaces its entry; a tick that lies before the last one (a new world, a rewound clock) starts the trail over.
 */
export function recordHeroFrame(trail: HeroSnap[], h: Hero, anim: HeroAnimState, tick: number): void {
  const snap: HeroSnap = {
    tick,
    name: anim.name,
    startTick: anim.startTick,
    variant: anim.variant,
    facing: h.facing,
    x: toPx(h.body.x + (h.body.w >> 1)),
    y: toPx(h.body.y + h.body.h),
  };
  const last = trail[trail.length - 1];
  if (last && tick < last.tick) trail.length = 0;
  else if (last && tick === last.tick) trail.pop();
  trail.push(snap);
  if (trail.length > TRAIL_LENGTH) trail.shift();
}

/**
 * The hero as the mirror shows him: the newest entry of `trail` that is at least `delayTicks` older than
 * the latest, turned the other way round (his facing flipped). Null while the trail does not reach back that far.
 */
export function mirrorFrame(trail: readonly HeroSnap[], delayTicks = MIRROR_DELAY): HeroSnap | null {
  const latest = trail[trail.length - 1];
  if (!latest) return null;
  for (let i = trail.length - 1; i >= 0; i--) {
    if (trail[i].tick <= latest.tick - delayTicks) return { ...trail[i], facing: trail[i].facing === 1 ? -1 : 1 };
  }
  return null;
}

/** The hero swings his weapon after this many ticks standing still with no input (10 s), and again every so many. Render only. */
export const IMPATIENCE_TICKS = 600;

/** What the renderer counts of the hero's waiting. */
export interface ImpatienceMemory {
  /** Ticks standing with no button held. */
  still: number;
  /** The tick the latest swing began; -Infinity before the first. */
  swingStart: number;
}

export function createImpatience(): ImpatienceMemory {
  return { still: 0, swingStart: -Infinity };
}

/**
 * Counts one tick of the hero's waiting: it grows while he stands with no button held, and the impatient swing starts on every
 * `IMPATIENCE_TICKS`th tick of it. Any button or any other state starts the count over (and ends a swing). Call once per tick.
 */
export function stepImpatience(m: ImpatienceMemory, h: Hero, tick: number): void {
  if (h.state !== 'stand' || h.prevInput !== 0) {
    m.still = 0;
    m.swingStart = -Infinity;
    return;
  }
  m.still++;
  if (m.still % IMPATIENCE_TICKS === 0) m.swingStart = tick;
}

/**
 * The throw frames of the impatient swing at `tick` (the animation and the ticks into it), or null. It throws nothing: the
 * projectile never exists and the world is not touched.
 */
export function impatientSwing(m: ImpatienceMemory, tick: number, meta?: SheetMeta): { name: 'throw'; elapsed: number } | null {
  const elapsed = tick - m.swingStart;
  return elapsed >= 0 && elapsed < throwTicks('throw', meta) ? { name: 'throw', elapsed } : null;
}
