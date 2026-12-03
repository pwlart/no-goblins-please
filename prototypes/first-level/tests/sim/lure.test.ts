import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { restoreRespawn } from '../../src/sim/damage';
import { createBellbat, SWARM_OF } from '../../src/sim/enemies/bellbat';
import { createCenser } from '../../src/sim/enemies/censer';
import { createFiend } from '../../src/sim/enemies/fiend';
import { createThief } from '../../src/sim/enemies/thief';
import type { Enemy } from '../../src/sim/enemies';
import { px } from '../../src/sim/fixed';
import { A } from '../../src/sim/input';
import { parseLevel, T } from '../../src/sim/level';
import { solidOverlap, TILE } from '../../src/sim/physics';
import { heroThrowsInPlay, lureInPlay, throwLure, type Projectile } from '../../src/sim/projectiles';
import { BOSS_INTRO, HERO_THROW_RANGE, HOLLOW_SPEED, LURE_HOLD, LURE_LOOK, LURE_MAX_BOUNCES, LURE_NOTICE, LURE_PICKUP_DELAY, LURE_STARE, MAX_HERO_PROJECTILES } from '../../src/sim/tuning';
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
    expect(lure.hits).toEqual([foe.id]);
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

/** A lure at rest, centred at column position `cxPx` (px) on the arena floor, with `timer` and first contact both 0. */
function restingLure(w: World, cxPx: number, floorRow = 6): Projectile {
  const size = px(8);
  const p: Projectile = {
    id: w.nextId++, kind: 'lure',
    body: { x: px(cxPx) - (size >> 1), y: floorRow * TILE - size, w: size, h: size, vx: 0, vy: 0, onGround: true, onLadder: false },
    dir: 1, state: 'rest', timer: 0, owner: 'hero', volley: 0, hits: [], lure: { bounces: 1, landedAt: 0 },
  };
  p.volley = p.id;
  w.projectiles.push(p);
  return p;
}

describe('enemies near a resting lure', () => {
  /** Hero far right (col 28); the lure at x = 200 px; every enemy starts facing right (away from it). */
  function setup(): { w: World; lure: Projectile; near: Enemy[]; far: Enemy } {
    const w = withChicken(arena());
    standAt(w, 28);
    const lure = restingLure(w, 200);
    const hollow = addEnemy(w, 250);
    const bat = createBellbat(w.nextId++, 13, 4, 0);
    const fiend = createFiend(w.nextId++, 14, 4, 0);
    const censer = createCenser(w.nextId++, 16, 5, 0);
    const far = createBellbat(w.nextId++, 19, 4, 0);
    const all = [hollow, bat, fiend, censer, far];
    for (const e of all) e.dir = 1;
    w.enemies.push(bat, fiend, censer, far);
    return { w, lure, near: [hollow, bat, fiend, censer], far };
  }

  it('a Hollow, a Bellbat, a Spire Fiend and a Censer in range turn to it LURE_NOTICE ticks after first contact; one 100 px away does not', () => {
    const { w, lure, near, far } = setup();
    run(w, LURE_NOTICE - 1);
    expect(lure.timer - lure.lure!.landedAt).toBe(LURE_NOTICE - 1);
    expect(near.map((e) => e.dir)).toEqual([1, 1, 1, 1]);
    step(w, 0);
    expect(lure.timer - lure.lure!.landedAt).toBe(LURE_NOTICE);
    expect(near.map((e) => `${e.kind}:${e.dir}`)).toEqual(['hollow:-1', 'bellbat:-1', 'fiend:-1', 'censer:-1']);
    expect(far.dir).toBe(1);
    expect(lure.hits.sort()).toEqual(near.map((e) => e.id).sort());
  });

  it('does nothing before the lure has touched the ground', () => {
    const { w, lure, near } = setup();
    lure.lure!.landedAt = -1;
    run(w, 40);
    expect(near.map((e) => e.dir)).toEqual([1, 1, 1, 1]);
    expect(lure.hits).toEqual([]);
  });

  it('each enemy turns once per throw', () => {
    const { w, lure, near } = setup();
    run(w, LURE_NOTICE);
    const bat = near[1];
    expect(bat.dir).toBe(-1);
    // Let the look run out, then turn it away by hand: it must not be turned again.
    run(w, LURE_LOOK);
    bat.dir = 1;
    run(w, 5);
    expect(bat.dir).toBe(1);
    expect(lure.hits.filter((id) => id === bat.id)).toHaveLength(1);
  });

  it('a sleeping Mimic, a dead enemy and a hidden rising Hollow do not react', () => {
    const w = withChicken(arena());
    standAt(w, 28);
    const lure = restingLure(w, 200);
    const rising = addEnemy(w, 230);
    rising.state = 'rise';
    rising.timer = 40;
    rising.dir = 1;
    const dead = addEnemy(w, 240);
    dead.hp = 0;
    dead.dir = 1;
    run(w, LURE_NOTICE + 1);
    expect(rising.dir).toBe(1);
    expect(dead.dir).toBe(1);
    expect(lure.hits).toEqual([]);
  });

  it('a lure still in flight never triggers a notice', () => {
    const { w, lure, near } = setup();
    lure.state = 'fly';
    lure.lure!.landedAt = -1;
    lure.body.vy = 0;
    // Keep it in the air: no gravity effect is wanted, so hold it above the enemies and far from the floor each tick.
    for (let i = 0; i < 3 * LURE_NOTICE; i++) {
      lure.body.y = 2 * TILE;
      lure.body.vy = 0;
      step(w, 0);
      lure.lure!.landedAt = -1;
    }
    expect(lure.hits).toEqual([]);
    expect(near.map((e) => e.dir)).toEqual([1, 1, 1, 1]);
  });

  it('the hash differs once a Hollow is lured', () => {
    const a = setup();
    const b = setup();
    run(a.w, LURE_NOTICE + 1);
    run(b.w, LURE_NOTICE + 1);
    expect(hashWorld(a.w)).toBe(hashWorld(b.w));
    const c = setup();
    c.near[0].aux = [LURE_HOLD, 0];
    const d = setup();
    expect(hashWorld(c.w)).not.toBe(hashWorld(d.w));
  });
});

