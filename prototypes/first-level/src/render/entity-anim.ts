import type { Boss, BossState } from '../sim/boss';
import type { Enemy } from '../sim/enemies';
import type { SimEvent } from '../sim/events';
import { toPx } from '../sim/fixed';
import { lureInPlay } from '../sim/projectiles';
import type { World } from '../sim/world';
import type { SheetMeta } from './sprites';
import { FALLBACK_SETS } from './fallback-sprites';

/**
 * Which animation each simulation state plays, one table per kind. The names are the ones of the
 * sheets' JSON files and of the code-drawn fallbacks; a test keeps all three in step.
 */
export const ENEMY_ANIMATIONS: Record<string, Record<string, string>> = {
  hollow: { rise: 'rise', walk: 'walk' },
  bellbat: { hang: 'hang', drop: 'hang', swoop: 'fly', pass: 'fly' },
  censer: { closed: 'closed', opening: 'opening', open: 'open', closing: 'closed' },
  mimic: { sleep: 'sleep', hop: 'hop' },
  guardian: { walk: 'walk' },
  thief: { perch: 'perch', run: 'run' },
  fiend: { perch: 'perch', hover: 'hover', dodge: 'hover', windup: 'windup', dive: 'dive', recover: 'hover', dazed: 'perch' },
};

/** The animation a dying enemy plays, for every kind. */
export const DEATH_ANIMATION = 'die';

/** `null`: nothing is drawn (the boss is gone). A slam is drawn as `slam-windup` until the bell strikes. */
export const BOSS_ANIMATIONS: Record<BossState, string | null> = {
  dormant: 'idle',
  intro: 'idle',
  idle: 'idle',
  slam: 'slam',
  shards: 'throw',
  summon: 'summon',
  stagger: 'stagger',
  dying: 'die',
  dead: null,
  // The Warden stares at the lure: the idle frame, held.
  stare: 'idle',
};

/**
 * Frames before a boss animation's key moment (the bell striking, the shards leaving the hand):
 * the simulation does it on the first tick of the state, so the art starts at that frame. The
 * sheet's `spawnFrame` wins when it has one.
 */
export const BOSS_LEAD_FRAMES: Record<string, number> = { slam: 1, throw: 2 };

export function enemyAnimation(kind: string, state: string): string {
  return ENEMY_ANIMATIONS[kind]?.[state] ?? Object.values(ENEMY_ANIMATIONS[kind] ?? {})[0] ?? 'idle';
}

export function bossAnimation(b: Pick<Boss, 'state' | 'struck'>): string | null {
  if (b.state === 'slam' && !b.struck) return 'slam-windup';
  return BOSS_ANIMATIONS[b.state];
}

/** What the renderer remembers of one enemy between ticks. Positions in sub-units. */
interface Tracked {
  kind: string;
  anim: string;
  start: number;
  dir: 1 | -1;
  /** Bottom centre of the body. */
  x: number;
  y: number;
  h: number;
}

/** A dying enemy: the death animation plays once at its last position. */
export interface Corpse {
  kind: string;
  dir: 1 | -1;
  /** Bottom centre, sub-units. */
  x: number;
  y: number;
  start: number;
  ticks: number;
  /** How long it stays when longer than its death animation (a Hollow stays for its goblin). */
  linger?: number;
  /** World x of the view edge the goblin comes from, fixed at the first frame the renderer draws the corpse (render only). */
  edgeX?: number;
}

/**
 * The goblin that drags a dead Hollow away (a nod to the thing that does so in a famous old adventure's graveyard). Render only:
 * it comes in from the nearer screen edge and takes the corpse out of the view again. Ticks after the death:
 */
/** The goblin steps in at the screen edge this many ticks after the death (within 20). */
export const GOBLIN_ENTER = 16;
/** It walks to the corpse in this many ticks (a hurry, so about 3 px per tick from the screen edge). */
export const GOBLIN_WALK = 40;
/** And drags it to the edge and out of the view in this many (about 90). */
export const GOBLIN_DRAG = 90;
export const GOBLIN_END = GOBLIN_ENTER + GOBLIN_WALK + GOBLIN_DRAG;
/** How far beyond the screen edge the goblin starts and the corpse ends, world px. */
const GOBLIN_MARGIN = 16;
/** The goblin stands this far from the corpse on the side of the edge, world px. */
const GOBLIN_GRAB = 10;

/** Where the goblin stands (world px, bottom centre), its animation frame (0 to 3) and where it has the corpse, or null while it is not there. */
export interface GoblinDrag {
  x: number;
  frame: number;
  corpseX: number;
  /** The way it faces: towards the corpse when it comes, towards the edge when it drags. */
  dir: 1 | -1;
}

/**
 * The goblin of a dead Hollow `age` ticks after its death, or null (only Hollows draw one: not Bellbats, the boss or anything else;
 * and not before it steps in or after it has left). `edgeX` is the world x of the nearer screen edge: it comes in from there
 * and takes the corpse back out that way. The corpse stays where it fell until the goblin grips it.
 */
