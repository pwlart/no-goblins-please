import { createHero } from '../sim/hero';
import { TILE } from '../sim/physics';
import { step, type World } from '../sim/world';

/** Ticks the hero must have stood on the ground before the spot counts as safe to return to. */
export const SAFE_GROUND_TICKS = 20;

/** What the test godmode remembers between ticks: the latest spot he stood on for a while. */
export interface GodState {
  /** Consecutive ticks on the ground in a walking state. */
  grounded: number;
  /** Top-left of his body (sub-units) at the latest safe spot, or null before there is one. */
  safe: { x: number; y: number } | null;
}

export function createGodState(): GodState {
  return { grounded: 0, safe: null };
}

/**
 * One tick with the test godmode (`?god`, playtesting only; the simulation itself is untouched).
 * Before the step the hero is made invulnerable, so no hit, trap or blast hurts him. A fall below
 * the map would still kill him: that death is undone and he returns to the latest safe ground spot
 * (or the checkpoint before there is one), keeping lives, score and the world as they are.
 * Returns whether he was moved, so the caller can cut the camera and the interpolation.
 */
export function stepGod(w: World, input: number, god: GodState): boolean {
  if (w.mode === 'play' && w.hero.invuln < 2) w.hero.invuln = 2;
  step(w, input);
  const h = w.hero;
  if (w.mode === 'dying' && h.body.y >= w.map.h * TILE) {
    const at = god.safe ?? createHero(w.map, w.checkpoint.tx, w.checkpoint.ty).body;
    h.body.x = at.x;
    h.body.y = at.y;
    h.body.vx = 0;
    h.body.vy = 0;
    h.body.onGround = false;
    h.state = 'fall';
    h.animTick = 0;
    h.invuln = 2;
    w.mode = 'play';
    w.modeTimer = 0;
    w.deathByTrap = false;
    w.events = w.events.filter((e) => e.type !== 'death');
    god.grounded = 0;
    return true;
  }
  const standing = w.mode === 'play' && h.body.onGround && !onFragileGround(w) && (h.state === 'stand' || h.state === 'walk' || h.state === 'crouch');
  god.grounded = standing ? god.grounded + 1 : 0;
  if (god.grounded >= SAFE_GROUND_TICKS) god.safe = { x: h.body.x, y: h.body.y };
  return false;
}

/** Whether a tile under his feet belongs to a breaking floor or a crumbling ledge, which later vanishes. */
function onFragileGround(w: World): boolean {
  const b = w.hero.body;
  const row = Math.floor((b.y + b.h) / TILE);
  const first = Math.floor(b.x / TILE);
  const last = Math.floor((b.x + b.w - 1) / TILE);
  for (const p of w.props) {
    if (p.kind !== 'breaking' && p.kind !== 'crumbling') continue;
    for (let c = first; c <= last; c++) if (p.tiles.includes(row * w.map.w + c)) return true;
  }
  return false;
}

/** Rows above the design's map in `level1`: file row = map row + 4. */
export const LEVEL1_ROW_OFFSET = 4;

/**
 * The hero's tile for a bug report, as "X col Y row": the column of his centre and the row of his feet
 * (the tile he stands in), in the design's map coordinates (`rowOffset` file rows above the map).
 */
export function godReadout(w: World, rowOffset: number): string {
  const b = w.hero.body;
  const col = Math.floor((b.x + (b.w >> 1)) / TILE);
  const row = Math.floor((b.y + b.h - 1) / TILE) - rowOffset;
  return `X ${col} Y ${row}`;
}
