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
  | 'swap'
  /** A hidden place is found for the first time; data is its number (1 to 13). */
  | 'found'
  /** A chest opens; data is the prop id. */
  | 'chestOpen'
  /** A door opens with the key; data is the prop id. */
  | 'doorOpen'
  /** A breaking floor gives way; data is the prop id. */
  | 'floorBreak'
  /** A crumbling ledge falls; data is the prop id. */
  | 'crumble'
  /** The hidden ladder appears; data is the prop id. */
  | 'ladderReveal'
  /** A thrown weapon hits a cracked wall; data is the prop id. */
  | 'wallHit'
  /** A cracked wall breaks; data is the prop id. */
  | 'wallBreak'
  /** A barricade burns away; data is the prop id. */
  | 'burn'
  /** A dynamite barrel goes off; data is the prop id. */
  | 'explode'
  /** A lever is pulled, or a wall switch or niche is hit and links a gate; data is the prop id. */
  | 'lever'
  /** A portcullis or slab opens; data is the prop id. */
  | 'gateOpen'
  /** The spikes come out; data is the prop id. */
  | 'spikesOut'
  /** A slab fires its shooter; data is the shooter's prop id. */
  | 'arrowFire'
  /** A rock starts to wobble; data is the prop id. */
  | 'rockWobble'
  /** A fallen rock shatters. */
  | 'rockShatter'
  /** A sickle cuts a rope; data is the prop id. */
  | 'ropeCut'
  /** The fallen chandelier crashes. */
  | 'chandelierCrash'
  /** The bell tolls; data is the number of tolls so far. */
  | 'toll'
  /** The 13th toll releases the swarm of Bellbats. */
  | 'swarm'
  /** The lure: 1 bounces, 2 comes to rest, 3 is picked up (or given back), 4 the Bell Warden starts staring. */
  | 'lure';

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
