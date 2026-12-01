import { describe, expect, it } from 'vitest';
import type { Renderer } from '../../src/render/gl';
import { drawSky, MOON, moonFace, SKY_COLORS } from '../../src/render/sky';

function recorder(): { r: Renderer; rects: number[][] } {
  const rects: number[][] = [];
  const r = { density: 1, grid: { w: 320, h: 180 }, view: { w: 320, h: 180 }, rect: (...a: number[]) => rects.push(a) } as unknown as Renderer;
  return { r, rects };
}

const faceColours = new Set<number>();
for (let dy = -MOON.r; dy <= MOON.r; dy++) for (let dx = -MOON.r; dx <= MOON.r; dx++) if (moonFace(dx, dy) >= 0) faceColours.add(moonFace(dx, dy));

describe('moon', () => {
  it('is a full disc: every pixel inside the radius has a colour, none outside', () => {
    const R = MOON.r;
    for (let dy = -R - 2; dy <= R + 2; dy++) {
      for (let dx = -R - 2; dx <= R + 2; dx++) {
        const inside = dx * dx + dy * dy <= R * R;
        expect(moonFace(dx, dy) >= 0, `${dx},${dy}`).toBe(inside);
      }
    }
  });

  it('is pale with soft maria: light, a little cool, a few shades', () => {
    const colours = new Set<number>();
    for (let dy = -MOON.r; dy <= MOON.r; dy++) for (let dx = -MOON.r; dx <= MOON.r; dx++) if (moonFace(dx, dy) >= 0) colours.add(moonFace(dx, dy));
    expect(colours.size).toBeGreaterThanOrEqual(4);
    expect(colours.size).toBeLessThanOrEqual(8);
    for (const c of colours) {
      const [r, g, b] = [(c >> 16) & 255, (c >> 8) & 255, c & 255];
      expect(b).toBeGreaterThanOrEqual(r);
      expect(g).toBeGreaterThanOrEqual(r);
      expect(r).toBeGreaterThan(0x80);
    }
  });

  it('is drawn as full rows of the disc, with the same reach to the left and to the right of its centre', () => {
    const { r, rects } = recorder();
    drawSky(r, 0, 0, 0);
    // The face: the opaque rects in one of the moon's colours (not the stars, the halo or the sky strips).
    const face = rects.filter((p) => (p[4] & 0xff) === 0xff && faceColours.has(p[4] >>> 8) && Math.abs(p[1] - MOON.y) <= MOON.r);
    for (let dy = -MOON.r; dy <= MOON.r; dy++) {
      const row = face.filter((p) => p[1] === MOON.y + dy);
      expect(row.length, `row ${dy}`).toBeGreaterThan(0);
      const left = Math.min(...row.map((p) => p[0]));
      const right = Math.max(...row.map((p) => p[0] + p[2]));
      // The row covers dx in [left - x, right - x - 1]; a disc is symmetric.
      expect(MOON.x - left).toBe(right - 1 - MOON.x);
    }
  });

  it('fades out with the storm and is not drawn at full storm', () => {
    const dry = recorder();
    drawSky(dry.r, 0, 0, 0);
    const storm = recorder();
    drawSky(storm.r, 1, 0, 0);
    const face = (p: number[]): boolean => faceColours.has(p[4] >>> 8) && p[1] === MOON.y;
    expect(dry.rects.some(face)).toBe(true);
    expect(storm.rects.some(face)).toBe(false);
  });
});

describe('storm sky', () => {
  it('is indigo at the top and teal at the horizon', () => {
    const { top, horizon } = SKY_COLORS.storm;
    expect(top & 255).toBeGreaterThan((top >> 16) & 255);
    expect((horizon >> 8) & 255).toBeGreaterThan((horizon >> 16) & 255);
    expect(horizon & 255).toBeGreaterThan((horizon >> 16) & 255);
  });
});

describe('bolt in the sky', () => {
  it('is drawn in a storm right after a strike, not later, not without a strike and not in the dry night', () => {
    const base = recorder();
    drawSky(base.r, 1, 0, 100, 0, null);
    const struck = recorder();
    drawSky(struck.r, 1, 0, 100, 0, { strike: 98, age: 2 });
    expect(struck.rects.length).toBeGreaterThan(base.rects.length + 30);
    const late = recorder();
    drawSky(late.r, 1, 0, 100, 0, { strike: 80, age: 20 });
    expect(late.rects.length).toBe(base.rects.length);
    const dry = recorder();
    drawSky(dry.r, 0, 0, 100, 0, { strike: 98, age: 2 });
    const dryBase = recorder();
    drawSky(dryBase.r, 0, 0, 100, 0, null);
    expect(dry.rects.length).toBe(dryBase.rects.length);
  });
});
