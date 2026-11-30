import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { followUp, runBot } from '../../src/bot/bot';
import { decodeInputs, runReplay, type Replay } from '../../src/replay/replay';
import type { Enemy } from '../../src/sim/enemies';
import type { SimEvent } from '../../src/sim/events';
import { px } from '../../src/sim/fixed';
import { A } from '../../src/sim/input';
import { parseLevel } from '../../src/sim/level';
import { TILE } from '../../src/sim/physics';
import { createRng, nextInt } from '../../src/sim/rng';
import {
  HOLLOW_H,
  HOLLOW_HIDDEN,
  HOLLOW_HP,
  HOLLOW_RISE,
  HOLLOW_SCORE,
  HOLLOW_W,
  START_LIVES,
  WALK,
} from '../../src/sim/tuning';
import { createWorld, hashWorld, step, type World } from '../../src/sim/world';

const read = (path: string): string => readFileSync(new URL(path, import.meta.url), 'utf8');
const LEVEL = read('../../levels/greybox-gate.txt');
const STORED = JSON.parse(read('../../replays/greybox-gate-bot.json')) as Replay;
const OPTIONS = { jumpMode: 'fixed' } as const;
/** Far below the default: the stored run wins in about 1300 ticks, so a stalled bot fails fast. */
const MAX_TICKS = 3000;

describe('runBot on the greybox gate, seed 1', () => {
  let run: ReturnType<typeof runBot>;
  let replayed: { world: World; events: SimEvent[] };

  beforeAll(() => {
    run = runBot(LEVEL, 1, OPTIONS, { maxTicks: MAX_TICKS });
    replayed = runReplay(LEVEL, run.replay);
  }, 60_000);

  it('wins without losing a life', () => {
    expect(run.result, `the bot ended "${run.result}" at tick ${run.ticks}`).toBe('won');
    expect(replayed.world.lives).toBe(START_LIVES);
    expect(replayed.events.filter((e) => e.type === 'death')).toEqual([]);
  });

  it('produces a replay that ends in won with the same tick count', () => {
    expect(replayed.world.mode).toBe('won');
    expect(replayed.world.tick).toBe(run.ticks);
  });

  it('matches the stored replay (regenerate with `npm run bot -- greybox-gate`)', () => {
    expect(STORED.seed).toBe(1);
    expect(STORED.options).toEqual(OPTIONS);
    expect(decodeInputs(STORED.inputs)).toHaveLength(run.ticks);
    expect(STORED.inputs).toEqual(run.replay.inputs);
  });
});

describe('the default follow-up', () => {
  // A flat floor; the spawner is far out of range and only owns the Hollow placed by hand.
  const FLAT = [
    'name: Flat',
    '---',
    '#'.padEnd(39, '.') + '#',
    '#.P'.padEnd(37, '.') + 'h.#',
    '#'.repeat(40),
  ].join('\n');
  const GOAL = 40 * TILE;

  /** A world with one enemy standing on the floor 24 px in front of the hero. */
  function worldWithEnemy(kind: string, state: string): World {
    const w = createWorld(parseLevel(FLAT), 1, OPTIONS);
    const hero = w.hero.body;
    const e: Enemy = {
      id: w.nextId++,
      kind,
      body: {
        x: hero.x + hero.w + px(24),
        y: 2 * TILE - px(HOLLOW_H),
        w: px(HOLLOW_W),
        h: px(HOLLOW_H),
        vx: 0,
        vy: 0,
        onGround: true,
        onLadder: false,
      },
      dir: -1,
      state,
      timer: HOLLOW_RISE,
      hp: HOLLOW_HP,
      spawner: 0,
      placed: -1,
      originY: 0,
      flash: 0,
      aux: [],
    };
    w.enemies.push(e);
    w.spawners[0].alive = 1;
    w.spawners[0].spawned = 1;
    return w;
  }

  it('waits in front of a rising Hollow and kills it once it can be hit, unhurt', () => {
    const w = worldWithEnemy('hollow', 'rise');
    const x0 = w.hero.body.x;
    for (let t = 0; t < HOLLOW_HIDDEN; t++) step(w, followUp(w, GOAL));
    expect(w.hero.body.x).toBe(x0);
    for (let t = 0; t < 40; t++) step(w, followUp(w, GOAL));
    expect(w.score).toBe(HOLLOW_SCORE);
    expect(w.hero.armour).toBe(true);
  });

  it('walks on in front of an enemy that never becomes hittable', () => {
    const w = worldWithEnemy('statue', 'idle');
    const x0 = w.hero.body.x;
    expect(followUp(w, GOAL) & A.Right).toBe(A.Right);
    for (let t = 0; t < 60; t++) step(w, followUp(w, GOAL));
    expect(w.hero.body.x - x0).toBe(60 * WALK);
  });
});

describe('structuredClone of a world, the bot planning basis', () => {
  // Hero, armour pickup right in front of him, a Hollow spawner in range, walls on both sides.
  const ROOM = [
    'name: Clone room',
    '---',
    '#'.padEnd(25, '.') + '#',
    '#.PA'.padEnd(12, '.') + 'h'.padEnd(13, '.') + '#',
    '#'.repeat(26),
  ].join('\n');

  /** Plays until the world holds a stuck spear, a flying spear, a taken pickup and an enemy. */
  function midRunWorld(): World {
    const w = createWorld(parseLevel(ROOM), 5, OPTIONS);
    step(w, A.Left | A.Throw); // into the left wall
    for (let t = 0; t < 20; t++) step(w, A.Right); // over the armour pickup
    while (w.enemies.length === 0 && w.tick < 200) step(w, 0);
    step(w, A.Right | A.Throw);
    return w;
  }

  function inputs(n: number): number[] {
    const choices = [0, A.Left, A.Right, A.Right | A.Jump, A.Jump, A.Down, A.Throw, A.Left | A.Throw];
    const r = createRng(11);
    const out: number[] = [];
    while (out.length < n) {
      const v = choices[nextInt(r, choices.length)];
      for (let i = 1 + nextInt(r, 12); i > 0 && out.length < n; i--) out.push(v);
    }
    return out;
  }

  it('steps exactly like the original, hash for hash, for 300 ticks', () => {
    const original = midRunWorld();
    expect(original.enemies.length).toBeGreaterThan(0);
    expect(original.projectiles.some((p) => p.state === 'stuck')).toBe(true);
    expect(original.projectiles.some((p) => p.state === 'fly')).toBe(true);
    expect(original.pickups.some((p) => p.taken)).toBe(true);

    const copy = structuredClone(original);
    for (const input of inputs(300)) {
      step(original, input);
      step(copy, input);
      expect(hashWorld(copy)).toBe(hashWorld(original));
    }
    expect(copy).toEqual(original);
  });
});
