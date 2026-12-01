import { drawText, textWidth } from './font';
import type { Renderer } from './gl';

const TEXT = 0xe8ecf4ff;
const DIM_TEXT = 0x8a90a8ff;
/** Unselected menu entries: brighter than `DIM_TEXT`, which is for what is not a choice. */
const ITEM_TEXT = 0xc4cae0ff;
const GOLD = 0xe8c070ff;
const SHADOW = 0x000000d0;
/** The logo's lettering is the 5 x 7 font at 2x. */
const LOGO_SCALE = 2;
/** Below the moon (centre y 34, radius 12, halo to about 60). */
const LOGO_Y = 64;
const MENU_Y = 112;
const MENU_STEP = 12;
const MARGIN = 4;

/** Simulation ticks (60 per second, whatever the display's refresh rate) of one drift of the camera to the right and back. */
export const DRIFT_TICKS = 1800;
/** How far the title camera drifts to the right, world pixels. */
export const DRIFT_PX = 96;

/**
 * The title camera's offset from the level start, world pixels, for the tick counter: it eases to
 * the right and back in `DRIFT_TICKS`, slowest at both ends. Deterministic, render-side only.
 */
export function titleDrift(tick: number): number {
  const t = (tick % DRIFT_TICKS) / DRIFT_TICKS;
  const tri = t < 0.5 ? t * 2 : 2 - t * 2;
  return DRIFT_PX * tri * tri * (3 - 2 * tri);
}

/** Draws `text` centred at `y` with a 1 px shadow down and right. */
export function drawShadowed(r: Renderer, text: string, y: number, rgba: number, scale = 1): void {
  const x = Math.floor((r.grid.w - textWidth(text, scale)) / 2);
  drawText(r, text, x + 1, y + 1, SHADOW, scale);
  drawText(r, text, x, y, rgba, scale);
}

/** "NO GOBLINS PLEASE" in the 2x font with its shadow, centred at `y`. */
export function drawLogo(r: Renderer, y: number = LOGO_Y): void {
  drawShadowed(r, 'NO GOBLINS PLEASE', y, GOLD, LOGO_SCALE);
}

/** A dark panel with soft edges, centred on x: `layers` nested rectangles that each add a little darkness, so the middle is the darkest. */
export function drawBacking(r: Renderer, centreX: number, y: number, w: number, h: number, layers = 5): void {
  for (let i = 0; i < layers; i++) {
    const inset = (layers - 1 - i) * 3;
    const vInset = (layers - 1 - i) * 2;
    r.rect(Math.round(centreX - w / 2) - inset, y - vInset, w + 2 * inset, h + 2 * vInset, 0x00000018);
  }
}

/** A menu: the entries centred from `y` on, a `>` before the chosen one, on a dark backing so it reads over a busy picture. */
export function drawMenu(r: Renderer, items: readonly string[], cursor: number, y: number = MENU_Y): void {
  const widest = Math.max(...items.map((t) => textWidth(t)));
  drawBacking(r, r.grid.w / 2, y - 5, widest + 44, items.length * MENU_STEP + 8);
  for (let i = 0; i < items.length; i++) {
    const chosen = i === cursor;
    const line = y + i * MENU_STEP;
    drawShadowed(r, items[i], line, chosen ? TEXT : ITEM_TEXT);
    if (chosen) {
      const x = Math.floor((r.grid.w - textWidth(items[i])) / 2) - 10;
      drawText(r, '>', x + 1, line + 1, SHADOW);
      drawText(r, '>', x, line, GOLD);
    }
  }
}

/**
 * The title over the monastery scene (which the caller drew with `titleDrift`): a soft panel behind
 * the logo (under the moon, not across it), the logo, the menu, "PRESS JUMP" blinking every 30 ticks and the version in a corner.
 */
export function drawTitle(r: Renderer, frame: number, cursor: number, items: readonly string[], version: string): void {
  drawBacking(r, r.grid.w / 2, LOGO_Y - 8, textWidth('NO GOBLINS PLEASE', LOGO_SCALE) + 40, 30, 6);
  drawLogo(r);
  drawMenu(r, items, cursor);
  if (Math.floor(frame / 30) % 2 === 0) drawShadowed(r, 'PRESS JUMP', MENU_Y + items.length * MENU_STEP + 8, DIM_TEXT);
  const v = `v${version}`;
  const x = r.grid.w - MARGIN - textWidth(v);
  const y = r.grid.h - MARGIN - 7;
  drawText(r, v, x + 1, y + 1, SHADOW);
  drawText(r, v, x, y, DIM_TEXT);
}
