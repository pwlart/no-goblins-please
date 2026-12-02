import { describe, expect, it } from 'vitest';
import { enemyHitBy } from '../../src/sim/enemies';
import { px } from '../../src/sim/fixed';
import { parseLevel } from '../../src/sim/level';
import { TILE } from '../../src/sim/physics';
import { GUARDIAN_HP, GUARDIAN_SCORE } from '../../src/sim/tuning';
import { createWorld, step, type World } from '../../src/sim/world';

const FIXED = { jumpMode: 'fixed' } as const;

/** A room: wall in column 0 and 29, floor in row 6, a 3-tile ledge (columns 10-14) lifted to row 4 as a raised floor is not needed; the pit is columns 18-21. */
function room(): World {
  const rows: string[][] = [];
  for (let r = 0; r < 8; r++) {
    rows.push(Array.from({ length: 30 }, (_, c) => (c === 0 || c === 29 || r >= 6 ? '#' : '.')));
  }
  // The floor ends at columns 18-21 (a pit), so the guardian standing right of it must turn at the edge.
  for (let c = 18; c <= 21; c++) rows[6][c] = '.', (rows[7][c] = '.');
  rows[5][2] = 'P';
  rows[5][24] = 'T';
  return createWorld(parseLevel(['---', ...rows.map((r) => r.join(''))].join('\n')), 1, FIXED);
}

const run = (w: World, n: number): void => {
  for (let i = 0; i < n; i++) {
    w.hero.invuln = 99;
    w.hero.body.x = 2 * TILE;
    w.hero.body.y = 6 * TILE - w.hero.body.h;
    step(w, 0);
  }
};

describe('the treasure guardian', () => {
  it('walks and turns at walls and edges, never leaves its room', () => {
    const w = room();
    const g = w.enemies[0];
    expect(g.kind).toBe('guardian');
    expect(g.state).toBe('walk');
    let turns = 0;
    let dir = g.dir;
    let min = g.body.x;
    let max = g.body.x;
    for (let i = 0; i < 1500; i++) {
      run(w, 1);
      if (g.dir !== dir) {
        turns++;
        dir = g.dir;
      }
      min = Math.min(min, g.body.x);
      max = Math.max(max, g.body.x);
      expect(g.body.onGround).toBe(true);
    }
    expect(turns).toBeGreaterThanOrEqual(4);
    expect(min).toBeGreaterThanOrEqual(22 * TILE - px(1));
    expect(max + g.body.w).toBeLessThanOrEqual(29 * TILE);
  });

  it('takes six hits', () => {
    expect(GUARDIAN_HP).toBe(6);
    const w = room();
    const g = w.enemies[0];
    const score = w.score;
    for (let i = 0; i < 5; i++) enemyHitBy(w, g, null);
    expect(g.hp).toBe(1);
    enemyHitBy(w, g, null);
    expect(g.hp).toBe(0);
    expect(w.score).toBe(score + GUARDIAN_SCORE);
  });

  it('hurts the hero on touch', () => {
    const w = room();
    const g = w.enemies[0];
    w.hero.body.x = g.body.x;
    w.hero.body.y = g.body.y + g.body.h - w.hero.body.h;
    const armour = w.hero.armour;
    step(w, 0);
    expect(w.hero.armour).toBe(armour - 1);
  });
});
