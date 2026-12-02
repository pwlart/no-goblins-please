import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { cameraFor, EASE, initialCamera, VERTICAL_SLACK } from '../../src/app/camera';
import { px } from '../../src/sim/fixed';
import { createHero } from '../../src/sim/hero';
import { parseLevel } from '../../src/sim/level';
import { decodeInputs, type Replay } from '../../src/replay/replay';
import { createWorld, step, type World } from '../../src/sim/world';

const VW = 320;
const VH = 180;

function room(): World {
  const text = readFileSync(new URL('../../levels/test-room.txt', import.meta.url), 'utf8');
  return createWorld(parseLevel(text), 1, { jumpMode: 'fixed' });
}

/** Puts the centre of the hero's body at world pixel (cx, cy). */
function place(w: World, cx: number, cy: number): void {
  w.hero.body.x = px(cx) - w.hero.body.w / 2;
  w.hero.body.y = px(cy) - w.hero.body.h / 2;
}

function inLevel(w: World, c: { x: number; y: number }): boolean {
  return c.x >= 0 && c.y >= 0 && c.x + VW <= w.level.w * 16 && c.y + VH <= w.level.h * 16;
}

describe('cameraFor', () => {
  it('is clamped at the left edge at the start', () => {
    const w = room();
    place(w, 30, 100);
    expect(cameraFor(w, { x: 0, y: 0 }, VW, VH).x).toBe(0);
  });

  it('eases towards hero plus 48 when facing right', () => {
    const w = room();
    expect(w.level.w * 16).toBeGreaterThan(VW + 100);
    place(w, 400, 100);
    w.hero.facing = 1;
    let c = { x: 200, y: 0 };
    const target = 400 + 48 - VW / 2;
    const first = cameraFor(w, c, VW, VH);
    expect(first.x).toBeCloseTo(200 + (target - 200) / 8, 6);
    for (let i = 0; i < 100; i++) c = cameraFor(w, c, VW, VH);
    expect(c.x).toBeCloseTo(Math.min(target, w.level.w * 16 - VW), 1);
  });

  it('looks the other way when facing left', () => {
    const w = room();
    place(w, 400, 100);
    w.hero.facing = -1;
    let c = { x: 300, y: 0 };
    for (let i = 0; i < 200; i++) c = cameraFor(w, c, VW, VH);
    expect(c.x).toBeCloseTo(400 - 48 - VW / 2, 1);
  });

  it('follows vertically only beyond 40 px from the centre', () => {
    const w = room();
    place(w, 200, 100);
    // View centre is at y = 90 and the hero 10 px below it: no vertical movement.
    expect(cameraFor(w, { x: 0, y: 0 }, VW, VH).y).toBe(0);
    // 80 px below the centre: the camera moves down.
    place(w, 200, 170);
    expect(cameraFor(w, { x: 0, y: 0 }, VW, VH).y).toBeGreaterThan(0);
  });

  it('never shows outside the level', () => {
    const w = room();
    expect(inLevel(w, initialCamera(w, VW, VH))).toBe(true);
    for (const [cx, cy] of [[0, 0], [10000, 10000], [-500, -500], [200, 5000]]) {
      place(w, cx, cy);
      for (const facing of [1, -1] as const) {
        w.hero.facing = facing;
        let c = { x: -50, y: 9999 };
        for (let i = 0; i < 50; i++) {
          c = cameraFor(w, c, VW, VH);
          expect(inLevel(w, c)).toBe(true);
        }
      }
    }
  });

  it('centres a level that is smaller than the view', () => {
    const w = room();
    w.level = { ...w.level, w: 10, h: 5 };
    const c = cameraFor(w, { x: 0, y: 0 }, VW, VH);
    expect(c.x).toBe((160 - VW) / 2);
    expect(c.y).toBe((80 - VH) / 2);
  });
  it('frames the boss arena once the boss wakes, and follows the hero again before that', () => {
    const text = readFileSync(new URL('../../levels/level1.txt', import.meta.url), 'utf8');
    const w = createWorld(parseLevel(text), 1, { jumpMode: 'fixed' });
    const boss = w.boss!;
    const left = boss.arena.left / 256;
    const right = boss.arena.right / 256;
    // The hero at the lock line, facing right: dormant, the camera follows him and the boss is off screen.
    place(w, boss.arena.lockX / 256, 100);
    w.hero.facing = 1;
    let c = initialCamera(w, VW, VH);
    for (let i = 0; i < 200; i++) c = cameraFor(w, c, VW, VH);
    const follow = c.x;
    // Awake: the camera eases to the arena, which shows the whole boss when the arena fits the view.
    boss.state = 'intro';
    for (let i = 0; i < 200; i++) c = cameraFor(w, c, VW, VH);
    const bx = boss.body.x / 256;
    const bw = boss.body.w / 256;
    expect(c.x).not.toBe(follow);
    expect(bx).toBeGreaterThanOrEqual(c.x);
    expect(bx + bw).toBeLessThanOrEqual(c.x + VW);
    if (right - left <= VW) expect(Math.abs(c.x - ((left + right) / 2 - VW / 2))).toBeLessThan(1);
    expect(inLevel(w, c)).toBe(true);
  });
});

