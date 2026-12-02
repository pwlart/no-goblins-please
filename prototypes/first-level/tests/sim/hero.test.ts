import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { SimEvent, SimEventType } from '../../src/sim/events';
import { hurtHero } from '../../src/sim/damage';
import { px } from '../../src/sim/fixed';
import { A } from '../../src/sim/input';
import { T, parseLevel, type Level } from '../../src/sim/level';
import {
  CLIMB,
  DEATH_TICKS,
  HERO_CROUCH_H,
  HERO_H,
  START_LIVES,
  WALK,
} from '../../src/sim/tuning';
import { createWorld, hashWorld, step, type SimOptions, type World } from '../../src/sim/world';

const TILE = px(16);
const FIXED: SimOptions = { jumpMode: 'fixed' };
const AIR: SimOptions = { jumpMode: 'air' };

function testRoom(): Level {
  return parseLevel(readFileSync(new URL('../../levels/test-room.txt', import.meta.url), 'utf8'));
}

function map(...rows: string[]): Level {
  return parseLevel(['---', ...rows].join('\n'));
}

/** Steps `n` ticks with the same input and returns the events of all of them. */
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

function feet(w: World): number {
  return w.hero.body.y + w.hero.body.h;
}

describe('walking', () => {
  it('stands still on the floor for 60 ticks', () => {
    const w = createWorld(testRoom(), 1, FIXED);
    const { x, y } = w.hero.body;
    expect(feet(w)).toBe(11 * TILE);
    const events = run(w, 0, 60);
    expect(w.hero.body.x).toBe(x);
    expect(w.hero.body.y).toBe(y);
    expect(w.hero.body.onGround).toBe(true);
    expect(w.hero.state).toBe('stand');
    expect(events).toEqual([]);
  });

  it('moves exactly 60 * WALK when holding Right for 60 ticks', () => {
    const w = createWorld(testRoom(), 1, FIXED);
    const { x, y } = w.hero.body;
    run(w, A.Right, 60);
    expect(w.hero.body.x).toBe(x + 60 * WALK);
    expect(w.hero.body.y).toBe(y);
    expect(w.hero.state).toBe('walk');
    expect(w.hero.facing).toBe(1);
    run(w, A.Left, 20);
    expect(w.hero.body.x).toBe(x + 40 * WALK);
    expect(w.hero.facing).toBe(-1);
  });

  it('stops flush against a wall', () => {
    const w = createWorld(testRoom(), 1, FIXED);
    run(w, A.Right, 200);
    expect(w.hero.body.x + w.hero.body.w).toBe(12 * TILE);
    expect(feet(w)).toBe(11 * TILE);
  });

  it('does not move with Left and Right held together', () => {
    const w = createWorld(testRoom(), 1, FIXED);
    const { x } = w.hero.body;
    run(w, A.Left | A.Right, 30);
    expect(w.hero.body.x).toBe(x);
    expect(w.hero.state).toBe('stand');
  });
});

