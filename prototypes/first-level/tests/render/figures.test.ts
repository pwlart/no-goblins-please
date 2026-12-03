import { describe, expect, it } from 'vitest';
import { drawFigure, type Figure } from '../../src/render/figures';
import type { Renderer } from '../../src/render/gl';

/** A sample figure: walks right along a line, two frames, gone in the second half of its loop. */
const sample = (tick: number): Figure | null => {
  const t = tick % 200;
  return t < 100 ? { x: 10 + (t >> 1), y: 40, frame: (t >> 3) & 1, flip: false } : null;
};

describe('figures', () => {
  it('a figure is a function of the tick', () => {
    for (const t of [0, 7, 99, 100, 345]) expect(sample(t)).toEqual(sample(t));
  });

  it('drawFigure draws its pixels on the far layer, mirrored when flipped', () => {
    const rects: number[][] = [];
    const r = { density: 2, rect: (...a: number[]) => rects.push(a) } as unknown as Renderer;
    const pixels = ['##.', '#..'];
    const at = (flip: boolean): number[][] => {
      rects.length = 0;
      drawFigure(r, 0, 0, { x: 5, y: 6, frame: 0, flip }, pixels, 0x808080, 0.5);
      return rects.map((q) => q.slice(0, 2)).sort((p, q) => p[1] - q[1] || p[0] - q[0]);
    };
    // Density 2, figure at (5, 6): column c lands at x = (5 + c) * 2, row k at y = (6 + k) * 2.
    expect(at(false)).toEqual([[10, 12], [12, 12], [10, 14]]);
    expect(at(true)).toEqual([[12, 12], [14, 12], [14, 14]]);
  });

  it('draws nothing at weight 0', () => {
    const rects: number[][] = [];
    const r = { density: 1, rect: (...a: number[]) => rects.push(a) } as unknown as Renderer;
    drawFigure(r, 0, 0, { x: 0, y: 0, frame: 0, flip: false }, ['#'], 0xffffff, 0);
    expect(rects).toHaveLength(0);
  });
});
