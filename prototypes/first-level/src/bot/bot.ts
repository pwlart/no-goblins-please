/**
 * The planner bot plays a level by searching short futures on copies of the world.
 *
 * Every `replanEvery` ticks it simulates each candidate plan on a `structuredClone` of the world,
 * scores where the plan leads, and plays the first `replanEvery` ticks of the best one. A candidate
 * is a macro action for `horizon` ticks followed by the default follow-up for another `horizon`.
 * The rest of the previous best plan is a candidate too, so a plan that takes longer than
 * `replanEvery` ticks to pay off (walk up to a pit, then jump it) is carried through. The simulation
 * is deterministic, so a plan plays out exactly as it was simulated.
 *
 * To extend the bot, add macros to MOVES, terms to Outcome and SCORE, or rules to followUp.
 */
import { Recorder, type Replay } from '../replay/replay';
import type { SimEventType } from '../sim/events';
import { enemyEmerging, enemyHittable } from '../sim/enemies';
import { px, SUB } from '../sim/fixed';
import type { HeroState } from '../sim/hero';
import { A } from '../sim/input';
import { parseLevel, T, tileAt, type Level, type TileMap } from '../sim/level';
import { isOneWayTile, solidOverlap, TILE, type Body } from '../sim/physics';
import { throwY } from '../sim/projectiles';
import { SPEAR_H, WALK } from '../sim/tuning';
import { createWorld, step, type SimOptions, type World } from '../sim/world';

export interface BotOptions {
  /** Ticks each macro runs in a rollout, and the ticks of follow-up after it. */
  horizon: number;
  /** Ticks played from the chosen plan before planning again. */
  replanEvery: number;
  /** The bot gives up at this tick. */
  maxTicks: number;
}

export const DEFAULT_BOT_OPTIONS: BotOptions = { horizon: 60, replanEvery: 6, maxTicks: 60 * 60 * 6 };

export type BotResult = 'won' | 'gameover' | 'timeout';

/** An open-loop input program: the input bits for tick `t` (from 0) of the macro. */
interface Macro {
  name: string;
  input(t: number): number;
}

const MOVES: Macro[] = [
  { name: 'idle', input: () => 0 },
  { name: 'walk left', input: () => A.Left },
  { name: 'walk right', input: () => A.Right },
  { name: 'jump in place', input: (t) => (t === 0 ? A.Jump : 0) },
  { name: 'jump left', input: (t) => A.Left | (t === 0 ? A.Jump : 0) },
  { name: 'jump right', input: (t) => A.Right | (t === 0 ? A.Jump : 0) },
  { name: 'crouch', input: () => A.Down },
  // Up grabs a ladder at the hero's centre, Down one right below his feet.
  { name: 'climb up', input: () => A.Up },
  { name: 'climb down', input: () => A.Down },
];

/** The macros in tie-break order: every move, then every move with Throw pressed on its first tick. */
const MACROS: readonly Macro[] = [
  ...MOVES,
  ...MOVES.map((m) => ({
    name: `${m.name}, throw`,
    input: (t: number) => m.input(t) | (t === 0 ? A.Throw : 0),
  })),
];

/** Score weights. Progress counts in world pixels. */
const SCORE = {
  won: 10000,
  lifeLost: -50000,
  armourLost: -5000,
  perPoint: 2,
  perStandingTick: -1,
} as const;

/** What a rollout led to, measured from the world it started in. */
interface Outcome {
  /** World pixels gained towards the goal, negative when moving away. */
  progress: number;
  won: boolean;
  lifeLost: boolean;
  armourLost: number;
  /** Score points gained. */
  points: number;
  /** Ticks spent standing or crouching on the ground. */
  standing: number;
}

function scoreOutcome(o: Outcome): number {
  return (
    o.progress +
    (o.won ? SCORE.won : 0) +
    (o.lifeLost ? SCORE.lifeLost : 0) +
    o.armourLost * SCORE.armourLost +
    o.points * SCORE.perPoint +
    o.standing * SCORE.perStandingTick
  );
}

