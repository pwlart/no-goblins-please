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
    const pixels = ['#.#', '.#.'];
    drawFigure(r, 0, 0, { x: 5, y: 6, frame: 0, flip: false }, pixels, 0x808080, 0.5);
    expect(rects).toHaveLength(3);
    const plain = rects.map((q) => q.slice(0, 2));
    rects.length = 0;
    drawFigure(r, 0, 0, { x: 5, y: 6, frame: 0, flip: true }, pixels, 0x808080, 0.5);
    expect(rects.map((q) => q.slice(0, 2))).not.toEqual(plain);
    expect(rects).toHaveLength(3);
  });

  it('draws nothing at weight 0', () => {
    const rects: number[][] = [];
    const r = { density: 1, rect: (...a: number[]) => rects.push(a) } as unknown as Renderer;
    drawFigure(r, 0, 0, { x: 0, y: 0, frame: 0, flip: false }, ['#'], 0xffffff, 0);
    expect(rects).toHaveLength(0);
  });
});
