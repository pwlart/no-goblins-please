import type { SimEvent } from './events';
import { Hasher } from './hash';
import { createHero, HERO_STATES, updateHero, type Hero } from './hero';
import type { Level } from './level';
import type { Body } from './physics';
import {
  PROJECTILE_STATES,
  updateProjectiles,
  WEAPON_KINDS,
  type Projectile,
  type WeaponKind,
} from './projectiles';
import { createRng, type Rng } from './rng';
import { START_LIVES } from './tuning';

export interface SimOptions {
  jumpMode: 'fixed' | 'air';
}

export const WORLD_MODES = ['play', 'dying', 'gameover', 'won'] as const;
export type WorldMode = (typeof WORLD_MODES)[number];

export interface World {
  tick: number;
  rng: Rng;
  level: Level;
  options: SimOptions;
  hero: Hero;
  /** Events of the last tick only. */
  events: SimEvent[];
  lives: number;
  score: number;
  /** Respawn point in tile coordinates. */
  checkpoint: { tx: number; ty: number };
  mode: WorldMode;
  modeTimer: number;
  projectiles: Projectile[];
  weapon: WeaponKind;
}

export function createWorld(level: Level, seed: number, options: SimOptions): World {
  const start = level.entities.find((e) => e.kind === 'P');
  if (!start) throw new Error('Level has no player start "P"');
  return {
    tick: 0,
    rng: createRng(seed),
    level,
    options: { ...options },
    hero: createHero(level, start.tx, start.ty),
    events: [],
    lives: START_LIVES,
    score: 0,
    checkpoint: { tx: start.tx, ty: start.ty },
    mode: 'play',
    modeTimer: 0,
    projectiles: [],
    weapon: 'spear',
  };
}

/** Advances the world by one tick. */
export function step(w: World, input: number): void {
  w.events = [];
  w.tick++;
  if (w.mode === 'play') {
    updateProjectiles(w);
    updateHero(w, input);
    return;
  }
  if (w.mode === 'dying' && --w.modeTimer <= 0) endDying(w);
  // Keep tracking held buttons, so a button held through a respawn is no new press.
  w.hero.prevInput = input;
}

/** One life fewer, then a respawn at the checkpoint with armour, or game over. */
function endDying(w: World): void {
  w.lives--;
  if (w.lives > 0) {
    w.hero = createHero(w.level, w.checkpoint.tx, w.checkpoint.ty);
    w.mode = 'play';
  } else {
    w.mode = 'gameover';
  }
}

export function hashWorld(w: World): number {
  const hs = new Hasher();
  hs.add(w.tick);
  hs.add(w.rng.s);
  hs.add(WORLD_MODES.indexOf(w.mode));
  hs.add(w.modeTimer);
  hs.add(w.lives);
  hs.add(w.score);
  hs.add(w.checkpoint.tx);
  hs.add(w.checkpoint.ty);
  hs.add(WEAPON_KINDS.indexOf(w.weapon));
  hs.add(w.projectiles.length);
  for (let i = 0; i < w.projectiles.length; i++) {
    const p = w.projectiles[i];
    hs.add(WEAPON_KINDS.indexOf(p.kind));
    addBody(hs, p.body);
    hs.add(p.dir);
    hs.add(PROJECTILE_STATES.indexOf(p.state));
    hs.add(p.timer);
    hs.add(p.owner === 'hero' ? 0 : 1);
  }

  const h = w.hero;
  addBody(hs, h.body);
  hs.add(HERO_STATES.indexOf(h.state));
  hs.add(h.facing);
  hs.add(h.armour ? 1 : 0);
  hs.add(h.invuln);
  hs.add(h.jumpVx);
  hs.add(h.prevInput);
  hs.add(h.throwCooldown);
  hs.add(h.animTick);
  return hs.get();
}

function addBody(hs: Hasher, b: Body): void {
  hs.add(b.x);
  hs.add(b.y);
  hs.add(b.w);
  hs.add(b.h);
  hs.add(b.vx);
  hs.add(b.vy);
  hs.add(b.onGround ? 1 : 0);
  hs.add(b.onLadder ? 1 : 0);
}
