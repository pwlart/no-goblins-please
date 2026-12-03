import { drawText, GLYPH_H, textWidth } from './font';
import type { Renderer } from './gl';
import { toPx } from '../sim/fixed';
import { parseInscriptions, type Inscription, type Level } from '../sim/level';
import type { Body } from '../sim/physics';
import type { World } from '../sim/world';

/**
 * Inscriptions: short lines of text (the level's `inscriptions` header) that fade in on a dark plate
 * while the hero stands near their tile. Render-only: the renderer reads the world and keeps its own
 * fade state (`InscriptionMemory`); it never writes the world.
 */

const TILE = 16;
/** The hero's centre must be within this many px horizontally and vertically of the tile's centre. */
const REACH_X = TILE;
const REACH_Y = 2 * TILE;
/** Ticks a line takes to fade in, and to fade out again. */
export const INSCRIPTION_FADE_TICKS = 12;
/** The text wraps to this width in px. */
const WRAP_PX = 160;
/** Plate padding in px, and the gap between the plate and the tile's top. */
const PAD = 3;
const GAP = 6;
/** Text colour (RGB), plate colour (RGB) and the plate's strongest alpha. */
const TEXT_RGB = 0xd8cfae;
const PLATE_RGB = 0x07060c;
const PLATE_ALPHA = 0.8;
const LINE_GAP = 2;

/** How an inscription looks now, per place `"x,y"`; the renderer's own memory, never the simulation's. */
export interface InscriptionState {
  /** 0 to 1, `step / INSCRIPTION_FADE_TICKS`. */
  alpha: number;
  /** The fade in whole ticks, 0 to INSCRIPTION_FADE_TICKS. */
  step: number;
  /** The last tick this entry was stepped, so a frame drawn twice in a tick does not fade twice. */
  tick: number;
}
export type InscriptionMemory = Map<string, InscriptionState>;

export function createInscriptionMemory(): InscriptionMemory {
  return new Map();
}

const inReach = (hero: Body, ins: Pick<Inscription, 'x' | 'y'>): boolean => {
  const cx = toPx(hero.x + (hero.w >> 1));
  const cy = toPx(hero.y + (hero.h >> 1));
  return Math.abs(cx - (ins.x * TILE + TILE / 2)) <= REACH_X && Math.abs(cy - (ins.y * TILE + TILE / 2)) <= REACH_Y;
};

/** The alpha (0 to 1) of an inscription for a hero who has been in reach `ageTicks`; 0 when out of reach. */
export function inscriptionAlpha(hero: Body, ins: Pick<Inscription, 'x' | 'y'>, ageTicks: number): number {
  return inReach(hero, ins) ? Math.max(0, Math.min(1, ageTicks / INSCRIPTION_FADE_TICKS)) : 0;
}

/**
 * Steps every inscription's fade by one tick (once per distinct `tick`): in over 12 ticks while the hero is in
 * reach, out over 12 ticks when he is not. An inscription seen for the first time with the hero already in
 * reach is fully shown at once (a loaded game, a still).
 */
export function updateInscriptions(mem: InscriptionMemory, list: readonly Inscription[], hero: Body, tick: number): void {
  for (const ins of list) {
    const key = `${ins.x},${ins.y}`;
    const near = inReach(hero, ins);
    let m = mem.get(key);
    if (!m) {
      const step = near ? INSCRIPTION_FADE_TICKS : 0;
      mem.set(key, (m = { alpha: step / INSCRIPTION_FADE_TICKS, step, tick }));
      continue;
    }
    if (m.tick === tick) continue;
    m.tick = tick;
    m.step = Math.max(0, Math.min(INSCRIPTION_FADE_TICKS, m.step + (near ? 1 : -1)));
    m.alpha = m.step / INSCRIPTION_FADE_TICKS;
  }
}

/** Splits `text` into lines no wider than `maxPx` (font px), breaking at spaces; a longer word gets a line of its own. */
export function wrapText(text: string, maxPx: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/).filter((x) => x !== '')) {
    const next = line === '' ? word : `${line} ${word}`;
    if (line !== '' && textWidth(next) > maxPx) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line !== '') lines.push(line);
  return lines;
}

const CACHE = new WeakMap<Level, readonly Inscription[]>();

/** The level's inscriptions, parsed once. */
export function levelInscriptions(level: Level): readonly Inscription[] {
  let list = CACHE.get(level);
  if (!list) {
    list = parseInscriptions(level);
    CACHE.set(level, list);
  }
  return list;
}

const rgba = (rgb: number, alpha: number): number => ((rgb << 8) | Math.max(0, Math.min(255, Math.round(alpha * 255)))) >>> 0;

/**
 * Draws the inscriptions that are showing: a dark plate with the wrapped text above the tile, clamped to the view.
 * `camX`, `camY` are whole layer pixels. Steps the fade in `mem` first.
 */
export function drawInscriptions(r: Renderer, world: Pick<World, 'level' | 'tick' | 'hero'>, camX: number, camY: number, mem: InscriptionMemory): void {
  const list = levelInscriptions(world.level);
  if (list.length === 0) return;
  updateInscriptions(mem, list, world.hero.body, world.tick);
  const d = r.density;
  for (const ins of list) {
    const alpha = mem.get(`${ins.x},${ins.y}`)?.alpha ?? 0;
    if (alpha <= 0) continue;
    const lines = wrapText(ins.text, WRAP_PX);
    const w = Math.max(...lines.map((l) => textWidth(l)));
    const h = lines.length * GLYPH_H + (lines.length - 1) * LINE_GAP;
    const plateW = (w + 2 * PAD) * d;
    const plateH = (h + 2 * PAD) * d;
    let x = Math.round((ins.x * TILE + TILE / 2) * d - plateW / 2) - camX;
    let y = Math.round(ins.y * TILE * d - GAP * d - plateH) - camY;
    x = Math.max(0, Math.min(r.grid.w - plateW, x));
    y = Math.max(0, Math.min(r.grid.h - plateH, y));
    r.rect(x, y, plateW, plateH, rgba(PLATE_RGB, PLATE_ALPHA * alpha));
    lines.forEach((line, i) => {
      drawText(r, line, x + PAD * d, y + (PAD + i * (GLYPH_H + LINE_GAP)) * d, rgba(TEXT_RGB, alpha), d);
    });
  }
}
