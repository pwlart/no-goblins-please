import { describe, expect, it } from 'vitest';
import { hurtHero } from '../../src/sim/damage';
import type { SimEvent, SimEventType } from '../../src/sim/events';
import { px } from '../../src/sim/fixed';
import { A } from '../../src/sim/input';
import { parseLevel, type Level } from '../../src/sim/level';
import { solidOverlap } from '../../src/sim/physics';
import {
  DEATH_TICKS,
  INVULN_TICKS,
  KNOCKBACK_VX,
  KNOCKBACK_VY,
  START_LIVES,
} from '../../src/sim/tuning';
import { createWorld, hashWorld, step, type SimOptions, type World } from '../../src/sim/world';

const TILE = px(16);
const FIXED: SimOptions = { jumpMode: 'fixed' };

function map(...rows: string[]): Level {
  return parseLevel(['---', ...rows].join('\n'));
}

/** A room with a floor in row 7 (the hero stands in row 6) and `row6` as its walkable row. */
function room(row6: string): Level {
  const width = row6.length;
  const rows: string[] = [];
  for (let i = 0; i < 6; i++) rows.push('#' + '.'.repeat(width - 2) + '#');
  rows.push(row6);
  rows.push('#'.repeat(width));
  return map(...rows);
}

function run(w: World, input: number, n = 1): SimEvent[] {
  const events: SimEvent[] = [];
  for (let i = 0; i < n; i++) {
    step(w, input);
    events.push(...w.events);
  }
  return events;
}

/** Steps until `done` holds, at most `max` ticks. Returns the events seen. */
function runUntil(w: World, input: number, done: () => boolean, max = 600): SimEvent[] {
  const events: SimEvent[] = [];
  for (let i = 0; i < max && !done(); i++) {
    step(w, input);
    events.push(...w.events);
  }
  expect(done()).toBe(true);
  return events;
}

function count(events: SimEvent[], type: SimEventType): number {
  return events.filter((e) => e.type === type).length;
}

const centre = (w: World): number => w.hero.body.x + (w.hero.body.w >> 1);

describe('hurtHero with armour', () => {
  it('loses the armour, is thrown away from the source and is hurt until landing', () => {
    const w = createWorld(room('#..P......#'), 1, FIXED);
    run(w, 0, 2);
    hurtHero(w, centre(w) + px(10));
    const events = [...w.events];
    expect(w.hero.armour).toBe(false);
    expect(w.hero.state).toBe('hurt');
    expect(w.hero.invuln).toBe(INVULN_TICKS);
    expect(w.hero.body.vx).toBe(-KNOCKBACK_VX);
    expect(w.hero.body.vy).toBe(KNOCKBACK_VY);
    expect(count(events, 'armourBreak')).toBe(1);
    expect(count(events, 'hit')).toBe(1);
    expect(w.mode).toBe('play');

    const x0 = w.hero.body.x;
    // Input is ignored while hurt.
    run(w, A.Right | A.Jump | A.Throw);
    expect(w.hero.body.x).toBeLessThan(x0);
    expect(w.projectiles).toHaveLength(0);
    runUntil(w, 0, () => w.hero.state !== 'hurt');
    expect(w.hero.state).toBe('stand');
    expect(w.hero.body.onGround).toBe(true);
  });

  it('is thrown to the right from a source on the left', () => {
    const w = createWorld(room('#..P......#'), 1, FIXED);
    run(w, 0, 2);
    hurtHero(w, centre(w) - px(10));
    expect(w.hero.body.vx).toBe(KNOCKBACK_VX);
  });

  it('takes no damage while invulnerable and is hurt again afterwards', () => {
    const w = createWorld(room('#..P......#'), 1, FIXED);
    run(w, 0, 2);
    hurtHero(w, centre(w) + px(10));
    w.hero.armour = true; // e.g. a pickup right after the hit
    run(w, 0, 10);
    expect(w.hero.invuln).toBeGreaterThan(0);
    hurtHero(w, centre(w) + px(10));
    expect(w.hero.armour).toBe(true);
    expect(w.mode).toBe('play');

    runUntil(w, 0, () => w.hero.invuln === 0);
    hurtHero(w, centre(w) + px(10));
    expect(w.hero.armour).toBe(false);
    expect(w.hero.state).toBe('hurt');
  });

  it('never leaves the hero overlapping a solid tile when thrown into a wall', () => {
    const w = createWorld(room('#P.......#'), 1, FIXED);
    run(w, 0, 2);
    hurtHero(w, centre(w) + px(4));
    for (let i = 0; i < 80; i++) {
      run(w, 0);
      const b = w.hero.body;
      expect(solidOverlap(w.level, b.x, b.y, b.w, b.h)).toBe(false);
    }
    expect(w.hero.body.x).toBeGreaterThanOrEqual(TILE);
    expect(w.hero.state).toBe('stand');
  });

  it('is not hurt when no longer playing', () => {
    const w = createWorld(room('#..P......#'), 1, FIXED);
    w.mode = 'dying';
    hurtHero(w, 0);
    expect(w.hero.armour).toBe(true);
  });
});

