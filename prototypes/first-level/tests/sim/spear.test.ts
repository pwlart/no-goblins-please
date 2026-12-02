import { describe, expect, it } from 'vitest';
import type { SimEvent, SimEventType } from '../../src/sim/events';
import { px } from '../../src/sim/fixed';
import { A } from '../../src/sim/input';
import { parseLevel, type Level } from '../../src/sim/level';
import { heroThrowsInPlay, stuckSpearPlatforms } from '../../src/sim/projectiles';
import {
  HERO_CROUCH_H,
  HERO_H,
  HERO_THROW_RANGE,
  SPEAR_H,
  SPEAR_SPEED,
  SPEAR_STUCK_TICKS,
  SPEAR_W,
  THROW_COOLDOWN,
} from '../../src/sim/tuning';
import { createWorld, hashWorld, step, type SimOptions, type World } from '../../src/sim/world';

const TILE = px(16);
const FIXED: SimOptions = { jumpMode: 'fixed' };

function map(...rows: string[]): Level {
  return parseLevel(['---', ...rows].join('\n'));
}

/** A room: floor in row 7 (feet at 7 tiles), a wall in column 12 (within the throw range), the hero in column 3. */
function room(): Level {
  const rows: string[] = [];
  for (let i = 0; i < 7; i++) rows.push('#' + '.'.repeat(11) + '#' + '.'.repeat(26) + '#');
  rows[6] = '#..P' + '.'.repeat(8) + '#' + '.'.repeat(26) + '#';
  rows.push('#'.repeat(40));
  return map(...rows);
}

/** A long corridor, 64 tiles wide and 4 high, the hero in column 2. */
function corridor(): Level {
  const open = '#' + '.'.repeat(62) + '#';
  return map(open, open, open, '#.P' + '.'.repeat(60) + '#', '#'.repeat(64));
}

function run(w: World, input: number, n = 1): SimEvent[] {
  const events: SimEvent[] = [];
  for (let i = 0; i < n; i++) {
    step(w, input);
    events.push(...w.events);
  }
  return events;
}

function count(events: SimEvent[], type: SimEventType): number {
  return events.filter((e) => e.type === type).length;
}

/** Throws one spear and runs until it sticks. */
function throwAndStick(w: World): void {
  run(w, A.Throw);
  for (let i = 0; i < 100 && w.projectiles[0].state !== 'stuck'; i++) run(w, 0);
  expect(w.projectiles[0].state).toBe('stuck');
}

