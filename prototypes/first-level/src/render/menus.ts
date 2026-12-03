import { OPTION_ROWS, type OptionRow, type Options } from '../app/options';
import { drawText } from './font';
import type { Renderer } from './gl';
import { drawShadowed } from './title';

const TEXT = 0xe8ecf4ff;
const DIM_TEXT = 0x8a90a8ff;
const GOLD = 0xe8c070ff;
const BAR_OFF = 0x4a5068ff;
const DIM = 0x000000b8;
const ROW_Y = 36;
const ROW_STEP = 14;
const LABEL_X = 56;
const VALUE_X = 168;

const LABELS: Record<OptionRow, string> = {
  grid: 'GRID',
  jumpMode: 'JUMP',
  quality: 'QUALITY',
  music: 'MUSIC',
  soundtrack: 'MUSIC STYLE',
  sfx: 'EFFECTS',
};

/** The text of a non-volume option's value. */
export function optionValue(options: Options, row: 'grid' | 'jumpMode' | 'quality' | 'soundtrack'): string {
  switch (row) {
    case 'grid':
      return options.grid === 640 ? '640 x 360' : '320 x 180';
    case 'jumpMode':
      return options.jumpMode === 'air' ? 'AIR CONTROL' : 'FIXED HEIGHT';
    case 'quality':
      return options.quality.toUpperCase();
    case 'soundtrack':
      return options.soundtrack === 'mam' ? 'MAM' : 'OWN';
  }
}

/** The options screen: a row per option (left and right change it), Back, and what applies when. */
export function drawOptions(r: Renderer, options: Options, cursor: number): void {
  r.rect(0, 0, r.grid.w + 1, r.grid.h + 1, DIM);
  drawShadowed(r, 'OPTIONS', 12, GOLD, 2);
  for (let i = 0; i <= OPTION_ROWS.length; i++) {
    const y = ROW_Y + i * ROW_STEP;
    const chosen = i === cursor;
    const colour = chosen ? TEXT : DIM_TEXT;
    if (chosen) drawText(r, '>', LABEL_X - 10, y, GOLD);
    if (i === OPTION_ROWS.length) {
      drawText(r, 'BACK', LABEL_X, y, colour);
      continue;
    }
    const row = OPTION_ROWS[i];
    drawText(r, LABELS[row], LABEL_X, y, colour);
    if (row === 'music' || row === 'sfx') {
      for (let s = 0; s < 10; s++) r.rect(VALUE_X + s * 6, y + 1, 4, 5, s < options[row] ? GOLD : BAR_OFF);
      drawText(r, String(options[row]), VALUE_X + 64, y, colour);
    } else {
      drawText(r, optionValue(options, row), VALUE_X, y, colour);
    }
  }
  drawShadowed(r, 'JUMP: AT THE NEXT LEVEL START', 140, DIM_TEXT);
  drawShadowed(r, 'GRID: ON LEAVING THE TITLE OPTIONS, ELSE NEXT LOAD', 152, DIM_TEXT);
  drawShadowed(r, 'UP DOWN: SELECT   LEFT RIGHT: CHANGE   PAUSE: BACK', 166, DIM_TEXT);
}

const CONTROLS: readonly (readonly [string, string, string])[] = [
  ['MOVE', 'ARROWS, A D', 'D-PAD, STICK'],
  ['JUMP', 'Z, SPACE', 'A'],
  ['THROW', 'X, J', 'B, X'],
  ['JUMP + THROW', 'C', 'A+B OR A+X'],
  ['SWAP WEAPON', 'K', 'Y'],
  ['PAUSE', 'ESC, P', 'START'],
  ['FULLSCREEN', 'F', ''],
];

/** The controls page: keyboard and pad side by side. */
export function drawControls(r: Renderer): void {
  r.rect(0, 0, r.grid.w + 1, r.grid.h + 1, DIM);
  drawShadowed(r, 'CONTROLS', 12, GOLD, 2);
  drawText(r, 'KEYBOARD', 118, 38, DIM_TEXT);
  drawText(r, 'GAMEPAD', 224, 38, DIM_TEXT);
  CONTROLS.forEach(([action, keys, pad], i) => {
    const y = 52 + i * 12;
    drawText(r, action, 24, y, TEXT);
    drawText(r, keys, 118, y, TEXT);
    drawText(r, pad, 224, y, TEXT);
  });
  drawShadowed(r, 'UP + THROW: RUBBER CHICKEN (ONCE FOUND)', 140, DIM_TEXT);
  drawShadowed(r, 'MENUS: ARROWS SELECT, JUMP OK, PAUSE BACK', 154, DIM_TEXT);
  drawShadowed(r, 'PRESS JUMP TO GO BACK', 168, DIM_TEXT);
}