describe('death and respawn', () => {
  it('hit without armour: dying, then a respawn at the checkpoint with armour and one life fewer', () => {
    const w = createWorld(room('#..P......#'), 1, FIXED);
    run(w, 0, 2);
    w.hero.armour = false;
    hurtHero(w, centre(w) + px(10));
    expect(w.mode).toBe('dying');
    expect(w.hero.state).toBe('dead');
    expect(w.lives).toBe(START_LIVES);
    run(w, 0, DEATH_TICKS - 1);
    expect(w.mode).toBe('dying');
    run(w, 0);
    expect(w.mode).toBe('play');
    expect(w.lives).toBe(START_LIVES - 1);
    expect(w.hero.armour).toBe(true);
    expect(w.hero.state).toBe('stand');
    expect(w.hero.body.x).toBe(3 * TILE + ((TILE - w.hero.body.w) >> 1));
  });

  it('the last life leads to gameover', () => {
    const w = createWorld(room('#..P......#'), 1, FIXED);
    w.lives = 1;
    run(w, 0, 2);
    w.hero.armour = false;
    hurtHero(w, 0);
    run(w, 0, DEATH_TICKS);
    expect(w.mode).toBe('gameover');
    expect(w.lives).toBe(0);
  });

  it('a pit kills even with armour', () => {
    const w = createWorld(map('#.......#', '#.P.....#', '##...####'), 1, FIXED);
    expect(w.hero.armour).toBe(true);
    const events = runUntil(w, 0, () => w.mode === 'dying');
    expect(count(events, 'death')).toBe(1);
  });
});

describe('pickups', () => {
  it('a weapon pickup always replaces the weapon, also spear to flask and on to knives', () => {
    const w = createWorld(room('#.P.f.k.....#'), 1, FIXED);
    expect(w.pickups.map((p) => p.kind)).toEqual(['flask', 'knives']);
    const events = runUntil(w, A.Right, () => w.weapon === 'flask');
    expect(w.pickups[0].taken).toBe(true);
    expect(events.filter((e) => e.type === 'pickup').map((e) => e.data)).toEqual([0]);
    runUntil(w, A.Right, () => w.weapon === 'knives');
    expect(w.pickups[1].taken).toBe(true);
  });

  it('an armour pickup restores the armour and emits pickup with its index', () => {
    const w = createWorld(room('#.P.A.....#'), 1, FIXED);
    w.hero.armour = false;
    const events = runUntil(w, A.Right, () => w.hero.armour);
    expect(events.filter((e) => e.type === 'pickup').map((e) => e.data)).toEqual([0]);
    expect(w.pickups[0].taken).toBe(true);
  });

  it('pickup boxes are 12x12 px and stand on the tile bottom', () => {
    const w = createWorld(room('#.P.s.....#'), 1, FIXED);
    const p = w.pickups[0];
    expect(p.x).toBe(4 * TILE + px(2));
    expect(p.y + px(12)).toBe(7 * TILE);
  });
});