describe('throwing', () => {
  it('spawns a spear at chest height in front of the standing hero and emits throw', () => {
    const w = createWorld(room(), 1, FIXED);
    const b = w.hero.body;
    const events = run(w, A.Throw);
    expect(count(events, 'throw')).toBe(1);
    expect(w.projectiles).toHaveLength(1);
    const p = w.projectiles[0];
    expect(p.kind).toBe('spear');
    expect(p.owner).toBe('hero');
    expect(p.state).toBe('fly');
    expect(p.dir).toBe(1);
    expect(p.body.x).toBe(b.x + b.w);
    expect(p.body.y).toBe(b.y + px(10));
    expect(p.body.w).toBe(px(SPEAR_W));
    expect(p.body.h).toBe(px(SPEAR_H));
    run(w, 0);
    expect(w.projectiles[0].body.x).toBe(b.x + b.w + SPEAR_SPEED);
    expect(w.projectiles[0].body.y).toBe(b.y + px(10));
  });

  it('throws to the left from the back edge when facing left', () => {
    const w = createWorld(room(), 1, FIXED);
    run(w, A.Left | A.Throw);
    const b = w.hero.body;
    const p = w.projectiles[0];
    expect(p.dir).toBe(-1);
    expect(p.body.x).toBe(b.x - px(SPEAR_W));
    run(w, 0);
    expect(w.projectiles[0].body.x).toBe(b.x - px(SPEAR_W) - SPEAR_SPEED);
  });

  it('spawns at crouch height while crouching', () => {
    const w = createWorld(room(), 1, FIXED);
    run(w, A.Down);
    run(w, A.Down | A.Throw);
    const b = w.hero.body;
    expect(w.hero.state).toBe('crouch');
    expect(b.h).toBe(px(HERO_CROUCH_H));
    expect(w.projectiles[0].body.y).toBe(b.y + px(6));
    expect(w.projectiles[0].body.x).toBe(b.x + b.w);
  });

  it('works in the air and leaves the jump unchanged', () => {
    const plain = createWorld(room(), 1, FIXED);
    const thrower = createWorld(room(), 1, FIXED);
    for (let i = 0; i < 60; i++) {
      const jump = i === 0 ? A.Jump | A.Right : A.Right;
      step(plain, jump);
      step(thrower, i === 8 ? jump | A.Throw : jump);
      expect(thrower.hero.body).toEqual(plain.hero.body);
      expect(thrower.hero.state).toBe(plain.hero.state);
    }
    expect(thrower.projectiles.length + countStuck(thrower)).toBeGreaterThan(0);
    expect(plain.projectiles).toHaveLength(0);
  });

  it('does not throw while climbing', () => {
    const w = createWorld(map('#..H..#', '#..H..#', '#..H..#', '#.PH..#', '#######'), 1, FIXED);
    w.hero.body.x = 3 * TILE + px(2);
    run(w, A.Up);
    expect(w.hero.state).toBe('climb');
    const events = run(w, A.Up | A.Throw);
    expect(count(events, 'throw')).toBe(0);
    expect(w.projectiles).toHaveLength(0);
  });

  it('throws once while Throw is held, and again only after a new press and the cooldown', () => {
    const w = createWorld(room(), 1, FIXED);
    expect(count(run(w, A.Throw, 60), 'throw')).toBe(1);
    // Release, then press again at once: the cooldown refuses it.
    const w2 = createWorld(room(), 1, FIXED);
    run(w2, A.Throw);
    run(w2, 0);
    expect(count(run(w2, A.Throw), 'throw')).toBe(0);
    expect(w2.projectiles).toHaveLength(1);
    run(w2, 0, THROW_COOLDOWN);
    expect(count(run(w2, A.Throw), 'throw')).toBe(1);
    expect(w2.projectiles).toHaveLength(2);
  });

  it('allows the next throw exactly THROW_COOLDOWN ticks after the last', () => {
    const w = createWorld(room(), 1, FIXED);
    run(w, A.Throw);
    run(w, 0, THROW_COOLDOWN - 2);
    expect(count(run(w, A.Throw), 'throw')).toBe(0);
    run(w, 0, THROW_COOLDOWN - 1);
    // THROW_COOLDOWN - 2 + 1 + THROW_COOLDOWN - 1 ticks after the throw tick, plus this one.
    expect(count(run(w, A.Throw), 'throw')).toBe(1);
  });

  it('refuses a third spear while two are in flight, and allows it once they are stuck', () => {
    const w = createWorld(room(), 1, FIXED);
    run(w, A.Throw);
    run(w, 0, THROW_COOLDOWN);
    run(w, A.Throw);
    expect(w.projectiles).toHaveLength(2);
    run(w, 0, THROW_COOLDOWN);
    expect(count(run(w, A.Throw), 'throw')).toBe(0);
    expect(w.projectiles).toHaveLength(2);
    // A spear stuck in a wall no longer counts: the slots are free again while the spears stay as platforms.
    run(w, 0, 100);
    expect(w.projectiles.every((p) => p.state === 'stuck')).toBe(true);
    expect(heroThrowsInPlay(w)).toBe(0);
    expect(count(run(w, A.Throw), 'throw')).toBe(1);
    expect(w.projectiles).toHaveLength(3);
  });

  it('removes a flying spear that has left the throw range, and frees its slot', () => {
    const w = createWorld(corridor(), 1, FIXED);
    run(w, A.Throw);
    expect(heroThrowsInPlay(w)).toBe(1);
    const ticks = Math.ceil(px(HERO_THROW_RANGE) / SPEAR_SPEED) + 4;
    run(w, 0, ticks);
    expect(w.projectiles).toHaveLength(0);
    expect(heroThrowsInPlay(w)).toBe(0);
    expect(count(run(w, A.Throw), 'throw')).toBe(1);
  });

  it('keeps a spear that is still within the range, and measures from the hero as he moves', () => {
    const w = createWorld(corridor(), 1, FIXED);
    run(w, A.Throw);
    run(w, 0, 20);
    expect(w.projectiles).toHaveLength(1);
    // Following it at the spear's pace keeps it in range as long as he runs (here: he is set beside it).
    for (let i = 0; i < 60; i++) {
      w.hero.body.x = w.projectiles[0].body.x - px(8);
      run(w, 0);
    }
    expect(w.projectiles).toHaveLength(1);
  });
});

