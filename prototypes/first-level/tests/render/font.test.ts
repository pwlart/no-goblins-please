import { describe, expect, it } from 'vitest';
import { drawText, FONT, textWidth } from '../../src/render/font';
import type { Renderer } from '../../src/render/gl';

const CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789.,:;!?\'"-+/()>_%#';

function recorder(): { r: Renderer; rects: number[][] } {
  const rects: number[][] = [];
  const r = { rect: (...a: number[]) => rects.push(a) } as unknown as Renderer;
  return { r, rects };
}

describe('font', () => {
  it('has a 7 x 5 glyph of # and . for every listed character', () => {
    for (const ch of CHARS) {
      const g = FONT[ch];
      expect(g, ch).toBeDefined();
      expect(g.length, ch).toBe(7);
      for (const row of g) expect(row, ch).toMatch(/^[#.]{5}$/);
    }
  });

  it('measures 6 px per glyph minus one', () => {
    expect(textWidth('ABC')).toBe(17);
    expect(textWidth('')).toBe(0);
  });

  it('draws an unknown character as a 5 x 7 box without throwing', () => {
    const { r, rects } = recorder();
    expect(() => drawText(r, '~', 10, 20, 0xffffffff)).not.toThrow();
    const xs = rects.flatMap((q) => [q[0], q[0] + q[2]]);
    const ys = rects.flatMap((q) => [q[1], q[1] + q[3]]);
    expect([Math.min(...xs), Math.max(...xs)]).toEqual([10, 15]);
    expect([Math.min(...ys), Math.max(...ys)]).toEqual([20, 27]);
  });

  it('draws nothing for a space', () => {
    const { r, rects } = recorder();
    drawText(r, '  ', 0, 0, 0xffffffff);
    expect(rects).toEqual([]);
  });
});
