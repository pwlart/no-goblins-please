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
 * The goal is the level end `E`, or the boss `W` in a level without one. Progress is the distance
 * gained towards the goal's x; during the boss fight it is replaced by the damage done to the boss.
 *
 * To extend the bot, add macros to MOVES, terms to Outcome and SCORE, or rules to the follow-up
 * (`follow-up.ts`).
 */
import { applyStart, Recorder, type Replay, type ReplayStart } from '../replay/replay';
import { bossFightRunning } from '../sim/boss';
import type { SimEventType } from '../sim/events';
import { SUB } from '../sim/fixed';
import type { HeroState } from '../sim/hero';
import { A } from '../sim/input';
import { parseLevel, type Level } from '../sim/level';
import { TILE } from '../sim/physics';
import { COIN_SCORE, RELIC_SCORE } from '../sim/tuning';
import { createWorld, hashWorld, step, type SimOptions, type World } from '../sim/world';
import { centreX, followUp, idle } from './follow-up';

export interface BotOptions {
  /** Ticks each macro runs in a rollout, and the ticks of follow-up after it. */
  horizon: number;
  /** Ticks played from the chosen plan before planning again. */
  replanEvery: number;
  /** The bot gives up at this tick. */
  maxTicks: number;
  /** Where the run starts instead of the level's `P` (an `S` tile starts at that checkpoint). */
  start?: ReplayStart;
}

export const DEFAULT_BOT_OPTIONS: BotOptions = { horizon: 60, replanEvery: 6, maxTicks: 60 * 60 * 6 };

/**
 * A hero that gets no closer to the goal for this many ticks (the longest wait of a normal run is under 150) sits in a dead end the greedy search cannot see
 * out of (a pocket that is as far right as the level lets him go). He then jumps out to the left once and the
 * search goes on from the new place. Normal play never waits this long.
 */
const STUCK_TICKS = 300;
/** Ticks of the jump out of a dead end, held to the left. */
const RETREAT_TICKS = 40;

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
  /** Per point of damage to an enemy, so the bot also fights enemies that take several hits. */
  perEnemyHit: 300,
  /** Per point of damage to the boss. */
  perBossHit: 1000,
} as const;

/**
 * Points the hidden places pay: relics, coins and the points of opened chests. The search does not count them,
 * so it never goes out of its way for a secret (what lies on its own route it may still pick up).
 */
function treasure(w: World): number {
  let n = w.relics * RELIC_SCORE;
  for (const p of w.pickups) if (p.kind === 'coin' && p.taken) n += COIN_SCORE;
  for (const p of w.props) {
    const content = p.kind === 'chest' && p.state === 'open' ? w.chests.get(p.id) : undefined;
    if (content?.kind === 'points') n += content.points;
  }
  return n;
}

/** What a rollout led to, measured from the world it started in. */
interface Outcome {
  /** World pixels gained towards the goal, negative when moving away. */
  progress: number;
  won: boolean;
  lifeLost: boolean;
  armourLost: number;
  /** Score points gained. */
  points: number;
  /** Ticks spent standing still (see `idle`). */
  standing: number;
  /** Damage done to enemies and to the boss. */
  enemyHits: number;
  bossHits: number;
}

function scoreOutcome(o: Outcome): number {
  return (
    o.progress +
    (o.won ? SCORE.won : 0) +
    (o.lifeLost ? SCORE.lifeLost : 0) +
    o.armourLost * SCORE.armourLost +
    o.points * SCORE.perPoint +
    o.standing * SCORE.perStandingTick +
    o.enemyHits * SCORE.perEnemyHit +
    o.bossHits * SCORE.perBossHit
  );
}

/** States a plan may not end in: in the air (jump, fall, knockback) or on a ladder. */
const UNSETTLED: readonly HeroState[] = ['jump', 'fall', 'hurt', 'climb'];
/** Ticks a rollout may run on after its plan, until the hero has landed or left the ladder. */
const SETTLE_TICKS = 90;

interface Rollout {
  /** The inputs the plan gave, including those of the follow-up. */
  inputs: number[];
  score: number;
}

/**
 * Plays `prefix` on a copy of `start`, then the follow-up until `length` ticks, the win or a lost life.
 * A jump, fall or knockback still in the air at `length` goes on with the follow-up until it
 * lands, and a climb until the hero leaves the ladder (at most SETTLE_TICKS more), so a plan
 * cannot end hanging above a pit or halfway up a ladder. A plan that starts in the boss fight
 * gains nothing for its position, only for the damage it does.
 */