const STANDING: readonly HeroState[] = ['stand', 'crouch'];
const IN_AIR: readonly HeroState[] = ['jump', 'fall', 'hurt'];
/** Ticks a rollout may run on after its plan, until a jump, fall or knockback has landed. */
const SETTLE_TICKS = 90;
/** The follow-up throws at hittable enemies up to this far in front, in sub-units. */
const THROW_RANGE = px(128);
/** The follow-up waits this far, in sub-units, in front of an enemy that becomes hittable shortly. */
const WAIT_RANGE = px(48);
const SPEAR_H_SUB = px(SPEAR_H);

interface Rollout {
  /** The inputs the plan gave, including those of the follow-up. */
  inputs: number[];
  score: number;
}

/**
 * Plays `prefix` on a copy of `start`, then the follow-up until `length` ticks, the win or a lost life.
 * A jump, fall or knockback still in the air at `length` goes on with the follow-up until it
 * lands (at most SETTLE_TICKS more), so a plan cannot end hanging above a pit.
 */
function rollout(start: World, prefix: readonly number[], length: number, goal: number): Rollout {
  const w = structuredClone(start);
  const inputs: number[] = [];
  let standing = 0;
  let armourLost = 0;
  while (w.mode === 'play' && inputs.length < length + (IN_AIR.includes(w.hero.state) ? SETTLE_TICKS : 0)) {
    const input = inputs.length < prefix.length ? prefix[inputs.length] : followUp(w, goal);
    step(w, input);
    inputs.push(input);
    if (STANDING.includes(w.hero.state)) standing++;
    armourLost += countEvents(w, 'armourBreak');
  }
  const before = Math.abs(goal - centreX(start.hero.body));
  const after = Math.abs(goal - centreX(w.hero.body));
  const score = scoreOutcome({
    progress: Math.trunc((before - after) / SUB),
    won: w.mode === 'won',
    lifeLost: w.mode === 'dying' || w.mode === 'gameover',
    armourLost,
    points: w.score - start.score,
    standing,
  });
  return { inputs, score };
}

/**
 * The default follow-up, a closed-loop "walk right": walk towards the goal, jump at the last
 * moment before a pit and against a step, take a ladder when a wall blocks the way, keep
 * climbing in the held direction once on a ladder, wait in front of an enemy that becomes hittable
 * within a few ticks (a rising Hollow), and throw at enemies in front. An enemy that stays immune
 * longer is no reason to wait; the planner's macros decide whether to pass, retreat or wait.
 * `goal` is the x to head for, in sub-units.
 */
export function followUp(w: World, goal: number): number {
  const throwBit = (w.hero.prevInput & A.Throw) === 0 && throwTarget(w) ? A.Throw : 0;
  return move(w, goal) | throwBit;
}

function move(w: World, goal: number): number {
  const h = w.hero;
  const b = h.body;
  if (h.state === 'climb') return h.prevInput & (A.Up | A.Down);
  const dir = goal >= centreX(b) ? 1 : -1;
  const walk = dir === 1 ? A.Right : A.Left;
  if (h.state !== 'stand' && h.state !== 'walk') return walk;
  if (emergingEnemyAhead(w, dir)) return 0;
  const nx = b.x + dir * WALK;
  const blocked = solidOverlap(w.map, nx, b.y, b.w, b.h);
  if (blocked && ladderAtCentre(w.map, b)) return A.Up;
  const canJump = (h.prevInput & A.Jump) === 0;
  if (canJump && (blocked || !supported(w.map, nx, b))) return walk | A.Jump;
  return walk;
}

