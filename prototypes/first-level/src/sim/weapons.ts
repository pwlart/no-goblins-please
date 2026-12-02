import { emit } from './events';
import type { WeaponKind } from './projectiles';
import { WEAPON_REPEAT_SCORE } from './tuning';
import type { World } from './world';

/** A weapon pickup: the active kind scores, the spare kind swaps the slots, a new kind pushes the active one to the spare slot. */
export function takeWeapon(w: World, kind: WeaponKind): void {
  if (kind === w.weapon) {
    w.score += WEAPON_REPEAT_SCORE;
  } else {
    // A kind in the spare slot swaps the slots; a new kind pushes the active one into the spare slot.
    w.spare = w.weapon;
    w.weapon = kind;
  }
}

/** Swaps the active and the spare weapon. Returns false (and does nothing) with an empty spare. */
export function swapWeapons(w: World): boolean {
  if (w.spare === null) return false;
  const active = w.weapon;
  w.weapon = w.spare;
  w.spare = active;
  const b = w.hero.body;
  emit(w, 'swap', b.x + (b.w >> 1), b.y + (b.h >> 1));
  return true;
}
