import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { restoreRespawn } from '../../src/sim/damage';
import { createFiend } from '../../src/sim/enemies/fiend';
import type { Enemy } from '../../src/sim/enemies';
import { px } from '../../src/sim/fixed';
import { A } from '../../src/sim/input';
import { parseLevel, T } from '../../src/sim/level';
import { TILE } from '../../src/sim/physics';
import { heroThrowsInPlay, lureInPlay, throwLure, type Projectile } from '../../src/sim/projectiles';
import { BOSS_INTRO, HERO_THROW_RANGE, LURE_MAX_BOUNCES, LURE_PICKUP_DELAY, MAX_HERO_PROJECTILES } from '../../src/sim/tuning';
import { createWorld, hashWorld, step, type World } from '../../src/sim/world';

const FIXED = { jumpMode: 'fixed' } as const;
const COLS = 30;

/** Air in rows 0-5, floor in rows 6-7; the hero stands in column 1 on row 5. `put` places letters (col, row). */
function arena(put: [number, number, string][] = [], header: string[] = [], pit?: [number, number]): World {
  const rows: string[][] = [];
  for (let r = 0; r < 8; r++) {
    const wall = r >= 6 ? '#' : '.';
    rows.push(Array.from({ length: COLS }, (_, c) => (c === 0 || c === COLS - 1 ? '#' : wall)));
  }
  if (pit) for (let c = pit[0]; c <= pit[1]; c++) rows[6][c] = rows[7][c] = '.';
  rows[5][1] = 'P';
  for (const [c, r, ch] of put) rows[r][c] = ch;
  return createWorld(parseLevel([...header, '---', ...rows.map((r) => r.join(''))].join('\n')), 1, FIXED);
}

function standAt(w: World, tx: number): void {
  const b = w.hero.body;
  b.x = tx * TILE + ((TILE - b.w) >> 1);
  b.y = 6 * TILE - b.h;
  b.onGround = true;
  w.hero.facing = 1;
}

function run(w: World, n: number, input = 0): void {
  for (let i = 0; i < n; i++) step(w, input);
}

/** A fresh press of `buttons`: one tick with them held, one with nothing. */
function press(w: World, buttons: number): void {
  step(w, buttons);
  step(w, 0);
}

function eventData(w: World, ticks: number): number[] {
  const seen: number[] = [];
  for (let i = 0; i < ticks; i++) {
    step(w, 0);
    for (const e of w.events) if (e.type === 'lure') seen.push(e.data);
  }
  return seen;
}

function addEnemy(w: World, xPx: number): Enemy {
  const e: Enemy = {
    id: w.nextId++,
    kind: 'hollow',
    body: { x: px(xPx), y: 6 * TILE - px(28), w: px(12), h: px(28), vx: 0, vy: 0, onGround: true, onLadder: false },
    dir: -1,
    state: 'walk',
    timer: 0,
    hp: 10,
    spawner: 0,
    placed: -1,
    originY: 0,
    flash: 0,
    aux: [],
  };
  w.enemies.push(e);
  return e;
}

/** A lure in flight (state fly), its centre at (cx, cy) sub-units, moving by `vx`. */
function flyingLure(w: World, cx: number, cy: number, vx = 0): Projectile {
  const size = px(8);
  const p: Projectile = {
    id: w.nextId++, kind: 'lure', body: { x: cx - (size >> 1), y: cy - (size >> 1), w: size, h: size, vx, vy: 0, onGround: false, onLadder: false },
    dir: 1, state: 'fly', timer: 1, owner: 'hero', volley: 0, hits: [], lure: { bounces: 0, landedAt: -1 },
  };
  p.volley = p.id;
  w.projectiles.push(p);
  return p;
}

const withChicken = (w: World): World => {
  w.chicken = true;
  return w;
};

