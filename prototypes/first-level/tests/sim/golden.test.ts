import { describe, expect, it } from 'vitest';
import { restoreRespawn } from '../../src/sim/damage';
import type { Enemy } from '../../src/sim/enemies';
import { px } from '../../src/sim/fixed';
import { A } from '../../src/sim/input';
import { parseLevel, T, tileAt } from '../../src/sim/level';
import { TILE } from '../../src/sim/physics';
import { stuckSpearPlatforms, WEAPON_KINDS, type WeaponKind } from '../../src/sim/projectiles';
import { CHANDELIER_DAMAGE, GOLDEN_PIERCE, GOLDEN_STUCK_TICKS, SPEAR_STUCK_TICKS } from '../../src/sim/tuning';
import { createWorld, step, type World } from '../../src/sim/world';

const FIXED = { jumpMode: 'fixed' } as const;
const COLS = 24;

/** Air in rows 0-5, floor in rows 6-7, a wall in column 20; the hero stands in column 1 on row 5. */
function arena(put: [number, number, string][] = [], header: string[] = []): World {
  const rows: string[][] = [];
  for (let r = 0; r < 8; r++) {
    const wall = r >= 6 ? '#' : '.';
    rows.push(Array.from({ length: COLS }, (_, c) => (c === 0 || c === COLS - 1 || (c === 20 && r < 6) ? '#' : wall)));
  }
  rows[5][1] = 'P';
  for (const [c, r, ch] of put) rows[r][c] = ch;
  return createWorld(parseLevel([...header, '---', ...rows.map((r) => r.join(''))].join('\n')), 1, FIXED);
}

function run(w: World, n: number, input = 0): void {
  for (let i = 0; i < n; i++) step(w, input);
}