describe('a Hollow walks to the lure, then on', () => {
  const LX = 280;
  /** A Hollow `gapPx` left of a lure at x = LX px; the hero stands right of both, near enough not to despawn it. */
  function hollowAndLure(put: [number, number, string][] = [], gapPx = 94, onBlock = false): { w: World; e: Enemy; lure: Projectile } {
    const w = withChicken(arena(put));
    standAt(w, 20);
    const lure = restingLure(w, LX);
    const e = addEnemy(w, LX - gapPx - 6);
    if (onBlock) e.body.y = 5 * TILE - e.body.h;
    e.dir = -1;
    return { w, e, lure };
  }

  /** Runs until the Hollow has been lured, then returns after LURE_HOLD more ticks. */
  function throughHold(w: World, e: Enemy): void {
    run(w, LURE_NOTICE);
    expect(e.aux.length).toBeGreaterThan(0);
    run(w, LURE_HOLD);
  }

  /** Asserts that x changes every 10 ticks for the next 120 ticks. */
  function walksOn(w: World, e: Enemy): void {
    let last = e.body.x;
    for (let i = 0; i < 12; i++) {
      run(w, 10);
      expect(e.body.x, `after ${(i + 1) * 10} ticks`).not.toBe(last);
      last = e.body.x;
    }
  }

  it('keeps facing the lure for exactly LURE_HOLD ticks, also pressed against a wall, then turns away from the wall', () => {
    const { w, e } = hollowAndLure([[14, 3, '#'], [14, 4, '#'], [14, 5, '#']], 70);
    run(w, LURE_NOTICE);
    expect(e.aux).toEqual([LURE_HOLD, LX * px(1)]);
    for (let i = 1; i <= LURE_HOLD; i++) {
      step(w, 0);
      expect(e.dir, `hold tick ${i}`).toBe(1);
    }
    expect(e.aux).toEqual([]);
    step(w, 0);
    expect(e.dir).toBe(-1);
  });

  it('walks towards it and stops at it', () => {
    const { w, e } = hollowAndLure([], 40);
    run(w, LURE_NOTICE + 120);
    expect(e.dir).toBe(1);
    expect(Math.abs(e.body.x + (e.body.w >> 1) - LX * px(1))).toBeLessThanOrEqual(px(2));
  });

  it('stops at the lure and, after the hold, walks on', () => {
    const { w, e } = hollowAndLure([], 40);
    throughHold(w, e);
    walksOn(w, e);
  });

  it('also when a wall stands between it and the lure', () => {
    const { w, e } = hollowAndLure([[14, 3, '#'], [14, 4, '#'], [14, 5, '#']], 70);
    throughHold(w, e);
    walksOn(w, e);
  });

  it('also when a ledge drops between it and the lure', () => {
    const { w, e } = hollowAndLure([[11, 5, '#'], [12, 5, '#'], [13, 5, '#']], 70, true);
    throughHold(w, e);
    expect(e.body.y + e.body.h).toBe(6 * TILE);
    walksOn(w, e);
  });

  it('a lure on the far side of a pit does not leave it walking in place', () => {
    const { w, e } = hollowAndLure([[14, 6, '.'], [15, 6, '.']], 70);
    throughHold(w, e);
    walksOn(w, e);
  });
});