/** A hittable enemy on the line a throw would fly now, at most THROW_RANGE in front of the hero. */
function throwTarget(w: World): boolean {
  const h = w.hero;
  const y = throwY(h);
  for (let i = 0; i < w.enemies.length; i++) {
    const e = w.enemies[i];
    if (!enemyHittable(e) || !overlapsY(e.body, y, SPEAR_H_SUB)) continue;
    const gap = gapAhead(h.body, e.body, h.facing);
    if (gap >= -h.body.w && gap <= THROW_RANGE) return true;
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

/** Free space between `b` and `other` in direction `dir`, in sub-units; negative when they overlap. */
function gapAhead(b: Body, other: Body, dir: 1 | -1): number {
  return dir === 1 ? other.x - (b.x + b.w) : b.x - (other.x + other.w);
}

function overlapsY(b: Body, y: number, h: number): boolean {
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

function centreX(b: Body): number {
  return b.x + (b.w >> 1);
}

function countEvents(w: World, type: SimEventType): number {
  let n = 0;
  for (let i = 0; i < w.events.length; i++) if (w.events[i].type === type) n++;
  return n;
}

/** The x the bot heads for, in sub-units: the centre of the level end `E`. */
function goalX(level: Level): number {
  const end = level.entities.find((e) => e.kind === 'E');
  if (!end) throw new Error('Level has no level end "E"');
  return end.tx * TILE + (TILE >> 1);
}

/** The macros as input arrays of `horizon` ticks, without repeats: `climb down` holds Down like `crouch`. */
function macroPrefixes(horizon: number): number[][] {
  const prefixes: number[][] = [];
  const seen = new Set<string>();
  for (const m of MACROS) {
    const inputs = Array.from({ length: horizon }, (_, t) => m.input(t));
    const key = inputs.join();
    if (seen.has(key)) continue;
    seen.add(key);
    prefixes.push(inputs);
  }
  return prefixes;
}

/**
 * The inputs of the best plan from `w`: each macro with its follow-up, then the rest of the
 * previous plan. Ties keep the earlier candidate.
 */
function choosePlan(
  w: World,
  prefixes: readonly number[][],
  rest: number[],
  length: number,
  goal: number,
): number[] {
  let best: Rollout | null = null;
  const candidates = rest.length > 0 ? [...prefixes, rest] : prefixes;
  for (const prefix of candidates) {
    const r = rollout(w, prefix, length, goal);
    if (best === null || r.score > best.score) best = r;
  }
  return best === null ? [] : best.inputs;
}

/**
 * Plays the level from a fresh world until it is won, the game is over or `maxTicks` is reached.
 * The replay's `level` is the level's header name; a caller that stores the replay for the lab
 * sets it to the level's file name.
 */
export function runBot(
  levelText: string,
  seed: number,
  options: SimOptions,
  botOptions: Partial<BotOptions> = {},
): { replay: Replay; result: BotResult; ticks: number } {
  const o: BotOptions = { ...DEFAULT_BOT_OPTIONS, ...botOptions };
  if (o.horizon < 1 || o.replanEvery < 1) throw new Error('horizon and replanEvery must be at least 1');
  const level = parseLevel(levelText);
  const goal = goalX(level);
  const prefixes = macroPrefixes(o.horizon);
  const world = createWorld(level, seed, options);
  const recorder = new Recorder(level.name, seed, options);
  const play = (input: number): void => {
    step(world, input);
    recorder.push(input);
  };

  let rest: number[] = [];
  while (world.tick < o.maxTicks && (world.mode === 'play' || world.mode === 'dying')) {
    if (world.mode === 'dying') {
      play(0);
      rest = [];
      continue;
    }
    const plan = choosePlan(world, prefixes, rest, 2 * o.horizon, goal);
    let i = 0;
    while (i < o.replanEvery && i < plan.length && world.mode === 'play' && world.tick < o.maxTicks) {
      play(plan[i++]);
    }
    rest = plan.slice(i);
  }

  const result: BotResult = world.mode === 'won' ? 'won' : world.mode === 'gameover' ? 'gameover' : 'timeout';
  return { replay: recorder.finish(), result, ticks: world.tick };
}
