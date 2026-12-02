import { describe, expect, it } from 'vitest';
import { restoreRespawn } from '../../src/sim/damage';
import { enemyHitBy } from '../../src/sim/enemies';
import { px } from '../../src/sim/fixed';
import { parseLevel } from '../../src/sim/level';
import { TILE } from '../../src/sim/physics';
import { THIEF_SCORE, THIEF_SPEED, THIEF_WAKE } from '../../src/sim/tuning';
import { createWorld, hashWorld, step, type World } from '../../src/sim/world';

const FIXED = { jumpMode: 'fixed' } as const;
const COLS = 60;

/** Floor in rows 6-7, the thief in column 30, the hero in column 2 (far away). */
function room(header = 'thief: armour'): World {
  const rows: string[][] = [];
  for (let r = 0; r < 8; r++) rows.push(Array.from({ length: COLS }, (_, c) => (c === 0 || c === COLS - 1 || r >= 6 ? '#' : '.')));
  rows[5][2] = 'P';
  rows[5][30] = 'j';
  return createWorld(parseLevel([header, '---', ...rows.map((r) => r.join(''))].join('\n')), 1, FIXED);
}

const run = (w: World, n: number): void => {
  for (let i = 0; i < n; i++) step(w, 0);
};

const nearHero = (w: World, dist: number): void => {
  const t = w.enemies[0];
  w.hero.body.x = t.body.x - px(dist);
  w.hero.body.y = 6 * TILE - w.hero.body.h;
};

describe('the thief', () => {
  it('stands still until the hero comes near, then runs away once', () => {
    expect(THIEF_WAKE).toBe(160);
    const w = room();
    const t = w.enemies[0];
    expect(t.kind).toBe('thief');
    const x = t.body.x;
    run(w, 30);
    expect(t.state).toBe('perch');
    expect(t.body.x).toBe(x);
    nearHero(w, 150);
    run(w, 1);
    expect(t.state).toBe('run');
    expect(t.dir).toBe(1);
    const x1 = t.body.x;
    run(w, 5);
    expect(t.body.x - x1).toBe(5 * THIEF_SPEED);
    // The hero stands on him: no harm.
    const armour = w.hero.armour;
    w.hero.body.x = t.body.x;
    w.hero.body.y = t.body.y + t.body.h - w.hero.body.h;
    run(w, 1);
    expect(w.hero.armour).toBe(armour);
  });

  it('a hit drops the thief pickup where he was', () => {
    const w = room('thief: weapon:knives');
    const drop = w.pickups[0];
    expect(drop.kind).toBe('knives');
    expect(drop.hidden).toBe(true);
    const t = w.enemies[0];
    nearHero(w, 150);
    run(w, 10);
    const cx = t.body.x + (t.body.w >> 1);
    const bottom = t.body.y + t.body.h;
    const score = w.score;
    enemyHitBy(w, t, null);
    expect(w.score).toBe(score + THIEF_SCORE);
    expect(drop.hidden).toBe(false);
    expect(drop.x + (px(12) >> 1)).toBe(cx);
    expect(drop.y + px(12)).toBe(bottom);
    // The hero can take it.
    w.hero.body.x = drop.x;
    w.hero.body.y = drop.y + px(12) - w.hero.body.h;
    run(w, 1);
    expect(drop.taken).toBe(true);
    expect(w.spare === 'knives' || w.weapon === 'knives').toBe(true);
  });

  it('the armour drop works too', () => {
    const w = room();
    expect(w.pickups[0].kind).toBe('armour');
    nearHero(w, 150);
    run(w, 3);
    enemyHitBy(w, w.enemies[0], null);
    expect(w.pickups[0].hidden).toBe(false);
  });

  it('a respawn hides the drop again and brings an unkilled thief back', () => {
    const w = room();
    nearHero(w, 150);
    run(w, 3);
    enemyHitBy(w, w.enemies[0], null);
    step(w, 0);
    restoreRespawn(w);
    expect(w.pickups[0].hidden).toBe(true);
    expect(w.enemies).toHaveLength(1);
    expect(w.enemies[0].state).toBe('perch');
  });

  it('once he is off screen he is gone for good, also after a respawn', () => {
    const w = room();
    nearHero(w, 150);
    w.hero.invuln = 9999;
    const h0 = hashWorld(w);
    for (let i = 0; i < 400 && w.enemies.length > 0; i++) {
      step(w, 0);
      w.hero.body.x = Math.min(w.hero.body.x, 2 * TILE);
    }
    expect(w.enemies).toHaveLength(0);
    expect(w.placed[0].killed).toBe(false);
    expect(w.pickups[0].hidden).toBe(true);
    expect(hashWorld(w)).not.toBe(h0);
    restoreRespawn(w);
    expect(w.enemies).toHaveLength(0);
  });

  /** Ground in row 6 except a pit in columns 20-40; the thief is flung into the air over `col`. */
  function airborne(col: number): { w: World; drop: World['pickups'][number] } {
    const rows: string[][] = [];
    for (let r = 0; r < 8; r++) {
      rows.push(Array.from({ length: COLS }, (_, c) => (c === 0 || c === COLS - 1 || (r >= 6 && !(c >= 20 && c <= 40)) ? '#' : '.')));
    }
    rows[5][2] = 'P';
    rows[5][30] = 'j';
    const w = createWorld(parseLevel(['thief: armour', '---', ...rows.map((r) => r.join(''))].join('\n')), 1, FIXED);
    const t = w.enemies[0];
    nearHero(w, 150);
    run(w, 1);
    t.body.x = col * TILE + px(2);
    t.body.y = 2 * TILE;
    t.body.onGround = false;
    return { w, drop: w.pickups[0] };
  }

  it('a thief hit in mid-air over ground drops the pickup on that ground', () => {
    const { w, drop } = airborne(10);
    const t = w.enemies[0];
    const cx = t.body.x + (t.body.w >> 1);
    enemyHitBy(w, t, null);
    expect(drop.hidden).toBe(false);
    expect(drop.y + px(12)).toBe(6 * TILE);
    expect(drop.x + px(6)).toBe(cx);
  });

  it('a thief hit in mid-air over a pit drops it where he last stood on the ground', () => {
    // He runs from column 30 (inside the pit region only in the air: put a ledge under his start first).
    const { w, drop } = airborne(30);
    const t = w.enemies[0];
    t.aux[0] = 12 * TILE + px(8);
    t.aux[1] = 6 * TILE;
    enemyHitBy(w, t, null);
    expect(drop.hidden).toBe(false);
    expect(drop.x + px(6)).toBe(12 * TILE + px(8));
    expect(drop.y + px(12)).toBe(6 * TILE);
  });

  it('a thief that really runs leaves his last ground behind in aux', () => {
    const w = room();
    const t = w.enemies[0];
    nearHero(w, 150);
    run(w, 4);
    expect(t.aux[1]).toBe(6 * TILE);
    expect(t.aux[0]).toBe(t.body.x + (t.body.w >> 1));
  });

  it('a level with a thief and no thief header is refused', () => {
    expect(() => room('name: x')).toThrow();
  });
});
