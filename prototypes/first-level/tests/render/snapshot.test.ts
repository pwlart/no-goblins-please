import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  captureDrawState,
  entityShift,
  heroShift,
  lerpDrawState,
  playfieldCamera,
  SNAP_DISTANCE,
  type DrawState,
} from '../../src/render/snapshot';
import { SUB } from '../../src/sim/fixed';
import { A } from '../../src/sim/input';
import { parseLevel } from '../../src/sim/level';
import { createWorld, step, type World } from '../../src/sim/world';

const LEVEL = parseLevel(readFileSync(new URL('../../levels/level1.txt', import.meta.url), 'utf8'));
const world = (): World => createWorld(LEVEL, 1, { jumpMode: 'fixed' });

const state = (hero: [number, number], ids: Record<number, [number, number]>, cam: [number, number] = [0, 0]): DrawState => ({
  hero: { x: hero[0], y: hero[1] },
  byId: new Map(Object.entries(ids).map(([id, [x, y]]) => [Number(id), { x, y }])),
  cam: { x: cam[0], y: cam[1] },
});

describe('captureDrawState', () => {
  it('takes the top left of the hero, every enemy, the boss, projectile and pickup, in world pixels', () => {
    const w = world();
    step(w, A.Throw);
    const s = captureDrawState(w, { x: 12.5, y: 3 });
    expect(s.hero).toEqual({ x: w.hero.body.x / SUB, y: w.hero.body.y / SUB });
    expect(s.cam).toEqual({ x: 12.5, y: 3 });
    const expected = w.enemies.length + w.projectiles.length + w.pickups.length + (w.boss ? 1 : 0);
    expect(w.projectiles.length).toBe(1);
    expect(s.byId.size).toBe(expected);
    const p = w.projectiles[0];
    expect(s.byId.get(p.id)).toEqual({ x: p.body.x / SUB, y: p.body.y / SUB });
  });

  it('does not change when the world moves on', () => {
    const w = world();
    const s = captureDrawState(w, { x: 0, y: 0 });
    const hero = { ...s.hero };
    step(w, A.Right);
    step(w, A.Right);
    expect(s.hero).toEqual(hero);
  });
});

describe('playfieldCamera', () => {
  // The hero's screen x in layer pixels when drawn at floor(hero) with the whole-pixel camera.
  const screenX = (hero: number, cam: number): number => Math.floor(hero) - playfieldCamera({ x: hero, y: 0 }, { x: cam, y: 0 }).x;

  for (const speed of [1.25, 1.5]) {
    it(`keeps the hero still on screen at 144 Hz while hero and camera move together at ${speed} px/tick`, () => {
      const alphaStep = 60 / 144;
      const offset = 117.3; // where the camera has the hero's left edge
      const screen = new Set<number>();
      let xs = 400.6;
      let alpha = 0;
      for (let frame = 0; frame < 3000; frame++) {
        alpha += alphaStep;
        while (alpha >= 1) {
          alpha -= 1;
          xs += speed;
        }
        // The previous tick lies one `speed` back; the camera moves with the hero.
        const prev = state([xs - speed, 0], {}, [xs - speed - offset, 0]);
        const cur = state([xs, 0], {}, [xs - offset, 0]);
        const d = lerpDrawState(prev, cur, alpha);
        screen.add(screenX(d.hero.x, d.cam.x));
      }
      expect([...screen]).toEqual([Math.round(offset)]);
    });
  }

  it('lets the hero walk across the screen where the camera stands still', () => {
    expect(screenX(103.2, 50)).toBe(53);
    expect(screenX(104.6, 50)).toBe(55);
  });
});

