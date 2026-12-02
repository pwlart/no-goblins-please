import { describe, expect, it } from 'vitest';
import { enemyHitBy, type Enemy } from '../../src/sim/enemies';
import { px } from '../../src/sim/fixed';
import { parseLevel, type Level } from '../../src/sim/level';
import type { Projectile } from '../../src/sim/projectiles';
import { FIEND_DAZED, FIEND_SCORE, FIEND_WINDUP, HIT_FLASH_TICKS } from '../../src/sim/tuning';
import { createWorld, hashWorld, step, type SimOptions, type World } from '../../src/sim/world';

const FIXED: SimOptions = { jumpMode: 'fixed' };

/** 60 tiles wide, 20 high, floor in row 19, hero in row 17 at column heroCol, Fiend F at (fiendCol, fiendRow). */
function room(heroCol: number, fiendCol: number, fiendRow = 5): Level {
  const width = 60;
  const rows: string[] = [];
  for (let r = 0; r < 20; r++) {
    if (r === 19) rows.push('#'.repeat(width));
    else {
      const cells = ['#', ...'.'.repeat(width - 2), '#'];
      if (r === 17) cells[heroCol] = 'P';
      if (r === fiendRow) cells[fiendCol] = 'F';
      rows.push(cells.join(''));
    }
  }
  return parseLevel(['---', ...rows].join('\n'));
}

const fiendOf = (w: World): Enemy => w.enemies.find((e) => e.kind === 'fiend')!;
const cx = (e: Enemy): number => e.body.x + (e.body.w >> 1);
const cy = (e: Enemy): number => e.body.y + (e.body.h >> 1);

function run(w: World, n: number): void {
  for (let i = 0; i < n; i++) {
    step(w, 0);
    w.hero.invuln = 99;
  }
}

function spear(w: World, x: number, y: number, vx: number): Projectile {
  const p: Projectile = {
    id: w.nextId++,
    kind: 'spear',
    body: { x, y, w: px(16), h: px(3), vx, vy: 0, onGround: false, onLadder: false },
    dir: vx > 0 ? 1 : -1,
    state: 'fly',
    timer: 0,
    owner: 'hero',
    volley: 0,
    hits: [],
  };
  w.projectiles.push(p);
  return p;
}

/** Ticks until the Fiend's state first equals the given one (within max), or -1. */
function ticksUntil(w: World, state: string, max: number): number {
  for (let i = 0; i < max; i++) {
    if (fiendOf(w).state === state) return i;
    run(w, 1);
  }
  return -1;
}

