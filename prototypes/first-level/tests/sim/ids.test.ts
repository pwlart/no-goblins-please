import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { A } from '../../src/sim/input';
import { killHero } from '../../src/sim/hero';
import { parseLevel } from '../../src/sim/level';
import { createWorld, hashWorld, step, type World } from '../../src/sim/world';

const LEVEL = parseLevel(readFileSync(new URL('../../levels/level1.txt', import.meta.url), 'utf8'));

function world(): World {
  return createWorld(LEVEL, 1, { jumpMode: 'fixed' });
}

/** Every id the world hands out, in one list: enemies, the boss, projectiles and pickups. */
function allIds(w: World): number[] {
  const ids = [...w.enemies.map((e) => e.id), ...w.projectiles.map((p) => p.id), ...w.pickups.map((p) => p.id)];
  if (w.boss !== null) ids.push(w.boss.id);
  return ids;
}

describe('entity ids', () => {
  it('are unique over enemies, boss, projectiles and pickups, from the start on', () => {
    const w = world();
    expect(w.pickups.length).toBeGreaterThan(0);
    expect(new Set(allIds(w)).size).toBe(allIds(w).length);
    expect(Math.max(...allIds(w))).toBeLessThan(w.nextId);
  });

  it('are given to every projectile thrown, and stay the same while it flies', () => {
    const w = world();
    step(w, A.Throw);
    expect(w.projectiles).toHaveLength(1);
    const id = w.projectiles[0].id;
    expect(new Set(allIds(w)).size).toBe(allIds(w).length);
    step(w, 0);
    step(w, 0);
    expect(w.projectiles[0].id).toBe(id);
  });

  it('differ for each projectile thrown, also after the first one is gone', () => {
    const w = world();
    const seen = new Set<number>();
    for (let i = 0; i < 400; i++) {
      step(w, i % 40 === 0 ? A.Throw : 0);
      for (const p of w.projectiles) seen.add(p.id);
    }
    expect(seen.size).toBeGreaterThanOrEqual(3);
    expect(new Set(allIds(w)).size).toBe(allIds(w).length);
  });

  it('keep the pickups the same over a respawn, while the enemies come back with new ids', () => {
    const w = world();
    const pickups = w.pickups.map((p) => p.id);
    const before = w.enemies.map((e) => e.id);
    expect(before.length).toBeGreaterThan(0);
    killHero(w);
    for (let i = 0; i < 600 && !(w.mode === 'play'); i++) step(w, 0);
    expect(w.mode).toBe('play');
    expect(w.lives).toBeLessThan(3);
    const after = w.enemies.map((e) => e.id);
    expect(after).toHaveLength(before.length);
    for (const id of after) expect(before).not.toContain(id);
    expect(w.pickups.map((p) => p.id)).toEqual(pickups);
    expect(new Set(allIds(w)).size).toBe(allIds(w).length);
  });

  it('are part of the world hash', () => {
    const a = world();
    const b = world();
    expect(hashWorld(a)).toBe(hashWorld(b));
    b.pickups[0].id += 100;
    expect(hashWorld(b)).not.toBe(hashWorld(a));

    step(a, A.Throw);
    step(b, A.Throw);
    const c = world();
    step(c, A.Throw);
    expect(hashWorld(c)).toBe(hashWorld(a));
    c.projectiles[0].id += 100;
    expect(hashWorld(c)).not.toBe(hashWorld(a));
  });
});