function rollout(start: World, prefix: readonly number[], length: number, goal: number): Rollout {
  const w = structuredClone(start);
  const inputs: number[] = [];
  let standing = 0;
  let armourLost = 0;
  let enemyHits = 0;
  let bossHits = 0;
  while (w.mode === 'play' && inputs.length < length + (UNSETTLED.includes(w.hero.state) ? SETTLE_TICKS : 0)) {
    const input = inputs.length < prefix.length ? prefix[inputs.length] : followUp(w, goal);
    const x = w.hero.body.x;
    step(w, input);
    inputs.push(input);
    if (idle(w, x)) standing++;
    armourLost += countEvents(w, 'armourBreak');
    enemyHits += enemyDamage(w);
    bossHits += countEvents(w, 'bossHit');
  }
  const fighting = start.boss !== null && bossFightRunning(start.boss);
  const before = Math.abs(goal - centreX(start.hero.body));
  const after = Math.abs(goal - centreX(w.hero.body));
  const score = scoreOutcome({
    progress: fighting ? 0 : Math.trunc((before - after) / SUB),
    won: w.mode === 'won',
    lifeLost: w.mode === 'dying' || w.mode === 'gameover',
    armourLost,
    points: w.score - start.score - (treasure(w) - treasure(start)),
    standing,
    enemyHits,
    bossHits,
  });
  return { inputs, score };
}

function countEvents(w: World, type: SimEventType): number {
  let n = 0;
  for (let i = 0; i < w.events.length; i++) if (w.events[i].type === type) n++;
  return n;
}

/**
 * Damage done to enemies in the last tick: hits that left HP (`enemyHit` with data above 0) and
 * kills (`enemyDie`). A Censer's blocked hit (`enemyHit` with data 0, no `enemyDie`) does not count.
 */
function enemyDamage(w: World): number {
  let n = 0;
  for (let i = 0; i < w.events.length; i++) {
    const e = w.events[i];
    if ((e.type === 'enemyHit' && e.data > 0) || e.type === 'enemyDie') n++;
  }
  return n;
}

/** The x the bot heads for, in sub-units: the centre of the level end `E`, else of the boss start `W`. */
function goalX(level: Level): number {
  const end = level.entities.find((e) => e.kind === 'E') ?? level.entities.find((e) => e.kind === 'W');
  if (!end) throw new Error('Level has neither a level end "E" nor a boss "W"');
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
 * Plays the level from a fresh world (or from `botOptions.start`) until it is won, the game is over
 * or `maxTicks` is reached. Returns the replay, the result, the ticks played and the hash of the
 * final world. The replay's `level` is the level's header name; a caller that stores the replay for
 * the lab sets it to the level's file name.
 */
export function runBot(
  levelText: string,
  seed: number,
  options: SimOptions,
  botOptions: Partial<BotOptions> = {},
): { replay: Replay; result: BotResult; ticks: number; hash: number } {
  const o: BotOptions = { ...DEFAULT_BOT_OPTIONS, ...botOptions };
  if (o.horizon < 1 || o.replanEvery < 1) throw new Error('horizon and replanEvery must be at least 1');
  const level = parseLevel(levelText);
  const goal = goalX(level);
  const prefixes = macroPrefixes(o.horizon);
  const world = createWorld(level, seed, options);
  if (o.start) applyStart(world, o.start);
  const recorder = new Recorder(level.name, seed, options, o.start);
  const play = (input: number): void => {
    step(world, input);
    recorder.push(input);
  };

  let rest: number[] = [];
  let closest = Infinity;
  let closestAt = 0;
  while (world.tick < o.maxTicks && (world.mode === 'play' || world.mode === 'dying')) {
    if (world.mode === 'dying') {
      play(0);
      rest = [];
      // After the respawn the walk back starts from scratch: it is no dead end.
      closest = Infinity;
      closestAt = world.tick;
      continue;
    }
    const distance = Math.abs(goal - centreX(world.hero.body));
    if (distance < closest - SUB) {
      closest = distance;
      closestAt = world.tick;
    } else if (world.tick - closestAt > STUCK_TICKS && (world.boss === null || !bossFightRunning(world.boss))) {
      // Dead end: one jump out to the left, then the search resumes.
      for (let t = 0; t < RETREAT_TICKS && world.mode === 'play'; t++) play(A.Left | (t === 0 ? A.Jump : 0));
      closestAt = world.tick;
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
  return { replay: recorder.finish(), result, ticks: world.tick, hash: hashWorld(world) };
}