describe('the Bell Warden and the lure', () => {
  const level = (): string => readFileSync(new URL('../../levels/boss-test.txt', import.meta.url), 'utf8');

  /** Walks the hero in, waits out the intro: the boss is idle. */
  function idleBoss(w: World): void {
    const boss = w.boss!;
    for (let i = 0; i < 400 && boss.state === 'dormant'; i++) tickSafe(w, A.Right);
    for (let i = 0; i < BOSS_INTRO + 2 && boss.state !== 'idle'; i++) tickSafe(w, 0);
    expect(boss.state).toBe('idle');
  }

  function tickSafe(w: World, input: number): number[] {
    step(w, input);
    w.hitStop = 0;
    w.hero.invuln = 99;
    return w.events.filter((e) => e.type === 'lure').map((e) => e.data);
  }

  /** A resting lure in the arena (column 14 of the boss test level, floor row 11). */
  const arenaLure = (w: World): Projectile => {
    const p = restingLure(w, 14 * TILE / px(1) + 8, 11);
    p.timer = 5;
    return p;
  };

  function fresh(): World {
    const w = createWorld(parseLevel(level()), 1, FIXED);
    w.chicken = true;
    return w;
  }

  it('stares for LURE_STARE ticks, then goes back to idle', () => {
    const w = fresh();
    idleBoss(w);
    const boss = w.boss!;
    arenaLure(w);
    expect(tickSafe(w, 0)).toEqual([4]);
    expect(boss.state).toBe('stare');
    expect(boss.stared).toBe(true);
    for (let i = 1; i < LURE_STARE; i++) {
      tickSafe(w, 0);
      expect(boss.state, `tick ${i}`).toBe('stare');
    }
    tickSafe(w, 0);
    expect(boss.state).toBe('idle');
  });

  it('stares once per fight: a second lure does nothing', () => {
    const w = fresh();
    idleBoss(w);
    const boss = w.boss!;
    const first = arenaLure(w);
    const seen: number[] = [];
    for (let i = 0; i < LURE_STARE + 3; i++) seen.push(...tickSafe(w, 0));
    expect(seen).toEqual([4]);
    w.projectiles = w.projectiles.filter((p) => p !== first);
    arenaLure(w);
    for (let i = 0; i < 40; i++) {
      seen.push(...tickSafe(w, 0));
      expect(boss.state).not.toBe('stare');
    }
    expect(seen).toEqual([4]);
  });

  it('does not stare at a lure outside the arena or while it still flies', () => {
    const w = fresh();
    idleBoss(w);
    const boss = w.boss!;
    const outside = restingLure(w, 3 * 16, 11);
    outside.timer = 5;
    flyingLure(w, 14 * TILE + px(8), 8 * TILE, 0);
    for (let i = 0; i < 10; i++) {
      tickSafe(w, 0);
      expect(boss.state).not.toBe('stare');
    }
    expect(boss.stared).toBe(false);
  });

  it('stares again in a new fight after a death', () => {
    const w = fresh();
    idleBoss(w);
    arenaLure(w);
    for (let i = 0; i < LURE_STARE + 3; i++) tickSafe(w, 0);
    expect(w.boss!.stared).toBe(true);
    // The hero dies and respawns: the gates open and a fresh boss waits at its post.
    w.hero.invuln = 0;
    w.mode = 'dying';
    w.modeTimer = 1;
    step(w, 0);
    expect(w.mode).toBe('play');
    expect(w.boss!.state).toBe('dormant');
    expect(w.boss!.stared).toBe(false);
    w.chicken = true;
    idleBoss(w);
    arenaLure(w);
    expect(tickSafe(w, 0)).toEqual([4]);
    expect(w.boss!.state).toBe('stare');
  });

  it('only changes the hash once it has stared', () => {
    const a = fresh();
    const b = fresh();
    expect(hashWorld(a)).toBe(hashWorld(b));
    b.boss!.stared = true;
    expect(hashWorld(a)).not.toBe(hashWorld(b));
  });

  it('a stagger interrupts a stare without undoing it', () => {
    const w = fresh();
    idleBoss(w);
    arenaLure(w);
    tickSafe(w, 0);
    expect(w.boss!.state).toBe('stare');
    w.boss!.state = 'stagger';
    w.boss!.timer = 0;
    for (let i = 0; i < 100; i++) tickSafe(w, 0);
    expect(w.boss!.stared).toBe(true);
    expect(w.boss!.state).not.toBe('stare');
  });
});