describe('checkpoints and level end', () => {
  it('sets the checkpoint once and a respawn uses it', () => {
    const w = createWorld(room('#.P...S.........#'), 1, FIXED);
    const events = runUntil(w, A.Right, () => w.checkpointsReached.length === 1);
    expect(count(events, 'checkpoint')).toBe(1);
    expect(w.checkpoint).toEqual({ tx: 6, ty: 6 });
    // Walking on and back over it does nothing more.
    const more = [...run(w, A.Right, 60), ...run(w, A.Left, 120)];
    expect(count(more, 'checkpoint')).toBe(0);
    expect(w.checkpointsReached).toHaveLength(1);

    w.hero.armour = false;
    hurtHero(w, 0);
    run(w, 0, DEATH_TICKS);
    expect(w.mode).toBe('play');
    expect(w.hero.body.x).toBe(6 * TILE + ((TILE - w.hero.body.w) >> 1));
  });

  it('triggers while the hero is in the air above the column', () => {
    const w = createWorld(room('#.P...S.........#'), 1, FIXED);
    // A fixed-mode jump keeps its speed: jump from 3 tiles before the column.
    runUntil(w, A.Right, () => w.hero.body.x >= 3 * TILE + px(2));
    run(w, A.Right | A.Jump);
    runUntil(w, A.Right, () => w.checkpointsReached.length === 1);
    expect(w.hero.body.onGround).toBe(false);
  });

  it('after a respawn, pickups return except those taken before the checkpoint', () => {
    const w = createWorld(room('#.P.s.S.k.A.....#'), 1, FIXED);
    // s (index 0) before the checkpoint, k (1) and A (2) after it.
    runUntil(w, A.Right, () => w.checkpointsReached.length === 1);
    expect(w.weapon).toBe('sickle');
    runUntil(w, A.Right, () => w.weapon === 'knives');
    expect(w.pickups.map((p) => p.taken)).toEqual([true, true, false]);
    run(w, A.Throw);
    expect(w.projectiles.length).toBeGreaterThan(0);

    w.hero.armour = false;
    hurtHero(w, 0);
    run(w, 0, DEATH_TICKS);
    expect(w.mode).toBe('play');
    expect(w.pickups.map((p) => p.taken)).toEqual([true, false, false]);
    expect(w.weapon).toBe('sickle');
    expect(w.projectiles).toHaveLength(0);
    expect(w.hero.armour).toBe(true);
  });

  it('the level end sets won and the world then only counts ticks', () => {
    const w = createWorld(room('#.P...E.....#'), 1, FIXED);
    const events = runUntil(w, A.Right, () => w.mode === 'won');
    expect(count(events, 'levelEnd')).toBe(1);
    const tick = w.tick;
    const x = w.hero.body.x;
    run(w, A.Right, 30);
    expect(w.tick).toBe(tick + 30);
    expect(w.mode).toBe('won');
    expect(w.hero.body.x).toBe(x);
    expect(w.events).toEqual([]);
  });
});

describe('hash', () => {
  it('covers taken pickups, checkpoints and the respawn snapshot', () => {
    const level = room('#.P.s.S.k...#');
    const a = createWorld(level, 1, FIXED);
    const b = createWorld(level, 1, FIXED);
    expect(hashWorld(a)).toBe(hashWorld(b));
    b.pickups[0].taken = true;
    expect(hashWorld(a)).not.toBe(hashWorld(b));
    b.pickups[0].taken = false;
    b.checkpointsReached.push(1);
    expect(hashWorld(a)).not.toBe(hashWorld(b));
    b.checkpointsReached = [];
    b.respawn.taken[1] = true;
    expect(hashWorld(a)).not.toBe(hashWorld(b));
    b.respawn.taken[1] = false;
    b.respawn.weapon = 'flask';
    expect(hashWorld(a)).not.toBe(hashWorld(b));
  });
});
