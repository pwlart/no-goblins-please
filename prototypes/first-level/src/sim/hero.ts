import { emit, type SimEventType } from './events';
import { px } from './fixed';
import { A } from './input';
import { isClimbTile, tileAt, type TileMap } from './level';
import { DEATH_LINES, TRAP_LINES } from './lines';
import { pullLever } from './props';
import { lureInPlay, stuckSpearPlatforms, throwLure, throwWeapon } from './projectiles';
import { nextInt } from './rng';
import { moveBody, solidOverlap, TILE, type Body, type Rect } from './physics';
import {
  CLIMB,
  DEATH_TICKS,
  GRAVITY,
  HERO_CROUCH_H,
  HERO_H,
  HERO_W,
  JUMP_VY,
  MAX_FALL,
  WALK,
} from './tuning';
import { swapWeapons } from './weapons';
import type { World } from './world';

export const HERO_STATES = ['stand', 'walk', 'jump', 'fall', 'crouch', 'climb', 'hurt', 'dead'] as const;
export type HeroState = (typeof HERO_STATES)[number];

export interface Hero {
  body: Body;
  facing: 1 | -1;
  state: HeroState;
  /** Layers worn: 0 shirt, 1 armour, 2 extra layer. */
  armour: number;
  invuln: number;
  /** Horizontal speed kept through a jump or fall in `fixed` jump mode. */
  jumpVx: number;
  /** Input of the previous tick, for press edges. */
  prevInput: number;
  throwCooldown: number;
  /** Ticks since the state last changed. */
  animTick: number;
}

const STAND_H = px(HERO_H);
const CROUCH_H = px(HERO_CROUCH_H);
const NO_PLATFORMS: Rect[] = [];

/** A hero with armour, standing on the bottom of tile (tx, ty), centred in it. */
export function createHero(map: TileMap, tx: number, ty: number): Hero {
  const w = px(HERO_W);
  const body: Body = {
    x: tx * TILE + ((TILE - w) >> 1),
    y: (ty + 1) * TILE - STAND_H,
    w,
    h: STAND_H,
    vx: 0,
    vy: 0,
    onGround: false,
    onLadder: false,
  };
  // With zero velocity the move only probes the ground.
  moveBody(map, body, { dropThrough: false, platforms: NO_PLATFORMS });
  return {
    body,
    facing: 1,
    state: body.onGround ? 'stand' : 'fall',
    armour: 1,
    invuln: 0,
    jumpVx: 0,
    prevInput: 0,
    throwCooldown: 0,
    animTick: 0,
  };
}

/**
 * One tick of the hero state machine:
 *   stand / walk / crouch  on the ground: walk, crouch, jump, drop through, grab a ladder
 *   jump / fall            in the air, until landing
 *   climb                  on a ladder, without gravity
 * Falling below the map kills the hero. During the boss intro he takes no input (Pause belongs to
 * the app); the held buttons are still tracked, so a button held through the intro is no new press.
 */
export function updateHero(w: World, buttons: number): void {
  const h = w.hero;
  const input = w.boss !== null && w.boss.state === 'intro' ? 0 : buttons;
  const pressed = (input & ~h.prevInput) | (w.boss !== null && w.boss.state === 'intro' ? 0 : w.pressLatch);
  w.pressLatch = 0;
  h.prevInput = buttons;
  if (h.throwCooldown > 0) h.throwCooldown--;
  if (h.invuln > 0) h.invuln--;
  const before = h.state;
  const lure = wantsLure(w, h, input, pressed);
  switch (h.state) {
    case 'stand':
    case 'walk':
    case 'crouch':
      updateGround(w, h, input, pressed, lure);
      break;
    case 'jump':
    case 'fall':
      updateAir(w, h, input);
      break;
    case 'climb':
      updateClimb(w, h, input, pressed);
      break;
    case 'hurt':
      updateHurt(w, h);
      break;
  }
  if ((pressed & A.Swap) !== 0 && h.state !== 'hurt' && h.state !== 'dead') swapWeapons(w);
  if ((pressed & A.Throw) !== 0 && canThrow(h.state)) {
    if (lure) throwLure(w);
    else throwWeapon(w);
  }
  h.animTick = h.state === before ? h.animTick + 1 : 0;
  if (h.body.y >= w.map.h * TILE) killHero(w);
}

