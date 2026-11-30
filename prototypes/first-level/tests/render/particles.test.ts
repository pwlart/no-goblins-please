import { describe, expect, it } from 'vitest';
import { createAtmosphere, updateAtmosphere } from '../../src/render/atmosphere';
import {
  ARMOUR_COLORS,
  armourBurst,
  createParticles,
  fxRng,
  liveParticles,
  MAX_PARTICLES,
  particleAlpha,
  spawn,
  stepParticles,
  type Particles,
} from '../../src/render/particles';
import { SUB } from '../../src/sim/fixed';
import { parseLevel } from '../../src/sim/level';
import { createWorld, type World } from '../../src/sim/world';

/** A closed room, 20 x 8 tiles, floor top at y = 112. */
const ROOM = parseLevel(
  ['name: room', '---', ...Array.from({ length: 6 }, () => '#..................#'), '#P.................#', '####################'].join('\n'),
);
const FLOOR = 7 * 16;

function world(): World {
  return createWorld(ROOM, 1, { jumpMode: 'fixed' });
}

/** Runs `ticks` steps of a particle system with each tick's own seed. */
function run(ps: Particles, from: number, ticks: number): void {
  for (let t = from; t < from + ticks; t++) stepParticles(ps, ROOM, fxRng(t));
}

const snapshot = (ps: Particles): unknown => ps.pool.filter((p) => p.alive).map((p) => ({ ...p }));

describe('particles', () => {
  it('are the same for the same tick seed and differ for another', () => {
    const a = createParticles();
    const b = createParticles();
    const c = createParticles();
    armourBurst(a, fxRng(500), 160, 80);
    armourBurst(b, fxRng(500), 160, 80);
    armourBurst(c, fxRng(501), 160, 80);
    run(a, 501, 40);
    run(b, 501, 40);
    run(c, 501, 40);
    expect(snapshot(a)).toEqual(snapshot(b));
    expect(snapshot(a)).not.toEqual(snapshot(c));
  });

  it('come out of the atmosphere the same for the same world ticks and events', () => {
    const one = createAtmosphere({ quality: 'high', rain: true });
    const two = createAtmosphere({ quality: 'high', rain: true });
    const w = world();
    for (let t = 1; t <= 30; t++) {
      w.tick = t;
      w.events = t === 3 ? [{ type: 'armourBreak', x: 80 * SUB, y: 96 * SUB, data: 0 }] : [];
      updateAtmosphere(one, w, 0, 0, 320, 180);
      updateAtmosphere(two, w, 0, 0, 320, 180);
    }
    expect(liveParticles(one.particles)).toBeGreaterThanOrEqual(12);
    expect(snapshot(one.particles)).toEqual(snapshot(two.particles));
  });

  it('the armour bursts into 12 to 20 tumbling plate chips in its colours, plus glints and dust', () => {
    for (let seed = 0; seed < 60; seed++) {
      const ps = createParticles();
      armourBurst(ps, fxRng(seed), 100, 80);
      const chips = ps.pool.filter((p) => p.alive && p.tumble);
      expect(chips.length).toBeGreaterThanOrEqual(12);
      expect(chips.length).toBeLessThanOrEqual(20);
      for (const c of chips) {
        expect(ARMOUR_COLORS).toContain(c.colors[0]);
        expect(c.bounces).toBe(1);
        expect(c.vy).toBeLessThan(0);
      }
      expect(ps.pool.some((p) => p.alive && p.glow > 0)).toBe(true);
    }
  });

  it('a chip falls, bounces once on the floor, comes to rest on it and fades out', () => {
    const ps = createParticles();
    spawn(ps, { x: 100, y: 60, vx: 0.5, vy: 0, gravity: 0.13, life: 200, colors: [0xffffff], bounces: 1, fade: 0.3 });
    const p = ps.pool[0];
    let upturns = 0;
    let prevVy = p.vy;
    for (let t = 0; t < 120 && !p.resting; t++) {
      stepParticles(ps, ROOM, fxRng(t));
      if (prevVy > 0 && p.vy < 0) upturns++;
      prevVy = p.vy;
      expect(p.y).toBeLessThan(FLOOR);
    }
    expect(upturns).toBe(1);
    expect(p.resting).toBe(true);
    expect(p.y).toBeCloseTo(FLOOR, 1);
    expect(particleAlpha(p)).toBe(1);
    run(ps, 200, 200);
    expect(p.alive).toBe(false);
  });

  it('never holds more than MAX_PARTICLES: a new one replaces the oldest', () => {
    const ps = createParticles();
    const n = MAX_PARTICLES + 50;
    for (let i = 0; i < n; i++) spawn(ps, { x: i, y: 10, vx: 0, vy: 0, life: 1000, colors: [0xffffff] });
    expect(liveParticles(ps)).toBe(MAX_PARTICLES);
    const xs = new Set(ps.pool.map((p) => p.x));
    for (let i = 0; i < 50; i++) expect(xs.has(i)).toBe(false);
    for (let i = 50; i < n; i++) expect(xs.has(i)).toBe(true);
  });

  it('a dying Hollow breaks into bone chips, other kinds into dust', () => {
    const a = createAtmosphere({ quality: 'high', rain: false });
    const w = world();
    w.tick = 10;
    w.events = [];
    w.enemies = [];
    // The previous tick saw a Hollow and a Bellbat; both are gone now.
    a.enemies = [
      { id: 7, kind: 'hollow', x: 60 * SUB, y: 100 * SUB },
      { id: 8, kind: 'bellbat', x: 200 * SUB, y: 40 * SUB },
    ];
    w.events = [
      { type: 'enemyDie', x: 61 * SUB, y: 100 * SUB, data: 0 },
      { type: 'enemyDie', x: 200 * SUB, y: 41 * SUB, data: 0 },
    ];
    updateAtmosphere(a, w, 0, 0, 320, 180);
    const alive = a.particles.pool.filter((p) => p.alive);
    const near = (x: number) => alive.filter((p) => Math.abs(p.x - x) < 8);
    expect(near(60).some((p) => p.tumble)).toBe(true);
    expect(near(200).length).toBeGreaterThan(8);
    expect(near(200).some((p) => p.tumble)).toBe(false);
  });

  it('start over with a new world', () => {
    const a = createAtmosphere({ quality: 'high', rain: false });
    const w = world();
    w.tick = 50;
    w.events = [{ type: 'land', x: 50 * SUB, y: FLOOR * SUB, data: 0 }];
    updateAtmosphere(a, w, 0, 0, 320, 180);
    expect(liveParticles(a.particles)).toBeGreaterThan(0);
    const fresh = world();
    fresh.tick = 1;
    updateAtmosphere(a, fresh, 0, 0, 320, 180);
    expect(liveParticles(a.particles)).toBe(0);
  });
});