let nextId = 1;
function addEnemy(w: World, tx: number, hp = 6): Enemy {
  const e: Enemy = {
    id: 100 + nextId++,
    kind: 'hollow',
    body: { x: tx * TILE + px(2), y: 6 * TILE - px(28), w: px(12), h: px(28), vx: 0, vy: 0, onGround: true, onLadder: false },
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

/** Puts a hero projectile of `kind` into the tile (col, row), as if it had just been thrown there. */
function inject(w: World, kind: WeaponKind, col: number, row: number): void {
  w.weapon = kind;
  step(w, A.Throw);
  const p = w.projectiles[w.projectiles.length - 1];
  p.body.x = col * TILE;
  p.body.y = row * TILE;
  p.body.vx = 0;
  p.body.vy = 0;
}

describe('the golden spear', () => {
  it('is a weapon kind at the end of the list, and its pickup takes it', () => {
    expect(WEAPON_KINDS[WEAPON_KINDS.length - 1]).toBe('golden');
    const w = arena([[3, 5, 'Y']]);
    run(w, 60, A.Right);
    expect(w.weapon).toBe('golden');
    expect(w.spare).toBe('spear');
  });

  it('flies and sticks like the spear', () => {
    const w = arena();
    // Within the throw range of the wall (a spear that flies farther than that is removed).
    w.hero.body.x = 10 * TILE;
    w.weapon = 'golden';
    run(w, 1, A.Throw);
    const p = w.projectiles[0];
    expect(p.kind).toBe('golden');
    expect(p.owner).toBe('hero');
    expect(p.body.vx).toBeGreaterThan(0);
    run(w, 80);
    expect(p.state).toBe('stuck');
    expect(stuckSpearPlatforms(w)).toHaveLength(1);
  });

  it('stays stuck 240 ticks', () => {
    expect(GOLDEN_STUCK_TICKS).toBe(2 * SPEAR_STUCK_TICKS);
    const w = arena();
    // Within the throw range of the wall (a spear that flies farther than that is removed).
    w.hero.body.x = 10 * TILE;
    w.weapon = 'golden';
    run(w, 1, A.Throw);
    run(w, 80);
    const p = w.projectiles[0];
    expect(p.state).toBe('stuck');
    expect(p.timer).toBeLessThanOrEqual(GOLDEN_STUCK_TICKS);
    const left = p.timer;
    run(w, left - 1);
    expect(w.projectiles).toHaveLength(1);
    run(w, 1);
    expect(w.projectiles).toHaveLength(0);
  });

  it('pierces up to three enemies', () => {
    expect(GOLDEN_PIERCE).toBe(3);
    const w = arena();
    const es = [addEnemy(w, 8), addEnemy(w, 10), addEnemy(w, 12), addEnemy(w, 14)];
    for (const e of es) e.state = 'idle' as Enemy['state'];
    w.weapon = 'golden';
    run(w, 1, A.Throw);
    run(w, 60);
    expect(es.map((e) => e.hp)).toEqual([5, 5, 5, 6]);
  });
});

describe('the rope and the chandelier', () => {
  // Rope in column 10, rows 1-2; chandelier in columns 10-11, rows 3-4; floor top is row 6.
  const level = (): World =>
    arena(
      [[10, 1, 'r'], [10, 2, 'r'], [10, 3, '@'], [11, 3, '@'], [10, 4, '@'], [11, 4, '@']],
      ['links: 10,2>10,3'],
    );

  it('a sickle cuts the rope; the chandelier falls', () => {
    const w = level();
    expect(w.props.map((p) => p.kind)).toEqual(['rope', 'chandelier']);
    inject(w, 'sickle', 10, 1);
    let cut = 0;
    for (let i = 0; i < 4; i++) {
      step(w, 0);
      cut += w.events.filter((e) => e.type === 'ropeCut').length;
    }
    expect(cut).toBe(1);
    expect(w.props[0].state).toBe('gone');
    expect(w.projectiles.some((p) => p.kind === 'chandelier')).toBe(true);
    expect(w.props[1].state).toBe('gone');
    let crashed = 0;
    for (let i = 0; i < 60; i++) {
      step(w, 0);
      crashed += w.events.filter((e) => e.type === 'chandelierCrash').length;
    }
    expect(crashed).toBe(1);
    expect(w.projectiles.some((p) => p.kind === 'chandelier')).toBe(false);
  });

  it('other weapons do not cut it', () => {
    for (const kind of ['spear', 'knives', 'flask', 'golden'] as const) {
      const w = level();
      inject(w, kind, 10, 1);
      run(w, 3);
      expect(w.props[0].state).toBe('idle');
      expect(w.props[1].state).toBe('idle');
      expect(w.projectiles.some((p) => p.kind === 'chandelier')).toBe(false);
    }
  });

  it('climbing chains can never be cut', () => {
    const w = arena([[10, 1, '|'], [10, 2, '|'], [10, 3, '|']]);
    expect(w.props).toHaveLength(0);
    inject(w, 'sickle', 10, 2);
    run(w, 5);
    expect(tileAt(w.map, 10, 1)).toBe(T.Chain);
    expect(tileAt(w.map, 10, 2)).toBe(T.Chain);
    expect(tileAt(w.map, 10, 3)).toBe(T.Chain);
  });

  it('the falling chandelier takes four hits from the guardian', () => {
    expect(CHANDELIER_DAMAGE).toBe(4);
    const w = arena(
      [[10, 1, 'r'], [10, 2, 'r'], [10, 3, '@'], [11, 3, '@'], [10, 4, '@'], [11, 4, '@'], [10, 5, 'T']],
      ['links: 10,2>10,3'],
    );
    const e = w.enemies[0];
    expect(e.kind).toBe('guardian');
    expect(e.hp).toBe(6);
    inject(w, 'sickle', 10, 1);
    run(w, 80);
    expect(6 - e.hp).toBe(4);
  });

  it('hurts a hero beneath it', () => {
    const w = level();
    inject(w, 'sickle', 10, 1);
    const b = w.hero.body;
    b.x = 10 * TILE + px(2);
    b.y = 6 * TILE - b.h;
    const before = w.hero.armour;
    run(w, 60);
    expect(w.hero.armour).toBe(before - 1);
  });

  it('rope and chandelier are back at a respawn', () => {
    const w = level();
    inject(w, 'sickle', 10, 1);
    run(w, 4);
    expect(w.props[0].state).toBe('gone');
    restoreRespawn(w);
    expect(w.props[0].state).toBe('idle');
    expect(w.props[1].state).toBe('idle');
    expect(w.projectiles).toEqual([]);
  });
});
