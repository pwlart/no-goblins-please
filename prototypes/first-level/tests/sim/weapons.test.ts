import { beforeEach, describe, expect, it } from 'vitest';
import type { Enemy } from '../../src/sim/enemies';
import { px } from '../../src/sim/fixed';
import { A } from '../../src/sim/input';
import { parseLevel, type Level } from '../../src/sim/level';
import type { WeaponKind } from '../../src/sim/projectiles';
import {
  FLASK_BURN,
  FLASK_BURN_H,
  FLASK_BURN_W,
  FLASK_SIZE,
  FLASK_VX,
  FLASK_VY,
  GRAVITY,
  KNIFE_COOLDOWN,
  KNIFE_H,
  KNIFE_LIFE,
  KNIFE_SPEED,
  KNIFE_SPREAD_VY,
  KNIFE_W,
  MAX_HERO_PROJECTILES,
  SICKLE_SIZE,
  SICKLE_VX,
  SICKLE_VY,
  THROW_COOLDOWN,
} from '../../src/sim/tuning';
import { createWorld, hashWorld, step, type SimOptions, type World } from '../../src/sim/world';

const TILE = px(16);
const FIXED: SimOptions = { jumpMode: 'fixed' };

function map(...rows: string[]): Level {
  return parseLevel(['---', ...rows].join('\n'));
}

/** A long room: floor in row 7, a wall in column 20, the hero in column 3, a knives pickup in column 5. */
function room(): Level {
  const rows: string[] = [];
  for (let i = 0; i < 7; i++) rows.push('#' + '.'.repeat(19) + '#' + '.'.repeat(18) + '#');
  rows[6] = '#..P.k' + '.'.repeat(14) + '#' + '.'.repeat(18) + '#';
  rows.push('#'.repeat(40));
  return map(...rows);
}

function worldWith(weapon: WeaponKind): World {
  const w = createWorld(room(), 1, FIXED);
  w.weapon = weapon;
  return w;
}

function run(w: World, input: number, n = 1): void {
  for (let i = 0; i < n; i++) step(w, input);
}

let nextEnemyId = 1;

beforeEach(() => {
  nextEnemyId = 1;
});

/** A tough, hittable enemy standing on the floor (row 7) at pixel column `xPx`. */
function addEnemy(w: World, xPx: number, hp = 10, hPx = 28): Enemy {
  const e: Enemy = {
    id: nextEnemyId++,
    kind: 'hollow',
    body: { x: px(xPx), y: 7 * TILE - px(hPx), w: px(12), h: px(hPx), vx: 0, vy: 0, onGround: true, onLadder: false },
    dir: 1,
    state: 'walk',
    timer: 0,
    hp,
    spawner: 0,
    placed: -1,
    originY: 0,
    flash: 0,
    aux: [],
  };
  w.enemies.push(e);
  return e;
}

