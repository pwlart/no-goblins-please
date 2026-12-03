import { PAUSE_ITEMS, PAUSE_LINE_TICKS, TITLE_ITEMS, type Screen } from '../app/flow';
import { DEFAULT_OPTIONS, type Options } from '../app/options';
import { bossFightRunning } from '../sim/boss';
import { DEATH_LINES, TRAP_LINES } from '../sim/lines';
import { BOSS_HP } from '../sim/tuning';
import type { World } from '../sim/world';
import { ARRIVAL_RGB, arrivalLevel } from './arrival';
import { drawText, textWidth } from './font';
import { drawEnding, SAMPLE_SUMMARY, type RunSummary } from './ending';
import type { Renderer } from './gl';
import { drawControls, drawOptions } from './menus';
import { drawMenu, drawTitle } from './title';

const MARGIN = 4;
/** Horizontal step from one shield icon to the next. */
const SHIELD_STEP = 9;
const TEXT = 0xe8ecf4ff;
/** The spare weapon's name, dimmed. */
const SPARE_TEXT = 0x7a8298ff;
const ARMOUR_ON = 0xc8ccd8ff;
const ARMOUR_OFF = 0x4a5068ff;
const LIFE = 0xd85a5aff;
const KEY_ICON = 0xf0c840ff;
const RELIC_ICON = 0xe8a0c8ff;
const BOSS_HP_ON = 0xff6a3aff;
/** Boss HP bar: one segment per hit point. */
const SEGMENT_W = 4;
const SEGMENT_H = 5;
const SEGMENT_GAP = 1;
const LINE_Y = 80;
const LINE_MAX_W = 300;
const LINE_HEIGHT = 10;

/** Shield icon, 7 x 8 pixels. */
const SHIELD = ['#######', '#######', '#######', '#######', '.#####.', '.#####.', '..###..', '...#...'];
/** Key icon, 8 x 4 pixels: a round bow, a shank and two teeth. */
const KEY = ['.###....', '#...####', '.###.#.#', '........'];
/** Relic icon, 7 x 7 pixels: a faceted jewel. */
const RELIC = ['..###..', '.#####.', '#######', '.#####.', '..###..', '...#...', '.......'];
/** Where the second row starts, and where the relics sit in it (behind the key's place). */
const ROW_TWO_Y = MARGIN + 11;
const RELIC_X = MARGIN + 11;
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

/**
 * Top left: armour icon and weapon name. Top right: lives and a 6-digit score. Top centre: the boss
 * HP bar while the fight runs. Fixed screen positions.
 */
export function drawHud(r: Renderer, w: World): void {
  const armour = w.hero.armour;
  drawIcon(r, SHIELD, MARGIN, MARGIN, armour > 0 ? ARMOUR_ON : ARMOUR_OFF, armour <= 0);
  // A second shield sits next to the first at two layers; the weapon text moves right to make room.
  if (armour >= 2) drawIcon(r, SHIELD, MARGIN + SHIELD_STEP, MARGIN, ARMOUR_ON);
  const textX = MARGIN + 10 + (armour >= 2 ? SHIELD_STEP : 0);
  const name = w.weapon === 'golden' ? 'GOLDEN SPEAR' : w.weapon.toUpperCase();
  drawText(r, name, textX, MARGIN + 1, TEXT);
  if (w.spare !== null) drawText(r, (w.spare === 'golden' ? 'GOLDEN SPEAR' : w.spare.toUpperCase()), textX + textWidth(name) + 6, MARGIN + 1, SPARE_TEXT);

  const score = String(Math.min(999999, w.score)).padStart(6, '0');
  const scoreX = r.grid.w - MARGIN - textWidth(score);
  drawText(r, score, scoreX, MARGIN + 1, TEXT);
  for (let i = 0; i < w.lives; i++) {
    drawIcon(r, LIFE_ICON, scoreX - 4 - (i + 1) * 7, MARGIN + 1, LIFE);
  }
  // Second row: the key while he holds it, then the relics he has taken.
  if (w.key) drawIcon(r, KEY, MARGIN, ROW_TWO_Y + 1, KEY_ICON);
  if (w.relics > 0) {
    drawIcon(r, RELIC, RELIC_X, ROW_TWO_Y, RELIC_ICON);
    drawText(r, `X${w.relics}`, RELIC_X + 9, ROW_TWO_Y + 1, TEXT);
  }
  drawBossBar(r, w);
  drawDeathLine(r, w);
}

/** BOSS_HP segments at the top centre, lit for the HP left. */
function drawBossBar(r: Renderer, w: World): void {
  const b = w.boss;
  if (b === null || !bossFightRunning(b)) return;
  const step = SEGMENT_W + SEGMENT_GAP;
  const x0 = (r.grid.w - (BOSS_HP * step - SEGMENT_GAP)) >> 1;
  for (let i = 0; i < BOSS_HP; i++) {
    r.rect(x0 + i * step, MARGIN + 2, SEGMENT_W, SEGMENT_H, i < b.hp ? BOSS_HP_ON : ARMOUR_OFF);
  }
}

/** Greedy word wrap into lines no wider than `maxW` pixels. */
export function wrapText(text: string, maxW: number): string[] {
  const lines: string[] = [];
  let cur = '';
  for (const word of text.split(' ')) {
    const next = cur === '' ? word : `${cur} ${word}`;
    if (cur !== '' && textWidth(next) > maxW) {
      lines.push(cur);
      cur = word;
    } else {
      cur = next;
    }
  }
  if (cur !== '') lines.push(cur);
  return lines;
}