describe('lerpDrawState', () => {
  const prev = state([10, 20], { 1: [100, 50] }, [0, 0]);
  const cur = state([14, 20], { 1: [108, 54] }, [4, 2]);

  it('is the previous tick at 0, the middle at 0.5 and the current tick at 1', () => {
    const at0 = lerpDrawState(prev, cur, 0);
    expect(at0.hero).toEqual({ x: 10, y: 20 });
    expect(at0.byId.get(1)).toEqual({ x: 100, y: 50 });
    expect(at0.cam).toEqual({ x: 0, y: 0 });
    const half = lerpDrawState(prev, cur, 0.5);
    expect(half.hero).toEqual({ x: 12, y: 20 });
    expect(half.byId.get(1)).toEqual({ x: 104, y: 52 });
    expect(half.cam).toEqual({ x: 2, y: 1 });
    const at1 = lerpDrawState(prev, cur, 1);
    expect(at1.hero).toEqual({ x: 14, y: 20 });
    expect(at1.byId.get(1)).toEqual({ x: 108, y: 54 });
    expect(at1.cam).toEqual({ x: 4, y: 2 });
  });

  it('does not change its inputs', () => {
    lerpDrawState(prev, cur, 0.25);
    expect(prev.hero).toEqual({ x: 10, y: 20 });
    expect(cur.hero).toEqual({ x: 14, y: 20 });
  });

  it('keeps an id that the previous tick lacks at its current position, and drops one that is gone', () => {
    const before = state([0, 0], { 1: [0, 0], 2: [5, 5] });
    const after = state([0, 0], { 1: [4, 0], 3: [50, 60] });
    const half = lerpDrawState(before, after, 0.5);
    expect(half.byId.get(3)).toEqual({ x: 50, y: 60 });
    expect(half.byId.get(1)).toEqual({ x: 2, y: 0 });
    expect(half.byId.has(2)).toBe(false);
  });

  it('snaps what moved further than 32 pixels in one tick: a respawn, a teleport', () => {
    expect(SNAP_DISTANCE).toBe(32);
    const before = state([10, 10], { 1: [0, 0], 2: [0, 0] }, [0, 0]);
    const after = state([10 + 33, 10], { 1: [32, 0], 2: [20, 25] }, [40, 0]);
    const half = lerpDrawState(before, after, 0.5);
    expect(half.hero).toEqual({ x: 43, y: 10 });
    expect(half.byId.get(1)).toEqual({ x: 16, y: 0 });
    expect(half.byId.get(2)).toEqual({ x: 20, y: 25 });
    expect(half.cam).toEqual({ x: 40, y: 0 });
  });

  it('snaps the hero when the world puts him somewhere else', () => {
    const w = world();
    const before = captureDrawState(w, { x: 0, y: 0 });
    w.hero.body.x += 100 * SUB;
    const after = captureDrawState(w, { x: 0, y: 0 });
    expect(lerpDrawState(before, after, 0.5).hero).toEqual(after.hero);
  });
});

describe('shifts', () => {
  it('are whole pixels from the current tick to the interpolated position', () => {
    const prev = state([10, 20], { 1: [100, 50] });
    const cur = state([14, 20], { 1: [108, 54] });
    const half = lerpDrawState(prev, cur, 0.5);
    // The bodies sit at (14, 20) and (108, 54) pixels now.
    expect(heroShift(half, 14 * SUB, 20 * SUB)).toEqual({ dx: -2, dy: 0 });
    expect(entityShift(half, 1, 108 * SUB, 54 * SUB)).toEqual({ dx: -4, dy: -2 });
    // 13.6 floors to 13: sprites never sit between pixels.
    expect(heroShift(lerpDrawState(prev, cur, 0.9), 14 * SUB, 20 * SUB).dx).toBe(-1);
  });

  it('are zero at alpha 1, without a state and for an unknown id', () => {
    const w = world();
    const s = captureDrawState(w, { x: 0, y: 0 });
    const b = w.hero.body;
    expect(heroShift(lerpDrawState(s, s, 1), b.x, b.y)).toEqual({ dx: 0, dy: 0 });
    expect(heroShift(undefined, b.x, b.y)).toEqual({ dx: 0, dy: 0 });
    expect(entityShift(s, 9999, 0, 0)).toEqual({ dx: 0, dy: 0 });
    for (const p of w.pickups) expect(entityShift(s, p.id, p.x, p.y)).toEqual({ dx: 0, dy: 0 });
  });
});