describe('knives', () => {
  it('spawn in front at chest height, fly straight at KNIFE_SPEED and ignore gravity', () => {
    const w = worldWith('knives');
    const b = w.hero.body;
    run(w, A.Throw);
    const p = w.projectiles.find((q) => q.body.vy === 0)!;
    expect(p.kind).toBe('knives');
    expect(p.body.x).toBe(b.x + b.w);
    expect(p.body.y).toBe(b.y + px(10));
    expect(p.body.w).toBe(px(KNIFE_W));
    expect(p.body.h).toBe(px(KNIFE_H));
    expect(p.body.vx).toBe(KNIFE_SPEED);
    expect(p.body.vy).toBe(0);
    expect(p.hits).toEqual([]);
    const y = p.body.y;
    run(w, 0, 3);
    expect(p.body.y).toBe(y);
    expect(p.body.x).toBe(b.x + b.w + 3 * KNIFE_SPEED);
  });

  it('a knife throw sends three knives: straight, slightly up, slightly down', () => {
    const w = worldWith('knives');
    const events = w.events.length;
    run(w, A.Throw);
    expect(w.projectiles).toHaveLength(3);
    expect(w.projectiles.every((p) => p.kind === 'knives' && p.owner === 'hero')).toBe(true);
    expect(w.projectiles.map((p) => p.body.vy)).toEqual([0, -KNIFE_SPREAD_VY, KNIFE_SPREAD_VY]);
    expect(new Set(w.projectiles.map((p) => p.volley)).size).toBe(1);
    expect(w.projectiles[0].volley).toBe(w.projectiles[0].id);
    expect(w.events.slice(events).filter((e) => e.type === 'throw')).toHaveLength(1);
  });

  it('vanish after KNIFE_LIFE ticks', () => {
    const w = worldWith('knives');
    run(w, A.Throw);
    run(w, 0, KNIFE_LIFE - 1);
    expect(w.projectiles).toHaveLength(3);
    run(w, 0);
    expect(w.projectiles).toHaveLength(0);
  });

  it('one fan counts once towards the limit', () => {
    const w = worldWith('knives');
    run(w, A.Throw);
    run(w, 0, KNIFE_COOLDOWN);
    run(w, A.Throw);
    expect(w.projectiles).toHaveLength(6);
    run(w, 0, KNIFE_COOLDOWN);
    run(w, A.Throw);
    expect(w.projectiles).toHaveLength(6);
  });

  it('a fan under a low ceiling: the straight knife flies on, the rest vanish', () => {
    const rows: string[] = [];
    for (let i = 0; i < 7; i++) rows.push('#' + '.'.repeat(38) + '#');
    rows[5] = '#...' + '#'.repeat(20) + '.'.repeat(15) + '#';
    rows[6] = '#..P' + '.'.repeat(35) + '#';
    rows.push('#'.repeat(40));
    const w = createWorld(map(...rows), 1, FIXED);
    w.weapon = 'knives';
    run(w, A.Down);
    run(w, A.Down | A.Throw);
    expect(w.hero.state).toBe('crouch');
    expect(w.projectiles).toHaveLength(3);
    run(w, A.Down, 3);
    const live = w.projectiles.map((p) => p.body.vy);
    expect(live).toContain(0);
    expect(live).not.toContain(-KNIFE_SPREAD_VY);
    run(w, 0, KNIFE_LIFE);
    expect(w.projectiles).toHaveLength(0);
  });

  it('can be thrown again after KNIFE_COOLDOWN ticks, earlier than a spear', () => {
    const w = worldWith('knives');
    run(w, A.Throw);
    run(w, 0, KNIFE_COOLDOWN - 2);
    run(w, A.Throw);
    expect(w.projectiles).toHaveLength(3);
    run(w, 0);
    run(w, A.Throw);
    expect(w.projectiles).toHaveLength(6);
    expect(KNIFE_COOLDOWN).toBeLessThan(THROW_COOLDOWN);
  });

  it('are removed on the first enemy hit', () => {
    const w = worldWith('knives');
    const e = addEnemy(w, 100, 10);
    const f = addEnemy(w, 120, 10);
    run(w, A.Throw);
    run(w, 0, 20);
    expect(w.projectiles).toHaveLength(0);
    // All three knives of the fan reach the near enemy and are spent on it; none reaches the far one.
    expect(e.hp).toBe(7);
    expect(f.hp).toBe(10);
  });

  it('are removed on a wall', () => {
    const w = worldWith('knives');
    run(w, A.Throw);
    run(w, 0, 60);
    expect(w.projectiles).toHaveLength(0);
  });

  it('count against the limit of two together with other kinds', () => {
    const w = worldWith('knives');
    run(w, A.Throw);
    w.weapon = 'flask';
    run(w, 0, KNIFE_COOLDOWN);
    run(w, A.Throw);
    run(w, 0, THROW_COOLDOWN);
    run(w, A.Throw);
    expect(w.projectiles.length).toBeLessThanOrEqual(MAX_HERO_PROJECTILES);
  });
});

describe('fire flask', () => {
  it('spawns in front with its start velocity and falls with gravity', () => {
    const w = worldWith('flask');
    const b = w.hero.body;
    run(w, A.Throw);
    const p = w.projectiles[0];
    expect(p.kind).toBe('flask');
    expect(p.body.w).toBe(px(FLASK_SIZE));
    expect(p.body.h).toBe(px(FLASK_SIZE));
    // The first update runs in the tick after the throw.
    expect(p.body.x).toBe(b.x + b.w);
    expect(p.body.y).toBe(b.y + px(10));
    expect(p.body.vx).toBe(FLASK_VX);
    expect(p.body.vy).toBe(FLASK_VY);
    run(w, 0);
    expect(w.projectiles[0].body.vy).toBe(FLASK_VY + GRAVITY);
    expect(w.projectiles[0].body.y).toBe(b.y + px(10) + FLASK_VY + GRAVITY);
    const ys: number[] = [];
    for (let i = 0; i < 30 && w.projectiles[0].state === 'fly'; i++) {
      run(w, 0);
      ys.push(w.projectiles[0].body.y);
    }
    // Rises, then falls: an arc.
    expect(Math.min(...ys)).toBeLessThan(ys[0]);
    expect(ys[ys.length - 1]).toBeGreaterThan(Math.min(...ys));
  });

  it('turns into fire on the floor, 24x10 px, sitting on it, and goes out after FLASK_BURN ticks', () => {
    const w = worldWith('flask');
    run(w, A.Throw);
    let n = 0;
    while (w.projectiles[0]?.state === 'fly' && n++ < 200) run(w, 0);
    const p = w.projectiles[0];
    expect(p.state).toBe('burn');
    expect(p.body.w).toBe(px(FLASK_BURN_W));
    expect(p.body.h).toBe(px(FLASK_BURN_H));
    expect(p.body.y + p.body.h).toBe(7 * TILE);
    expect(p.timer).toBe(FLASK_BURN);
    run(w, 0, FLASK_BURN - 1);
    expect(w.projectiles).toHaveLength(1);
    run(w, 0);
    expect(w.projectiles).toHaveLength(0);
  });

  it('burns on the floor below when it hits a wall', () => {
    const w = worldWith('flask');
    w.hero.body.x = 18 * TILE;
    w.hero.facing = 1;
    run(w, A.Throw);
    let n = 0;
    while (w.projectiles[0]?.state === 'fly' && n++ < 200) run(w, 0);
    const p = w.projectiles[0];
    expect(p.state).toBe('burn');
    expect(p.body.y + p.body.h).toBe(7 * TILE);
    expect(p.body.x + (p.body.w >> 1)).toBeLessThan(20 * TILE);
  });

  it('hits an enemy standing in the fire 4 times in 60 ticks', () => {
    // Find where the flask lands, then stand an enemy beside it so only the fire reaches it.
    const probe = worldWith('flask');
    run(probe, A.Throw);
    let n = 0;
    while (probe.projectiles[0]?.state === 'fly' && n++ < 200) run(probe, 0);
    const burn = probe.projectiles[0].body;
    const cx = burn.x + (burn.w >> 1);

    const w = worldWith('flask');
    const e = addEnemy(w, 0, 10);
    // Hold the Hollow in place; it would walk out of the fire.
    const pinned = (input: number): void => {
      e.body.x = cx + px(6);
      run(w, input);
    };
    pinned(A.Throw);
    n = 0;
    while (w.projectiles[0]?.state === 'fly' && n++ < 200) pinned(0);
    expect(w.projectiles[0].state).toBe('burn');
    expect(e.hp).toBe(9);
    for (let i = 0; i < FLASK_BURN; i++) pinned(0);
    expect(w.projectiles).toHaveLength(0);
    expect(e.hp).toBe(6);
  });

  it('bursts into fire where it hits an enemy in flight', () => {
    const w = worldWith('flask');
    const e = addEnemy(w, 70, 10);
    run(w, A.Throw);
    let n = 0;
    while (w.projectiles[0]?.state === 'fly' && n++ < 200) run(w, 0);
    expect(w.projectiles[0].state).toBe('burn');
    expect(e.hp).toBe(9);
  });
});

