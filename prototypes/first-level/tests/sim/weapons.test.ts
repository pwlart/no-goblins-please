import { beforeEach, describe, expect, it } from 'vitest';
import type { Enemy } from '../../src/sim/enemies';
import { px } from '../../src/sim/fixed';
import { A } from '../../src/sim/input';
import { parseLevel, type Level } from '../../src/sim/level';
import { heroThrowsInPlay, launchBody, throwWeapon, type WeaponKind } from '../../src/sim/projectiles';
import {
  FLASK_BURN,
  FLASK_BURN_H,
  FLASK_AIR_VX,
  FLASK_AIR_VY,
  FLASK_BURN_W,
  FLASK_SIZE,
  FLASK_SPREAD_W,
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
  SICKLE_LIFE,
  SICKLE_OUT,
  SICKLE_SIZE,
  SICKLE_SPEED,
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

  it('hit an enemy once per fan: the knife that hits is spent, the others fly on past it', () => {
    const w = worldWith('knives');
    const e = addEnemy(w, 100, 10);
    run(w, A.Throw);
    for (let i = 0; i < 20 && e.hp === 10; i++) run(w, 0);
    // In the tick of the hit all three knives overlap the enemy (it is 28 px high).
    expect(e.hp).toBe(9);
    expect(w.projectiles).toHaveLength(2);
    expect(w.projectiles.every((p) => p.hits.includes(e.id))).toBe(true);
    run(w, 0, 20);
    expect(w.projectiles).toHaveLength(0);
    expect(e.hp).toBe(9);
  });

  it('the other knives of a fan can still hit a different enemy, once', () => {
    const w = worldWith('knives');
    const e = addEnemy(w, 100, 10);
    const f = addEnemy(w, 120, 10);
    run(w, A.Throw);
    run(w, 0, 20);
    expect(w.projectiles).toHaveLength(0);
    expect(e.hp).toBe(9);
    expect(f.hp).toBe(9);
  });

  it('two fans hit the same enemy once each', () => {
    const w = worldWith('knives');
    const e = addEnemy(w, 100, 10);
    run(w, A.Throw);
    run(w, 0, KNIFE_COOLDOWN);
    run(w, A.Throw);
    run(w, 0, 30);
    expect(e.hp).toBe(8);
  });

  it('a closed Censer blocks every knife of a fan that reaches it', () => {
    const w = worldWith('knives');
    const c = addEnemy(w, 100, 10);
    c.kind = 'censer';
    c.state = 'closed';
    const events: string[] = [];
    run(w, A.Throw);
    for (let i = 0; i < 20; i++) {
      run(w, 0);
      for (const ev of w.events) events.push(ev.type);
    }
    expect(c.hp).toBe(10);
    expect(events.filter((t) => t === 'enemyHit')).toHaveLength(3);
    expect(w.projectiles).toHaveLength(0);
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
  it('still bursts into fire when it falls from far above the hero', () => {
    // A shaft 20 tiles deep: the flask starts at the top, the hero stands on the bottom far below it.
    const rows: string[] = [];
    for (let i = 0; i < 20; i++) rows.push('#' + '.'.repeat(8) + '#');
    rows.push('#..P.....#', '#'.repeat(10));
    const w = createWorld(map(...rows), 1, FIXED);
    w.weapon = 'flask';
    run(w, A.Throw);
    const p = w.projectiles[0];
    // Put it high above him (20 tiles = 320 px, farther than the range), falling straight down.
    p.body.y = px(8);
    p.body.vx = 0;
    p.body.vy = 0;
    for (let i = 0; i < 200 && p.state === 'fly'; i++) run(w, 0);
    expect(p.state).toBe('burn');
    expect(w.projectiles).toContain(p);
  });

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

  it('on the ground the flask arcs as today', () => {
    const w = worldWith('flask');
    const b = launchBody(w.hero, 'flask');
    expect(b.vx).toBe(FLASK_VX);
    expect(b.vy).toBe(FLASK_VY);
  });

  it('in a jump or fall it drops steeply', () => {
    for (const state of ['jump', 'fall'] as const) {
      for (const dir of [1, -1] as const) {
        const w = worldWith('flask');
        w.hero.state = state;
        w.hero.facing = dir;
        const b = launchBody(w.hero, 'flask');
        expect(b.vx).toBe(dir * FLASK_AIR_VX);
        expect(b.vy).toBe(FLASK_AIR_VY);
      }
    }
    // Thrown for real from the air.
    const w = worldWith('flask');
    w.hero.body.y -= 4 * TILE;
    run(w, A.Throw);
    const p = w.projectiles[0];
    expect(p.body.vx).toBe(FLASK_AIR_VX);
    expect(p.body.vy).toBeGreaterThan(0);
  });

  it('the fire spreads from 24 px to 48 px while it burns, around the same centre', () => {
    const w = worldWith('flask');
    run(w, A.Throw);
    let n = 0;
    while (w.projectiles[0]?.state === 'fly' && n++ < 200) run(w, 0);
    const p = w.projectiles[0];
    expect(p.body.w).toBe(px(24));
    const centre2 = 2 * p.body.x + p.body.w;
    let last = p.body.w;
    for (let i = 0; i < FLASK_BURN - 1; i++) {
      run(w, 0);
      expect(w.projectiles[0].body.w).toBeGreaterThanOrEqual(last);
      last = w.projectiles[0].body.w;
      expect(2 * w.projectiles[0].body.x + last).toBe(centre2);
    }
    expect(w.projectiles[0].timer).toBe(1);
    expect(last).toBe(px(FLASK_SPREAD_W));
  });

  it('burning fire does not count towards the limit', () => {
    const w = worldWith('flask');
    for (let i = 0; i < MAX_HERO_PROJECTILES; i++) {
      w.projectiles.push({
        id: w.nextId++, kind: 'flask', dir: 1, state: 'burn', timer: 30, owner: 'hero', volley: w.nextId, hits: [],
        body: { x: px(100 + 40 * i), y: 6 * TILE, w: px(30), h: px(10), vx: 0, vy: 0, onGround: true, onLadder: false },
      });
    }
    expect(heroThrowsInPlay(w)).toBe(0);
    expect(throwWeapon(w)).toBe(true);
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
  it('spawns in front and flies diagonally up and forward, without gravity', () => {
    const w = worldWith('sickle');
    const b = w.hero.body;
    run(w, A.Throw);
    const p = w.projectiles[0];
    expect(p.kind).toBe('sickle');
    expect(p.body.x).toBe(b.x + b.w);
    expect(p.body.y).toBe(b.y + px(10));
    expect(p.body.w).toBe(px(SICKLE_SIZE));
    expect(p.body.h).toBe(px(SICKLE_SIZE));
    expect(p.body.vx).toBe(SICKLE_SPEED);
    expect(p.body.vy).toBe(-SICKLE_SPEED);
    const x0 = p.body.x;
    const y0 = p.body.y;
    run(w, 0, 5);
    expect(w.projectiles[0].body.vy).toBe(-SICKLE_SPEED);
    expect(w.projectiles[0].body.x).toBe(x0 + 5 * SICKLE_SPEED);
    expect(w.projectiles[0].body.y).toBe(y0 - 5 * SICKLE_SPEED);
  });

  it('throws to the left from the back edge when facing left', () => {
    const w = worldWith('sickle');
    run(w, A.Left | A.Throw);
    const p = w.projectiles[0];
    expect(p.dir).toBe(-1);
    expect(p.body.x).toBe(w.hero.body.x - px(SICKLE_SIZE));
    expect(p.body.vx).toBe(-SICKLE_SPEED);
  });

  it('turns after SICKLE_OUT ticks and flies back along the same line', () => {
    const w = worldWith('sickle');
    run(w, A.Throw);
    const start = { x: w.projectiles[0].body.x, y: w.projectiles[0].body.y };
    w.projectiles[0].hits.push(99);
    run(w, 0, SICKLE_OUT - 1);
    expect(w.projectiles[0].state).toBe('fly');
    expect(w.projectiles[0].hits).toEqual([99]);
    run(w, 0);
    const t = w.projectiles[0];
    expect(t.state).toBe('return');
    expect(t.body.vx).toBe(-SICKLE_SPEED);
    expect(t.body.vy).toBe(SICKLE_SPEED);
    expect(t.hits).toEqual([]);
    expect(t.body.x).toBe(start.x + SICKLE_OUT * SICKLE_SPEED);
    expect(t.body.y).toBe(start.y - SICKLE_OUT * SICKLE_SPEED);
    // Keep the hero out of the way so the sickle is not caught.
    w.hero.body.x = 30 * TILE;
    run(w, 0, SICKLE_OUT - 1);
    expect(w.projectiles[0].body.x).toBe(start.x + SICKLE_SPEED);
    expect(w.projectiles[0].body.y).toBe(start.y - SICKLE_SPEED);
  });

  it('hits an enemy once on the way out and once on the way back', () => {
    const w = worldWith('sickle');
    const e = addEnemy(w, 70, 10, 120);
    run(w, A.Throw);
    // Hold the Hollow still so only the sickle acts on it.
    const home = e.body.x;
    for (let i = 0; i < SICKLE_OUT - 1; i++) {
      e.body.x = home;
      run(w, 0);
    }
    expect(e.hp).toBe(9);
    for (let i = 0; i < SICKLE_OUT + 20; i++) {
      e.body.x = home;
      run(w, 0);
    }
    expect(e.hp).toBe(8);
  });

  it('is caught by the hero: removed without a hit, armour unchanged, and the next throw is allowed', () => {
    const w = worldWith('sickle');
    w.hero.armour = 1;
    run(w, A.Throw);
    // A second hero throw in play, so the limit of two is reached and a third throw is refused.
    w.projectiles.push({
      id: w.nextId++,
      kind: 'spear',
      body: { x: w.hero.body.x, y: w.hero.body.y - px(4), w: px(16), h: px(3), vx: 0, vy: 0, onGround: false, onLadder: false },
      dir: 1,
      state: 'fly',
      timer: 0,
      owner: 'hero',
      volley: w.nextId,
      hits: [],
    });
    w.hero.throwCooldown = 0;
    expect(heroThrowsInPlay(w)).toBe(MAX_HERO_PROJECTILES);
    expect(throwWeapon(w)).toBe(false);
    let hits = 0;
    let ticks = 0;
    while (w.projectiles.some((p) => p.kind === 'sickle') && ticks < SICKLE_LIFE) {
      run(w, 0);
      ticks++;
      hits += w.events.filter((ev) => ev.type === 'hit').length;
    }
    // Caught on the way back, not timed out.
    expect(ticks).toBeLessThan(SICKLE_LIFE);
    expect(w.projectiles.some((p) => p.kind === 'sickle')).toBe(false);
    expect(hits).toBe(0);
    expect(w.hero.armour).toBe(1);
    expect(heroThrowsInPlay(w)).toBe(1);
    run(w, 0);
    w.hero.throwCooldown = 0;
    expect(throwWeapon(w)).toBe(true);
  });

  it('vanishes on a solid tile', () => {
    const w = worldWith('sickle');
    w.hero.body.x = 18 * TILE;
    run(w, A.Throw);
    run(w, 0, 30);
    expect(w.projectiles).toHaveLength(0);
  });

  it('vanishes at the map edge', () => {
    const w = worldWith('sickle');
    run(w, A.Left | A.Throw);
    w.hero.body.x = 30 * TILE;
    // Put the sickle next to the left map edge, flying left, so it leaves the map.
    w.projectiles[0].body.x = px(1);
    w.projectiles[0].body.y = 5 * TILE;
    run(w, 0, 2);
    expect(w.projectiles).toHaveLength(0);
  });

  it('vanishes after SICKLE_LIFE ticks', () => {
    const w = worldWith('sickle');
    run(w, A.Throw);
    w.hero.body.x = 20 * TILE;
    // Out of the way of walls, the floor and the hero (and within the throw range of him), so only the time limit ends the flight.
    w.projectiles[0].body.x = 10 * TILE;
    w.projectiles[0].body.y = 0;
    run(w, 0, SICKLE_LIFE - 2);
    expect(w.projectiles).toHaveLength(1);
    run(w, 0, 2);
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