function countStuck(w: World): number {
  return stuckSpearPlatforms(w).length;
}

describe('sticking', () => {
  it('sticks and stays stuck when the wall is almost at the range limit: the sticking comes before the range check', () => {
    // A wall whose stuck spear lies just beyond the range (192 px) from the hero.
    const open = '#' + '.'.repeat(13) + '#' + '.'.repeat(16) + '#';
    const w = createWorld(map(open, open, open, '#.P' + '.'.repeat(11) + '#' + '.'.repeat(16) + '#', '#'.repeat(32)), 1, FIXED);
    // Hero centre at 27 px: the stuck spear's centre (220 px) lies 193 px away, just outside the range.
    w.hero.body.x = px(21);
    run(w, A.Throw);
    for (let i = 0; i < 100; i++) run(w, 0);
    expect(w.projectiles).toHaveLength(1);
    expect(w.projectiles[0].state).toBe('stuck');
    expect(Math.abs(w.projectiles[0].body.x + (w.projectiles[0].body.w >> 1) - (w.hero.body.x + (w.hero.body.w >> 1)))).toBeGreaterThan(px(192));
    expect(heroThrowsInPlay(w)).toBe(0);
  });

  it('sticks in a wall with the tip 4 px inside the face and emits spearStick', () => {
    const w = createWorld(room(), 1, FIXED);
    const events = run(w, A.Throw);
    const y = w.projectiles[0].body.y;
    while (w.projectiles[0].state === 'fly') events.push(...run(w, 0));
    expect(count(events, 'spearStick')).toBe(1);
    const p = w.projectiles[0];
    expect(p.state).toBe('stuck');
    expect(p.body.x + p.body.w).toBe(12 * TILE + px(4));
    expect(p.body.y).toBe(y);
    expect(p.timer).toBe(SPEAR_STUCK_TICKS);
  });

  it('sticks with the tip 4 px inside a wall to its left when thrown left', () => {
    const w = createWorld(room(), 1, FIXED);
    run(w, A.Left | A.Throw);
    run(w, 0, 100);
    const p = w.projectiles[0];
    expect(p.state).toBe('stuck');
    expect(p.body.x).toBe(TILE - px(4));
  });

  it('disappears after SPEAR_STUCK_TICKS', () => {
    const w = createWorld(room(), 1, FIXED);
    throwAndStick(w);
    const left = w.projectiles[0].timer;
    expect(left).toBeLessThanOrEqual(SPEAR_STUCK_TICKS);
    run(w, 0, left - 1);
    expect(w.projectiles).toHaveLength(1);
    run(w, 0);
    expect(w.projectiles).toHaveLength(0);
    expect(stuckSpearPlatforms(w)).toEqual([]);
  });

  it('flies from a hero pressed against a wall and sticks without leaving the map', () => {
    const w = createWorld(map('#.P#', '####'), 1, FIXED);
    run(w, A.Right);
    run(w, A.Throw);
    run(w, 0, 3);
    for (const p of w.projectiles) {
      expect(p.body.x).toBeGreaterThanOrEqual(0);
      expect(p.body.x + p.body.w).toBeLessThanOrEqual(4 * TILE);
    }
  });
});

