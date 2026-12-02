import { describe, expect, it } from 'vitest';
import { restoreRespawn } from '../../src/sim/damage';
import { createBellbat } from '../../src/sim/enemies/bellbat';
import { px } from '../../src/sim/fixed';
import { parseLevel, T } from '../../src/sim/level';
import { TILE } from '../../src/sim/physics';
import type { Projectile, WeaponKind } from '../../src/sim/projectiles';
import { throwWeapon } from '../../src/sim/projectiles';
import { TRAP_LINES } from '../../src/sim/lines';
import { BLAST_DAMAGE, BLAST_RADIUS, CRACKED_HP, FLASK_BURN } from '../../src/sim/tuning';
import { createWorld, step, type World } from '../../src/sim/world';

const FIXED = { jumpMode: 'fixed' } as const;
const COLS = 20;

/** Air in rows 0-5, floor in rows 6-7; the hero stands in column 1 on row 5. `put` places letters (col, row). */
function arena(put: [number, number, string][] = [], header: string[] = []): World {
  const rows: string[][] = [];
  for (let r = 0; r < 8; r++) {
    const wall = r >= 6 ? '#' : '.';
    rows.push(Array.from({ length: COLS }, (_, c) => (c === 0 || c === COLS - 1 ? '#' : wall)));
  }
  rows[5][1] = 'P';
  for (const [c, r, ch] of put) rows[r][c] = ch;
  return createWorld(parseLevel([...header, '---', ...rows.map((r) => r.join(''))].join('\n')), 1, FIXED);
}

function run(w: World, n: number): void {
  for (let i = 0; i < n; i++) step(w, 0);
}

function count(w: World, type: string, n: number): number {
  let c = 0;
  for (let i = 0; i < n; i++) {
    step(w, 0);
    c += w.events.filter((e) => e.type === type).length;
  }
  return c;
}

/** The hero stands flush against the wall in column `tx` and throws `kind` at it. */
function throwAt(w: World, kind: WeaponKind, tx: number): void {
  const b = w.hero.body;
  b.x = tx * TILE - b.w - px(1);
  b.y = 6 * TILE - b.h;
  w.hero.facing = 1;
  w.weapon = kind;
  w.hero.throwCooldown = 0;
  expect(throwWeapon(w)).toBe(true);
  run(w, 40);
  w.projectiles = [];
}

/** A burning flask on the floor, its box centred on `cx` (tile units, may be fractional). */
function fireAt(w: World, cx: number): void {
  const bw = px(24);
  const bh = px(10);
  const p: Projectile = {
    id: w.nextId++,
    kind: 'flask',
    body: { x: Math.round(cx * TILE) - (bw >> 1), y: 6 * TILE - bh, w: bw, h: bh, vx: 0, vy: 0, onGround: true, onLadder: false },
    dir: 1,
    state: 'burn',
    timer: FLASK_BURN,
    owner: 'hero',
    volley: 0,
    hits: [],
  };
  p.volley = p.id;
  w.projectiles.push(p);
}

/** A cracked wall of four tiles in column 8 (rows 2-5). */
const WALL: [number, number, string][] = [2, 3, 4, 5].map((r) => [8, r, '%']);

describe('cracked wall', () => {
  it('breaks after three hits of any weapon', () => {
    expect(CRACKED_HP).toBe(3);
    const w = arena(WALL);
    const p = w.props[0];
    expect(w.map.tiles[p.tiles[0]]).toBe(T.Solid);
    const kinds: WeaponKind[] = ['spear', 'flask', 'sickle'];
    for (let i = 0; i < 3; i++) {
      expect(p.state).not.toBe('gone');
      expect(p.hp).toBe(CRACKED_HP - i);
      throwAt(w, kinds[i], 8);
    }
    expect(p.state).toBe('gone');
    expect(p.tiles.every((t) => w.map.tiles[t] === T.Empty)).toBe(true);
  });

  it('emits wallHit per hit and wallBreak on the last', () => {
    const w = arena(WALL);
    let hits = 0;
    let breaks = 0;
    for (let i = 0; i < 3; i++) {
      const b = w.hero.body;
      b.x = 8 * TILE - b.w - px(1);
      b.y = 6 * TILE - b.h;
      w.weapon = 'spear';
      w.hero.throwCooldown = 0;
      throwWeapon(w);
      for (let t = 0; t < 20; t++) {
        step(w, 0);
        hits += w.events.filter((e) => e.type === 'wallHit').length;
        breaks += w.events.filter((e) => e.type === 'wallBreak').length;
      }
    }
    expect(hits).toBe(3);
    expect(breaks).toBe(1);
  });

  it('counts a knife fan as one hit', () => {
    const w = arena(WALL);
    throwAt(w, 'knives', 8);
    expect(w.props[0].hp).toBe(CRACKED_HP - 1);
  });

  it('breaks from one explosion', () => {
    const w = arena([...WALL, [10, 5, 'B']]);
    // The barrel sits two tiles right of the wall, inside the blast.
    fireAt(w, 10.5);
    run(w, 2);
    expect(w.props[0].state).toBe('gone');
  });

  it('stays broken after a respawn', () => {
    const w = arena(WALL);
    w.props[0].hp = 1;
    throwAt(w, 'spear', 8);
    expect(w.props[0].state).toBe('gone');
    restoreRespawn(w);
    expect(w.props[0].state).toBe('gone');
    expect(w.map.tiles[w.props[0].tiles[0]]).toBe(T.Empty);
  });
});

