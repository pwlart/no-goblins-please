import { bossFightRunning } from '../sim/boss';
import { DEATH_LINES } from '../sim/lines';
import { BOSS_HP } from '../sim/tuning';
import type { World } from '../sim/world';
import { drawText, textWidth } from './font';
import type { Renderer } from './gl';

const MARGIN = 4;
const TEXT = 0xe8ecf4ff;
const ARMOUR_ON = 0xc8ccd8ff;
const ARMOUR_OFF = 0x4a5068ff;
const LIFE = 0xd85a5aff;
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
  drawIcon(r, SHIELD, MARGIN, MARGIN, w.hero.armour ? ARMOUR_ON : ARMOUR_OFF, !w.hero.armour);
  drawText(r, w.weapon.toUpperCase(), MARGIN + 10, MARGIN + 1, TEXT);

  const score = String(Math.min(999999, w.score)).padStart(6, '0');
  const scoreX = r.grid.w - MARGIN - textWidth(score);
  drawText(r, score, scoreX, MARGIN + 1, TEXT);
  for (let i = 0; i < w.lives; i++) {
    drawIcon(r, LIFE_ICON, scoreX - 4 - (i + 1) * 7, MARGIN + 1, LIFE);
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
  const lines = wrapText(DEATH_LINES[w.deathLine], LINE_MAX_W);
  const top = LINE_Y - ((lines.length * LINE_HEIGHT) >> 1);
  for (let i = 0; i < lines.length; i++) {
    drawText(r, lines[i], (r.grid.w - textWidth(lines[i])) >> 1, top + i * LINE_HEIGHT, TEXT);
  }
}