/**
 * A fresh Throw press with Up held (and not Down) tosses the lure instead of a weapon: with the chicken found, none
 * out yet, the cooldown over, the hero able to throw and not at a ladder centre (there Up grabs the ladder). Such a press does not
 * pull a lever either.
 */
function wantsLure(w: World, h: Hero, input: number, pressed: number): boolean {
  if (!w.chicken || h.throwCooldown > 0 || (pressed & A.Throw) === 0 || (input & A.Up) === 0 || (input & A.Down) !== 0) return false;
  return canThrow(h.state) && lureInPlay(w) === undefined && !ladderAtCentre(w.map, h.body);
}

/** Throwing is possible on the ground and in the air, not while climbing, hurt or dead. */
function canThrow(state: HeroState): boolean {
  return state !== 'climb' && state !== 'hurt' && state !== 'dead';
}

/** Starts `dying`. After DEATH_TICKS, `step` respawns the hero or ends the game. */
export function killHero(w: World, trap = false): void {
  const h = w.hero;
  h.state = 'dead';
  h.body.vx = 0;
  h.body.vy = 0;
  w.mode = 'dying';
  w.modeTimer = DEATH_TICKS;
  heroEvent(w, 'death');
  // Never the same line twice in a row.
  const lines = trap ? TRAP_LINES : DEATH_LINES;
  let line = nextInt(w.rng, lines.length);
  if (line === w.deathLine) line = (line + 1) % lines.length;
  w.deathLine = line;
  w.deathByTrap = trap;
}

function updateGround(w: World, h: Hero, input: number, pressed: number, lure: boolean): void {
  const b = h.body;
  const map = w.map;
  const dir = inputDir(input);
  const up = (input & A.Up) !== 0;
  const down = (input & A.Down) !== 0;
  const jump = (pressed & A.Jump) !== 0;
  if (dir !== 0) h.facing = dir;

  // Up at a lever pulls it; a ladder at the centre of the body wins (then he climbs).
  if (up && !lure && !ladderAtCentre(map, b)) pullLever(w);

  // A Jump press wins over grabbing: it jumps, or with Down drops through a ladder top.
  const ladder = !jump && (down ? !up && ladderBelow(map, b) : up && ladderAtCentre(map, b));
  if (ladder && grabLadder(map, h)) {
    updateClimb(w, h, input, pressed);
    return;
  }

  let vx = dir * WALK;
  let dropThrough = false;
  if (down || !standUp(map, b)) {
    vx = 0;
    setHeight(b, CROUCH_H);
    h.state = 'crouch';
    if (down && jump && onOneWay(map, b) && standUp(map, b)) {
      h.state = 'fall';
      h.jumpVx = 0;
      dropThrough = true;
    }
  } else if (jump) {
    b.vy = JUMP_VY;
    h.jumpVx = vx;
    h.state = 'jump';
    heroEvent(w, 'jump');
  } else {
    h.state = dir === 0 ? 'stand' : 'walk';
  }

  b.vx = vx;
  fallAndMove(w, b, dropThrough);
  if (!b.onGround && h.state !== 'jump' && h.state !== 'fall') {
    // Walked off a ledge.
    standUp(map, b);
    h.state = 'fall';
    h.jumpVx = vx;
  }
}

function updateAir(w: World, h: Hero, input: number): void {
  const b = h.body;
  if (w.options.jumpMode === 'air') {
    const dir = inputDir(input);
    if (dir !== 0) h.facing = dir;
    b.vx = dir * WALK;
  } else {
    // The arc stays fixed, but the hero may turn to throw the other way.
    const dir = inputDir(input);
    if (dir !== 0) h.facing = dir;
    b.vx = h.jumpVx;
  }
  fallAndMove(w, b, false);
  if (b.onGround) {
    h.state = 'stand';
    heroEvent(w, 'land');
  }
}

/** Knocked back: no control, the velocity from the hit carries on until a wall or the landing. */
function updateHurt(w: World, h: Hero): void {
  const b = h.body;
  fallAndMove(w, b, false);
  if (b.onGround) {
    b.vx = 0;
    h.state = 'stand';
    heroEvent(w, 'land');
  }
}

