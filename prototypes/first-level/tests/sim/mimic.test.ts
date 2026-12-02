import { describe, expect, it } from 'vitest';
import { restoreRespawn } from '../../src/sim/damage';
import { enemiesTouchHero, enemyHitBy, enemyHittable, enemyTargetable } from '../../src/sim/enemies';
import { px } from '../../src/sim/fixed';
import { parseLevel } from '../../src/sim/level';
import { TILE } from '../../src/sim/physics';
import { MIMIC_HOP_TICKS, MIMIC_HP, MIMIC_SCORE, MIMIC_WAKE } from '../../src/sim/tuning';
import { createWorld, step, type World } from '../../src/sim/world';

const FIXED = { jumpMode: 'fixed' } as const;
const COLS = 40;

/** Floor in rows 6-7; the hero stands in column `heroCol`, the mimic `M` in column 20 on row 5. */
function room(heroCol: number): World {
  const rows: string[][] = [];
  for (let r = 0; r < 8; r++) rows.push(Array.from({ length: COLS }, (_, c) => (c === 0 || c === COLS - 1 || r >= 6 ? '#' : '.')));
  rows[5][heroCol] = 'P';
  rows[5][20] = 'M';
  return createWorld(parseLevel(['---', ...rows.map((r) => r.join(''))].join('\n')), 1, FIXED);
}

const run = (w: World, n: number): void => {
  for (let i = 0; i < n; i++) step(w, 0);
};

describe('the mimic', () => {
  it('sleeps and looks like a chest, harmless', () => {
    expect(MIMIC_HP).toBe(3);
    const w = room(14);
    expect(w.enemies).toHaveLength(1);
    const m = w.enemies[0];
    expect(m.kind).toBe('mimic');
    expect(m.state).toBe('sleep');
    const x = m.body.x;
    // 49 px away it stays asleep.
    const centre = m.body.x + (m.body.w >> 1);
    w.hero.body.x = centre - px(49) - (w.hero.body.w >> 1);
    run(w, 30);
    expect(m.state).toBe('sleep');
    expect(m.body.x).toBe(x);
    // Overlapping it while it sleeps does not hurt.
    w.hero.body.x = m.body.x;
    w.hero.body.y = m.body.y + m.body.h - w.hero.body.h;
    const armour = w.hero.armour;
    enemiesTouchHero(w);
    expect(w.hero.armour).toBe(armour);
    // Hero projectiles pass through it.
    expect(enemyHittable(m)).toBe(false);
    expect(enemyTargetable(m)).toBe(false);
  });

  it('wakes when the hero comes within 48 px and hops at him', () => {
    expect(MIMIC_WAKE).toBe(48);
    const w = room(2);
    const m = w.enemies[0];
    run(w, 20);
    expect(m.state).toBe('sleep');
    // Place the hero 47 px from the mimic's centre.
    const centre = m.body.x + (m.body.w >> 1);
    w.hero.body.x = centre - px(47) - (w.hero.body.w >> 1);
    w.hero.body.y = 6 * TILE - w.hero.body.h;
    run(w, 1);
    expect(m.state).toBe('hop');
    const x0 = m.body.x;
    let airborne = false;
    for (let i = 0; i < MIMIC_HOP_TICKS * 3; i++) {
      step(w, 0);
      if (!m.body.onGround) airborne = true;
    }
    expect(airborne).toBe(true);
    expect(m.body.x).toBeLessThan(x0);
  });

  it('hurts the hero once it is awake', () => {
    const w = room(2);
    const m = w.enemies[0];
    w.hero.body.x = m.body.x - px(20);
    w.hero.body.y = 6 * TILE - w.hero.body.h;
    run(w, 1);
    expect(m.state).toBe('hop');
    w.hero.body.x = m.body.x;
    const armour = w.hero.armour;
    run(w, 2);
    expect(w.hero.armour).toBe(armour - 1);
  });

  it('three hits kill it, and it pays', () => {
    const w = room(2);
    const m = w.enemies[0];
    m.state = 'hop';
    const score = w.score;
    enemyHitBy(w, m, null);
    enemyHitBy(w, m, null);
    expect(m.hp).toBe(1);
    enemyHitBy(w, m, null);
    expect(m.hp).toBe(0);
    expect(w.score).toBe(score + MIMIC_SCORE);
    expect(w.placed[0].killed).toBe(true);
    step(w, 0);
    expect(w.enemies).toHaveLength(0);
    restoreRespawn(w);
    expect(w.enemies).toHaveLength(1);
    expect(w.enemies[0].state).toBe('sleep');
  });
});
