import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_OPTIONS, OPTION_ROWS } from '../../src/app/options';

interface TextBox {
  text: string;
  x: number;
  y: number;
  rgba: number;
  scale: number;
}

const drawn: TextBox[] = [];

// Record the text the options screen draws instead of its pixels.
vi.mock('../../src/render/font', async (orig) => ({
  ...(await orig<typeof import('../../src/render/font')>()),
  drawText: (_r: unknown, text: string, x: number, y: number, rgba: number, scale = 1) => {
    drawn.push({ text, x, y, rgba, scale });
  },
}));

const { drawControls, drawOptions } = await import('../../src/render/menus');
const { GLYPH_H, textWidth } = await import('../../src/render/font');

/** The drop shadow of `drawShadowed`: one pixel off its text, so it is not a box of its own. */
const SHADOW = 0x000000d0;

function expectNoOverlap(boxes: (TextBox & { w: number; h: number })[]): void {
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i];
      const b = boxes[j];
      const apart = a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
      expect(apart, `"${a.text}" and "${b.text}" overlap`).toBe(true);
    }
  }
}

describe('the options screen', () => {
  it('has six option rows: the music style follows the music volume', () => {
    expect(OPTION_ROWS).toEqual(['grid', 'jumpMode', 'quality', 'music', 'soundtrack', 'sfx']);
  });

  it('fits: every row and hint lies inside 320 x 180 and no two text boxes overlap', () => {
    for (const soundtrack of ['own', 'mam'] as const) {
      for (let cursor = 0; cursor <= OPTION_ROWS.length; cursor++) {
        drawn.length = 0;
        const r = { grid: { w: 320, h: 180 }, rect: () => {} } as never;
        drawOptions(r, { ...DEFAULT_OPTIONS, soundtrack, quality: 'standard', jumpMode: 'fixed', music: 10, sfx: 10 }, cursor);
        const boxes = drawn
          .filter((t) => t.rgba !== SHADOW)
          .map((t) => ({ ...t, w: textWidth(t.text, t.scale), h: GLYPH_H * t.scale }));
        expect(boxes.length).toBeGreaterThanOrEqual(OPTION_ROWS.length * 2 + 4);
        for (const b of boxes) {
          // The shadow sits one pixel to the right and below: it must fit too.
          expect(b.x, b.text).toBeGreaterThanOrEqual(0);
          expect(b.y, b.text).toBeGreaterThanOrEqual(0);
          expect(b.x + b.w + 1, b.text).toBeLessThanOrEqual(320);
          expect(b.y + b.h + 1, b.text).toBeLessThanOrEqual(180);
        }
        expectNoOverlap(boxes);
      }
    }
  });

  it('labels the row Music style with the values Own and MAM', () => {
    drawn.length = 0;
    drawOptions({ grid: { w: 320, h: 180 }, rect: () => {} } as never, { ...DEFAULT_OPTIONS, soundtrack: 'mam' }, 0);
    const texts = drawn.map((t) => t.text);
    expect(texts).toContain('MUSIC STYLE');
    expect(texts).toContain('MAM');
    drawn.length = 0;
    drawOptions({ grid: { w: 320, h: 180 }, rect: () => {} } as never, DEFAULT_OPTIONS, 0);
    expect(drawn.map((t) => t.text)).toContain('OWN');
  });
});

describe('the controls screen', () => {
  it('fits: every line lies inside 320 x 180, shadow included', () => {
    drawn.length = 0;
    drawControls({ grid: { w: 320, h: 180 }, rect: () => {} } as never);
    const boxes = drawn.filter((t) => t.rgba !== SHADOW).map((t) => ({ ...t, w: textWidth(t.text, t.scale), h: GLYPH_H * t.scale }));
    expectNoOverlap(boxes);
    const combo = boxes.find(b => b.text === 'JUMP + THROW');
    expect(combo).toBeDefined();
    expect(boxes.filter(b => b.y === combo!.y).map(b => b.text)).toEqual(['JUMP + THROW', 'C', 'A+B OR A+X']);
    for (const b of boxes) {
      expect(b.x, b.text).toBeGreaterThanOrEqual(0);
      expect(b.x + b.w + 1, b.text).toBeLessThanOrEqual(320);
      expect(b.y + b.h + 1, b.text).toBeLessThanOrEqual(180);
    }
  });
});
