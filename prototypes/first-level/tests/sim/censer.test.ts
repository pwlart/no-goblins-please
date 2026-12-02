import { describe, expect, it } from 'vitest';
import type { Enemy } from '../../src/sim/enemies';
import { px } from '../../src/sim/fixed';
import { A } from '../../src/sim/input';
import { parseLevel, type Level } from '../../src/sim/level';
import type { Projectile } from '../../src/sim/projectiles';
import { CENSER_CLOSED, CENSER_OPEN, CENSER_SCORE, EMBER_MAX_VX, EMBER_SIZE, EMBER_VY } from '../../src/sim/tuning';
import { createWorld, hashWorld, step, type SimOptions, type World } from '../../src/sim/world';

const TILE = px(16);
const FIXED: SimOptions = { jumpMode: 'fixed' };

/** 40 tiles wide, floor in row 7; hero at column `heroCol`, Censer at column `censerCol` (row 6). */
function room(heroCol: number, censerCol: number): Level {
  const width = 40;
  const rows: string[] = [];
  for (let i = 0; i < 6; i++) rows.push('#' + '.'.repeat(width - 2) + '#');
  const row = Array.from('#' + '.'.repeat(width - 2) + '#');
  row[heroCol] = 'P';
  row[censerCol] = 'c';
  rows.push(row.join(''));
  rows.push('#'.repeat(width));
  return parseLevel(['---', ...rows].join('\n'));
}

function censer(w: World): Enemy {
  return w.enemies.filter((e) => e.kind === 'censer')[0];
}

function embers(w: World): Projectile[] {
  return w.projectiles.filter((p) => p.kind === 'ember');
}

function tick(w: World, input = 0): string[] {
  step(w, input);
  w.hero.invuln = 99;
  return w.events.map((e) => `${e.type}:${e.data}`);
}

function emberAt(w: World, body: Partial<Projectile['body']>): Projectile {
  return {
    id: w.nextId++,
    kind: 'ember',
    body: { x: 0, y: 0, w: px(6), h: px(6), vx: 0, vy: 0, onGround: false, onLadder: false, ...body },
    dir: 1,
    state: 'fly',
    timer: 0,
    owner: 'enemy',
    volley: 0,
    hits: [],
  };
}

/** Holds the Censer in a state, throws one spear and runs until it is gone. Returns the events. */
function throwAt(w: World, state: 'closed' | 'open'): string[] {
  const events: string[] = [];
  const e = censer(w);
  const hold = (): void => {
    e.state = state;
    e.timer = state === 'open' ? CENSER_OPEN : CENSER_CLOSED;
  };
  hold();
  events.push(...tick(w, A.Throw));
  for (let i = 0; i < 40; i++) {
    hold();
    events.push(...tick(w));
  }
  return events;
}