describe('jumping', () => {
  it('reaches 38 to 41 px and lands after 34 to 38 ticks with one land event', () => {
    const w = createWorld(testRoom(), 1, FIXED);
    const y0 = w.hero.body.y;
    let top = y0;
    let landTick = -1;
    const events: SimEvent[] = [];
    for (let t = 1; t <= 60; t++) {
      step(w, t === 1 ? A.Jump : 0);
      top = Math.min(top, w.hero.body.y);
      events.push(...w.events);
      if (landTick < 0 && count(w.events, 'land') > 0) landTick = t;
    }
    expect(y0 - top).toBeGreaterThanOrEqual(px(38));
    expect(y0 - top).toBeLessThanOrEqual(px(41));
    expect(landTick).toBeGreaterThanOrEqual(34);
    expect(landTick).toBeLessThanOrEqual(38);
    expect(count(events, 'jump')).toBe(1);
    expect(count(events, 'land')).toBe(1);
    expect(w.hero.body.y).toBe(y0);
    expect(w.hero.state).toBe('stand');
  });

  it('needs a new press for the next jump when Jump is held', () => {
    const w = createWorld(testRoom(), 1, FIXED);
    const held = run(w, A.Jump, 120);
    expect(count(held, 'jump')).toBe(1);
    expect(count(held, 'land')).toBe(1);
    expect(w.hero.state).toBe('stand');
    run(w, 0);
    expect(count(run(w, A.Jump), 'jump')).toBe(1);
  });

  it('keeps vx = WALK in fixed mode when Left is held in the air', () => {
    const w = createWorld(testRoom(), 1, FIXED);
    run(w, A.Right, 10);
    run(w, A.Right | A.Jump);
    expect(w.hero.state).toBe('jump');
    for (let i = 0; i < 20; i++) {
      const x = w.hero.body.x;
      run(w, A.Left);
      expect(w.hero.body.vx).toBe(WALK);
      expect(w.hero.body.x).toBe(x + WALK);
    }
    expect(w.hero.facing).toBe(-1);
  });

  it('turns in mid-air without changing the arc (fixed jumps)', () => {
    const turned = createWorld(testRoom(), 1, FIXED);
    const straight = createWorld(testRoom(), 1, FIXED);
    run(turned, A.Right, 10);
    run(straight, A.Right, 10);
    run(turned, A.Right | A.Jump);
    run(straight, A.Right | A.Jump);
    run(turned, A.Right, 3);
    run(straight, A.Right, 3);
    for (let i = 0; i < 15; i++) {
      run(turned, A.Left);
      run(straight, 0);
      expect(turned.hero.facing).toBe(-1);
      expect(turned.hero.body.vx).toBe(WALK);
      expect(turned.hero.body.x).toBe(straight.hero.body.x);
      expect(turned.hero.body.y).toBe(straight.hero.body.y);
    }
  });

  it('a throw in mid-air goes the way the hero faces', () => {
    const w = createWorld(testRoom(), 1, FIXED);
    run(w, A.Right, 10);
    run(w, A.Right | A.Jump, 4);
    run(w, A.Left);
    expect(w.hero.facing).toBe(-1);
    run(w, A.Throw);
    expect(w.projectiles.length).toBeGreaterThan(0);
    expect(w.projectiles[0].body.vx).toBeLessThan(0);
  });

  it('does not turn while hurt', () => {
    const w = createWorld(testRoom(), 1, FIXED);
    run(w, A.Right, 3);
    hurtHero(w, w.hero.body.x - px(8));
    expect(w.hero.state).toBe('hurt');
    const facing = w.hero.facing;
    run(w, facing === 1 ? A.Left : A.Right);
    expect(w.hero.state).toBe('hurt');
    expect(w.hero.facing).toBe(facing);
  });

  it('reverses in the air in air mode when Left is held', () => {
    const w = createWorld(testRoom(), 1, AIR);
    run(w, A.Right, 10);
    run(w, A.Right | A.Jump);
    expect(w.hero.state).toBe('jump');
    for (let i = 0; i < 20; i++) {
      const x = w.hero.body.x;
      run(w, A.Left);
      expect(w.hero.body.vx).toBe(-WALK);
      expect(w.hero.body.x).toBe(x - WALK);
    }
    expect(w.hero.facing).toBe(-1);
  });
});

describe('crouching', () => {
  it('shrinks the body to HERO_CROUCH_H with the feet in place and does not walk', () => {
    const w = createWorld(testRoom(), 1, FIXED);
    const { x } = w.hero.body;
    const f = feet(w);
    run(w, A.Down);
    expect(w.hero.state).toBe('crouch');
    expect(w.hero.body.h).toBe(px(HERO_CROUCH_H));
    expect(feet(w)).toBe(f);
    run(w, A.Down | A.Left, 10);
    expect(w.hero.body.x).toBe(x);
    expect(w.hero.facing).toBe(-1);
    run(w, 0);
    expect(w.hero.state).toBe('stand');
    expect(w.hero.body.h).toBe(px(HERO_H));
    expect(feet(w)).toBe(f);
  });

  it('refuses to stand up under a low ceiling', () => {
    const level = map('......', '......', '.P....', '######');
    const w = createWorld(level, 1, FIXED);
    run(w, A.Down);
    // With 16 px tiles on a tile-aligned floor, crouched and standing bodies span the
    // same tile rows, so the ceiling closes in over the already crouching hero.
    w.map.tiles[1 * w.map.w + 1] = T.Solid;
    run(w, 0, 10);
    expect(w.hero.state).toBe('crouch');
    expect(w.hero.body.h).toBe(px(HERO_CROUCH_H));
    expect(feet(w)).toBe(3 * TILE);
    w.map.tiles[1 * w.map.w + 1] = T.Empty;
    run(w, 0);
    expect(w.hero.state).toBe('stand');
    expect(w.hero.body.h).toBe(px(HERO_H));
  });
});

