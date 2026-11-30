import { describe, expect, it } from 'vitest';
import type { SimEvent, SimEventType } from '../../src/sim/events';
import { px } from '../../src/sim/fixed';
import { A } from '../../src/sim/input';
import { parseLevel, type Level } from '../../src/sim/level';
import {
  HOLLOW_COOLDOWN,
  HOLLOW_DESPAWN,
  HOLLOW_FIRST_DELAY,
  HOLLOW_FIRST_SPREAD,
  HOLLOW_HIDDEN,
  HOLLOW_RISE,
  HOLLOW_SCORE,
  HOLLOW_SPEED,
} from '../../src/sim/tuning';
import { createWorld, hashWorld, step, type SimOptions, type World } from '../../src/sim/world';

const TILE = px(16);
const FIXED: SimOptions = { jumpMode: 'fixed' };

function map(...rows: string[]): Level {
  return parseLevel(['---', ...rows].join('\n'));
}

/** Floor in row 7, `row6` is the walkable row, a spawner `h` sits in row 3 when `spawnerCol` is given. */
function room(row6: string, spawnerCol?: number): Level {
  const width = row6.length;
  const rows: string[] = [];
  for (let i = 0; i < 6; i++) {
    let r = '#' + '.'.repeat(width - 2) + '#';
    if (i === 3 && spawnerCol !== undefined) r = r.slice(0, spawnerCol) + 'h' + r.slice(spawnerCol + 1);
    rows.push(r);
  }
  rows.push(row6);
  rows.push('#'.repeat(width));
  return map(...rows);
}

function run(w: World, input: number, n = 1): SimEvent[] {
  const events: SimEvent[] = [];
  for (let i = 0; i < n; i++) {
    step(w, input);
    events.push(...w.events);
  }
  return events;
}

function count(events: SimEvent[], type: SimEventType): number {
  return events.filter((e) => e.type === type).length;
}

/** Hero at column 2, spawner at column 8: in range (96 px). */
const NEAR = '#.P' + '.'.repeat(37) + '#';

/** Runs until the first Hollow exists. Returns the ticks it took. */
function untilSpawn(w: World, max = 400): number {
  for (let i = 1; i <= max; i++) {
    step(w, 0);
    w.hero.invuln = 99;
    if (w.enemies.length > 0) return i;
  }
  throw new Error('no spawn');
}

