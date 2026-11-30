/** Where the scaled pixel layer sits on the screen. All values are in device pixels. */
export interface Layout {
  /** Device pixels per art pixel, a whole number of at least 1. */
  scale: number;
  viewW: number;
  viewH: number;
  /** Left edge of the view, from the left of the screen. Negative when the grid does not fit even at scale 1. */
  offX: number;
  /** Top edge of the view, from the top of the screen. Negative when the grid does not fit even at scale 1. */
  offY: number;
}

/**
 * Scales the pixel grid by the largest whole factor that fits the screen (at least 1)
 * and centres it. An odd leftover puts the extra device pixel on the right or bottom.
 */
export function computeLayout(screenW: number, screenH: number, gridW: number, gridH: number): Layout {
  const scale = Math.max(1, Math.min(Math.floor(screenW / gridW), Math.floor(screenH / gridH)));
  const viewW = gridW * scale;
  const viewH = gridH * scale;
  return {
    scale,
    viewW,
    viewH,
    offX: Math.floor((screenW - viewW) / 2),
    offY: Math.floor((screenH - viewH) / 2),
  };
}