/** The death line, centred around y = 80, while the hero is dying. */
export function drawDeathLine(r: Renderer, w: World): void {
  if (w.mode !== 'dying' || w.deathLine < 0) return;
  const lines = wrapText((w.deathByTrap ? TRAP_LINES : DEATH_LINES)[w.deathLine], LINE_MAX_W);
  const top = LINE_Y - ((lines.length * LINE_HEIGHT) >> 1);
  for (let i = 0; i < lines.length; i++) {
    drawText(r, lines[i], (r.grid.w - textWidth(lines[i])) >> 1, top + i * LINE_HEIGHT, TEXT);
  }
}

const DIM = 0x000000b0;

/** The line under the pause menu once the pause has lasted `PAUSE_LINE_TICKS`. */
export const PAUSE_LINE = 'Ten minutes. Lucky he can hold his breath that long.';
const PAUSE_LINE_COLOUR = 0x8a90a8ff;
const PAUSE_LINE_MAX_W = 316;

export function pauseLineShown(pausedFor: number): boolean {
  return pausedFor >= PAUSE_LINE_TICKS;
}

/** The pause line wrapped to the screen, or no lines before its time. */
export function pauseLines(pausedFor: number): string[] {
  return pauseLineShown(pausedFor) ? wrapText(PAUSE_LINE, PAUSE_LINE_MAX_W) : [];
}

/** What the screens over the world need besides the world: the frame counter, the menus and the options. */
export interface UiState {
  /** Loop ticks since the page started: drives the blinking, independent of the display's refresh rate. */
  frame: number;
  /** Ticks since the screen was entered. */
  age: number;
  /** The title or pause menu's cursor, and the options screen's. */
  cursor: number;
  optionsCursor: number;
  options: Options;
  version: string;
  /** The test godmode (`?god`) is on: a marker stays in the corner. */
  god?: boolean;
  /** With the godmode: the hero's tile ("X 83 Y 10") for bug reports, drawn beside the marker. */
  godPos?: string;
  /** Ticks in the pause menu, Options or Controls since play was left (see `stepPausedFor`); the pause line shows from `PAUSE_LINE_TICKS`. */
  pausedFor: number;
  /** The won run, for the ending and the credits. Absent: a sample. */
  summary?: RunSummary;
  /** Ticks since a run began from the title: the white flash of the arrival (see `arrival.ts`) lies over the screen. Absent: none. */
  arrival?: number;
}

/** For the lab, which draws the playing HUD only. */
export const NO_UI: UiState = {
  frame: 0,
  age: 0,
  cursor: 0,
  optionsCursor: 0,
  options: DEFAULT_OPTIONS,
  version: '',
  pausedFor: 0,
};

/**
 * The screens over the world. Fixed screen positions, no camera. `ui.frame` drives the blinking
 * cursor and prompts. Nothing is drawn while playing.
 */
export function drawScreen(r: Renderer, screen: Screen, ui: UiState): void {
  const centred = (text: string, y: number, rgba = TEXT): void =>
    drawText(r, text, Math.floor((r.grid.w - textWidth(text)) / 2), y, rgba);
  const mid = Math.floor(r.grid.h / 2);
  switch (screen) {
    case 'play':
      return;
    case 'title':
      drawTitle(r, ui.frame, ui.cursor, TITLE_ITEMS, ui.version);
      return;
    case 'options':
      drawOptions(r, ui.options, ui.optionsCursor);
      return;
    case 'controls':
      drawControls(r);
      return;
    case 'ending':
      drawEnding(r, ui.age, ui.summary ?? SAMPLE_SUMMARY);
      return;
    case 'pause':
      r.rect(0, 0, r.grid.w + 1, r.grid.h + 1, DIM);
      centred('PAUSED', mid - 30);
      drawMenu(r, PAUSE_ITEMS, ui.cursor, mid - 10);
      pauseLines(ui.pausedFor).forEach((line, i) => centred(line, mid - 10 + PAUSE_ITEMS.length * 12 + 10 + i * LINE_HEIGHT, PAUSE_LINE_COLOUR));
      return;
    case 'gameover': {
      r.rect(0, 0, r.grid.w + 1, r.grid.h + 1, DIM);
      // The cursor blinks every 30 frames; the text stays put either way.
      const line = '> TAKE ARMOUR';
      const x = Math.floor((r.grid.w - textWidth(line + '_')) / 2);
      drawText(r, line, x, mid - 12, TEXT);
      if (Math.floor(ui.frame / 30) % 2 === 0) drawText(r, '_', x + textWidth(line) + 1, mid - 12, TEXT);
      centred('JUST ONE MORE TRY', mid + 4);
      return;
    }
  }
}

/** The whole UI layer for a frame: HUD (while playing, paused, game over) and the screen texts. */
export function drawUi(r: Renderer, w: World, screen: Screen, ui: UiState): void {
  r.beginUi();
  if (screen === 'play' || screen === 'pause' || screen === 'gameover') drawHud(r, w);
  drawScreen(r, screen, ui);
  if (ui.god) {
    drawText(r, 'GOD', 2, r.grid.h - 9, 0xff4040ff);
    if (ui.godPos) drawText(r, ui.godPos, 2 + textWidth('GOD') + 6, r.grid.h - 9, 0xff4040ff);
  }
  if (screen === 'play' && ui.arrival !== undefined) {
    const white = arrivalLevel(ui.arrival);
    if (white > 0) r.rect(0, 0, r.grid.w + 1, r.grid.h + 1, ((ARRIVAL_RGB << 8) | Math.round(white * 255)) >>> 0);
  }
  r.endUi();
}
