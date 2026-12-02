import type { World } from './world';

export type SimEventType =
  | 'jump'
  | 'land'
  | 'throw'
  | 'spearStick'
  | 'hit'
  | 'armourBreak'
  | 'death'
  | 'enemySpawn'
  | 'enemyHit'
  | 'enemyDie'
  | 'pickup'
  | 'checkpoint'
  | 'levelEnd'
  | 'bossIntro'
  | 'bossHit'
  | 'bossBlock'
  | 'bossWindup'
  | 'bossSlam'
  | 'bossDie'
  | 'swap';

/** Something that happened during one tick, for sound, effects and tests. `x` and `y` are in sub-units. */
export interface SimEvent {
  type: SimEventType;
  x: number;
  y: number;
  data: number;
}

export function emit(w: World, type: SimEventType, x: number, y: number, data = 0): void {
  w.events.push({ type, x, y, data });
}
