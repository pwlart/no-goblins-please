import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { weakSpot } from '../../src/sim/boss';
import type { SimEvent } from '../../src/sim/events';
import { px } from '../../src/sim/fixed';
import { A } from '../../src/sim/input';
import { parseLevel } from '../../src/sim/level';
import type { Projectile } from '../../src/sim/projectiles';
import { BOSS_HP, BOSS_INTRO, HIT_STOP_ARMOUR_BREAK, HIT_STOP_BOSS_HIT, HIT_STOP_ENEMY_DIE } from '../../src/sim/tuning';
import { continueGame, createWorld, hashWorld, step, type World } from '../../src/sim/world';

const FIXED = { jumpMode: 'fixed' } as const;
const BOSS_LEVEL = readFileSync(new URL('../../levels/boss-test.txt', import.meta.url), 'utf8');

const fresh = (): World => createWorld(parseLevel(BOSS_LEVEL), 1, FIXED);
/** A floor with the hero at column 2 and a Hollow spawner at column 8. */
const hollowRoom = () => {
  const rows: string[] = [];
  for (let i = 0; i < 6; i++) {
    let r = '#' + '.'.repeat(38) + '#';
    if (i === 3) r = r.slice(0, 8) + 'h' + r.slice(9);
    rows.push(r);
  }
  rows.push('#.P' + '.'.repeat(36) + '#');
  rows.push('#'.repeat(40));
  return parseLevel(['---', ...rows].join('\n'));
};
const bossOf = (w: World) => {
  if (w.boss === null) throw new Error('no boss');
  return w.boss;
};

/** One tick with the hero unhurtable, unless `safe` is false. */
function tick(w: World, input = 0, safe = true): SimEvent[] {
  step(w, input);
  if (safe) w.hero.invuln = 99;
  return w.events;
}

/** Walks into the arena and waits out the intro: the boss is idle. */
function startFight(w: World): void {
  for (let i = 0; i < 300 && bossOf(w).state === 'dormant'; i++) tick(w, A.Right);
  for (let i = 0; i < BOSS_INTRO + 1 && bossOf(w).state !== 'idle'; i++) tick(w);
  w.hero.body.x = bossOf(w).body.x - px(48) - w.hero.body.w;
}

/** A resting spear on the boss's weak spot, then one tick. */
function hitWeakSpot(w: World): SimEvent[] {
  const weak = weakSpot(bossOf(w));
  const p: Projectile = {
    id: w.nextId++,
    kind: 'spear',
    body: { x: weak.x, y: weak.y + px(6), w: px(16), h: px(3), vx: 0, vy: 0, onGround: false, onLadder: false },
    dir: 1,
    state: 'fly',
    timer: 0,
    owner: 'hero',
    volley: 0,
    hits: [],
  };
  w.projectiles.push(p);
  return tick(w);
}

/** Everything that moves, as one number: hashing the whole world minus the tick counter and the freeze. */
function bodies(w: World): string {
  const b = (x: { x: number; y: number; vx: number; vy: number }): number[] => [x.x, x.y, x.vx, x.vy];
  return JSON.stringify([
    b(w.hero.body),
    w.hero.state,
    w.enemies.map((e) => [...b(e.body), e.timer, e.state]),
    w.projectiles.map((p) => [...b(p.body), p.timer]),
    bossOf(w).state,
    bossOf(w).timer,
    b(bossOf(w).body),
    w.score,
  ]);
}

/** Plays `n` ticks of the held input and reports whether anything but the tick counter changed. */
function frozenFor(w: World, n: number, input: number): boolean {
  const before = bodies(w);
  for (let i = 0; i < n; i++) {
    tick(w, input);
    if (w.events.length > 0) return false;
  }
  return bodies(w) === before;
}

