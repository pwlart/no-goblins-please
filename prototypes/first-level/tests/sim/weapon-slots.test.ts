import { describe, expect, it } from 'vitest';
import { px } from '../../src/sim/fixed';
import { A } from '../../src/sim/input';
import { parseLevel, type Level } from '../../src/sim/level';
import { WEAPON_REPEAT_SCORE } from '../../src/sim/tuning';
import { createWorld, hashWorld, step, type SimOptions, type World } from '../../src/sim/world';

const FIXED: SimOptions = { jumpMode: 'fixed' };

function map(...rows: string[]): Level {
  return parseLevel(['---', ...rows].join('\n'));
}

/** Floor in row 7, hero in column 3, then pickups k (5), S checkpoint (7), f (9), s (11), k (13). */
function room(): Level {
  const rows: string[] = [];
  for (let i = 0; i < 7; i++) rows.push('#' + '.'.repeat(38) + '#');
  rows[6] = '#..P.k.S.f.s.k' + '.'.repeat(25) + '#';
  rows.push('#'.repeat(40));
  return map(...rows);
}

function fresh(): World {
  return createWorld(room(), 1, FIXED);
}

function run(w: World, input: number, n = 1): void {
  for (let i = 0; i < n; i++) step(w, input);
}

/** Walks right until the hero passes pixel column `xPx`. */
function walkTo(w: World, xPx: number): void {
  for (let i = 0; i < 400 && w.hero.body.x < px(xPx); i++) step(w, A.Right);
  run(w, 0, 2);
}

describe('weapon slots', () => {
  it('starts with the spear active and an empty spare', () => {
    const w = fresh();
    expect(w.weapon).toBe('spear');
    expect(w.spare).toBeNull();
  });

  it('a new kind becomes active and the old active becomes the spare', () => {
    const w = fresh();
    walkTo(w, 5 * 16 + 4);
    expect(w.weapon).toBe('knives');
    expect(w.spare).toBe('spear');
  });

  it('a third kind replaces the spare', () => {
    const w = fresh();
    walkTo(w, 9 * 16 + 4);
    expect(w.weapon).toBe('flask');
    expect(w.spare).toBe('knives');
  });

  it('the spare kind swaps the slots', () => {
    const w = fresh();
    w.weapon = 'flask';
    w.spare = 'knives';
    walkTo(w, 5 * 16 + 4);
    expect(w.weapon).toBe('knives');
    expect(w.spare).toBe('flask');
  });

  it('the active kind gives 100 points and changes nothing', () => {
    const w = fresh();
    w.weapon = 'knives';
    const before = w.score;
    walkTo(w, 5 * 16 + 4);
    expect(w.weapon).toBe('knives');
    expect(w.spare).toBeNull();
    expect(w.score).toBe(before + WEAPON_REPEAT_SCORE);
    expect(WEAPON_REPEAT_SCORE).toBe(100);
  });

  it('Swap switches the slots once per press and emits swap', () => {
    const w = fresh();
    w.weapon = 'knives';
    w.spare = 'spear';
    step(w, A.Swap);
    expect(w.weapon).toBe('spear');
    expect(w.spare).toBe('knives');
    expect(w.events.filter((e) => e.type === 'swap')).toHaveLength(1);
    run(w, A.Swap, 10);
    expect(w.weapon).toBe('spear');
    expect(w.spare).toBe('knives');
  });

  it('Swap does nothing with an empty spare, while hurt or dead', () => {
    const w = fresh();
    step(w, A.Swap);
    expect(w.weapon).toBe('spear');
    expect(w.spare).toBeNull();
    expect(w.events.some((e) => e.type === 'swap')).toBe(false);

    for (const state of ['hurt', 'dead'] as const) {
      const v = fresh();
      v.weapon = 'knives';
      v.spare = 'spear';
      v.hero.state = state;
      v.hero.body.y -= px(64); // still in the air after the tick, so 'hurt' stays hurt
      v.hero.body.onGround = false;
      step(v, A.Swap);
      expect(v.weapon).toBe('knives');
      expect(v.spare).toBe('spear');
      expect(v.events.some((e) => e.type === 'swap')).toBe(false);
    }
  });

  it('a Swap press during a hit stop counts on the first tick that plays again', () => {
    const w = fresh();
    w.weapon = 'knives';
    w.spare = 'spear';
    w.hitStop = 3;
    step(w, A.Swap);
    step(w, 0);
    expect(w.weapon).toBe('knives');
    step(w, 0);
    step(w, 0);
    expect(w.weapon).toBe('spear');
    expect(w.spare).toBe('knives');
    expect(w.events.filter((e) => e.type === 'swap')).toHaveLength(1);
  });

  it('a respawn restores both slots as at the checkpoint', () => {
    const w = fresh();
    walkTo(w, 5 * 16 + 4); // knives, spare spear
    walkTo(w, 7 * 16 + 4); // checkpoint
    expect(w.checkpointsReached.length).toBe(1);
    walkTo(w, 11 * 16 + 4); // flask, then sickle
    expect(w.weapon).toBe('sickle');
    expect(w.spare).toBe('flask');
    w.hero.armour = false;
    w.hero.invuln = 0;
    w.hero.state = 'stand';
    // Kill the hero by hand through the normal path.
    w.hero.body.y = px(16 * 20);
    run(w, 0, 300);
    expect(w.weapon).toBe('knives');
    expect(w.spare).toBe('spear');
  });

  it('the hash covers the spare', () => {
    const a = fresh();
    const b = fresh();
    expect(hashWorld(a)).toBe(hashWorld(b));
    b.spare = 'flask';
    expect(hashWorld(a)).not.toBe(hashWorld(b));
    const c = fresh();
    c.respawn.spare = 'flask';
    expect(hashWorld(a)).not.toBe(hashWorld(c));
  });
});
