import { describe, expect, it } from 'vitest';
import { CREDITS_TICKS } from '../../src/app/flow';
import { CREDITS, creditsTop, layoutCredits } from '../../src/render/ending';
import { drawText, textWidth } from '../../src/render/font';
import type { Renderer } from '../../src/render/gl';
import type { Assets } from '../../src/render/assets';
import { drawParallax, PARALLAX_FACTORS, TITLE_LAYERS } from '../../src/render/parallax';
import { DRIFT_TICKS, DRIFT_PX, drawMenu, drawTitle, titleDrift } from '../../src/render/title';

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

  it('names no person: every line credits the team, a tool or a file', () => {
    // The credits name roles and tools only. A new line must be added here on purpose.
    expect(CREDITS.map((c) => c.text)).toEqual([
      'A prototype by the No Goblins Please team',
      'Built with TypeScript and WebGL2',
      'Art: OpenAI image generation via the Codex CLI, converted by our own tools',
      'Code and sound: Claude Code (Anthropic)',
      'Assets: see ASSETS.md',
      'Thanks for playing',
    ]);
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

describe('title panels', () => {
  const grid = (): { r: Renderer; rects: number[][] } => {
    const rects: number[][] = [];
    const r = { grid: { w: 320, h: 180 }, rect: (...a: number[]) => rects.push(a) } as unknown as Renderer;
    return { r, rects };
  };

  it('puts a soft dark panel behind the menu, darkest in the middle, before any text', () => {
    const { r, rects } = grid();
    drawMenu(r, ['START', 'OPTIONS', 'CONTROLS'], 0);
    const panel = rects.filter((p) => p[4] === 0x00000018);
    expect(panel.length).toBeGreaterThanOrEqual(3);
    // Each layer is a little smaller than the one before: the middle is covered by all of them.
    for (let i = 1; i < panel.length; i++) expect(panel[i][2]).toBeLessThan(panel[i - 1][2]);
    expect(rects.indexOf(panel[0])).toBe(0);
    const widest = textWidth('CONTROLS');
    expect(panel[panel.length - 1][2]).toBeGreaterThan(widest);
  });

  it('draws the unselected entries brighter than the dim text', () => {
    const { r, rects } = grid();
    drawMenu(r, ['A', 'B'], 0);
    const colours = new Set(rects.map((p) => p[4]));
    expect(colours.has(0xc4cae0ff)).toBe(true);
    expect(colours.has(0x8a90a8ff)).toBe(false);
  });

  it('keeps the logo and its panel below the moon (centre y 34, radius 12)', () => {
    const { r, rects } = grid();
    drawTitle(r, 0, 0, ['START', 'OPTIONS'], '0.0.0');
    const panel = rects.filter((p) => p[4] === 0x00000018 && p[3] > 20);
    expect(panel.length).toBeGreaterThan(3);
    // The logo's panel starts under the moon's body.
    expect(Math.min(...panel.map((p) => p[1]))).toBeGreaterThanOrEqual(34 + 12);
    // And does not span the whole screen: it ends within the logo's width plus a margin.
    expect(Math.max(...panel.map((p) => p[2]))).toBeLessThan(300);
  });
});

describe('the title has more layers', () => {
  const sheet = { tex: {} as never, image: { width: 100, height: 50 } };
  const assets = { density: 1, sheets: { 'bg/monastery-far': sheet, 'bg/monastery-mid': sheet, 'bg/monastery-near': sheet } } as unknown as Assets;
  const draw = (title: boolean): { layers: number; rects: number } => {
    let rects = 0;
    const r = {
      density: 1,
      grid: { w: 320, h: 180 },
      view: { w: 320, h: 180 },
      sprite: () => undefined,
      rect: () => rects++,
    } as unknown as Renderer;
    const layers = drawParallax(r, assets, 0, 200, 20, 12, undefined, 0, 500, null, title);
    return { layers, rects };
  };

  it('draws at least 6 parallax layers: the 3 sheets and 3 or more code-drawn ones', () => {
    const t = draw(true);
    expect(t.layers).toBeGreaterThanOrEqual(6);
    expect(t.rects).toBeGreaterThan(0);
    expect(TITLE_LAYERS.length).toBeGreaterThanOrEqual(3);
  });

  it('gives every layer its own scroll factor', () => {
    const factors = [...Object.values(PARALLAX_FACTORS), ...TITLE_LAYERS.map((l) => l.factor)];
    expect(new Set(factors).size).toBe(factors.length);
  });

  it('still draws 3 layers (and no code-drawn ones) in play', () => {
    const p = draw(false);
    expect(p.layers).toBe(3);
    expect(p.rects).toBe(0);
  });
});
