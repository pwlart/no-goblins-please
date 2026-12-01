import type { Renderer } from './gl';

/**
 * The grid option changes the art density, not the visible world: the camera always shows
 * 320 x 180 world pixels, and a world pixel is `density` layer pixels wide.
 */

/** World pixels to layer pixels. */
export function worldToLayer(world: number, density: number): number {
  return world * density;
}

/**
 * A camera position in world pixels as a whole layer pixel position plus the fraction (in layer
 * pixels, [0, 1)) that `present` applies as a shift.
 */
export function layerCamera(
  x: number,
  y: number,
  density: number,
): { ix: number; iy: number; fx: number; fy: number } {
  const lx = worldToLayer(x, density);
  const ly = worldToLayer(y, density);
  const ix = Math.floor(lx);
  const iy = Math.floor(ly);
  return { ix, iy, fx: lx - ix, fy: ly - iy };
}

/**
 * A renderer that takes world (or UI) pixel coordinates and draws them `density` times larger:
 * positions and sizes of `rect`, positions of `sprite` (whose art is enlarged by `scale * density`,
 * so pass sheets drawn for the base density), and `grid` reporting the view size. The HUD and the
 * code-drawn fallbacks use it to look the same at both densities.
 */
export function scaledView(r: Renderer): Renderer {
  const d = r.density;
  if (d === 1) return r;
  return {
    ...r,
    grid: { ...r.view },
    rect: (x, y, w, h, rgba, actor) => r.rect(x * d, y * d, w * d, h * d, rgba, actor),
    sprite: (tex, sx, sy, sw, sh, dx, dy, flipX, tint, flash, scale = 1, actor) =>
      r.sprite(tex, sx, sy, sw, sh, dx * d, dy * d, flipX, tint, flash, scale * d, actor),
  };
}
