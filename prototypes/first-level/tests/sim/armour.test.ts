import { describe, expect, it } from 'vitest';
import { hurtHero } from '../../src/sim/damage';
import { px } from '../../src/sim/fixed';
import { A } from '../../src/sim/input';
import { parseLevel, type Level } from '../../src/sim/level';
import { ARMOUR_FULL_SCORE, INVULN_TICKS } from '../../src/sim/tuning';
import { createWorld, step, type SimOptions, type World } from '../../src/sim/world';

const FIXED: SimOptions = { jumpMode: 'fixed' };

function map(...rows: string[]): Level {
  return parseLevel(['---', ...rows].join('\n'));
}

/** Hero in column 3, then A (5), S checkpoint (7), A (9), k (11), A (13). */
function room(): Level {
  const rows: string[] = [];
  for (let i = 0; i < 7; i++) rows.push('#' + '.'.repeat(38) + '#');
  rows[6] = '#..P.A.S.A.k.A' + '.'.repeat(25) + '#';
  rows.push('#'.repeat(40));
  return map(...rows);
}

function fresh(): World {
  return createWorld(room(), 1, FIXED);
}

function walkTo(w: World, xPx: number): void {
  for (let i = 0; i < 400 && w.hero.body.x < px(xPx); i++) step(w, A.Right);
  for (let i = 0; i < 2; i++) step(w, 0);
}

describe('armour layers', () => {
  it('a new hero wears one layer', () => {
    expect(fresh().hero.armour).toBe(1);
  });

  it('an armour pickup adds a layer up to two', () => {
    const w = fresh();
    walkTo(w, 5 * 16 + 4);
    expect(w.hero.armour).toBe(2);
  });

  it('at two layers a pickup gives 500 points', () => {
    const w = fresh();
    w.hero.armour = 2;
    const before = w.score;
    walkTo(w, 5 * 16 + 4);
    expect(w.hero.armour).toBe(2);
    expect(w.score).toBe(before + ARMOUR_FULL_SCORE);
    expect(ARMOUR_FULL_SCORE).toBe(500);
  });

  it('a hit takes one layer with knockback and invulnerability', () => {
    const w = fresh();
    w.hero.armour = 2;
    hurtHero(w, w.hero.body.x + px(20));
    expect(w.hero.armour).toBe(1);
    expect(w.hero.state).toBe('hurt');
    expect(w.hero.invuln).toBe(INVULN_TICKS);
    const ev = w.events.find((e) => e.type === 'armourBreak');
    expect(ev?.data).toBe(1);
    expect(w.hero.body.vx).toBeLessThan(0);
    w.hero.invuln = 0;
    w.events = [];
    hurtHero(w, w.hero.body.x + px(20));
    expect(w.hero.armour).toBe(0);
    expect(w.events.find((e) => e.type === 'armourBreak')?.data).toBe(0);
    w.hero.invuln = 0;
    hurtHero(w, w.hero.body.x + px(20));
    expect(w.hero.state).toBe('dead');
  });

  it('a respawn restores the checkpoint', () => {
    const w = fresh();
    walkTo(w, 7 * 16 + 4);
    expect(w.checkpointsReached.length).toBe(1);
    const weapon = w.weapon;
    const spare = w.spare;
    walkTo(w, 9 * 16 + 4);
    walkTo(w, 11 * 16 + 4);
    expect(w.hero.armour).toBeGreaterThan(1);
    expect(w.weapon).toBe('knives');
    hurtHero(w, w.hero.body.x);
    w.hero.invuln = 0;
    hurtHero(w, w.hero.body.x);
    w.hero.invuln = 0;
    hurtHero(w, w.hero.body.x);
    for (let i = 0; i < 400 && w.hero.state === 'dead' && w.mode === 'play'; i++) step(w, 0);
    for (let i = 0; i < 300; i++) step(w, 0);
    expect(w.hero.armour).toBe(1);
    expect(w.weapon).toBe(weapon);
    expect(w.spare).toBe(spare);
    expect(w.pickups.filter((p) => p.kind === 'armour' && p.x > px(8 * 16)).every((p) => !p.taken)).toBe(true);
    expect(w.pickups.find((p) => p.kind === 'knives')?.taken).toBe(false);
  });
});