describe('the taller level 1 frames the main route as in 1.0', () => {
  const text = (path: string): string => readFileSync(new URL(path, import.meta.url), 'utf8');
  const NEW = createWorld(parseLevel(text('../../levels/level1.txt')), 1, { jumpMode: 'fixed' });
  const OLD = createWorld(parseLevel(text('../fixtures/level1-1.0.txt')), 1, { jumpMode: 'fixed' });

  /** Camera y minus the hero's feet, after the camera has settled on a hero standing at (tx, ty). */
  function settled(w: World, tx: number, ty: number): number {
    w.hero = createHero(w.map, tx, ty);
    let c = initialCamera(w, VW, VH);
    for (let i = 0; i < 200; i++) c = cameraFor(w, c, VW, VH);
    return c.y - (w.hero.body.y + w.hero.body.h) / 256;
  }

  it('at the start', () => {
    const o = OLD.level.entities.find((e) => e.kind === 'P')!;
    const n = NEW.level.entities.find((e) => e.kind === 'P')!;
    expect(n.ty).toBe(o.ty + 4);
    expect(settled(NEW, n.tx, n.ty)).toBeCloseTo(settled(OLD, o.tx, o.ty), 6);
  });

  it('on the first bridge tile', () => {
    const o = OLD.level.entities.find((e) => e.kind === 's' && e.tx >= 316)!;
    const n = NEW.level.entities.find((e) => e.kind === 's' && e.tx >= 316)!;
    expect(n.ty).toBe(o.ty + 4);
    expect(settled(NEW, n.tx, n.ty)).toBeCloseTo(settled(OLD, o.tx, o.ty), 6);
  });

  it('on the top of the tower, where a jump comes close to the top of the band', () => {
    // Column 195, standing on the tower top (file row 9, map row 5).
    expect(settled(NEW, 195, 9)).toBeCloseTo(settled(OLD, 195, 5), 6);
  });
});

describe('the hidden places above and below the 1.0 band stay in view', () => {
  const NEW = createWorld(parseLevel(readFileSync(new URL('../../levels/level1.txt', import.meta.url), 'utf8')), 1, { jumpMode: 'fixed' });

  function settledCamera(tx: number, ty: number): { y: number; feet: number } {
    NEW.hero = createHero(NEW.map, tx, ty);
    let c = initialCamera(NEW, VW, VH);
    for (let i = 0; i < 200; i++) c = cameraFor(NEW, c, VW, VH);
    return { y: c.y, feet: (NEW.hero.body.y + NEW.hero.body.h) / 256 };
  }

  it('shows the bell above the ledge on the high column', () => {
    const { y, feet } = settledCamera(76, 4);
    expect(feet).toBe(80);
    // The bell hangs in file row 3 (y 48 to 64) and the hero's head is 32 px above his feet.
    expect(y).toBeLessThanOrEqual(48);
    expect(y).toBeLessThanOrEqual(feet - 32);
  });

  it('shows the floor of the crypt under the ground', () => {
    const { y, feet } = settledCamera(10, 23);
    expect(feet).toBe(384);
    expect(y + VH).toBeGreaterThanOrEqual(feet + 8);
    expect(y + VH).toBeLessThanOrEqual(NEW.level.h * 16);
  });
});

