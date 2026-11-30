import type { World } from '../sim/world';
import { drawText, textWidth } from './font';
import type { Renderer } from './gl';

const MARGIN = 4;
const TEXT = 0xe8ecf4ff;
const ARMOUR_ON = 0xc8ccd8ff;
const ARMOUR_OFF = 0x4a5068ff;
const LIFE = 0xd85a5aff;

/** Shield icon, 7 x 8 pixels. */
const SHIELD = ['#######', '#######', '#######', '#######', '.#####.', '.#####.', '..###..', '...#...'];
/** Life icon, 5 x 5 pixels. */
const LIFE_ICON = ['.#.#.', '#####', '#####', '.###.', '..#..'];

/** Draws a `#` bitmap; with `hollow`, only the pixels that touch an unlit one. */
function drawIcon(r: Renderer, rows: string[], x: number, y: number, rgba: number, hollow = false): void {
  for (let j = 0; j < rows.length; j++) {
    for (let i = 0; i < rows[j].length; i++) {
      if (rows[j][i] !== '#') continue;
      const inside =
        rows[j][i - 1] === '#' && rows[j][i + 1] === '#' && rows[j - 1]?.[i] === '#' && rows[j + 1]?.[i] === '#';
      if (hollow && inside) continue;
      r.rect(x + i, y + j, 1, 1, rgba);
    }
  }
}

/** Top left: armour icon and weapon name. Top right: lives and a 6-digit score. Fixed screen positions. */
export function drawHud(r: Renderer, w: World): void {
  drawIcon(r, SHIELD, MARGIN, MARGIN, w.hero.armour ? ARMOUR_ON : ARMOUR_OFF, !w.hero.armour);
  drawText(r, w.weapon.toUpperCase(), MARGIN + 10, MARGIN + 1, TEXT);

  const score = String(Math.min(999999, w.score)).padStart(6, '0');
  const scoreX = r.grid.w - MARGIN - textWidth(score);
  drawText(r, score, scoreX, MARGIN + 1, TEXT);
  for (let i = 0; i < w.lives; i++) {
    drawIcon(r, LIFE_ICON, scoreX - 4 - (i + 1) * 7, MARGIN + 1, LIFE);
  }
}
