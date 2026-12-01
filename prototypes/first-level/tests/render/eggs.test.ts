import { describe, expect, it } from 'vitest';
import type { Assets } from '../../src/render/assets';
import type { Renderer } from '../../src/render/gl';
import { drawParallax } from '../../src/render/parallax';
import { drawSky } from '../../src/render/sky';
import {
  CUBOCTAHEDRON_EDGES,
  cuboctahedronEdges,
  drawCuboctahedron,
  drawMarchers,
  FALL_TICKS,
  lineRuns,
  MARCH_EDGE,
  MARCH_LOOP,
  MARCHERS,
  marcherPixels,
  marchersAt,
} from '../../src/render/eggs';

type Rect = [number, number, number, number, number];

function recorder(density: 1 | 2): { r: Renderer; rects: Rect[] } {
  const rects: Rect[] = [];
  const r = { density, grid: { w: 320 * density, h: 180 * density }, view: { w: 320, h: 180 }, rect: (...a: Rect) => rects.push(a) } as unknown as Renderer;
  return { r, rects };
}

describe('cuboctahedron', () => {
  it('has 12 vertices worth of 24 edges', () => {
    expect(CUBOCTAHEDRON_EDGES).toHaveLength(24);
  });
  it('is about 24 px across and the same for the same tick', () => {
    const edges = cuboctahedronEdges(123);
    expect(cuboctahedronEdges(123)).toEqual(edges);
    const xs = edges.flatMap((e) => [e.x0, e.x1]);
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(14);
    expect(Math.max(...xs) - Math.min(...xs)).toBeLessThanOrEqual(24.001);
  });
  it('turns: a later tick looks different', () => {
    expect(cuboctahedronEdges(0)).not.toEqual(cuboctahedronEdges(200));
  });
  it('draws the same pixels for the same tick, finer at the 640 grid, and nothing without night', () => {
    const a = recorder(1);
    const b = recorder(1);
    drawCuboctahedron(a.r, 100, 500, 320, 1);
    drawCuboctahedron(b.r, 100, 500, 320, 1);
    expect(a.rects.length).toBeGreaterThan(20);
    expect(a.rects).toEqual(b.rects);
    expect(a.rects.every((p) => p[3] === 1)).toBe(true);
    const fine = recorder(2);
    drawCuboctahedron(fine.r, 100, 500, 320, 1);
    expect(fine.rects.length).toBeGreaterThan(a.rects.length);
    const none = recorder(1);
    drawCuboctahedron(none.r, 100, 500, 320, 0);
    expect(none.rects).toEqual([]);
  });
});

describe('lineRuns', () => {
  it('covers every pixel of a line once', () => {
    const pts = (runs: [number, number, number][]): string[] => runs.flatMap(([x, y, w]) => Array.from({ length: w }, (_, i) => `${x + i},${y}`));
    expect(pts(lineRuns(0, 0, 5, 0))).toEqual(['0,0', '1,0', '2,0', '3,0', '4,0', '5,0']);
    expect(pts(lineRuns(0, 0, 0, 3))).toEqual(['0,0', '0,1', '0,2', '0,3']);
    expect(pts(lineRuns(4, 2, 0, 0))).toHaveLength(5);
    expect(pts(lineRuns(3, 3, 3, 3))).toEqual(['3,3']);
  });
});