describe('the camera on the whole main route equals 1.0', () => {
  it('frames the golden full run at every tick exactly as the 1.0 camera frames it on the 1.0 level', () => {
    const newText = readFileSync(new URL('../../levels/level1.txt', import.meta.url), 'utf8');
    const oldH = parseLevel(readFileSync(new URL('../fixtures/level1-1.0.txt', import.meta.url), 'utf8')).h;
    const replay = JSON.parse(readFileSync(new URL('../../replays/full-run.json', import.meta.url), 'utf8')) as Replay;
    const w = createWorld(parseLevel(newText), replay.seed, replay.options);
    // The level has four rows more above and three below than in 1.0, so the hero is 64 px lower in it.
    const ROWS_ABOVE_PX = 64;
    const oldMaxY = oldH * 16 - VH;
    const clampOld = (y: number): number => Math.min(oldMaxY, Math.max(0, y));
    const centreY = (): number => (w.hero.body.y + w.hero.body.h / 2) / 256 - ROWS_ABOVE_PX;
    // The 1.0 vertical rule: the same easing and slack, clamped to the whole 1.0 level.
    let cam = initialCamera(w, VW, VH);
    let ref = clampOld(centreY() - VH / 2);
    const deviating = new Set<number>();
    let worst = 0;
    for (const input of decodeInputs(replay.inputs)) {
      step(w, input);
      cam = cameraFor(w, cam, VW, VH);
      const cy = centreY();
      const dy = cy - (ref + VH / 2);
      if (Math.abs(dy) > VERTICAL_SLACK) ref = ref + (cy - Math.sign(dy) * VERTICAL_SLACK - VH / 2 - ref) * EASE;
      ref = clampOld(ref);
      const diff = Math.abs(cam.y - ROWS_ABOVE_PX - ref);
      if (diff > 1e-6) {
        deviating.add(Math.floor((w.hero.body.x + w.hero.body.w / 2) / 256 / 16));
        worst = Math.max(worst, diff);
      }
    }
    expect(w.mode).toBe('won');
    expect([...deviating], `deviating columns (worst ${worst} px)`).toEqual([]);
  }, 60_000);
});

describe('the camera never snaps while the band opens', () => {
  const W = createWorld(parseLevel(readFileSync(new URL('../../levels/level1.txt', import.meta.url), 'utf8')), 1, { jumpMode: 'fixed' });
  /** Moves the hero's centre in y from `from` to `to` over `ticks` ticks at column 200 and returns the biggest camera step. */
  function sweep(from: number, to: number, ticks: number, settle: number): number {
    place(W, 200 * 16 + 8, from);
    let c = initialCamera(W, VW, VH);
    for (let i = 0; i < settle; i++) c = cameraFor(W, c, VW, VH);
    let worst = 0;
    for (let i = 1; i <= ticks; i++) {
      place(W, 200 * 16 + 8, from + ((to - from) * i) / ticks);
      const n = cameraFor(W, c, VW, VH);
      worst = Math.max(worst, Math.abs(n.y - c.y));
      c = n;
    }
    return worst;
  }
  // A step of the camera is at most the ease share of the distance the hero moved past the slack, plus the hero's own step.
  const BOUND = 4;
  it('rises through the top threshold', () => expect(sweep(140, 20, 240, 100)).toBeLessThan(BOUND));
  it('falls back through the top threshold', () => expect(sweep(20, 140, 240, 100)).toBeLessThan(BOUND));
  it('falls through the bottom threshold', () => expect(sweep(300, 420, 240, 100)).toBeLessThan(BOUND));
  it('rises back through the bottom threshold', () => expect(sweep(420, 300, 240, 100)).toBeLessThan(BOUND));
});
