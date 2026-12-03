import type { Renderer } from './gl';

/**
 * Background figures: small pixel figures on the far layer (the marchers' way, see `eggs.ts`). A figure is a
 * pure function of the tick, `(tick) => Figure | null` (null while it is out of sight), so a still is repeatable.
 */

export interface Figure {
  /** Position in world px on the far layer's picture: the top left of the figure's pixels. */
  x: number;
  y: number;
  /** Which pose of the figure's pixel art, chosen by the caller; `drawFigure` itself ignores it. */
  frame: number;
  /** Mirrored left to right. */
  flip: boolean;
}

export type FigureAt = (tick: number) => Figure | null;

const rgba = (rgb: number, alpha: number): number => ((rgb << 8) | Math.max(0, Math.min(255, Math.round(alpha * 255)))) >>> 0;

/**
 * Draws one figure on the far layer. `shift` is the layer's whole-pixel shift to the left and `top` the layer y of
 * the picture's top row (as `drawMarchers` gets them); `pixels` is the pose as rows where `#` is lit; `colour` is
 * RGB and `weight` (0 to 1) its alpha. Every lit pixel with no lit pixel above it gets a lighter rim.
 */
export function drawFigure(r: Renderer, shift: number, top: number, fig: Figure, pixels: readonly string[], colour: number, weight: number): void {
  if (weight <= 0) return;
  const d = r.density;
  const width = Math.max(0, ...pixels.map((row) => row.length));
  const lit = (col: number, row: number): boolean => pixels[row]?.[col] === '#';
  const body = rgba(colour, weight);
  const rim = rgba(lighten(colour), weight);
  for (let row = 0; row < pixels.length; row++) {
    for (let col = 0; col < width; col++) {
      if (!lit(col, row)) continue;
      const dx = fig.flip ? width - 1 - col : col;
      r.rect(-shift + (fig.x + dx) * d, top + (fig.y + row) * d, d, d, lit(col, row - 1) ? body : rim);
    }
  }
}

function lighten(rgb: number): number {
  const ch = (shift: number): number => Math.min(255, ((rgb >> shift) & 0xff) + 40);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}
