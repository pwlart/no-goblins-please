import { describe, expect, it } from 'vitest';
import { createAtmosphere, updateAtmosphere } from '../../src/render/atmosphere';
import type { Renderer } from '../../src/render/gl';
import {
  ARMOUR_COLORS,
  ARMOUR_PIECES,
  armourBurst,
  createParticles,
  drawParticles,
  fxRng,
  liveParticles,
  MAX_PARTICLES,
  particleAlpha,
  slamDebris,
  spawn,
  stepParticles,
  type Particle,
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
/** The same room, all of it in the rain. */
const RAINY = parseLevel(
  ['name: rainy room', 'zones: bridge:0', 'rain: 0', '---', ...Array.from({ length: 6 }, () => '#..................#'), '#P.................#', '####################'].join('\n'),
);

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

  it('the armour bursts into 14 to 20 tumbling armour pieces in its colours, plus a glint and dust', () => {
    for (let seed = 0; seed < 60; seed++) {
      const ps = createParticles();
      armourBurst(ps, fxRng(seed), 100, 80);
      const chips = ps.pool.filter((p) => p.alive && p.tumble);
      expect(chips.length).toBeGreaterThanOrEqual(14);
      expect(chips.length).toBeLessThanOrEqual(20);
      for (const c of chips) {
        expect(c.colors).toEqual(ARMOUR_COLORS);
        expect(c.shape).not.toBeNull();
        expect(c.outline).toBe(true);
        expect(c.bounces).toBe(1);
        expect(c.vy).toBeLessThan(0);
      }
      // One star glint with a large glow.
      const glints = ps.pool.filter((p) => p.alive && p.shape?.name === 'star');
      expect(glints).toHaveLength(1);
      expect(glints[0].glow).toBeGreaterThanOrEqual(16);
    }
  });

  it('the burst throws recognisable pieces: a helmet, two pauldrons and the breastplate halves, 3 to 6 px', () => {
    const ps = createParticles();
    armourBurst(ps, fxRng(7), 100, 80);
    const names = ps.pool.filter((p) => p.alive && p.tumble).map((p) => p.shape!.name);
    expect(names.filter((n) => n === 'helmet')).toHaveLength(1);
    expect(names.filter((n) => n === 'pauldron')).toHaveLength(2);
    expect(names.filter((n) => n === 'breastplate')).toHaveLength(2);
    for (const piece of Object.values(ARMOUR_PIECES)) {
      for (const rows of piece.turns) {
        const size = Math.max(rows.length, rows[0].length);
        expect(size, piece.name).toBeGreaterThanOrEqual(3);
        expect(size, piece.name).toBeLessThanOrEqual(6);
        for (const row of rows) expect(row).toHaveLength(rows[0].length);
      }
    }
  });

  it('the boss slam throws clearly less, smaller and slower debris than the armour burst', () => {
    for (let seed = 0; seed < 60; seed++) {
      const burst = createParticles();
      const slam = createParticles();
      armourBurst(burst, fxRng(seed), 100, 80);
      slamDebris(slam, fxRng(seed), 100, 112);
      const pieces = burst.pool.filter((p) => p.alive && p.tumble);
      const chips = slam.pool.filter((p) => p.alive && p.tumble);
      expect(chips.length).toBeLessThan(pieces.length);
      const area = (p: Particle): number => p.w * p.h;
      const named = pieces.filter((p) => p.shape?.name !== 'fragment');
      expect(Math.max(...chips.map(area))).toBeLessThan(Math.min(...named.map(area)));
      const spread = (list: Particle[]): number => Math.max(...list.map((p) => Math.abs(p.vx)));
      expect(spread(chips)).toBeLessThan(spread(pieces));
    }
  });

  it('draw between the position before and after the last step', () => {
    const ps = createParticles();
    spawn(ps, { x: 100, y: 50, vx: 2, vy: 0, life: 100, colors: [0xffffff], w: 1, h: 1 });
    stepParticles(ps, ROOM, fxRng(1));
    const xs: number[] = [];
    const fake = { density: 1, grid: { w: 320, h: 180 }, rect: (x: number) => xs.push(x) } as unknown as Renderer;
    for (const alpha of [0, 0.5, 1]) drawParticles(fake, ps, 0, 0, alpha);
    // Left edge of a 1 px particle whose bottom centre is at 100, 101 and 102.
    expect(xs).toEqual([99, 100, 101]);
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

  it('a long-lived particle survives many short-lived ones that come and go', () => {
    const ps = createParticles();
    spawn(ps, { x: -7, y: 10, vx: 0, vy: 0, life: 5000, colors: [0xffffff] });
    for (let i = 0; i < MAX_PARTICLES * 3; i++) {
      spawn(ps, { x: i, y: 10, vx: 0, vy: 0, life: 1, colors: [0xffffff] });
      // The short one dies in this step: its slot is free again.
      stepParticles(ps, ROOM, fxRng(i));
    }
    expect(ps.pool.filter((p) => p.alive).map((p) => p.x)).toEqual([-7]);
  });

  it('a full pool never grows and recycles the particle closest to its end', () => {
    const ps = createParticles();
    for (let i = 0; i < MAX_PARTICLES; i++) {
      spawn(ps, { x: i, y: 10, vx: 0, vy: 0, life: i === 123 ? 30 : 1000 + i, colors: [0xffffff] });
    }
    run(ps, 0, 10);
    spawn(ps, { x: -1, y: 10, vx: 0, vy: 0, life: 1000, colors: [0xffffff] });
    expect(liveParticles(ps)).toBe(MAX_PARTICLES);
    const xs = new Set(ps.pool.map((p) => p.x));
    expect(xs.has(123)).toBe(false);
    expect(xs.has(-1)).toBe(true);
    for (let i = 0; i < MAX_PARTICLES; i++) if (i !== 123) expect(xs.has(i), `particle ${i}`).toBe(true);
  });

  it('armour plates live their whole life in heavy rain', () => {
    const a = createAtmosphere({ quality: 'high', rain: true });
    const w = createWorld(RAINY, 1, { jumpMode: 'fixed' });
    const burstAt = 5;
    let plates = 0;
    for (let t = 1; t <= burstAt + 60; t++) {
      w.tick = t;
      w.events = t === burstAt ? [{ type: 'armourBreak', x: 80 * SUB, y: 96 * SUB, data: 0 }] : [];
      updateAtmosphere(a, w, 0, 0, 320, 180);
      if (t === burstAt) plates = a.particles.pool.filter((p) => p.alive && p.tumble).length;
    }
    expect(plates).toBeGreaterThanOrEqual(12);
    // 60 ticks of splashes later every plate is still flying or resting (they live 80 ticks or more).
    expect(a.particles.pool.filter((p) => p.alive && p.tumble).length).toBe(plates);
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
