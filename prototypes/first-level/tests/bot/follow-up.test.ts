import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { followUp, idle } from '../../src/bot/follow-up';
import type { Enemy } from '../../src/sim/enemies';
import { px } from '../../src/sim/fixed';
import { createHero } from '../../src/sim/hero';
import { A } from '../../src/sim/input';
import { parseLevel } from '../../src/sim/level';
import { TILE, type Rect } from '../../src/sim/physics';
import type { WeaponKind } from '../../src/sim/projectiles';
import {
  BOSS_INTRO,
  HOLLOW_H,
  HOLLOW_HIDDEN,
  HOLLOW_HP,
  HOLLOW_RISE,
  HOLLOW_SCORE,
  HOLLOW_W,
  WALK,
} from '../../src/sim/tuning';
import { createWorld, step, type World } from '../../src/sim/world';

const OPTIONS = { jumpMode: 'fixed' } as const;

// A flat floor in row 2; the spawner is far out of range and only owns the enemy placed by hand.
const FLAT = ['name: Flat', '---', '#'.padEnd(39, '.') + '#', '#'.padEnd(39, '.') + '#', '#.P'.padEnd(37, '.') + 'h.#', '#'.repeat(40)].join('\n');
const FLOOR = 3 * TILE;
const GOAL = 40 * TILE;