describe('stuck spears as platforms', () => {
  function onSpearWorld(): { w: World; spearY: number } {
    const w = createWorld(room(), 1, FIXED);
    throwAndStick(w);
    const spearY = w.projectiles[0].body.y;
    // Stand beside the wall so the hero is over the spear.
    w.hero.body.x = px(172);
    return { w, spearY };
  }

  it('lets the hero land on it, and he falls when it disappears', () => {
    const { w, spearY } = onSpearWorld();
    w.hero.body.y = spearY - w.hero.body.h - px(20);
    w.hero.body.onGround = false;
    w.hero.state = 'fall';
    run(w, 0, 30);
    expect(w.hero.state).toBe('stand');
    expect(w.hero.body.y + w.hero.body.h).toBe(spearY);
    expect(w.hero.body.onGround).toBe(true);
    run(w, 0, 20);
    expect(w.hero.body.y + w.hero.body.h).toBe(spearY);

    run(w, 0, SPEAR_STUCK_TICKS);
    expect(w.projectiles).toHaveLength(0);
    expect(w.hero.body.y + w.hero.body.h).toBeGreaterThan(spearY);
    run(w, 0, 30);
    expect(w.hero.body.y + w.hero.body.h).toBe(7 * TILE);
    expect(w.hero.state).toBe('stand');
  });

  it('does not stop the hero from below, only when he comes down on it', () => {
    const { w, spearY } = onSpearWorld();
    expect(w.hero.body.y + w.hero.body.h).toBe(7 * TILE);
    run(w, A.Jump);
    let top = w.hero.body.y + w.hero.body.h;
    for (let i = 0; i < 60 && w.hero.state !== 'stand'; i++) {
      const before = w.hero.body.y;
      run(w, 0);
      if (w.hero.body.vy < 0) expect(w.hero.body.y).toBeLessThan(before);
      top = Math.min(top, w.hero.body.y + w.hero.body.h);
    }
    // He rose through the spear and came down on it.
    expect(top).toBeLessThan(spearY);
    expect(w.hero.body.y + w.hero.body.h).toBe(spearY);
    expect(w.hero.state).toBe('stand');
  });

  it('lets the hero crouch on a spear and stand up again when there is room', () => {
    const { w, spearY } = onSpearWorld();
    w.hero.body.y = spearY - w.hero.body.h;
    w.hero.state = 'stand';
    run(w, A.Down, 3);
    expect(w.hero.state).toBe('crouch');
    expect(w.hero.body.y + w.hero.body.h).toBe(spearY);
    run(w, 0);
    expect(w.hero.state).toBe('stand');
    expect(w.hero.body.h).toBe(px(HERO_H));
    expect(w.hero.body.y + w.hero.body.h).toBe(spearY);
  });
});

describe('leaving the map', () => {
  it('removes a spear that flies out of the level', () => {
    const open = map('......', '.P....', '######');
    const w = createWorld(open, 1, FIXED);
    const events = run(w, A.Throw);
    events.push(...run(w, 0, 40));
    expect(w.projectiles).toHaveLength(0);
    expect(count(events, 'spearStick')).toBe(0);
    expect(stuckSpearPlatforms(w)).toEqual([]);
  });

  it('never leaves a platform outside the map when sticking in the top row', () => {
    // The hero stands in the top row, so the spear spawns above the map edge.
    const w = createWorld(map('.P..#', '#####'), 1, FIXED);
    const events = run(w, A.Throw);
    events.push(...run(w, 0, 60));
    expect(w.projectiles).toHaveLength(0);
    expect(count(events, 'spearStick')).toBe(0);
    expect(stuckSpearPlatforms(w)).toEqual([]);
  });

  it('sticks normally in the top row of the map when the whole spear is inside it', () => {
    const w = createWorld(map('....#', '.P..#', '#####'), 1, FIXED);
    run(w, A.Throw);
    run(w, 0, 40);
    const [p] = w.projectiles;
    expect(p.state).toBe('stuck');
    expect(p.body.y).toBeGreaterThanOrEqual(0);
  });
});

describe('determinism', () => {
  it('hashes projectiles', () => {
    const a = createWorld(room(), 1, FIXED);
    const b = createWorld(room(), 1, FIXED);
    expect(hashWorld(a)).toBe(hashWorld(b));
    run(a, A.Throw);
    run(b, 0);
    expect(hashWorld(a)).not.toBe(hashWorld(b));
  });
});