export function goblinDragAt(corpse: Pick<Corpse, 'kind' | 'x'>, age: number, edgeX: number = toPx(corpse.x) + 160): GoblinDrag | null {
  if (corpse.kind !== 'hollow' || age < GOBLIN_ENTER || age >= GOBLIN_END) return null;
  const cx = toPx(corpse.x);
  const side: 1 | -1 = edgeX >= cx ? 1 : -1;
  const from = edgeX + side * GOBLIN_MARGIN;
  const t = age - GOBLIN_ENTER;
  if (t < GOBLIN_WALK) {
    const u = t / GOBLIN_WALK;
    return { x: from + (cx + side * GOBLIN_GRAB - from) * u, frame: Math.floor(t / 5) & 1, corpseX: cx, dir: (-side) as 1 | -1 };
  }
  const u = (t - GOBLIN_WALK) / GOBLIN_DRAG;
  const x = cx + side * GOBLIN_GRAB + (from + side * GOBLIN_GRAB - cx - side * GOBLIN_GRAB) * u;
  return { x, frame: 2 + (Math.floor(t / 8) & 1), corpseX: x - side * GOBLIN_GRAB, dir: side };
}

export interface EntityAnimState {
  /** By enemy id: the animation that plays and since which world tick. */
  enemies: Map<number, Tracked>;
  corpses: Corpse[];
  boss: { anim: string | null; start: number; facing: 1 | -1 };
  /** Tick of the last update; a smaller world tick means the world was replaced. */
  tick: number;
}

export function createEntityAnim(): EntityAnimState {
  return { enemies: new Map(), corpses: [], boss: { anim: null, start: 0, facing: 1 }, tick: 0 };
}

/** Forgets everything, for a new world (a restart, the title screen): no stale corpse survives it. */
export function resetEntityAnim(st: EntityAnimState): void {
  st.enemies.clear();
  st.corpses = [];
  st.boss = { anim: null, start: 0, facing: 1 };
  st.tick = 0;
}

/** Ticks an animation takes, from the sheet when it has the animation, else from the fallback. */
export function animTicks(sheet: string, name: string, meta?: SheetMeta): number {
  const a = meta?.animations[name] ?? FALLBACK_SETS[sheet]?.anims[name];
  return a ? Math.ceil((a.frames.length * 60) / a.fps) : 0;
}

const centre = (x: number, w: number): number => x + (w >> 1);

/**
 * Updates the render-side animation state after one simulation tick. Call once per tick, after
 * `step`. `metaOf` gives the sheet description of an enemy kind (for the length of its death).
 *  - an enemy restarts its animation when the state asks for another one;
 *  - an `enemyDie` event starts a corpse at the position of the enemy that vanished nearest to it;
 *  - the boss turns to the hero between attacks and keeps its facing during one.
 */
export function updateEntityAnim(
  st: EntityAnimState,
  world: World,
  metaOf: (kind: string) => SheetMeta | undefined = () => undefined,
): void {
  if (world.tick < st.tick) resetEntityAnim(st);
  st.tick = world.tick;

  const live = new Set<number>();
  for (const e of world.enemies) live.add(e.id);
  // Each vanished enemy belongs to at most one `enemyDie` event.
  const used = new Set<number>();
  for (const ev of world.events) if (ev.type === 'enemyDie') addCorpse(st, world, live, used, ev, metaOf);

  const next = new Map<number, Tracked>();
  for (const e of world.enemies) next.set(e.id, track(st.enemies.get(e.id), e, world.tick));
  st.enemies = next;
  st.corpses = st.corpses.filter((c) => world.tick - c.start < (c.linger ?? c.ticks));

  const b = world.boss;
  if (b === null) return;
  const anim = bossAnimation(b);
  const entering = anim !== st.boss.anim;
  if (entering) st.boss.start = world.tick;
  st.boss.anim = anim;
  if (b.state === 'stare') {
    // He looks at the lure, not at the hero.
    const lure = lureInPlay(world);
    if (lure !== undefined) st.boss.facing = centre(lure.body.x, lure.body.w) >= centre(b.body.x, b.body.w) ? 1 : -1;
  } else if (entering || anim === 'idle') {
    st.boss.facing = centre(world.hero.body.x, world.hero.body.w) >= centre(b.body.x, b.body.w) ? 1 : -1;
  }
}

function track(prev: Tracked | undefined, e: Enemy, tick: number): Tracked {
  const anim = enemyAnimation(e.kind, e.state);
  return {
    kind: e.kind,
    anim,
    start: prev !== undefined && prev.anim === anim ? prev.start : tick,
    dir: e.dir,
    x: centre(e.body.x, e.body.w),
    y: e.body.y + e.body.h,
    h: e.body.h,
  };
}

function addCorpse(
  st: EntityAnimState,
  world: World,
  live: Set<number>,
  used: Set<number>,
  ev: SimEvent,
  metaOf: (kind: string) => SheetMeta | undefined,
): void {
  let best: Tracked | undefined;
  let bestId = -1;
  let bestD = Infinity;
  for (const [id, t] of st.enemies) {
    if (live.has(id) || used.has(id)) continue;
    const d = Math.abs(t.x - ev.x) + Math.abs(t.y - (t.h >> 1) - ev.y);
    if (d < bestD) {
      bestD = d;
      best = t;
      bestId = id;
    }
  }
  if (best === undefined) return;
  used.add(bestId);
  // The event carries the body centre at the moment of death.
  st.corpses.push({
    kind: best.kind,
    dir: best.dir,
    x: ev.x,
    y: ev.y + (best.h >> 1),
    start: world.tick,
    ticks: animTicks(best.kind, DEATH_ANIMATION, metaOf(best.kind)),
    linger: best.kind === 'hollow' ? GOBLIN_END : undefined,
  });
}