describe('the lure throw', () => {
  it('without the chicken, Up + Throw throws the weapon', () => {
    const w = arena();
    standAt(w, 3);
    step(w, A.Up | A.Throw);
    expect(w.projectiles).toHaveLength(1);
    expect(w.projectiles[0].kind).toBe('spear');
    expect(lureInPlay(w)).toBeUndefined();
  });

  it('with the chicken, Up + Throw throws the lure and it lands 48 to 80 px ahead, bouncing then resting', () => {
    const w = withChicken(arena());
    standAt(w, 3);
    const startX = w.hero.body.x + w.hero.body.w;
    step(w, A.Up | A.Throw);
    expect(w.projectiles.map((p) => p.kind)).toEqual(['lure']);
    const lure = lureInPlay(w)!;
    expect(lure.owner).toBe('hero');
    expect(lure.hits).toEqual([]);
    const seen = eventData(w, 150);
    expect(seen.filter((d) => d === 1).length).toBeGreaterThanOrEqual(1);
    expect(seen.filter((d) => d === 1).length).toBeLessThanOrEqual(LURE_MAX_BOUNCES);
    expect(seen.filter((d) => d === 2)).toHaveLength(1);
    expect(seen.indexOf(2)).toBe(seen.length - 1);
    expect(lure.state).toBe('rest');
    expect(lure.body.y + lure.body.h).toBe(6 * TILE);
    const dist = (lure.body.x - startX) / px(1);
    expect(dist).toBeGreaterThanOrEqual(48);
    expect(dist).toBeLessThanOrEqual(80);
  });

  it('the lure is no weapon: it does not count, hurts nobody and touches no prop', () => {
    // A switch (linked to a gate) and a cracked wall right where the lure bounces.
    const w = withChicken(arena([[6, 5, 'x'], [6, 4, 'x'], [8, 4, '%'], [8, 5, '%'], [20, 5, 'p']], ['links: 6,5>20,5']));
    standAt(w, 3);
    const foe = addEnemy(w, 7 * 16 + 4);
    const props = w.props.map((p) => `${p.kind}:${p.state}:${p.hp}`);
    step(w, A.Up | A.Throw);
    const lure = lureInPlay(w)!;
    // A lure never counts; two weapons may still fly.
    expect(heroThrowsInPlay(w)).toBe(0);
    // Two weapons go the other way (they would trigger the props); the lure stays.
    w.hero.facing = -1;
    step(w, 0);
    for (let i = 0; i < MAX_HERO_PROJECTILES; i++) {
      w.hero.throwCooldown = 0;
      step(w, A.Throw);
      // Both throws are out at once next to the lure (the knife-free arena makes the first one stick or fly on).
      expect(w.projectiles.some((p) => p.kind === 'spear')).toBe(true);
      step(w, 0);
    }
    w.projectiles = w.projectiles.filter((p) => p.kind === 'lure');
    expect(lureInPlay(w)).toBe(lure);
    run(w, 100);
    expect(foe.hp).toBe(10);
    expect(lure.state).toBe('rest');
    expect(lure.hits).toEqual([]);
    expect(w.props.map((p) => `${p.kind}:${p.state}:${p.hp}`)).toEqual(props);
  });

  it('two weapons in flight and the lure are allowed together', () => {
    const w = withChicken(arena());
    standAt(w, 3);
    step(w, A.Up | A.Throw);
    step(w, 0);
    run(w, 12);
    for (let i = 0; i < 2; i++) {
      w.hero.throwCooldown = 0;
      press(w, A.Throw);
    }
    expect(w.projectiles.filter((p) => p.kind === 'spear')).toHaveLength(2);
    expect(lureInPlay(w)).toBeDefined();
  });

  it('a lure inside a cracked wall tile range never breaks it', () => {
    const w = withChicken(arena([[6, 4, '%'], [6, 5, '%']]));
    standAt(w, 3);
    step(w, A.Up | A.Throw);
    const crack = w.props.find((p) => p.kind === 'cracked')!;
    run(w, 120);
    expect(crack.state).not.toBe('gone');
    expect(crack.hp).toBe(3);
  });

  it('only one lure: a second Up + Throw throws the weapon', () => {
    const w = withChicken(arena());
    standAt(w, 3);
    step(w, A.Up | A.Throw);
    step(w, 0);
    run(w, 12);
    w.hero.throwCooldown = 0;
    expect(throwLure(w)).toBe(false);
    press(w, A.Up | A.Throw);
    expect(w.projectiles.filter((p) => p.kind === 'lure')).toHaveLength(1);
    expect(w.projectiles.filter((p) => p.kind === 'spear')).toHaveLength(1);
  });

  it('the second chicken alone cannot be thrown', () => {
    const w = arena();
    w.chicken2 = true;
    standAt(w, 3);
    step(w, A.Up | A.Throw);
    expect(w.projectiles.map((p) => p.kind)).toEqual(['spear']);
  });

  it('a hero throw range does not remove it', () => {
    const w = withChicken(arena());
    standAt(w, 3);
    step(w, A.Up | A.Throw);
    const lure = lureInPlay(w)!;
    run(w, 3);
    expect(lure.state).toBe('fly');
    // The hero is moved far away while the lure is still flying (the range rule only applies to flights).
    standAt(w, 25);
    expect((w.hero.body.x - lure.body.x) / px(1)).toBeGreaterThan(HERO_THROW_RANGE);
    step(w, 0);
    expect(lure.state).toBe('fly');
    expect(lureInPlay(w)).toBe(lure);
  });

  it('a flying lure hurts no Hollow and no Spire Fiend, which does not dodge it', () => {
    const w = withChicken(arena());
    standAt(w, 1);
    const foe = addEnemy(w, 10 * 16);
    const fiend = createFiend(w.nextId++, 14, 3, 0);
    fiend.state = 'hover';
    w.enemies.push(fiend);
    const hp = [foe.hp, fiend.hp];
    const l1 = flyingLure(w, foe.body.x + (foe.body.w >> 1), foe.body.y + px(14), 0);
    const l2 = flyingLure(w, fiend.body.x + px(30) + px(8), fiend.body.y + px(9), -px(4));
    const events: string[] = [];
    for (let i = 0; i < 2; i++) {
      step(w, 0);
      for (const e of w.events) events.push(e.type);
    }
    expect([foe.hp, fiend.hp]).toEqual(hp);
    expect(events.filter((t) => t === 'enemyHit' || t === 'enemyDie')).toEqual([]);
    expect(fiend.state).not.toBe('dodge');
    expect(w.projectiles).toContain(l1);
    expect(w.projectiles).toContain(l2);
  });

  it('a flying lure does not hurt the Bell Warden (no hit, no block)', () => {
    const w = createWorld(parseLevel(readFileSync(new URL('../../levels/boss-test.txt', import.meta.url), 'utf8')), 1, FIXED);
    w.chicken = true;
    const boss = w.boss!;
    for (let i = 0; i < 300 && boss.state === 'dormant'; i++) step(w, A.Right);
    for (let i = 0; i < BOSS_INTRO + 2 && boss.state !== 'idle'; i++) step(w, 0);
    expect(boss.state).toBe('idle');
    const hp = boss.hp;
    const weak = { x: boss.body.x + px(20), y: boss.body.y + px(42) };
    const lure = flyingLure(w, weak.x, weak.y, 0);
    const lure2 = flyingLure(w, boss.body.x + px(20), boss.body.y + px(10), 0);
    const types: string[] = [];
    for (let i = 0; i < 2; i++) {
      step(w, 0);
      w.hero.invuln = 99;
      for (const e of w.events) types.push(e.type);
    }
    expect(boss.hp).toBe(hp);
    expect(types.filter((t) => t === 'bossHit' || t === 'bossBlock')).toEqual([]);
    expect(w.projectiles).toContain(lure);
    expect(w.projectiles).toContain(lure2);
  });
});

