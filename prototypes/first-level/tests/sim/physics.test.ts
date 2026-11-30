import { describe, expect, it } from 'vitest';
import { px } from '../../src/sim/fixed';
import { parseLevel } from '../../src/sim/level';
import { moveBody, overlaps, type Body, type Rect } from '../../src/sim/physics';

const TILE = px(16);
const NONE = { dropThrough: false, platforms: [] as Rect[] };

function body(x: number, y: number, vx = 0, vy = 0): Body {
  return { x, y, w: px(10), h: px(14), vx, vy, onGround: false, onLadder: false };
}

describe('moveBody', () => {
  it('lands on a solid floor exactly on the tile top, landed only in that call', () => {
    const level = parseLevel(['---', '....', '....', '####'].join('\n'));
    const b = body(TILE, TILE * 2 - px(20), 0, px(10));
    const r1 = moveBody(level, b, NONE);
    expect(b.y + b.h).toBe(TILE * 2);
    expect(b.vy).toBe(0);
    expect(b.onGround).toBe(true);
    expect(r1.landed).toBe(true);
    b.vy = px(1);
    const r2 = moveBody(level, b, NONE);
    expect(r2.landed).toBe(false);
    expect(b.onGround).toBe(true);
    expect(b.y + b.h).toBe(TILE * 2);
  });

  it('stops flush against a wall, sets hitWall and vx = 0', () => {
    const level = parseLevel(['---', '....#', '....#', '#####'].join('\n'));
    const b = body(px(50), TILE - b0h(), px(8), 0);
    const r = moveBody(level, b, NONE);
    expect(r.hitWall).toBe(true);
    expect(b.vx).toBe(0);
    expect(b.x + b.w).toBe(TILE * 4);
  });

  it('stops under a ceiling with vy = 0', () => {
    const level = parseLevel(['---', '####', '....', '....', '####'].join('\n'));
    const b = body(TILE, TILE * 2, 0, -px(40));
    const r = moveBody(level, b, NONE);
    expect(r.hitCeiling).toBe(true);
    expect(b.y).toBe(TILE);
    expect(b.vy).toBe(0);
  });

  describe('one-way platforms', () => {
    const level = parseLevel(['---', '....', '.==.', '....', '....', '####'].join('\n'));

    it('holds a body falling from above', () => {
      const b = body(TILE, TILE - px(20), 0, px(8));
      moveBody(level, b, NONE);
      moveBody(level, b, NONE);
      expect(b.y + b.h).toBe(TILE);
      expect(b.onGround).toBe(true);
      expect(b.vy).toBe(0);
    });

    it('lets a body pass from below', () => {
      const b = body(TILE, TILE * 3, 0, -px(8));
      for (let i = 0; i < 4; i++) moveBody(level, b, NONE);
      expect(b.y).toBe(TILE * 3 - 4 * px(8));
      expect(b.vy).toBe(-px(8));
    });

    it('lets a body drop through with dropThrough', () => {
      const b = body(TILE, TILE - b0h(), 0, px(4));
      moveBody(level, b, { dropThrough: true, platforms: [] });
      expect(b.onGround).toBe(false);
      expect(b.y + b.h).toBeGreaterThan(TILE);
    });
  });

  it('treats the top tile of a ladder as a one-way platform, but not the tiles below it', () => {
    const level = parseLevel(['---', '....', '.H..', '.H..', '.H..', '####'].join('\n'));
    const above = body(TILE, TILE - px(20), 0, px(8));
    moveBody(level, above, NONE);
    expect(above.y + above.h).toBe(TILE);
    expect(above.onGround).toBe(true);
    const inside = body(TILE, TILE * 2, 0, px(8));
    for (let i = 0; i < 5; i++) moveBody(level, inside, NONE);
    expect(inside.y + inside.h).toBe(TILE * 4);
    expect(inside.onGround).toBe(true);
  });

  it('treats opts.platforms rects as one-way platforms', () => {
    const level = parseLevel(['---', '....', '....', '....', '####'].join('\n'));
    const plat: Rect = { x: 0, y: TILE * 2, w: TILE * 4, h: px(4) };
    const above = body(TILE, TILE * 2 - b0h() - px(2), 0, px(6));
    moveBody(level, above, { dropThrough: false, platforms: [plat] });
    expect(above.y + above.h).toBe(TILE * 2);
    expect(above.onGround).toBe(true);
    const below = body(TILE, TILE * 2 + px(4), 0, -px(6));
    moveBody(level, below, { dropThrough: false, platforms: [plat] });
    expect(below.y).toBe(TILE * 2 + px(4) - px(6));
  });

  it('never tunnels through a one-tile wall at vx = px(15)', () => {
    const level = parseLevel(['---', '.....#....', '.....#....', '##########'].join('\n'));
    for (let startX = px(1); startX <= px(64); startX += px(1) + 37) {
      const b = body(startX, TILE - b0h(), px(15), 0);
      for (let i = 0; i < 6; i++) {
        b.vx = px(15);
        moveBody(level, b, NONE);
      }
      expect(b.x + b.w).toBeLessThanOrEqual(TILE * 5);
    }
  });

  it('does not tunnel through a one-tile wall at vx = px(40)', () => {
    const level = parseLevel(['---', '.....#....', '.....#....', '##########'].join('\n'));
    const b = body(px(40), TILE - b0h(), px(40), 0);
    const r = moveBody(level, b, NONE);
    expect(r.hitWall).toBe(true);
    expect(b.x + b.w).toBe(TILE * 5);
    const left = body(px(120), TILE - b0h(), -px(60), 0);
    expect(moveBody(level, left, NONE).hitWall).toBe(true);
    expect(left.x).toBe(TILE * 6);
  });

  it('does not fall through a one-tile floor at vy = px(60)', () => {
    const level = parseLevel(['---', '....', '....', '....', '####', '....'].join('\n'));
    const b = body(TILE, px(4), 0, px(60));
    const r = moveBody(level, b, NONE);
    expect(r.landed).toBe(true);
    expect(b.y + b.h).toBe(TILE * 3);
    expect(b.vy).toBe(0);
  });
});

describe('overlaps', () => {
  it('detects overlap and treats touching edges as separate', () => {
    const a: Rect = { x: 0, y: 0, w: 10, h: 10 };
    expect(overlaps(a, { x: 5, y: 5, w: 10, h: 10 })).toBe(true);
    expect(overlaps(a, { x: 10, y: 0, w: 10, h: 10 })).toBe(false);
  });
});

function b0h(): number {
  return px(14);
}
