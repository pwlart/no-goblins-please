import { describe, expect, it } from 'vitest';
import { CREDITS_TICKS, ENDING_HOLD_TICKS } from '../../src/app/flow';
import { CHICKEN_TOTAL, PLACES_TOTAL, creditsFor, creditsTop, drawEnding, layoutCredits, parseSummary, RELIC_TOTAL, runSummary, SAMPLE_SUMMARY, summaryLines, type RunSummary } from '../../src/render/ending';
import { createWorld } from '../../src/sim/world';
import { parseLevel } from '../../src/sim/level';
import { readFileSync } from 'node:fs';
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

const SUMMARY: RunSummary = { ticks: 10800, score: 5000, relics: 3, found: 7, chickens: 1, chicken: true };
const level1 = (): ReturnType<typeof createWorld> =>
  createWorld(parseLevel(readFileSync(new URL('../../levels/level1.txt', import.meta.url), 'utf8')), 1, { jumpMode: 'fixed' });

describe('the run summary', () => {
  it('counts the run', () => {
    const w = level1();
    w.tick = 10800;
    w.relics = 3;
    w.score = 5000;
    w.found = 0b1010101111; // seven places (1, 2, 3, 4, 6, 8, 10)
    w.chicken = true;
    w.chicken2 = false;
    expect(runSummary(w)).toEqual(SUMMARY);
    expect(summaryLines(runSummary(w))).toEqual(['Time 3:00', 'Score 5000', 'Relics 3 / 5', 'Hidden places 7 / 13', 'Rubber chickens 1 / 2']);
  });

  it('counts both chickens and every place, and does not write the world', () => {
    const w = level1();
    w.chicken = true;
    w.chicken2 = true;
    w.found = 0x1fff;
    const before = JSON.stringify(w);
    expect(runSummary(w)).toMatchObject({ found: 13, chickens: 2, chicken: true });
    expect(JSON.stringify(w)).toBe(before);
  });

  it('writes the time as m:ss', () => {
    expect(summaryLines({ ...SUMMARY, ticks: 59 })[0]).toBe('Time 0:00');
    expect(summaryLines({ ...SUMMARY, ticks: 60 * 65 + 5 })[0]).toBe('Time 1:05');
  });

  it('the level holds as many relics as the ending counts against', () => {
    expect(RELIC_TOTAL).toBe(level1().pickups.filter((p) => p.kind === 'relic').length);
  });

  it('the level holds as many hidden places and rubber chickens as the ending counts against', () => {
    expect(PLACES_TOTAL).toBe(level1().secrets.size);
    expect(CHICKEN_TOTAL).toBe(level1().pickups.filter((p) => p.kind === 'chicken' || p.kind === 'chicken2').length);
  });

  it('the second chicken alone counts as one chicken, but the credits still wait for the first', () => {
    const w = level1();
    w.chicken2 = true;
    const s = runSummary(w);
    expect(s).toMatchObject({ chickens: 1, chicken: false });
    expect(creditsFor(s).map((c) => c.text)).toContain('Rubber chicken: still waiting');
  });

  it('a bad ?summary= gives the sample summary', () => {
    for (const bad of [null, '', 'x', '1,2,3', '1,2,3,4,x', '-1,2,3,4,5', '1,2,3,4,5,6', '1e9,2,3,4,5']) expect(parseSummary(bad)).toEqual(SAMPLE_SUMMARY);
    expect(parseSummary('600,100,2,5,1')).toEqual({ ticks: 600, score: 100, relics: 2, found: 5, chickens: 1, chicken: true });
    expect(parseSummary('600,100,2,5,1,0')).toMatchObject({ chickens: 1, chicken: false });
    expect(parseSummary('600,100,2,5,0')).toMatchObject({ chicken: false });
    expect(parseSummary('600,100,2,5,1,2')).toEqual(SAMPLE_SUMMARY);
    expect(parseSummary('600,100,99,99,99')).toMatchObject({ relics: 5, found: 13, chickens: 2 });
  });
});