describe('Spire Fiend', () => {
  it('is placed by the level: 16x18 px, 5 hp, perched', () => {
    const w = createWorld(room(30, 5), 1, FIXED);
    const f = fiendOf(w);
    expect(f.state).toBe('perch');
    expect(f.hp).toBe(5);
    expect(f.body.w).toBe(px(16));
    expect(f.body.h).toBe(px(18));
    expect(f.spawner).toBe(-1);
  });

  it('stays perched until the hero is within 160 px, then hovers', () => {
    const w = createWorld(room(30, 5), 1, FIXED); // 25 tiles = 400 px
    const start = { ...fiendOf(w).body };
    run(w, 60);
    expect(fiendOf(w).state).toBe('perch');
    expect(fiendOf(w).body.x).toBe(start.x);
    expect(fiendOf(w).body.y).toBe(start.y);
    const near = createWorld(room(14, 5), 1, FIXED); // 9 tiles = 144 px
    run(near, 1);
    expect(fiendOf(near).state).toBe('hover');
  });

  it('hover converges to 56 px above the hero and 64 px beside him, at most 512 per tick per axis', () => {
    const w = createWorld(room(14, 5), 1, FIXED);
    let last = { x: fiendOf(w).body.x, y: fiendOf(w).body.y };
    for (let i = 0; i < 80; i++) {
      run(w, 1);
      const f = fiendOf(w);
      expect(Math.abs(f.body.x - last.x)).toBeLessThanOrEqual(512);
      expect(Math.abs(f.body.y - last.y)).toBeLessThanOrEqual(512);
      last = { x: f.body.x, y: f.body.y };
    }
    const f = fiendOf(w);
    const h = w.hero.body;
    expect(f.state).toBe('hover');
    expect(cx(f)).toBe(h.x + (h.w >> 1) - px(64)); // it came from the left, so it stays there
    expect(cy(f)).toBe(h.y - px(56));
  });

  it('dodges an approaching spear upward, and only once per 40 ticks', () => {
    const w = createWorld(room(14, 5), 1, FIXED);
    run(w, 80); // hovering at its point
    const f = fiendOf(w);
    expect(f.state).toBe('hover');
    const p = spear(w, cx(f) + px(30), cy(f) + px(6), -px(4)); // below the centre, flying at it
    const y0 = f.body.y;
    run(w, 1);
    expect(f.state).toBe('dodge');
    expect(f.body.y).toBeLessThan(y0);
    p.state = 'stuck';
    run(w, 12);
    expect(f.state).not.toBe('dodge');
    spear(w, cx(f) + px(30), cy(f) + px(6), -px(4)); // about 13 ticks after the first dodge began
    run(w, 1);
    expect(f.state).not.toBe('dodge');
  });

  it('dodges away horizontally from a spear above its centre, and ignores one flying away', () => {
    const w = createWorld(room(14, 5), 1, FIXED);
    run(w, 80);
    const f = fiendOf(w);
    const flyingAway = spear(w, cx(f) + px(20), cy(f), px(4));
    run(w, 1);
    expect(f.state).toBe('hover');
    flyingAway.state = 'stuck';
    spear(w, cx(f) + px(30), cy(f) - px(8), -px(4));
    const x0 = f.body.x;
    run(w, 1);
    expect(f.state).toBe('dodge');
    expect(f.body.x).toBeLessThan(x0); // the spear is on its right, so away is left
  });

  it('dives at the position the hero had when the windup started', () => {
    const w = createWorld(room(14, 5), 1, FIXED);
    expect(ticksUntil(w, 'windup', 400)).toBeGreaterThan(0);
    const f = fiendOf(w);
    const target = { x: w.hero.body.x + (w.hero.body.w >> 1), y: w.hero.body.y + (w.hero.body.h >> 1) };
    const still = { x: f.body.x, y: f.body.y };
    run(w, 3);
    w.hero.body.x += px(80); // the hero walks away during the windup
    run(w, FIEND_WINDUP - 4);
    expect(f.state).toBe('windup');
    expect(f.body.x).toBe(still.x);
    expect(f.body.y).toBe(still.y);
    for (let i = 0; i < 60 && f.state !== 'dazed'; i++) run(w, 1);
    expect(f.state).toBe('dazed');
    // It ended at the old target, not at the hero's new position.
    expect(Math.abs(cx(f) - target.x)).toBeLessThan(px(2));
    expect(Math.abs(cy(f) - target.y)).toBeLessThan(px(2));
  });

  it('dies after 5 hits and gives 1000 score; each damaging hit flashes for 6 ticks', () => {
    const w = createWorld(room(14, 5), 1, FIXED);
    const f = fiendOf(w);
    const p = spear(w, 0, 0, 0);
    for (let i = 0; i < 4; i++) {
      enemyHitBy(w, f, p);
      expect(f.hp).toBe(4 - i);
      expect(f.flash).toBe(HIT_FLASH_TICKS);
      f.flash = 0;
    }
    expect(w.score).toBe(0);
    enemyHitBy(w, f, p);
    expect(f.hp).toBe(0);
    expect(w.score).toBe(FIEND_SCORE);
    expect(w.placed[0].killed).toBe(true);
  });

  it('flash counts down once per tick', () => {
    const w = createWorld(room(30, 5), 1, FIXED);
    const f = fiendOf(w);
    enemyHitBy(w, f, spear(w, 0, 0, 0));
    run(w, 1);
    expect(f.flash).toBe(HIT_FLASH_TICKS - 1);
  });

  it('is deterministic for the same seed, and the seed changes the dive timing', () => {
    const trace = (seed: number): number[] => {
      const w = createWorld(room(14, 5), seed, FIXED);
      const out: number[] = [];
      for (let i = 0; i < 400; i++) {
        run(w, 1);
        out.push(hashWorld(w));
      }
      return out;
    };
    expect(trace(7)).toEqual(trace(7));
    const first = (seed: number): number => ticksUntil(createWorld(room(14, 5), seed, FIXED), 'windup', 400);
    expect([2, 3, 4, 5, 6, 7].map(first).some((t) => t !== first(1))).toBe(true);
  });

  it('contact hurts the hero', () => {
    const w = createWorld(room(14, 5), 1, FIXED);
    const f = fiendOf(w);
    f.body.x = w.hero.body.x;
    f.body.y = w.hero.body.y;
    f.state = 'windup';
    f.timer = 99;
    w.hero.armour = 1;
    step(w, 0);
    expect(w.hero.armour).toBe(0);
  });

  it('winds up for 36 ticks before the dive', () => {
    expect(FIEND_WINDUP).toBe(36);
    const w = createWorld(room(14, 5), 1, FIXED);
    expect(ticksUntil(w, 'windup', 400)).toBeGreaterThan(0);
    const f = fiendOf(w);
    let n = 0;
    while (f.state === 'windup') {
      run(w, 1);
      n++;
    }
    expect(n).toBe(36);
    expect(f.state).toBe('dive');
  });

  it('is dazed for 60 ticks at the end of every dive', () => {
    const w = createWorld(room(14, 5), 1, FIXED);
    const f = fiendOf(w);
    for (let dive = 0; dive < 2; dive++) {
      expect(ticksUntil(w, 'dive', 600)).toBeGreaterThanOrEqual(0);
      expect(ticksUntil(w, 'dazed', 100)).toBeGreaterThanOrEqual(0);
      run(w, 1); // the first dazed tick clears the dive velocity
      const x = f.body.x;
      const y = f.body.y;
      for (let i = 1; i < FIEND_DAZED; i++) {
        expect(f.state).toBe('dazed');
        expect(f.body.vx).toBe(0);
        expect(f.body.vy).toBe(0);
        expect(f.body.x).toBe(x);
        expect(f.body.y).toBe(y);
        run(w, 1);
      }
      expect(f.state).toBe('recover');
      run(w, 1);
      expect(f.state).toBe('hover');
    }
  });

  it('is dazed after a dive that runs out of ticks too', () => {
    const w = createWorld(room(14, 5), 1, FIXED);
    const f = fiendOf(w);
    expect(ticksUntil(w, 'dive', 600)).toBeGreaterThanOrEqual(0);
    f.aux[2] += px(2000); // a target too far to reach within the dive
    expect(ticksUntil(w, 'dazed', 100)).toBeGreaterThanOrEqual(0);
    expect(f.timer).toBe(FIEND_DAZED);
  });

  it('does not dodge while dazed', () => {
    const w = createWorld(room(14, 5), 1, FIXED);
    const f = fiendOf(w);
    expect(ticksUntil(w, 'dazed', 600)).toBeGreaterThanOrEqual(0);
    run(w, 5);
    spear(w, cx(f) - px(30), cy(f), px(4));
    run(w, 12);
    expect(f.state).toBe('dazed');
    expect(f.hp).toBe(4);
  });

  it('still hurts on touch while dazed', () => {
    const w = createWorld(room(14, 5), 1, FIXED);
    const f = fiendOf(w);
    f.state = 'dazed';
    f.timer = 30;
    f.body.x = w.hero.body.x;
    f.body.y = w.hero.body.y;
    w.hero.armour = 1;
    step(w, 0);
    expect(w.hero.armour).toBe(0);
  });
});
