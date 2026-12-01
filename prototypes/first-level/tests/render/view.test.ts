import { describe, expect, it } from 'vitest';
import { computeLayout } from '../../src/render/layout';
import type { Renderer } from '../../src/render/gl';
import { heroSpriteOrigin } from '../../src/render/hero-anim';
import type { SheetMeta } from '../../src/render/sprites';
import { layerCamera, scaledView, worldToLayer } from '../../src/render/view';
import { px } from '../../src/sim/fixed';

describe('world to layer mapping', () => {
  it('multiplies by the density', () => {
    expect(worldToLayer(7, 1)).toBe(7);
    expect(worldToLayer(7, 2)).toBe(14);
  });

  it('splits the camera into whole layer pixels and a fraction', () => {
    expect(layerCamera(10.75, 3.25, 1)).toEqual({ ix: 10, iy: 3, fx: 0.75, fy: 0.25 });
    expect(layerCamera(10.75, 3.25, 2)).toEqual({ ix: 21, iy: 6, fx: 0.5, fy: 0.5 });
  });

  it('scales rects, sprite positions and the grid of a view at density 2 only', () => {
    const calls: unknown[][] = [];
    const base = {
      density: 2,
      grid: { w: 640, h: 360 },
      view: { w: 320, h: 180 },
      rect: (...a: unknown[]) => calls.push(['rect', ...a]),
      sprite: (...a: unknown[]) => calls.push(['sprite', ...a]),
    } as unknown as Renderer;
    const v = scaledView(base);
    expect(v.grid).toEqual({ w: 320, h: 180 });
    v.rect(1, 2, 3, 4, 0xff);
    v.sprite({} as never, 0, 0, 8, 8, 5, 6, false);
    expect(calls[0].slice(0, 6)).toEqual(['rect', 2, 4, 6, 8, 0xff]);
    expect(calls[1].slice(6, 9)).toEqual([10, 12, false]);
    expect(calls[1][11]).toBe(2);
    // The actor mark reaches the real renderer.
    v.sprite({} as never, 0, 0, 8, 8, 5, 6, false, 0xffffffff, false, 1, true);
    expect(calls[2][12]).toBe(true);
    v.rect(1, 2, 3, 4, 0xff, true);
    expect(calls[3][6]).toBe(true);
    const one = { ...base, density: 1 } as Renderer;
    expect(scaledView(one)).toBe(one);
  });
});

describe('hero sprite placement by density', () => {
  const meta: SheetMeta = { cell: [48, 48], anchor: [24, 46], grid: { columns: 8, rows: 4 }, animations: {} };
  const body = { x: px(100), y: px(50), w: px(12), h: px(32), vx: 0, vy: 0, onGround: true, onLadder: false };

  it('puts a native x2 sheet on the doubled anchor position at density 2', () => {
    const x2: SheetMeta = { ...meta, cell: [96, 96], anchor: [48, 92] };
    expect(heroSpriteOrigin(meta, body, 1, 1)).toEqual({ x: 106 - 24, y: 82 - 46 });
    expect(heroSpriteOrigin(x2, body, 1, 2)).toEqual({ x: 212 - 48, y: 164 - 92 });
  });

  it('enlarges a sheet drawn for density 1 when it stands in for density 2', () => {
    expect(heroSpriteOrigin(meta, body, 1, 2, 2)).toEqual({ x: 212 - 48, y: 164 - 92 });
    expect(heroSpriteOrigin(meta, body, -1, 2, 2)).toEqual({ x: 212 - 48, y: 164 - 92 });
  });
});

describe('screen layout of both grids', () => {
  it('shows the same on-screen size, with the scale halved at density 2', () => {
    for (const [w, h] of [
      [1920, 1080],
      [1366, 768],
      [3840, 2160],
    ]) {
      const a = computeLayout(w, h, 320, 180);
      const b = computeLayout(w, h, 640, 360);
      expect(b.scale * 2).toBe(a.scale);
      expect([b.viewW, b.viewH, b.offX, b.offY]).toEqual([a.viewW, a.viewH, a.offX, a.offY]);
    }
  });
});