describe('Censer', () => {
  it('is placed by the level, standing on its tile, closed', () => {
    const w = createWorld(room(6, 12), 1, FIXED);
    const e = censer(w);
    expect(e.state).toBe('closed');
    expect(e.hp).toBe(3);
    expect(e.body.w).toBe(px(16));
    expect(e.body.h).toBe(px(20));
    expect(e.body.y + e.body.h).toBe(7 * TILE);
  });

  it('is immune while closed: the hit is blocked and the spear is spent', () => {
    const w = createWorld(room(6, 12), 1, FIXED);
    const events = throwAt(w, 'closed');
    expect(events).toContain('enemyHit:0');
    expect(events.some((e) => e.startsWith('enemyDie'))).toBe(false);
    expect(censer(w).hp).toBe(3);
    expect(w.projectiles.filter((p) => p.owner === 'hero')).toHaveLength(0);
    expect(w.score).toBe(0);
  });

  it('takes damage while open', () => {
    const w = createWorld(room(6, 12), 1, FIXED);
    const events = throwAt(w, 'open');
    expect(events).toContain('enemyHit:2');
    expect(censer(w).hp).toBe(2);
  });

  it('dies after 3 hits and scores', () => {
    const w = createWorld(room(6, 12), 1, FIXED);
    const events: string[] = [];
    for (let i = 0; i < 3; i++) events.push(...throwAt(w, 'open'));
    expect(events.filter((e) => e.startsWith('enemyHit'))).toEqual(['enemyHit:2', 'enemyHit:1', 'enemyHit:0']);
    expect(events.some((e) => e.startsWith('enemyDie'))).toBe(true);
    expect(w.enemies.filter((e) => e.kind === 'censer')).toHaveLength(0);
    expect(w.score).toBe(CENSER_SCORE);
    expect(w.placed[0].killed).toBe(true);
  });

  it('cycles closed 120, opening 20, open 60, closing 20', () => {
    const w = createWorld(room(6, 12), 1, FIXED);
    const states: string[] = [];
    for (let i = 0; i < 240; i++) {
      tick(w);
      states.push(censer(w).state);
    }
    const at = (n: number): string => states[n - 1];
    expect([at(119), at(120), at(139), at(140), at(199), at(200), at(219), at(220)]).toEqual([
      'closed',
      'opening',
      'opening',
      'open',
      'open',
      'closing',
      'closing',
      'closed',
    ]);
  });

  it('lobs embers only while open, every 30 ticks', () => {
    const w = createWorld(room(6, 12), 1, FIXED);
    const lobs: number[] = [];
    for (let i = 1; i <= 400; i++) {
      tick(w);
      if (embers(w).some((p) => p.body.vy === EMBER_VY)) lobs.push(i);
    }
    expect(lobs).toEqual([141, 171, 361, 391]);
  });

  it('aims the ember at the hero: distance in sub-units / 48, clamped to 768', () => {
    for (const [heroCol, clamped] of [
      [12, false],
      [2, true],
    ] as const) {
      const w = createWorld(room(heroCol, 18), 1, FIXED);
      for (let i = 0; i < 141; i++) tick(w);
      const [em] = embers(w);
      const c = censer(w).body;
      const dx = w.hero.body.x + (w.hero.body.w >> 1) - (c.x + (c.w >> 1));
      expect(em.body.vx).toBe(Math.max(-EMBER_MAX_VX, Math.min(EMBER_MAX_VX, Math.trunc(dx / 48))));
      expect(Math.abs(em.body.vx) === EMBER_MAX_VX).toBe(clamped);
      expect(em.owner).toBe('enemy');
      expect(em.body.w).toBe(px(EMBER_SIZE));
    }
  });

  it('is deterministic', () => {
    const a = createWorld(room(6, 12), 5, FIXED);
    const b = createWorld(room(6, 12), 5, FIXED);
    for (let i = 0; i < 300; i++) {
      step(a, 0);
      step(b, 0);
    }
    expect(hashWorld(a)).toBe(hashWorld(b));
  });

  it('only runs its cycle while the hero is within 320 px', () => {
    const w = createWorld(room(1, 30), 1, FIXED); // 29 tiles = 464 px
    for (let i = 0; i < 300; i++) tick(w);
    expect(censer(w).state).toBe('closed');
    expect(censer(w).timer).toBe(CENSER_CLOSED);
    expect(embers(w)).toHaveLength(0);
  });

  it('an ember that hits the hero breaks his armour, and without armour kills him', () => {
    const w = createWorld(room(6, 12), 1, FIXED);
    w.projectiles.push(emberAt(w, { x: w.hero.body.x, y: w.hero.body.y }));
    step(w, 0);
    expect(w.hero.armour).toBe(0);
    expect(w.events.some((e) => e.type === 'armourBreak')).toBe(true);
    expect(embers(w)).toHaveLength(0);

    w.hero.invuln = 0;
    // The armour's hit stop is over.
    w.hitStop = 0;
    w.projectiles.push(emberAt(w, { x: w.hero.body.x, y: w.hero.body.y }));
    step(w, 0);
    expect(w.mode).toBe('dying');
  });

  it('embers vanish on solid tiles', () => {
    const w = createWorld(room(6, 12), 1, FIXED);
    w.projectiles.push(emberAt(w, { x: 30 * TILE, y: 6 * TILE, vy: 512 }));
    for (let i = 0; i < 4; i++) tick(w);
    expect(embers(w)).toHaveLength(0);
  });
});