describe('marchers', () => {
  it('repeats every 40 s', () => {
    expect(MARCH_LOOP).toBe(40 * 60);
    for (const t of [0, 57, 300, 400, 1000, 2399]) expect(marchersAt(t + MARCH_LOOP)).toEqual(marchersAt(t));
    expect(marchersAt(-1)).toEqual(marchersAt(MARCH_LOOP - 1));
  });
  it('sets out one by one, all six on the ridge at once, and drops them off the edge', () => {
    expect(marchersAt(0)).toHaveLength(1);
    expect(marchersAt(57)).toHaveLength(2);
    expect(marchersAt(5 * 56 + 1)).toHaveLength(MARCHERS);
    const first = marchersAt(10)[0];
    expect(first.falling).toBe(false);
    // The first one reaches the edge, then falls past its height.
    let edge = -1;
    for (let t = 0; t < 600 && edge < 0; t++) if (marchersAt(t).some((m) => m.index === 0 && m.falling)) edge = t;
    expect(edge).toBeGreaterThan(200);
    const falling = marchersAt(edge + FALL_TICKS - 2).find((m) => m.index === 0)!;
    expect(falling.y).toBeGreaterThan(MARCH_EDGE.y + 8);
    expect(marchersAt(edge + FALL_TICKS + 1).some((m) => m.index === 0)).toBe(false);
  });
  it('leaves the rest of the loop empty', () => {
    expect(marchersAt(1500)).toEqual([]);
    expect(marchersAt(MARCH_LOOP - 1)).toEqual([]);
  });
  it('every figure is at most 3 x 5 pixels', () => {
    for (const falling of [false, true]) {
      for (const frame of [0, 1] as const) {
        const p = marcherPixels({ frame, falling });
        expect(Math.max(...p.map(([x]) => x))).toBeLessThanOrEqual(2);
        expect(Math.max(...p.map(([, y]) => y))).toBeLessThanOrEqual(4);
      }
    }
  });
  it('draws whole layer pixels at the layer scale, shifted with the layer, and only for a storm share', () => {
    const a = recorder(1);
    drawMarchers(a.r, 6, 10, 300, 1);
    expect(a.rects.length).toBeGreaterThan(10);
    expect(a.rects.every((p) => Number.isInteger(p[0]) && Number.isInteger(p[1]) && p[2] === 1 && p[3] === 1)).toBe(true);
    const b = recorder(1);
    drawMarchers(b.r, 16, 10, 300, 1);
    expect(b.rects.map((p) => p[0] + 10)).toEqual(a.rects.map((p) => p[0]));
    const fine = recorder(2);
    drawMarchers(fine.r, 12, 20, 300, 1);
    expect(fine.rects).toHaveLength(a.rects.length);
    expect(fine.rects.every((p) => p[2] === 2 && p[3] === 2)).toBe(true);
    const none = recorder(1);
    drawMarchers(none.r, 6, 10, 300, 0);
    expect(none.rects).toEqual([]);
  });
});

describe('wiring into the sky and the parallax layers', () => {
  /** Whether `part` appears in `all` as one run of consecutive entries. */
  function containsRun(all: Rect[], part: Rect[]): boolean {
    outer: for (let i = 0; i + part.length <= all.length; i++) {
      for (let k = 0; k < part.length; k++) if (all[i + k].some((v, j) => v !== part[k][j])) continue outer;
      return true;
    }
    return false;
  }

  it('the sky draws the cuboctahedron at night and not in the storm', () => {
    const night = recorder(1);
    drawSky(night.r, 0, 100, 500);
    const egg = recorder(1);
    drawCuboctahedron(egg.r, 100, 500, 320, 1);
    expect(egg.rects.length).toBeGreaterThan(20);
    expect(containsRun(night.rects, egg.rects)).toBe(true);
    const storm = recorder(1);
    drawSky(storm.r, 1, 100, 500);
    expect(containsRun(storm.rects, egg.rects)).toBe(false);
  });

  /** A renderer that records rects and sprites in call order; the sprites by texture name. */
  function ordered(): { r: Renderer; calls: string[] } {
    const calls: string[] = [];
    const r = {
      density: 1,
      grid: { w: 320, h: 180 },
      view: { w: 320, h: 180 },
      rect: () => calls.push('rect'),
      sprite: (tex: { name: string }) => calls.push(tex.name),
    } as unknown as Renderer;
    return { r, calls };
  }
  const assets = {
    density: 1,
    sheets: Object.fromEntries(
      (['far', 'mid', 'near'] as const).flatMap((l) =>
        (['monastery', 'storm'] as const).map((s) => [`bg/${s}-${l}`, { tex: { name: `${s}-${l}` }, image: { width: 480, height: 180 } }]),
      ),
    ),
  } as unknown as Assets;
  // A tick at which figures are on the ridge.
  const WALKING = 290;

  it('the parallax draws the marchers right after the storm far layer, before the layers over it', () => {
    const { r, calls } = ordered();
    drawParallax(r, assets, 1, 6500, 20, 40, undefined, 0, WALKING);
    const far = calls.indexOf('storm-far');
    const mid = calls.indexOf('storm-mid');
    expect(far).toBeGreaterThanOrEqual(0);
    expect(mid).toBeGreaterThan(far);
    const between = calls.slice(far + 1, mid);
    expect(between.length).toBeGreaterThan(0);
    expect(between.every((c) => c === 'rect')).toBe(true);
    expect(calls.filter((c) => c === 'rect').length).toBe(between.length);
  });

  it('the parallax draws no marchers without a tick, or without the storm', () => {
    const none = ordered();
    drawParallax(none.r, assets, 1, 6500, 20, 40, undefined, 0, null);
    expect(none.calls).not.toContain('rect');
    const dry = ordered();
    drawParallax(dry.r, assets, 0, 6500, 20, 40, undefined, 0, WALKING);
    expect(dry.calls).not.toContain('rect');
  });
});