describe('Hollow spawner', () => {
  it('does not spawn while the hero is out of range', () => {
    const w = createWorld(room(NEAR, 30), 1, FIXED);
    run(w, 0, 400);
    expect(w.enemies).toHaveLength(0);
    expect(w.spawners[0].spawned).toBe(0);
  });

  it('spawns within the delay window once in range, with an event and feet on the floor', () => {
    const w = createWorld(room(NEAR, 8), 1, FIXED);
    const events: SimEvent[] = [];
    let ticks = 0;
    while (w.enemies.length === 0 && ticks < 200) {
      ticks++;
      step(w, 0);
      events.push(...w.events);
    }
    expect(ticks).toBeGreaterThanOrEqual(HOLLOW_FIRST_DELAY);
    expect(ticks).toBeLessThan(HOLLOW_FIRST_DELAY + HOLLOW_FIRST_SPREAD);
    expect(count(events, 'enemySpawn')).toBe(1);
    const e = w.enemies[0];
    expect(e.state).toBe('rise');
    expect(e.dir).toBe(-1);
    expect(e.body.y + e.body.h).toBe(7 * TILE);
    expect(w.spawners[0]).toMatchObject({ spawned: 1, alive: 1 });
  });

  it('stands still while rising, then walks towards the hero side at spawn time without turning', () => {
    const w = createWorld(room(NEAR, 8), 1, FIXED);
    untilSpawn(w);
    const x0 = w.enemies[0].body.x;
    run(w, 0, HOLLOW_RISE - 1);
    expect(w.enemies[0].body.x).toBe(x0);
    expect(w.enemies[0].state).toBe('rise');
    run(w, 0, 1);
    expect(w.enemies[0].state).toBe('walk');
    run(w, 0, 10);
    // The hero is left of the spawner: it walks left and keeps going.
    expect(w.enemies[0].dir).toBe(-1);
    expect(w.enemies[0].body.x).toBe(x0 - 10 * HOLLOW_SPEED);
  });

  it('is harmless for the first ticks of the rise and harms afterwards', () => {
    const w = createWorld(room(NEAR, 8), 1, FIXED);
    w.hero.armour = true;
    untilSpawn(w);
    w.hero.invuln = 0;
    const e = w.enemies[0];
    w.hero.body.x = e.body.x;
    w.hero.body.y = e.body.y;
    run(w, 0, HOLLOW_HIDDEN - 1);
    expect(w.hero.armour).toBe(true);
    const events = run(w, 0, 2);
    expect(count(events, 'hit')).toBe(1);
    expect(w.hero.armour).toBe(false);
  });

  it('is killed by a spear: enemyHit, enemyDie, 100 score, spear gone', () => {
    const w = createWorld(room(NEAR, 8), 1, FIXED);
    untilSpawn(w);
    run(w, 0, HOLLOW_RISE);
    const e = w.enemies[0];
    w.hero.facing = 1;
    w.hero.body.x = e.body.x - px(60);
    w.hero.body.y = e.body.y;
    const events: SimEvent[] = [];
    events.push(...run(w, A.Throw));
    for (let i = 0; i < 40 && count(events, 'enemyDie') === 0; i++) events.push(...run(w, 0));
    expect(count(events, 'enemyHit')).toBe(1);
    expect(events.find((ev) => ev.type === 'enemyHit')?.data).toBe(0);
    expect(count(events, 'enemyDie')).toBe(1);
    expect(w.score).toBe(HOLLOW_SCORE);
    expect(w.enemies).toHaveLength(0);
    expect(w.projectiles).toHaveLength(0);
    expect(w.spawners[0].alive).toBe(0);
    expect(w.spawners[0].cooldown).toBe(HOLLOW_COOLDOWN);
  });

  it('lets a spear pass a Hollow that is still hidden', () => {
    const w = createWorld(room(NEAR, 8), 1, FIXED);
    untilSpawn(w);
    const e = w.enemies[0];
    w.hero.facing = 1;
    w.hero.body.x = e.body.x - px(40);
    w.hero.body.y = e.body.y;
    const events = run(w, A.Throw, 4);
    expect(count(events, 'enemyHit')).toBe(0);
    expect(w.enemies[0].hp).toBe(1);
  });

  it('holds the limits: one alive, three in total', () => {
    const w = createWorld(room(NEAR, 8), 1, FIXED);
    let spawns = 0;
    for (let round = 0; round < 5; round++) {
      let guard = 0;
      while (w.enemies.length === 0 && guard++ < 400) {
        run(w, 0);
        w.hero.invuln = 99;
      }
      if (w.enemies.length === 0) break;
      spawns++;
      run(w, 0, 100);
      w.hero.invuln = 99;
      expect(w.enemies).toHaveLength(1);
      // Drop it below the map: gone, and the cooldown starts.
      w.enemies[0].body.y = px(9999);
      run(w, 0);
      expect(w.enemies).toHaveLength(0);
      expect(w.spawners[0].cooldown).toBe(HOLLOW_COOLDOWN);
    }
    expect(spawns).toBe(3);
    run(w, 0, 600);
    expect(w.enemies).toHaveLength(0);
    expect(w.spawners[0].spawned).toBe(3);
  });

  it('waits the cooldown before the next spawn', () => {
    const w = createWorld(room(NEAR, 8), 1, FIXED);
    untilSpawn(w);
    w.enemies[0].body.y = px(9999);
    run(w, 0);
    expect(w.enemies).toHaveLength(0);
    expect(untilSpawn(w)).toBe(HOLLOW_COOLDOWN);
  });

  it('despawns more than 240 px from the hero', () => {
    const w = createWorld(room(NEAR, 8), 1, FIXED);
    untilSpawn(w);
    w.enemies[0].body.x = w.hero.body.x + px(HOLLOW_DESPAWN + 20);
    run(w, 0);
    expect(w.enemies).toHaveLength(0);
    expect(w.spawners[0].alive).toBe(0);
  });

  it('falls off a ledge and dies below the map', () => {
    // The floor of row 7 ends at column 5; the hero stands left of the spawner at column 3.
    const level = map(
      '#...........#',
      '#...........#',
      '#...........#',
      '#..h........#',
      '#...........#',
      '#...........#',
      '#.P.........#',
      '#####.......#',
    );
    const w = createWorld(level, 1, FIXED);
    w.hero.body.x = px(16 * 5);
    untilSpawn(w);
    expect(w.enemies[0].dir).toBe(-1);
    // Turn it right, towards the gap.
    w.enemies[0].dir = 1;
    let maxY = 0;
    for (let i = 0; i < 400 && w.enemies.length > 0; i++) {
      step(w, 0);
      w.hero.invuln = 99;
      if (w.enemies[0]) maxY = Math.max(maxY, w.enemies[0].body.y);
    }
    expect(maxY).toBeGreaterThan(7 * TILE);
    expect(w.enemies).toHaveLength(0);
  });

  it('turns around at a wall', () => {
    const w = createWorld(room('#.P.....#.........#', 4), 1, FIXED);
    untilSpawn(w);
    const startDir = w.enemies[0].dir;
    run(w, 0, HOLLOW_RISE + 300);
    expect(w.enemies[0].dir).toBe(-startDir);
  });
});