describe('sickle', () => {
  it('spawns in front with its start velocity and falls with half gravity', () => {
    const w = worldWith('sickle');
    const b = w.hero.body;
    run(w, A.Throw);
    const p = w.projectiles[0];
    expect(p.kind).toBe('sickle');
    expect(p.body.x).toBe(b.x + b.w);
    expect(p.body.y).toBe(b.y + px(10));
    expect(p.body.w).toBe(px(SICKLE_SIZE));
    expect(p.body.h).toBe(px(SICKLE_SIZE));
    expect(p.body.vx).toBe(SICKLE_VX);
    expect(p.body.vy).toBe(SICKLE_VY);
    run(w, 0);
    expect(w.projectiles[0].body.vy).toBe(SICKLE_VY + GRAVITY / 2);
  });

  it('throws to the left from the back edge when facing left', () => {
    const w = worldWith('sickle');
    run(w, A.Left | A.Throw);
    const p = w.projectiles[0];
    expect(p.dir).toBe(-1);
    expect(p.body.x).toBe(w.hero.body.x - px(SICKLE_SIZE));
    expect(p.body.vx).toBe(-SICKLE_VX);
  });

  it('passes through two enemies in a row and hits each once', () => {
    const w = worldWith('sickle');
    const a = addEnemy(w, 70, 5, 80);
    const b = addEnemy(w, 90, 5, 80);
    run(w, A.Throw);
    run(w, 0, 30);
    expect(a.hp).toBe(4);
    expect(b.hp).toBe(4);
    expect(w.projectiles).toHaveLength(1);
    expect(w.projectiles[0].hits).toEqual([a.id, b.id]);
    run(w, 0, 150);
    expect(a.hp).toBe(4);
    expect(b.hp).toBe(4);
  });

  it('is removed on a wall', () => {
    const w = worldWith('sickle');
    w.hero.body.x = 18 * TILE;
    run(w, A.Throw);
    run(w, 0, 30);
    expect(w.projectiles).toHaveLength(0);
  });

  it('is removed when it lands on the floor', () => {
    const w = worldWith('sickle');
    run(w, A.Throw);
    run(w, 0, 120);
    expect(w.projectiles).toHaveLength(0);
  });
});

describe('weapon pickups', () => {
  it('change what the next throw spawns', () => {
    const w = createWorld(room(), 1, FIXED);
    expect(w.weapon).toBe('spear');
    run(w, A.Throw);
    expect(w.projectiles[0].kind).toBe('spear');
    run(w, A.Right, 30);
    expect(w.weapon).toBe('knives');
    run(w, 0, 100);
    run(w, A.Throw);
    expect(w.projectiles[w.projectiles.length - 1].kind).toBe('knives');
  });
});

describe('weapon determinism', () => {
  it('gives the same hash for the same inputs, and the hash covers hits', () => {
    const make = (): World => {
      nextEnemyId = 1;
      const w = worldWith('sickle');
      addEnemy(w, 70, 5, 80);
      run(w, A.Throw);
      run(w, 0, 10);
      return w;
    };
    const a = make();
    const b = make();
    expect(hashWorld(a)).toBe(hashWorld(b));
    b.projectiles[0].hits.push(999);
    expect(hashWorld(a)).not.toBe(hashWorld(b));
  });
});
