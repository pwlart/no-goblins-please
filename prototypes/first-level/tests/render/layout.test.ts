import { describe, expect, it } from 'vitest';
import { computeLayout } from '../../src/render/layout';

interface Case {
  screen: [number, number];
  grid: [number, number];
  scale: number;
  offset?: [number, number];
}

const CASES: Case[] = [
  { screen: [1920, 1080], grid: [320, 180], scale: 6, offset: [0, 0] },
  { screen: [3840, 2160], grid: [320, 180], scale: 12 },
  { screen: [2560, 1440], grid: [320, 180], scale: 8 },
  { screen: [1366, 768], grid: [320, 180], scale: 4, offset: [43, 24] },
  { screen: [1280, 800], grid: [320, 180], scale: 4, offset: [0, 40] },
  { screen: [1920, 1080], grid: [640, 360], scale: 3 },
  { screen: [300, 100], grid: [320, 180], scale: 1 },
];

describe('computeLayout', () => {
  for (const c of CASES) {
    const [sw, sh] = c.screen;
    const [gw, gh] = c.grid;
    it(`scales a ${gw}x${gh} grid by ${c.scale} on ${sw}x${sh}`, () => {
      const l = computeLayout(sw, sh, gw, gh);
      expect(l.scale).toBe(c.scale);
      expect(l.viewW).toBe(gw * c.scale);
      expect(l.viewH).toBe(gh * c.scale);
      if (c.offset) expect([l.offX, l.offY]).toEqual(c.offset);
      // Centred: the leftover space splits evenly, give or take one pixel.
      expect(Math.abs(sw - l.viewW - 2 * l.offX)).toBeLessThanOrEqual(1);
      expect(Math.abs(sh - l.viewH - 2 * l.offY)).toBeLessThanOrEqual(1);
    });
  }

  it('returns whole device pixels for odd leftovers', () => {
    const l = computeLayout(1367, 769, 320, 180);
    expect(Number.isInteger(l.offX)).toBe(true);
    expect(Number.isInteger(l.offY)).toBe(true);
  });
});