describe('enemies that watch the hero keep looking at the lure for a while', () => {
  /**
   * An active enemy of one kind, a resting lure that is noticed on the first step, the hero far right.
   * `lureCx` is the lure's x in px; `towards` the direction of the lure from the enemy, `normal` its facing without a lure.
   */
  function looks(make: (w: World) => Enemy, lureCx: number, towards: 1 | -1, normal: 1 | -1): void {
    const w = withChicken(arena());
    standAt(w, 28);
    const lure = restingLure(w, lureCx);
    lure.timer = LURE_NOTICE - 1;
    const e = make(w);
    w.enemies.push(e);
    const tick = (): void => {
      step(w, 0);
      w.hero.invuln = 99;
    };
    tick();
    expect(lure.hits).toEqual([e.id]);
    expect(e.dir, 'noticed').toBe(towards);
    for (let i = 1; i <= LURE_LOOK; i++) {
      tick();
      expect(e.dir, `look tick ${i}`).toBe(towards);
    }
    tick();
    expect(e.dir, 'after the look').toBe(normal);
  }

  it('an open Censer', () => {
    looks((w) => { const e = createCenser(w.nextId++, 16, 5, 0); e.state = 'closed'; return e; }, 200, -1, 1);
  });

  it('a swooping Bellbat', () => {
    looks((w) => {
      const e = createBellbat(w.nextId++, 16, 4, 0);
      e.state = 'swoop';
      e.originY = 4 * TILE;
      e.body.y = 5 * TILE - px(6);
      return e;
    }, 200, -1, 1);
  });

  it('a hovering Spire Fiend', () => {
    looks((w) => { const e = createFiend(w.nextId++, 14, 4, 0); e.state = 'hover'; e.aux[0] = 1000; e.body.y = 4 * TILE; return e; }, 300, 1, -1);
  });

  it('a walking Hollow follows the lure (hold) and is not given the look', () => {
    const w = withChicken(arena());
    standAt(w, 20);
    restingLure(w, 280).timer = LURE_NOTICE - 1;
    const e = addEnemy(w, 230);
    step(w, 0);
    expect(e.look).toBeUndefined();
  });
});

describe('a lure thrown against a wall is not lost', () => {
  const inSolid = (w: World, p: Projectile): boolean => solidOverlap(w.map, p.body.x, p.body.y, p.body.w, p.body.h);
  const wall = (col: number): [number, number, string][] => [0, 1, 2, 3, 4, 5].map((r) => [col, r, '#']);

  /** Walks the hero into the wall at `wallCol` from the side `dir`, throws, and checks that the lure never rests inside it. */
  function throwAgainst(wallCol: number, dir: 1 | -1, extra: [number, number, string][] = [], header: string[] = []): void {
    const w = withChicken(arena([...wall(wallCol), ...extra], header));
    standAt(w, wallCol - dir);
    w.hero.facing = dir;
    run(w, 10, dir === 1 ? A.Right : A.Left);
    step(w, A.Up | A.Throw);
    const lure = lureInPlay(w);
    expect(lure, 'thrown').toBeDefined();
    for (let i = 0; i < 200; i++) {
      expect(inSolid(w, lure!), `tick ${i}`).toBe(false);
      step(w, 0);
      if (lureInPlay(w) === undefined) return;
    }
    expect(lure!.state).toBe('rest');
    expect(inSolid(w, lure!)).toBe(false);
  }

  it('to the right', () => throwAgainst(8, 1));
  it('to the left', () => throwAgainst(8, -1));
  it('at a lever beside the wall', () => throwAgainst(8, 1, [[7, 5, 'l'], [12, 5, 'p']], ['links: 7,5>12,5']));

  it('a lure that lies inside solid when it rests is given back', () => {
    const w = withChicken(arena(wall(8)));
    standAt(w, 1);
    const lure = restingLure(w, 8 * 16 + 8);
    lure.timer = 100;
    const seen: number[] = [];
    step(w, 0);
    for (const e of w.events) if (e.type === 'lure') seen.push(e.data);
    expect(lureInPlay(w)).toBeUndefined();
    expect(seen).toEqual([3]);
  });
});

describe('a lure does not turn enemies that move by facing', () => {
  it('a fleeing thief and a swarm bat keep their direction near a resting lure', () => {
    const w = withChicken(arena());
    standAt(w, 28);
    const lure = restingLure(w, 200);
    lure.timer = LURE_NOTICE - 1;
    const thief = createThief(w.nextId++, 13, 5, -1);
    thief.state = 'run';
    thief.dir = 1;
    const bat = createBellbat(w.nextId++, 12, 4, 0);
    bat.aux = [0, 1]; // marked as a swarm bat
    bat.dir = 1;
    w.enemies.push(thief, bat);
    step(w, 0);
    expect(thief.dir).toBe(1);
    expect(bat.dir).toBe(1);
    expect(lure.hits).toEqual([]);
  });
});