/** A world with one enemy whose body is `w` x `h` px, `gap` px in front of the hero and `above` px over the floor. */
function worldWithEnemy(kind: string, state: string, gap = 24, above = 0, size: [number, number] = [HOLLOW_W, HOLLOW_H]): World {
  const w = createWorld(parseLevel(FLAT), 1, OPTIONS);
  const hero = w.hero.body;
  const e: Enemy = {
    id: w.nextId++,
    kind,
    body: {
      x: hero.x + hero.w + px(gap),
      y: FLOOR - px(above) - px(size[1]),
      w: px(size[0]),
      h: px(size[1]),
      vx: 0,
      vy: 0,
      onGround: above === 0,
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
    aux: [0, 0, 0, 0, 0, 0],
  };
  w.enemies.push(e);
  w.spawners[0].alive = 1;
  w.spawners[0].spawned = 1;
  return w;
}

const throws = (w: World): boolean => (followUp(w, GOAL) & A.Throw) !== 0;

describe('the default follow-up', () => {
  it('waits in front of a rising Hollow and kills it once it can be hit, unhurt', () => {
    const w = worldWithEnemy('hollow', 'rise');
    const x0 = w.hero.body.x;
    for (let t = 0; t < HOLLOW_HIDDEN; t++) step(w, followUp(w, GOAL));
    expect(w.hero.body.x).toBe(x0);
    for (let t = 0; t < 40; t++) step(w, followUp(w, GOAL));
    expect(w.score).toBe(HOLLOW_SCORE);
    expect(w.hero.armour).toBe(1);
  });

  it('walks on in front of an enemy that never becomes hittable', () => {
    const w = worldWithEnemy('statue', 'idle');
    const x0 = w.hero.body.x;
    expect(followUp(w, GOAL) & A.Right).toBe(A.Right);
    for (let t = 0; t < 60; t++) {
      step(w, followUp(w, GOAL));
      // The test stand-in dies to the follow-up's throw; its hit stop is not what is measured here.
      w.hitStop = 0;
    }
    expect(w.hero.body.x - x0).toBe(60 * WALK);
  });

  it('throws at a hittable enemy only with a clear line: a wall in between blocks the throw', () => {
    const w = worldWithEnemy('hollow', 'walk', 64);
    expect(throws(w)).toBe(true);
    // A wall two tiles high between them.
    const col = Math.floor((w.hero.body.x + w.hero.body.w + px(24)) / TILE);
    for (const row of [1, 2]) w.map.tiles[row * w.map.w + col] = 1;
    expect(throws(w)).toBe(false);
  });

  it('aims arcs: the sickle at a flier above and ahead, not at an enemy right in front that it would fly over', () => {
    const highFlier = (): World => {
      // Where a hovering Spire Fiend waits: 64 px beside and 56 px above the hero's head.
      const w = worldWithEnemy('fiend', 'hover', 56, 32 + 56 - 9, [16, 18]);
      w.weapon = 'sickle';
      return w;
    };
    expect(throws(highFlier())).toBe(true);
    const close = worldWithEnemy('hollow', 'walk', 30);
    close.weapon = 'sickle';
    expect(throws(close)).toBe(false);
    // Straight weapons never reach the flier.
    for (const weapon of ['spear', 'knives'] as WeaponKind[]) {
      const w = highFlier();
      w.weapon = weapon;
      expect(throws(w)).toBe(false);
    }
  });

  it('throws the flask where its arc comes down on a walker', () => {
    const w = worldWithEnemy('hollow', 'walk', 56);
    w.weapon = 'flask';
    expect(throws(w)).toBe(true);
    const far = worldWithEnemy('hollow', 'walk', 120);
    far.weapon = 'flask';
    expect(throws(far)).toBe(false);
  });
});

describe('the follow-up in the boss fight', () => {
  const BOSS_LEVEL = readFileSync(new URL('../../levels/boss-test.txt', import.meta.url), 'utf8');

  /** The boss test level just after the intro, the hero standing 48 px left of the boss. */
  function fight(): World {
    const w = createWorld(parseLevel(BOSS_LEVEL), 1, OPTIONS);
    while (w.boss?.state === 'dormant') step(w, A.Right);
    for (let i = 0; i < BOSS_INTRO; i++) step(w, 0);
    expect(w.boss?.state).toBe('idle');
    w.hero.body.x = (w.boss?.body.x ?? 0) - px(48) - w.hero.body.w;
    return w;
  }

  it('turns to face the boss and otherwise stands', () => {
    const w = fight();
    w.hero.facing = -1;
    expect(followUp(w, 0)).toBe(A.Right);
    w.hero.facing = 1;
    expect(followUp(w, 0)).toBe(0);
  });

  it('jumps a shockwave that is about to reach the hero', () => {
    const w = fight();
    const h = w.hero.body;
    const wave = (gap: number): void => {
      const body: Rect & { vx: number; vy: number; onGround: boolean; onLadder: boolean } = {
        x: h.x + h.w + px(gap),
        y: h.y + h.h - px(10),
        w: px(16),
        h: px(10),
        vx: -768,
        vy: 0,
        onGround: false,
        onLadder: false,
      };
      w.projectiles = [{ id: w.nextId++, kind: 'shockwave', body, dir: -1, state: 'fly', timer: 0, owner: 'enemy', volley: 0, hits: [] }];
    };
    wave(60);
    expect(followUp(w, 0) & A.Jump).toBe(0);
    wave(20);
    expect(followUp(w, 0) & A.Jump).toBe(A.Jump);
  });

  it('throws at the weak spot only from a jump that puts the throw at its height', () => {
    const w = fight();
    expect(throws(w)).toBe(false);
    step(w, A.Jump);
    let thrown = false;
    for (let t = 0; t < 36 && !thrown; t++) {
      thrown = throws(w);
      step(w, 0);
    }
    expect(thrown).toBe(true);
  });
});

describe('idle', () => {
  it('counts standing, walking against a wall and holding still on a ladder, but not walking, climbing or the boss intro', () => {
    const w = createWorld(parseLevel(FLAT), 1, OPTIONS);
    step(w, 0);
    expect(idle(w, w.hero.body.x)).toBe(true);
    let x = w.hero.body.x;
    step(w, A.Right);
    expect(idle(w, x)).toBe(false);
    x = w.hero.body.x;
    step(w, A.Left);
    w.hero.body.x = x; // as if a wall had stopped him
    expect(w.hero.state).toBe('walk');
    expect(idle(w, x)).toBe(true);

    const room = createWorld(parseLevel(read('../../levels/test-room.txt')), 1, OPTIONS);
    room.hero = createHero(room.map, 31, 10);
    step(room, A.Up);
    expect(room.hero.state).toBe('climb');
    expect(idle(room, room.hero.body.x)).toBe(false);
    step(room, 0);
    expect(idle(room, room.hero.body.x)).toBe(true);

    const boss = createWorld(parseLevel(read('../../levels/boss-test.txt')), 1, OPTIONS);
    while (boss.boss?.state === 'dormant') step(boss, A.Right);
    step(boss, 0);
    expect(boss.hero.state).toBe('stand');
    expect(idle(boss, boss.hero.body.x)).toBe(false);
  });
});

function read(path: string): string {
  return readFileSync(new URL(path, import.meta.url), 'utf8');
}