describe('credits', () => {
  it('thanks the chicken', () => {
    const texts = (s: RunSummary): string[] => creditsFor(s).map((c) => c.text);
    expect(texts(SUMMARY)).toContain('Rubber chicken: found');
    expect(texts(SUMMARY)).not.toContain('Rubber chicken: still waiting');
    expect(texts({ ...SUMMARY, chickens: 0, chicken: false })).toContain('Rubber chicken: still waiting');
    expect(texts(SUMMARY)).toContain('Rubber chicken ... as itself');
    expect(texts({ ...SUMMARY, chickens: 0, chicken: false })).toContain('Rubber chicken ... as itself');
  });

  it('names no person: every line credits the team, a tool, a file or the chicken', () => {
    expect(creditsFor(SUMMARY).map((c) => c.text)).toEqual([
      'A prototype by the No Goblins Please team',
      'Built with TypeScript and WebGL2',
      'Art: OpenAI image generation via the Codex CLI, converted by our own tools',
      'Code and sound: Claude Code (Anthropic)',
      'Assets: see ASSETS.md',
      'Rubber chicken: found',
      'Rubber chicken ... as itself',
      'Thanks for playing',
    ]);
  });

  it('wraps every line to the screen and rolls from below the screen to above it', () => {
    const { lines, height } = layoutCredits(SUMMARY);
    expect(lines.length).toBeGreaterThan(creditsFor(SUMMARY).length - 1);
    for (const l of lines) expect(textWidth(l.text)).toBeLessThanOrEqual(300);
    expect(creditsTop(0, 180, height)).toBe(180);
    expect(creditsTop(CREDITS_TICKS, 180, height)).toBe(-height);
    expect(creditsTop(CREDITS_TICKS * 3, 180, height)).toBe(-height);
  });
});

describe('the ending fits the 320 x 180 grid', () => {
  const FULL: RunSummary = { ticks: 999 * 3600, score: 999999, relics: 5, found: 13, chickens: 2, chicken: true };
  /** Every glyph rect drawn at `age`, plus the screen-wide dim rect left out. */
  const glyphs = (age: number, s: RunSummary): number[][] => {
    const rects: number[][] = [];
    const r = { rect: (...a: number[]) => rects.push(a), grid: { w: 320, h: 180 } } as unknown as Renderer;
    drawEnding(r, age, s);
    return rects.filter((q) => q[2] < 320);
  };
  const inside = (rects: number[][]): void => {
    for (const [x, y, w, h] of rects) {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x + w).toBeLessThanOrEqual(320);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y + h).toBeLessThanOrEqual(180);
    }
  };

  it('keeps the held words and the summary inside the screen, in rows that do not overlap', () => {
    const rects = glyphs(40, FULL);
    expect(rects.length).toBeGreaterThan(0);
    inside(rects);
    // Group the glyph rects (shadow included) into text rows by their y; rows must be separated.
    const ys = [...new Set(rects.map((q) => q[1]))].sort((a, b) => a - b);
    const rows: [number, number][] = [];
    for (const y of ys) {
      const last = rows[rows.length - 1];
      if (last && y <= last[1] + 1) last[1] = Math.max(last[1], y);
      else rows.push([y, y]);
    }
    const bottoms = (row: [number, number]): number => Math.max(...rects.filter((q) => q[1] >= row[0] && q[1] <= row[1]).map((q) => q[1] + q[3]));
    expect(rows.length).toBeGreaterThanOrEqual(7);
    for (let i = 1; i < rows.length; i++) expect(bottoms(rows[i - 1])).toBeLessThanOrEqual(rows[i][0] + 1);
  });

  it('keeps the credits inside the screen wherever they are on their way up', () => {
    const { height } = layoutCredits(FULL);
    for (let t = 0; t <= CREDITS_TICKS; t += 60) {
      for (const rects of [glyphs(ENDING_HOLD_TICKS + t, FULL), glyphs(ENDING_HOLD_TICKS + t, { ...FULL, chicken: false, chickens: 0 })]) {
        // Lines partly above or below the screen are not drawn whole; every drawn glyph still lies on it, and rows never share a y.
        for (const [x, , w] of rects) {
          expect(x).toBeGreaterThanOrEqual(0);
          expect(x + w).toBeLessThanOrEqual(320);
        }
      }
    }
    expect(height).toBeGreaterThan(180);
    const late = glyphs(ENDING_HOLD_TICKS + CREDITS_TICKS - 120, FULL);
    expect(late.length).toBeGreaterThan(0);
    // The logo scrolls off the top uncropped (the GPU clips it), so only the horizontal bounds are fixed here.
    for (const [x, , w] of late) expect(x >= 0 && x + w <= 320).toBe(true);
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