function updateClimb(w: World, h: Hero, input: number, pressed: number): void {
  const b = h.body;
  const map = w.map;
  if ((pressed & A.Jump) !== 0) {
    leaveLadder(h, 'fall');
    updateAir(w, h, input);
    return;
  }

  const up = (input & A.Up) !== 0;
  const down = (input & A.Down) !== 0;
  const vy = up === down ? 0 : up ? -CLIMB : CLIMB;
  b.vx = 0;
  b.vy = vy;
  // Pass through ladder tops while a ladder is below the feet; a one-way platform below the ladder holds.
  const dropThrough = isLadder(map, centreCol(b), Math.floor((b.y + b.h) / TILE));
  moveBody(map, b, { dropThrough, platforms: NO_PLATFORMS });

  if (vy > 0 && b.onGround) {
    leaveLadder(h, 'stand');
  } else if (touchesLadder(map, b)) {
    return;
  } else if (vy < 0) {
    // Climbed past the top: stand on the top tile of the ladder.
    b.y = Math.ceil((b.y + b.h) / TILE) * TILE - b.h;
    b.onGround = true;
    leaveLadder(h, 'stand');
  } else {
    leaveLadder(h, 'fall');
  }
}

/** Snaps the hero, standing, to the centre of the ladder column, unless a solid tile is in the way. */
function grabLadder(map: TileMap, h: Hero): boolean {
  const b = h.body;
  const x = centreCol(b) * TILE + ((TILE - b.w) >> 1);
  const y = b.y + b.h - STAND_H;
  if (solidOverlap(map, x, y, b.w, STAND_H)) return false;
  b.x = x;
  b.y = y;
  b.h = STAND_H;
  b.vx = 0;
  b.vy = 0;
  b.onLadder = true;
  h.state = 'climb';
  return true;
}

function leaveLadder(h: Hero, state: 'stand' | 'fall'): void {
  h.body.onLadder = false;
  h.body.vy = 0;
  h.jumpVx = 0;
  h.state = state;
}

/** Gravity first, then the move. Stuck spears hold the body like one-way platforms. */
function fallAndMove(w: World, b: Body, dropThrough: boolean): void {
  b.vy = Math.min(b.vy + GRAVITY, MAX_FALL);
  moveBody(w.map, b, { dropThrough, platforms: stuckSpearPlatforms(w) });
}

/** Changes the body height, keeping the feet in place. */
function setHeight(b: Body, height: number): void {
  b.y += b.h - height;
  b.h = height;
}

/** Restores the standing height unless a solid tile is in the way. */
function standUp(map: TileMap, b: Body): boolean {
  if (b.h === STAND_H) return true;
  if (solidOverlap(map, b.x, b.y + b.h - STAND_H, b.w, STAND_H)) return false;
  setHeight(b, STAND_H);
  return true;
}

/** Standing on a one-way surface only, with no solid tile below the feet. */
function onOneWay(map: TileMap, b: Body): boolean {
  return b.onGround && !solidOverlap(map, b.x, b.y + 1, b.w, b.h);
}

function inputDir(input: number): -1 | 0 | 1 {
  const left = (input & A.Left) !== 0;
  const right = (input & A.Right) !== 0;
  return left === right ? 0 : left ? -1 : 1;
}

function centreCol(b: Body): number {
  return Math.floor((b.x + (b.w >> 1)) / TILE);
}

/** A ladder or a chain: the hero climbs both the same way. */
function isLadder(map: TileMap, tx: number, ty: number): boolean {
  return isClimbTile(tileAt(map, tx, ty));
}

/** The body's centre point is on a ladder tile. */
function ladderAtCentre(map: TileMap, b: Body): boolean {
  return isLadder(map, centreCol(b), Math.floor((b.y + (b.h >> 1)) / TILE));
}

/** The tile right below the feet, in the centre column, is a ladder. */
function ladderBelow(map: TileMap, b: Body): boolean {
  return isLadder(map, centreCol(b), Math.floor((b.y + b.h) / TILE));
}

/** A ladder tile overlaps the lower half of the body in its centre column. */
function touchesLadder(map: TileMap, b: Body): boolean {
  const col = centreCol(b);
  const last = Math.floor((b.y + b.h - 1) / TILE);
  for (let ty = Math.floor((b.y + (b.h >> 1)) / TILE); ty <= last; ty++) {
    if (isLadder(map, col, ty)) return true;
  }
  return false;
}

/** Emits an event at the hero's feet. */
function heroEvent(w: World, type: SimEventType): void {
  const b = w.hero.body;
  emit(w, type, b.x + (b.w >> 1), b.y + b.h);
}