describe('the lure and the other Up rules', () => {
  const header = ['links: 5,5>10,5'];

  it('Up + Throw on a lever throws the lure and leaves the lever', () => {
    const w = withChicken(arena([[5, 5, 'l'], [10, 5, 'p']], header));
    standAt(w, 5);
    step(w, A.Up | A.Throw);
    expect(lureInPlay(w)).toBeDefined();
    expect(w.props.find((p) => p.kind === 'lever')!.state).toBe('idle');
    // Up alone still pulls it.
    run(w, 3, A.Up);
    expect(w.props.find((p) => p.kind === 'lever')!.state).toBe('open');
  });

  it('at a ladder centre Up grabs the ladder, not the lure', () => {
    const w = withChicken(arena([[5, 4, 'H'], [5, 5, 'H']]));
    standAt(w, 5);
    step(w, A.Up | A.Throw);
    expect(w.hero.state).toBe('climb');
    expect(lureInPlay(w)).toBeUndefined();
    expect(w.projectiles).toHaveLength(0);
  });

  it('Down + Throw stays the crouching weapon throw', () => {
    const w = withChicken(arena());
    standAt(w, 3);
    step(w, A.Down | A.Throw);
    expect(w.projectiles.map((p) => p.kind)).toEqual(['spear']);
    expect(w.hero.state).toBe('crouch');
  });

  it('Up + Down + Throw is a weapon throw, not a lure', () => {
    const w = withChicken(arena());
    standAt(w, 3);
    step(w, A.Up | A.Down | A.Throw);
    expect(w.projectiles.map((p) => p.kind)).toEqual(['spear']);
  });

  it('during the throw cooldown Up + Throw on a lever pulls the lever (no lure is thrown, so nothing is skipped)', () => {
    const w = withChicken(arena([[5, 5, 'l'], [10, 5, 'p']], header));
    standAt(w, 5);
    w.hero.throwCooldown = 5;
    // The fresh press is the first tick: the lever must open on that very tick.
    step(w, A.Up | A.Throw);
    expect(w.projectiles).toHaveLength(0);
    expect(w.props.find((p) => p.kind === 'lever')!.state).toBe('open');
  });

  it('in mid-air Up + Throw throws the lure', () => {
    const w = withChicken(arena());
    standAt(w, 3);
    step(w, A.Jump);
    step(w, 0);
    expect(['jump', 'fall']).toContain(w.hero.state);
    step(w, A.Up | A.Throw);
    expect(w.projectiles.map((p) => p.kind)).toEqual(['lure']);
  });
});

