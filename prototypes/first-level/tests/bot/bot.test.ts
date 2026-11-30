import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { runBot } from '../../src/bot/bot';
import { decodeInputs, runReplay, type Replay } from '../../src/replay/replay';
import type { SimEvent } from '../../src/sim/events';
import { A } from '../../src/sim/input';
import { parseLevel } from '../../src/sim/level';
import { createRng, nextInt } from '../../src/sim/rng';
import { START_LIVES } from '../../src/sim/tuning';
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

describe('runBot without a level end', () => {
  it('beats the boss on the boss test level: the boss is the goal', () => {
    const level = read('../../levels/boss-test.txt');
    const run = runBot(level, 1, OPTIONS, { maxTicks: 3000 });
    expect(run.result, `the bot ended "${run.result}" at tick ${run.ticks}`).toBe('won');
    const { world, events } = runReplay(level, run.replay);
    expect(events.filter((e) => e.type === 'bossHit')).toHaveLength(20);
    expect(world.mode).toBe('won');
    expect(world.tick).toBe(run.ticks);
    expect(hashWorld(world)).toBe(run.hash);
  }, 30_000);
});

describe('runBot from a checkpoint', () => {
  it('starts on the checkpoint tile and records the start in its replay', () => {
    const start = { tx: 40, ty: 4, lives: 2 };
    const run = runBot(LEVEL, 1, OPTIONS, { maxTicks: MAX_TICKS, start });
    expect(run.result).toBe('won');
    expect(run.replay.start).toEqual(start);
    const { world, events } = runReplay(LEVEL, run.replay);
    expect(events.find((e) => e.type === 'checkpoint')?.data).toBe(parseLevel(LEVEL).entities.findIndex((e) => e.kind === 'S'));
    expect(world.lives).toBe(2);
    expect(world.mode).toBe('won');
    expect(world.tick).toBe(run.ticks);
    // Far less than the full run of about 1300 ticks.
    expect(run.ticks).toBeLessThan(600);
  }, 30_000);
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
