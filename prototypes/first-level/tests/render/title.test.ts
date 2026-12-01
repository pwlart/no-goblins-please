import { describe, expect, it } from 'vitest';
import { CREDITS_TICKS } from '../../src/app/flow';
import { CREDITS, creditsTop, layoutCredits } from '../../src/render/ending';
import { drawText, textWidth } from '../../src/render/font';
import type { Renderer } from '../../src/render/gl';
import { DRIFT_TICKS, DRIFT_PX, titleDrift } from '../../src/render/title';

function recorder(): { r: Renderer; rects: number[][] } {
  const rects: number[][] = [];
  const r = { rect: (...a: number[]) => rects.push(a) } as unknown as Renderer;
  return { r, rects };
}

describe('title camera drift', () => {
  it('starts and ends at the level start and reaches the far point at the half', () => {
    expect(titleDrift(0)).toBe(0);
    expect(titleDrift(DRIFT_TICKS)).toBe(0);
    expect(titleDrift(DRIFT_TICKS / 2)).toBeCloseTo(DRIFT_PX);
  });

  it('only moves right, and the same frame always gives the same place', () => {
    for (let f = 0; f < DRIFT_TICKS; f += 37) {
      expect(titleDrift(f)).toBeGreaterThanOrEqual(0);
      expect(titleDrift(f)).toBeLessThanOrEqual(DRIFT_PX);
      expect(titleDrift(f)).toBe(titleDrift(f + DRIFT_TICKS));
    }
  });
});

describe('scaled text', () => {
  it('draws every font pixel as a 2 x 2 block with twice the advance', () => {
    const one = recorder();
    const two = recorder();
    drawText(one.r, 'IT', 3, 5, 1);
    drawText(two.r, 'IT', 3, 5, 1, 2);
    expect(textWidth('IT', 2)).toBe(textWidth('IT') * 2);
    expect(two.rects).toHaveLength(one.rects.length);
    one.rects.forEach(([x, y, w, h], i) => {
      const [x2, y2, w2, h2] = two.rects[i];
      expect([x2 - 3, y2 - 5, w2, h2]).toEqual([(x - 3) * 2, (y - 5) * 2, w * 2, h * 2]);
    });
  });
});

describe('credits', () => {
  it('names the tools and the assets file, and no person', () => {
    const text = CREDITS.map((c) => c.text).join('\n');
    for (const part of ['TypeScript', 'WebGL2', 'Codex CLI', 'Claude Code', 'Assets: see ASSETS.md', 'Thanks for playing']) {
      expect(text).toContain(part);
    }
    expect(text).toContain('A prototype by the No Goblins Please team');
  });

  it('names no person', () => {
    expect(CREDITS.map((c) => c.text).join(' ')).not.toMatch(/Justin|Matthias/i);
  });

  it('wraps every line to the screen and rolls from below the screen to above it', () => {
    const { lines, height } = layoutCredits();
    expect(lines.length).toBeGreaterThan(CREDITS.length - 1);
    for (const l of lines) expect(textWidth(l.text)).toBeLessThanOrEqual(300);
    expect(creditsTop(0, 180, height)).toBe(180);
    expect(creditsTop(CREDITS_TICKS, 180, height)).toBe(-height);
    expect(creditsTop(CREDITS_TICKS * 3, 180, height)).toBe(-height);
  });
});