describe('ladders', () => {
  // Ladder in column 6 from the floor (row 7) up to its top tile in the ledge row 3.
  const ladderMap = () =>
    map(
      '##########',
      '#........#',
      '#........#',
      '#....#H###',
      '#.....H..#',
      '#.....H..#',
      '#....PH..#',
      '##########',
    );

  /** A world with the hero's centre over the ladder column. */
  function atLadder(): World {
    const w = createWorld(ladderMap(), 1, FIXED);
    run(w, A.Right, 8);
    expect(w.hero.state).toBe('walk');
    return w;
  }

  it('starts climbing with Up and snaps to the ladder column', () => {
    const w = atLadder();
    const y = w.hero.body.y;
    run(w, A.Up);
    expect(w.hero.state).toBe('climb');
    expect(w.hero.body.onLadder).toBe(true);
    expect(w.hero.body.x).toBe(6 * TILE + px(2));
    expect(w.hero.body.y).toBe(y - CLIMB);
  });

  it('turns gravity off and ignores horizontal input while climbing', () => {
    const w = atLadder();
    run(w, A.Up, 20);
    const { x, y } = w.hero.body;
    run(w, 0, 30);
    expect(w.hero.body.y).toBe(y);
    expect(w.hero.body.vy).toBe(0);
    run(w, A.Right, 10);
    run(w, A.Left, 10);
    expect(w.hero.body.x).toBe(x);
    expect(w.hero.body.y).toBe(y);
    expect(w.hero.state).toBe('climb');
  });

  it('stands on the ledge after climbing off the top, and climbs back down with Down', () => {
    const w = atLadder();
    const up = run(w, A.Up, 80);
    expect(w.hero.state).toBe('stand');
    expect(w.hero.body.onLadder).toBe(false);
    expect(w.hero.body.onGround).toBe(true);
    expect(feet(w)).toBe(3 * TILE);
    run(w, 0, 30);
    expect(feet(w)).toBe(3 * TILE);
    expect(w.hero.state).toBe('stand');

    run(w, A.Down);
    expect(w.hero.state).toBe('climb');
    expect(feet(w)).toBe(3 * TILE + CLIMB);
    const down = run(w, A.Down, 80);
    expect(feet(w)).toBe(7 * TILE);
    expect(w.hero.body.onLadder).toBe(false);
    expect(w.hero.state).toBe('crouch');
    expect(count([...up, ...down], 'land')).toBe(0);
  });

  // Ladder in column 4 from its top tile in row 3 down to a one-way platform in row 6.
  const platformLadderMap = () =>
    map(
      '########',
      '#......#',
      '#...P..#',
      '####H###',
      '#...H..#',
      '#...H..#',
      '#======#',
      '#......#',
      '########',
    );

  it('steps off onto a one-way platform at the bottom of the ladder', () => {
    const w = createWorld(platformLadderMap(), 1, FIXED);
    expect(w.hero.state).toBe('stand');
    expect(feet(w)).toBe(3 * TILE);
    run(w, A.Down, 60);
    expect(feet(w)).toBe(6 * TILE);
    expect(w.hero.body.onLadder).toBe(false);
    run(w, 0, 30);
    expect(feet(w)).toBe(6 * TILE);
    expect(w.hero.state).toBe('stand');
  });

  it('drops through the top of the ladder with Down plus Jump', () => {
    const w = createWorld(platformLadderMap(), 1, FIXED);
    const drop = run(w, A.Down | A.Jump);
    expect(w.hero.state).toBe('fall');
    expect(count(drop, 'jump')).toBe(0);
    const after = run(w, 0, 60);
    expect(feet(w)).toBe(6 * TILE);
    expect(count(after, 'land')).toBe(1);
  });

  it('jumps instead of grabbing when Up and Jump are pressed together', () => {
    const w = atLadder();
    const events = run(w, A.Up | A.Jump);
    expect(w.hero.state).toBe('jump');
    expect(count(events, 'jump')).toBe(1);
  });

  it('lets go and falls when Jump is pressed', () => {
    const w = atLadder();
    run(w, A.Up, 30);
    const events = run(w, A.Jump);
    expect(w.hero.state).toBe('fall');
    expect(w.hero.body.onLadder).toBe(false);
    expect(count(events, 'jump')).toBe(0);
    const after = run(w, 0, 60);
    expect(feet(w)).toBe(7 * TILE);
    expect(count(after, 'land')).toBe(1);
    expect(w.hero.state).toBe('stand');
  });
});

