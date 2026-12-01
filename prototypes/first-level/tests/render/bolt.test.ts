import { describe, expect, it } from 'vitest';
import { BOLT_TICKS, boltLevel, boltSegments, drawBolt } from '../../src/render/bolt';
import type { Renderer } from '../../src/render/gl';

function recorder(density: 1 | 2): { r: Renderer; rects: number[][] } {
  const rects: number[][] = [];
  const r = { density, grid: { w: 320 * density, h: 180 * density }, view: { w: 320, h: 180 }, rect: (...a: number[]) => rects.push(a) } as unknown as Renderer;
  return { r, rects };
}

describe('bolt shape', () => {
  it('is the same for the same strike and different for another', () => {
    expect(boltSegments(5002)).toEqual(boltSegments(5002));
    expect(boltSegments(5002)).not.toEqual(boltSegments(5821));
  });
  it('runs from the top of the view down, as one connected trunk, with forks off it', () => {
    for (const strike of [1, 5002, 7192, 123456]) {
      const segs = boltSegments(strike);
      const trunk = segs.filter((s) => s.fork === 0);
      expect(trunk[0].y0).toBe(0);
      expect(trunk[trunk.length - 1].y1).toBeGreaterThan(80);
      for (let i = 1; i < trunk.length; i++) expect([trunk[i].x0, trunk[i].y0]).toEqual([trunk[i - 1].x1, trunk[i - 1].y1]);
      expect(segs.some((s) => s.fork === 1)).toBe(true);
      for (const s of segs) for (const x of [s.x0, s.x1]) expect(x).toBeGreaterThanOrEqual(0), expect(x).toBeLessThan(320);
    }
  });
});

describe('bolt in time', () => {
  it('is brightest in the first ticks, flickers, and is gone after BOLT_TICKS', () => {
    expect(boltLevel(0)).toBe(1);
    expect(boltLevel(3)).toBeLessThan(boltLevel(2));
    expect(boltLevel(4)).toBeGreaterThan(boltLevel(3));
    expect(boltLevel(BOLT_TICKS)).toBe(0);
    expect(boltLevel(-1)).toBe(0);
  });
  it('draws nothing when it is over or the storm has no share', () => {
    const over = recorder(1);
    drawBolt(over.r, 100, BOLT_TICKS, 1);
    expect(over.rects).toEqual([]);
    const dry = recorder(1);
    drawBolt(dry.r, 100, 0, 0);
    expect(dry.rects).toEqual([]);
  });
  it('draws whole layer pixels, twice as large at the 640 grid, and fainter with less storm', () => {
    const a = recorder(1);
    drawBolt(a.r, 100, 0, 1);
    expect(a.rects.length).toBeGreaterThan(30);
    expect(a.rects.every((p) => p.every(Number.isInteger))).toBe(true);
    const fine = recorder(2);
    drawBolt(fine.r, 100, 0, 1);
    expect(fine.rects.length).toBeGreaterThan(a.rects.length);
    expect(fine.rects.every((p) => p[3] % 2 === 0)).toBe(true);
    const faint = recorder(1);
    drawBolt(faint.r, 100, 0, 0.5);
    const alpha = (rects: number[][]): number => Math.max(...rects.map((p) => p[4] & 0xff));
    expect(alpha(faint.rects)).toBeLessThan(alpha(a.rects));
  });
});
