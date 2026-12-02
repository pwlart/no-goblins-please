import { describe, expect, it } from 'vitest';
import { createGodState, godReadout, SAFE_GROUND_TICKS, stepGod } from '../../src/app/god';
import { parseLevel } from '../../src/sim/level';
import { hurtHero } from '../../src/sim/damage';
import { createWorld, step } from '../../src/sim/world';
import { px } from '../../src/sim/fixed';
import { TILE } from '../../src/sim/physics';

/** A flat floor with a pit in the middle and the hero on the left. */
const LEVEL = [
  '..............................',
  '..............................',
  '..............................',
  '..............................',
  '..............................',
  '..............................',
  '..............................',
  '..............................',
  '..............................',
  '..............................',
  '..............................',
  '..............................',
  '..P...........................',
  '#########......###############',
  '#########......###############',
  '#########......###############',
];

function world() {
  return createWorld(parseLevel(`name: God test\n---\n${LEVEL.join('\n')}`), 1, { jumpMode: 'fixed' });
}

describe('stepGod', () => {
  it('lets no hit through, with or without armour, and keeps lives and score', () => {
    const w = world();
    const god = createGodState();
    w.hero.armour = 0;
    for (let i = 0; i < 5; i++) {
      stepGod(w, 0, god);
      hurtHero(w, 0);
    }
    expect(w.mode).toBe('play');
    expect(w.hero.armour).toBe(0);
    expect(w.lives).toBe(3);
  });

  it('without the helper the same hit kills him', () => {
    const w = world();
    w.hero.armour = 0;
    step(w, 0);
    hurtHero(w, 0);
    expect(w.mode).toBe('dying');
  });

  it('returns him to safe ground after a fall into the pit, without a death', () => {
    const w = world();
    const god = createGodState();
    for (let i = 0; i < SAFE_GROUND_TICKS + 2; i++) stepGod(w, 0, god);
    expect(god.safe).not.toBeNull();
    const safe = { ...god.safe! };
    // Put him above the pit, then let him fall.
    w.hero.body.x = 11 * TILE;
    w.hero.body.y = px(40);
    w.hero.body.onGround = false;
    let moved = false;
    for (let i = 0; i < 200 && !moved; i++) moved = stepGod(w, 0, god);
    expect(moved).toBe(true);
    expect(w.mode).toBe('play');
    expect(w.events.some((e) => e.type === 'death')).toBe(false);
    expect(w.hero.body.x).toBe(safe.x);
    expect(w.hero.body.y).toBe(safe.y);
    expect(w.lives).toBe(3);
    // He stays alive afterwards.
    for (let i = 0; i < 30; i++) stepGod(w, 0, god);
    expect(w.mode).toBe('play');
  });

  it('uses the checkpoint when there is no safe spot yet', () => {
    const w = world();
    const god = createGodState();
    w.hero.body.x = 11 * TILE;
    w.hero.body.y = px(40);
    let moved = false;
    for (let i = 0; i < 200 && !moved; i++) moved = stepGod(w, 0, god);
    expect(moved).toBe(true);
    expect(w.mode).toBe('play');
    const start = world().hero.body;
    expect(w.hero.body.x).toBe(start.x);
    expect(w.hero.body.y).toBe(start.y);
  });

  it('reads the hero tile as column and row, minus the rows above the map', () => {
    const w = world();
    for (let i = 0; i < 30; i++) step(w, 0);
    // Column 2, standing in row 12 of the file (the floor is row 13).
    expect(godReadout(w, 0)).toBe('X 2 Y 12');
    expect(godReadout(w, 4)).toBe('X 2 Y 8');
  });
});