describe('the lure comes back', () => {
  it('a lure falling into a pit comes back (event 3) and the chicken stays', () => {
    const w = withChicken(arena([], [], [6, 14]));
    standAt(w, 3);
    step(w, A.Up | A.Throw);
    const seen = eventData(w, 120);
    expect(seen).toContain(3);
    expect(lureInPlay(w)).toBeUndefined();
    expect(w.chicken).toBe(true);
    // The hero carries it again.
    w.hero.throwCooldown = 0;
    press(w, A.Up | A.Throw);
    expect(lureInPlay(w)).toBeDefined();
  });

  it('a respawn gives the lure back', () => {
    const w = withChicken(arena());
    standAt(w, 3);
    step(w, A.Up | A.Throw);
    run(w, 10);
    expect(lureInPlay(w)).toBeDefined();
    restoreRespawn(w);
    expect(lureInPlay(w)).toBeUndefined();
    expect(w.chicken).toBe(true);
  });

  it('the hero picks it up by touching it, not within 30 ticks of the throw', () => {
    expect(LURE_PICKUP_DELAY).toBe(30);
    const w = withChicken(arena());
    const body = { x: 0, y: 0, w: px(8), h: px(8), vx: 0, vy: 0, onGround: true, onLadder: false };
    standAt(w, 5);
    const hb = w.hero.body;
    body.x = hb.x;
    body.y = 6 * TILE - px(8);
    const p: Projectile = {
      id: w.nextId++, kind: 'lure', body, dir: 1, state: 'rest', timer: 5, owner: 'hero', volley: 0, hits: [],
      lure: { bounces: 1, landedAt: 3 },
    };
    w.projectiles.push(p);
    run(w, 10);
    expect(lureInPlay(w)).toBe(p);
    run(w, LURE_PICKUP_DELAY);
    expect(lureInPlay(w)).toBeUndefined();
    // Away from it, a resting lure stays.
    const q: Projectile = { ...p, id: w.nextId++, timer: 100, body: { ...body, x: 20 * TILE } };
    w.projectiles.push(q);
    run(w, 20);
    expect(lureInPlay(w)).toBe(q);
  });

  it('a resting lure that loses its floor falls and is given back', () => {
    const w = withChicken(arena());
    standAt(w, 25);
    const hb = w.hero.body;
    hb.x = 27 * TILE;
    const lure = flyingLure(w, 8 * TILE + px(8), 6 * TILE - px(4), 0);
    lure.state = 'rest';
    lure.timer = 100;
    lure.lure = { bounces: 1, landedAt: 3 };
    run(w, 3);
    expect(lure.state).toBe('rest');
    // The floor under it goes away.
    for (const ty of [6, 7]) for (const tx of [7, 8, 9]) w.map.tiles[ty * w.map.w + tx] = T.Empty;
    step(w, 0);
    expect(lure.state).toBe('fly');
    expect(eventData(w, 120)).toEqual([3]);
    expect(lureInPlay(w)).toBeUndefined();
    expect(w.chicken).toBe(true);
  });

  it('a pick-up emits event 3', () => {
    const w = withChicken(arena());
    standAt(w, 5);
    const hb = w.hero.body;
    w.projectiles.push({
      id: w.nextId++, kind: 'lure', body: { x: hb.x, y: 6 * TILE - px(8), w: px(8), h: px(8), vx: 0, vy: 0, onGround: true, onLadder: false },
      dir: 1, state: 'rest', timer: 99, owner: 'hero', volley: 0, hits: [], lure: { bounces: 1, landedAt: 3 },
    });
    expect(eventData(w, 3)).toEqual([3]);
  });
});

describe('the world hash', () => {
  const withLure = (): World => {
    const w = withChicken(arena());
    standAt(w, 3);
    step(w, A.Up | A.Throw);
    return w;
  };

  it('a world without a lure hashes as before, and a lure changes it', () => {
    const a = arena();
    expect(hashWorld(a)).toBe(hashWorld(arena()));
    expect(hashWorld(withLure())).not.toBe(hashWorld(a));
  });

  it('the lure bounce count and first-contact tick are part of the hash', () => {
    const base = hashWorld(withLure());
    expect(hashWorld(withLure())).toBe(base);
    const b = withLure();
    lureInPlay(b)!.lure!.bounces++;
    expect(hashWorld(b)).not.toBe(base);
    const c = withLure();
    lureInPlay(c)!.lure!.landedAt = 7;
    expect(hashWorld(c)).not.toBe(base);
  });
});