describe('Hollow and respawn', () => {
  it('restores spawners to the checkpoint state and removes earlier enemies', () => {
    const level = room('#.P....S' + '.'.repeat(30) + '#', 22);
    const w = createWorld(level, 1, FIXED);
    let guard = 0;
    while (w.checkpointsReached.length === 0 && guard++ < 400) run(w, A.Right);
    expect(w.checkpointsReached).toHaveLength(1);
    expect(w.respawn.spawners[0]).toEqual({ cooldown: 0, spawned: 0 });
    guard = 0;
    while (w.spawners[0].spawned === 0 && guard++ < 1000) run(w, A.Right);
    expect(w.spawners[0].spawned).toBe(1);
    expect(w.enemies).toHaveLength(1);

    w.hero.armour = false;
    w.hero.invuln = 0;
    w.enemies[0].state = 'walk';
    w.enemies[0].body.x = w.hero.body.x;
    w.enemies[0].body.y = w.hero.body.y;
    run(w, 0);
    expect(w.mode).toBe('dying');
    run(w, 0, 200);
    expect(w.mode).toBe('play');
    expect(w.enemies).toHaveLength(0);
    expect(w.spawners[0]).toEqual({
      kind: 'hollow',
      tx: 22,
      ty: 3,
      cooldown: 0,
      spawned: 0,
      alive: 0,
    });
  });
});

describe('Hollow determinism', () => {
  const firstSpawn = (seed: number): number => untilSpawn(createWorld(room(NEAR, 8), seed, FIXED));

  it('spawns identically with the same seed and keeps the same hash', () => {
    const a = createWorld(room(NEAR, 8), 7, FIXED);
    const b = createWorld(room(NEAR, 8), 7, FIXED);
    for (let i = 0; i < 300; i++) {
      step(a, 0);
      step(b, 0);
      a.hero.invuln = b.hero.invuln = 99;
      expect(hashWorld(a)).toBe(hashWorld(b));
    }
    expect(a.spawners[0].spawned).toBeGreaterThan(0);
    expect(firstSpawn(7)).toBe(firstSpawn(7));
  });

  it('spawns at a different tick with a different seed', () => {
    const ticks = new Set<number>();
    for (let seed = 1; seed <= 6; seed++) ticks.add(firstSpawn(seed));
    expect(ticks.size).toBeGreaterThan(1);
  });
});
