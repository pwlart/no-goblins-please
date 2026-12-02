import { readFileSync } from 'node:fs';
import { createHero } from '../../src/sim/hero';
import { A } from '../../src/sim/input';
import { parseLevel, type Level } from '../../src/sim/level';
import { TILE } from '../../src/sim/physics';
import { createWorld, step, type World } from '../../src/sim/world';

/** The real level 1 with the hidden places, parsed once. */
export const LEVEL1: Level = parseLevel(readFileSync(new URL('../../levels/level1.txt', import.meta.url), 'utf8'));

/** The level file has four rows above the design's map: file row = map row + 4. */
export const mapRow = (y: number): number => y + 4;

/**
 * A level-1 world with the hero standing on the bottom of tile (tx, mapY) (map row), centred in it.
 * `setup` may change the world before it is returned.
 */
export function startAt(tx: number, mapY: number, setup?: (w: World) => void): World {
  const w = createWorld(LEVEL1, 1, { jumpMode: 'fixed' });
  w.hero = createHero(w.map, tx, mapRow(mapY));
  setup?.(w);
  return w;
}

/** Plays a script of [buttons, ticks] pairs. */
export function play(w: World, script: [buttons: number, ticks: number][]): void {
  for (const [buttons, ticks] of script) for (let i = 0; i < ticks; i++) step(w, buttons);
}

/** Holds `buttons` until `done(w)` or `max` ticks have passed; returns whether `done` became true. */
export function until(w: World, buttons: number, done: (w: World) => boolean, max = 600): boolean {
  for (let i = 0; i < max; i++) {
    if (done(w)) return true;
    step(w, buttons);
  }
  return done(w);
}

/** The tile column of the middle of the hero's body. */
export const heroCol = (w: World): number => Math.floor((w.hero.body.x + (w.hero.body.w >> 1)) / TILE);
/** The tile row (file row) of the hero's feet. */
export const heroFeetRow = (w: World): number => Math.floor((w.hero.body.y + w.hero.body.h - 1) / TILE);
/** Hero feet in world pixels. */
export const feetPx = (w: World): number => (w.hero.body.y + w.hero.body.h) / 256;

/** Walks to the middle of tile column `tx` (stops when the body centre passes it). */
export function walkTo(w: World, tx: number, max = 2000): void {
  const goal = tx * TILE + (TILE >> 1);
  for (let i = 0; i < max; i++) {
    const c = w.hero.body.x + (w.hero.body.w >> 1);
    if (Math.abs(c - goal) < 160) return;
    step(w, c < goal ? A.Right : A.Left);
  }
}

export { A };

/** A `setup` that leaves only the enemies of the given kinds alive and switches the Hollow spawners off. */
export function calm(...keep: string[]): (w: World) => void {
  return (w) => {
    w.enemies = w.enemies.filter((e) => keep.includes(e.kind));
    w.spawners = [];
  };
}

/** Plays `buttons` for one tick, then holds `held` until `done` (see `until`). */
export function press(w: World, buttons: number, held: number, done: (w: World) => boolean, max = 600): boolean {
  step(w, buttons);
  return until(w, held, done, max);
}

/** The first prop of a kind that starts at tile (tx, ty). */
export function propAt(w: World, kind: string, tx: number, ty: number): World['props'][number] {
  const p = w.props.find((q) => q.kind === kind && q.tx === tx && q.ty === ty);
  if (!p) throw new Error(`no ${kind} prop at ${tx},${ty}`);
  return p;
}

/** Bit of place `n` in `World.found`. */
export const placeBit = (n: number): number => 1 << (n - 1);

/** The only hidden places the golden full run may enter or find: place 5 (the window) lies on the main route, place 2 may be found by chance. */
export const ALLOWED_PLACES: readonly number[] = [2, 5];