describe('one-way platforms', () => {
  const platformMap = () =>
    map('#######', '#.....#', '#..P..#', '#=====#', '#.....#', '#.....#', '#######');

  it('drops through with Down plus Jump', () => {
    const w = createWorld(platformMap(), 1, FIXED);
    expect(feet(w)).toBe(3 * TILE);
    run(w, A.Down, 5);
    const drop = run(w, A.Down | A.Jump);
    expect(count(drop, 'jump')).toBe(0);
    expect(w.hero.state).toBe('fall');
    expect(feet(w)).toBeGreaterThan(3 * TILE);
    const after = run(w, 0, 60);
    expect(feet(w)).toBe(6 * TILE);
    expect(count(after, 'land')).toBe(1);
  });

  it('neither jumps nor drops with Down plus Jump on solid ground', () => {
    const w = createWorld(platformMap(), 1, FIXED);
    run(w, A.Down | A.Jump);
    run(w, 0, 60);
    run(w, A.Down, 2);
    const events = run(w, A.Down | A.Jump);
    expect(events).toEqual([]);
    expect(w.hero.state).toBe('crouch');
    expect(feet(w)).toBe(6 * TILE);
  });
});

describe('falling', () => {
  it('walks off a ledge without a jump event and lands once', () => {
    const w = createWorld(
      map('..........', '.P........', '###.......', '..........', '..........', '##########'),
      1,
      FIXED,
    );
    const states = new Set<string>();
    const events: SimEvent[] = [];
    for (let i = 0; i < 60; i++) {
      events.push(...run(w, A.Right));
      states.add(w.hero.state);
    }
    expect(states.has('fall')).toBe(true);
    expect(count(events, 'jump')).toBe(0);
    expect(count(events, 'land')).toBe(1);
    expect(feet(w)).toBe(5 * TILE);
    expect(w.hero.state).toBe('walk');
  });

  const pitMap = () => map('......', '.P....', '###...');

  /** Walks right into the pit until the hero dies; returns the events. */
  function walkIntoPit(w: World): SimEvent[] {
    const events: SimEvent[] = [];
    for (let i = 0; i < 300 && w.mode === 'play'; i++) events.push(...run(w, A.Right));
    return events;
  }

  it('sets mode to dying and emits death below the map bottom', () => {
    const w = createWorld(pitMap(), 1, FIXED);
    const events = walkIntoPit(w);
    expect(w.mode).toBe('dying');
    expect(w.hero.state).toBe('dead');
    expect(w.hero.body.y).toBeGreaterThanOrEqual(3 * TILE);
    expect(count(events, 'death')).toBe(1);
  });

  it('respawns at the checkpoint with armour after DEATH_TICKS, Jump held through it does not jump', () => {
    const w = createWorld(pitMap(), 1, FIXED);
    const start = { ...w.hero.body };
    walkIntoPit(w);
    w.hero.armour = false;
    run(w, A.Jump, DEATH_TICKS - 1);
    expect(w.mode).toBe('dying');
    run(w, A.Jump);
    expect(w.mode).toBe('play');
    expect(w.lives).toBe(START_LIVES - 1);
    expect(w.hero.armour).toBe(true);
    expect(w.hero.state).toBe('stand');
    expect(w.hero.body.x).toBe(start.x);
    expect(w.hero.body.y).toBe(start.y);
    expect(count(run(w, A.Jump, 10), 'jump')).toBe(0);
  });

  it('ends in gameover when the last life is lost', () => {
    const w = createWorld(pitMap(), 1, FIXED);
    for (let life = 1; life <= START_LIVES; life++) {
      walkIntoPit(w);
      expect(w.mode).toBe('dying');
      run(w, 0, DEATH_TICKS);
    }
    expect(w.mode).toBe('gameover');
    expect(w.lives).toBe(0);
    run(w, A.Right, 10);
    expect(w.mode).toBe('gameover');
  });
});

describe('hashWorld', () => {
  it('is equal for equal runs and differs when an input differs', () => {
    const a = createWorld(testRoom(), 7, FIXED);
    const b = createWorld(testRoom(), 7, FIXED);
    expect(hashWorld(a)).toBe(hashWorld(b));
    const inputs = [A.Right, A.Right | A.Jump, 0, A.Down, A.Left];
    for (let t = 0; t < 100; t++) {
      const input = inputs[t % inputs.length];
      step(a, input);
      step(b, input);
      expect(hashWorld(a)).toBe(hashWorld(b));
    }
    step(a, A.Right);
    step(b, A.Left);
    expect(hashWorld(a)).not.toBe(hashWorld(b));
  });

  it('covers the RNG state', () => {
    expect(hashWorld(createWorld(testRoom(), 1, FIXED))).not.toBe(
      hashWorld(createWorld(testRoom(), 2, FIXED)),
    );
  });
});