describe('barricade', () => {
  const BAR: [number, number, string][] = [[8, 4, 'X'], [8, 5, 'X']];

  it('burns away when fire touches it, and stays gone after a respawn', () => {
    const w = arena(BAR);
    const p = w.props[0];
    expect(w.map.tiles[p.tiles[0]]).toBe(T.Solid);
    throwAt(w, 'flask', 8);
    expect(p.state).toBe('gone');
    expect(p.tiles.every((t) => w.map.tiles[t] === T.Empty)).toBe(true);
    restoreRespawn(w);
    expect(p.state).toBe('gone');
    expect(w.map.tiles[p.tiles[0]]).toBe(T.Empty);
  });

  it('emits burn', () => {
    const w = arena(BAR);
    fireAt(w, 7.5);
    expect(count(w, 'burn', 3)).toBe(1);
  });

  it('is not hurt by a spear', () => {
    const w = arena(BAR);
    throwAt(w, 'spear', 8);
    expect(w.props[0].state).not.toBe('gone');
  });
});

describe('dynamite barrel', () => {
  const BARREL: [number, number, string] = [8, 5, 'B'];

  it('explodes when fire touches it: wall in range breaks, enemy in range takes 3, the hero is hurt', () => {
    expect(BLAST_RADIUS).toBe(32);
    expect(BLAST_DAMAGE).toBe(3);
    const w = arena([BARREL, [10, 5, '%'], [10, 4, '%']]);
    const bat = createBellbat(w.nextId++, 8, 4, -1);
    bat.hp = 5;
    w.enemies.push(bat);
    w.hero.armour = 1;
    const b = w.hero.body;
    b.x = 6 * TILE + px(2);
    b.y = 6 * TILE - b.h;
    fireAt(w, 7.5);
    const events = new Set<string>();
    for (let i = 0; i < 3; i++) {
      step(w, 0);
      for (const e of w.events) events.add(e.type);
    }
    expect(events.has('explode')).toBe(true);
    expect(w.props[0].state).toBe('gone');
    expect(w.props[1].state).toBe('gone');
    expect(bat.hp).toBe(2);
    expect(w.hero.armour).toBe(0);
    expect(w.hero.state).toBe('hurt');
  });

  it('does not reach what lies outside the blast', () => {
    const w = arena([BARREL, [13, 5, '%'], [13, 4, '%']]);
    fireAt(w, 7.5);
    run(w, 3);
    const [wall, barrel] = w.props;
    expect(barrel.state).toBe('gone');
    expect(wall.state).not.toBe('gone');
  });

  it('is not set off by a spear', () => {
    const w = arena([BARREL]);
    throwAt(w, 'spear', 8);
    expect(w.props[0].state).not.toBe('gone');
  });

  it('a barrel next to a barrel goes off on the next tick', () => {
    const w = arena([BARREL, [10, 5, 'B']]);
    expect(w.props.map((p) => p.kind)).toEqual(['barrel', 'barrel']);
    fireAt(w, 7.4);
    let first = -1;
    let second = -1;
    for (let i = 0; i < 10 && second < 0; i++) {
      step(w, 0);
      if (first < 0 && w.props[0].state === 'gone') first = i;
      if (w.props[1].state === 'gone') second = i;
    }
    expect(first).toBeGreaterThanOrEqual(0);
    expect(second).toBe(first + 1);
  });

  it('stays gone after a respawn', () => {
    const w = arena([BARREL]);
    fireAt(w, 7.5);
    run(w, 3);
    restoreRespawn(w);
    expect(w.props[0].state).toBe('gone');
    expect(w.map.tiles[w.props[0].tiles[0]]).toBe(T.Empty);
  });
});

describe('trap deaths', () => {
  it('writes at least three trap lines of our own', () => {
    expect(TRAP_LINES.length).toBeGreaterThanOrEqual(3);
    expect(new Set(TRAP_LINES).size).toBe(TRAP_LINES.length);
  });

  it('a death by explosion shows a trap line', () => {
    const w = arena([[8, 5, 'B']]);
    w.hero.armour = 0;
    const b = w.hero.body;
    b.x = 7 * TILE;
    b.y = 6 * TILE - b.h;
    fireAt(w, 7.5);
    run(w, 3);
    expect(w.mode).toBe('dying');
    expect(w.deathByTrap).toBe(true);
    expect(w.deathLine).toBeGreaterThanOrEqual(0);
    expect(w.deathLine).toBeLessThan(TRAP_LINES.length);
  });

  it('a death by falling does not', () => {
    const w = arena();
    const b = w.hero.body;
    b.y = 9 * TILE;
    run(w, 2);
    expect(w.mode).toBe('dying');
    expect(w.deathByTrap).toBe(false);
  });
});