describe('hit stop', () => {
  it('stops 3 ticks when an enemy dies, with the spear that killed it gone and nothing moving', () => {
    const w = createWorld(hollowRoom(), 1, FIXED);
    for (let i = 0; i < 400 && w.enemies.length === 0; i++) tick(w);
    for (let i = 0; i < 40; i++) tick(w);
    const e = w.enemies[0];
    w.hero.facing = 1;
    w.hero.body.x = e.body.x - px(60);
    w.hero.body.y = e.body.y;
    tick(w, A.Throw);
    let died = false;
    for (let i = 0; i < 40 && !died; i++) died = tick(w).some((ev) => ev.type === 'enemyDie');
    expect(died).toBe(true);
    expect(w.hitStop).toBe(HIT_STOP_ENEMY_DIE);
    const hero = { ...w.hero.body };
    const others = JSON.stringify([w.enemies.map((e) => [e.body, e.timer, e.state]), w.projectiles.map((p) => [p.body, p.timer])]);
    for (let i = 0; i < HIT_STOP_ENEMY_DIE; i++) {
      tick(w, A.Right);
      expect(w.hero.body).toEqual(hero);
      expect(JSON.stringify([w.enemies.map((e) => [e.body, e.timer, e.state]), w.projectiles.map((p) => [p.body, p.timer])])).toBe(others);
    }
    expect(w.hitStop).toBe(0);
    tick(w, A.Right);
    expect(w.hero.body.vx).not.toBe(0);
  });

  it('stops 5 ticks on an armour break and nothing moves meanwhile', () => {
    const w = fresh();
    startFight(w);
    w.hero.body.x = bossOf(w).body.x + px(4);
    w.hero.invuln = 0;
    const events = tick(w, 0, false);
    expect(events.map((e) => e.type)).toContain('armourBreak');
    expect(w.hitStop).toBe(HIT_STOP_ARMOUR_BREAK);
    const tickBefore = w.tick;
    expect(frozenFor(w, HIT_STOP_ARMOUR_BREAK, A.Right | A.Jump)).toBe(true);
    expect(w.tick).toBe(tickBefore + HIT_STOP_ARMOUR_BREAK);
    expect(w.hitStop).toBe(0);
    // The next tick plays again: the boss and the hero move on.
    const frozen = bodies(w);
    for (let i = 0; i < 10; i++) tick(w, A.Right);
    expect(bodies(w)).not.toBe(frozen);
  });

  it('stops 8 ticks on every fifth boss hit only', () => {
    const w = fresh();
    startFight(w);
    for (let hit = 1; hit <= 10; hit++) {
      const events = hitWeakSpot(w);
      expect(events.filter((e) => e.type === 'bossHit').map((e) => e.data)).toEqual([BOSS_HP - hit]);
      expect(w.hitStop).toBe(hit % 5 === 0 ? HIT_STOP_BOSS_HIT : 0);
      // Wait out the freeze and the stagger the fifth hit causes.
      for (let i = 0; i < 120 && (w.hitStop > 0 || bossOf(w).state === 'stagger'); i++) tick(w);
    }
  });

  it('counts down per tick, without events, and then plays on', () => {
    const w = fresh();
    startFight(w);
    w.hitStop = 3;
    const t0 = w.tick;
    const x0 = w.hero.body.x;
    for (let i = 0; i < 3; i++) {
      step(w, A.Right);
      expect(w.events).toEqual([]);
      expect(w.hero.body.x).toBe(x0);
    }
    expect(w.hitStop).toBe(0);
    expect(w.tick).toBe(t0 + 3);
    step(w, A.Right);
    expect(w.hero.body.x).not.toBe(x0);
  });

  it('is part of the hash', () => {
    const a = fresh();
    const b = fresh();
    expect(hashWorld(a)).toBe(hashWorld(b));
    b.hitStop = 2;
    expect(hashWorld(a)).not.toBe(hashWorld(b));
    const c = fresh();
    c.pressLatch = A.Jump;
    expect(hashWorld(a)).not.toBe(hashWorld(c));
  });

  it('does not survive a respawn', () => {
    const w = fresh();
    w.hitStop = 6;
    w.pressLatch = A.Jump;
    continueGame(w);
    expect(w.hitStop).toBe(0);
    expect(w.pressLatch).toBe(0);
  });

  it('latches a tap that starts and ends inside the freeze', () => {
    const w = createWorld(hollowRoom(), 1, FIXED);
    for (let i = 0; i < 30; i++) tick(w);
    w.hitStop = 4;
    tick(w, A.Jump); // down inside the freeze
    tick(w, 0); // up again
    tick(w, 0);
    tick(w, 0);
    expect(w.hitStop).toBe(0);
    expect(w.hero.state).not.toBe('jump');
    tick(w, 0); // first playing tick: the latched press jumps
    expect(w.hero.state).toBe('jump');
    expect(w.pressLatch).toBe(0);
  });
});
