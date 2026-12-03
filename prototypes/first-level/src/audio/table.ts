/**
 * Which sounds a tick plays: the sound table for simulation events, the rules that pick a variant
 * (by weapon, pickup kind, boss intro step), the enemy moments the simulation has no event for
 * (found by comparing enemy states between ticks) and the screen changes.
 *
 * Reads the world, never writes it. No DOM, so it runs in Node tests.
 */
import type { Screen } from '../app/flow';
import type { Pickup } from '../sim/damage';
import type { Enemy } from '../sim/enemies';
import type { SimEvent, SimEventType } from '../sim/events';
import { WEAPON_KINDS, type Projectile, type WeaponKind } from '../sim/projectiles';
import type { World } from '../sim/world';

/**
 * The sound of each simulation event. `null` means silence on purpose. Where a rule below picks a
 * variant, the entry is the default the rule starts from.
 */
export const SOUND_TABLE: Record<SimEventType, string | null> = {
  jump: 'jump',
  /** MAM's landing rack, `audio/landing.json`. */
  land: 'land',
  /** By the weapon thrown, the event's data (`THROW_SOUNDS`); the spear when the data names no weapon. */
  throw: 'throw-spear',
  spearStick: 'spear-stick',
  /** The body blow; `armour-break` or `death` follows in the same tick and layers on top. */
  hit: 'hit',
  armourBreak: 'armour-break',
  death: 'death',
  /** A Hollow rises from the ground. */
  enemySpawn: 'enemy-spawn',
  /** Damage. With data 0 it is a closed Censer blocking (`enemy-block`), or the killing blow, which `enemy-die` covers. */
  enemyHit: 'enemy-hit',
  enemyDie: 'enemy-die',
  /** By pickup kind (`PICKUP_SOUNDS`); data -1 is the rubber chicken, -2 the second one (an octave higher). */
  pickup: 'pickup-weapon',
  checkpoint: 'checkpoint',
  /**
   * Silent on purpose: in the level it comes three seconds after `boss-die` has rung out, and the
   * ending screen's music takes the moment over.
   */
  levelEnd: null,
  /** By step (`INTRO_SOUNDS`): data 0 lightning, 1 the bell's toll, 2 the roar. */
  bossIntro: 'boss-intro-thunder',
  bossHit: 'boss-hit',
  bossBlock: 'boss-block',
  /** The bell rises before a slam: a swell that leads into `boss-slam`. */
  bossWindup: 'boss-windup',
  bossSlam: 'boss-slam',
  bossDie: 'boss-die',
  /** The hero swaps the active and the spare weapon. */
  swap: 'swap',
  /** A hidden place is found: the relic's jingle. */
  found: 'relic',
  chestOpen: 'chest',
  doorOpen: 'door',
  floorBreak: 'break',
  crumble: 'crumble',
  /** The hidden ladder drops down in a rattle of dust. */
  ladderReveal: 'crumble',
  /** A blow on a cracked wall that holds: the dull clunk of a blocked hit. */
  wallHit: 'enemy-block',
  wallBreak: 'break',
  /** A flask or fuse catches fire. */
  burn: 'ember',
  explode: 'explode',
  lever: 'lever',
  gateOpen: 'door',
  spikesOut: 'spikes',
  arrowFire: 'arrow',
  rockWobble: 'crumble',
  rockShatter: 'break',
  ropeCut: 'ropeCut',
  chandelierCrash: 'break',
  toll: 'toll',
  swarm: 'swarm',
  /** The squeak of the rubber chicken on a bounce and when it comes to rest (data 1, 2); the rest is silent (`eventSound`). */
  lure: 'pickup-chicken',
};

const THROW_SOUNDS: Record<WeaponKind, string> = {
  spear: 'throw-spear',
  knives: 'throw-knife',
  flask: 'throw-flask',
  sickle: 'throw-sickle',
  golden: 'throw-spear',
};

const PICKUP_SOUNDS: Record<Pickup['kind'], string> = {
  armour: 'pickup-armour',
  chicken: 'pickup-chicken',
  chicken2: 'pickup-chicken2',
  relic: 'relic',
  coin: 'coin',
  key: 'pickup-weapon',
  golden: 'pickup-weapon',
  spear: 'pickup-weapon',
  knives: 'pickup-weapon',
  flask: 'pickup-weapon',
  sickle: 'pickup-weapon',
};

const INTRO_SOUNDS = ['boss-intro-thunder', 'boss-intro-bell', 'boss-intro-roar'] as const;

/**
 * Enemy moments without a simulation event: a change of state from `from` (any state when omitted)
 * to `to`. A summoned Bellbat starts in `pass`, so a new one swoops at once.
 */
const STATE_CUES: { kind: string; from?: string; to: string; id: string }[] = [
  { kind: 'bellbat', from: 'hang', to: 'drop', id: 'bellbat-swoop' },
  { kind: 'bellbat', to: 'pass', id: 'bellbat-swoop' },
  /** The lid lifts. */
  { kind: 'censer', from: 'closed', to: 'opening', id: 'censer-open' },
  /** The shriek starts with the windup, so it warns before the dive and peaks as the dive starts. */
  { kind: 'fiend', to: 'windup', id: 'fiend-dive' },
];
/** A new ember projectile (the Censer lobs one when it opens and then every half second). */
const EMBER_SOUND = 'ember';

/** The sound when a screen is entered. */
export const SCREEN_SOUNDS: Record<Screen, string | null> = {
  title: 'ui-select',
  play: 'ui-confirm',
  pause: 'ui-select',
  /** Silent on purpose: the death sound has just played. */
  gameover: null,
  /** Silent on purpose: `boss-die` and the ending music carry it. */
  ending: null,
  /** Silent on purpose: the menus play their own sounds, and the music and ambience follow the screen behind them. */
  options: null,
  controls: null,
};

/** Every id a tick can play, for coverage checks. */
export const ALL_SOUND_IDS: readonly string[] = [
  ...new Set(
    [
      ...Object.values(SOUND_TABLE),
      ...Object.values(THROW_SOUNDS),
      ...Object.values(PICKUP_SOUNDS),
      ...INTRO_SOUNDS,
      'enemy-block',
      ...STATE_CUES.map((c) => c.id),
      EMBER_SOUND,
      ...Object.values(SCREEN_SOUNDS),
    ].filter((id): id is string => id !== null),
  ),
];

/** The parts of the world the tracker reads. */
export type CueView = Pick<World, 'tick' | 'events' | 'pickups' | 'enemies' | 'projectiles'>;

/** The sound of event `i` of a tick, or null. */
function eventSound(events: readonly SimEvent[], i: number, w: CueView): string | null {
  const e = events[i];
  switch (e.type) {
    case 'throw': {
      const kind: WeaponKind | undefined = WEAPON_KINDS[e.data];
      return kind === undefined ? SOUND_TABLE.throw : THROW_SOUNDS[kind];
    }
    case 'pickup': {
      if (e.data < 0) return e.data === -2 ? PICKUP_SOUNDS.chicken2 : PICKUP_SOUNDS.chicken;
      const p = w.pickups[e.data];
      return p === undefined ? SOUND_TABLE.pickup : PICKUP_SOUNDS[p.kind];
    }
    case 'enemyHit': {
      if (e.data > 0) return SOUND_TABLE.enemyHit;
      const kill = events.some((d, j) => j > i && d.type === 'enemyDie' && d.x === e.x && d.y === e.y);
      return kill ? null : 'enemy-block';
    }
    case 'bossIntro':
      return INTRO_SOUNDS[e.data] ?? SOUND_TABLE.bossIntro;
    case 'lure':
      return e.data === 1 || e.data === 2 ? SOUND_TABLE.lure : null;
    default:
      return SOUND_TABLE[e.type];
  }
}

/**
 * Returns a function to call once per frame loop tick, after the simulation step and the screen
 * change. It returns the sound ids to play, each at most once, in order: the events of a tick that
 * has not been seen yet, the enemy state cues, and the sound of a screen that was just entered.
 *
 * A world seen for the first time (a new game) only sets the baseline: no state cues. A throw sounds
 * like the weapon its event names, so neither a Swap before it nor a pickup after it in the same tick
 * changes the sound.
 */
export function createCueTracker(): (w: CueView, screen: Screen) => string[] {
  let world: CueView | null = null;
  let tick = -1;
  let screen: Screen | null = null;
  let states = new Map<number, string>();
  let embers = new Set<Projectile>();

  return (w, nextScreen) => {
    const ids: string[] = [];
    const add = (id: string | null): void => {
      if (id !== null && !ids.includes(id)) ids.push(id);
    };

    if (w !== world) {
      world = w;
      tick = w.tick;
    } else if (w.tick !== tick) {
      tick = w.tick;
      for (let i = 0; i < w.events.length; i++) add(eventSound(w.events, i, w));
      for (const e of w.enemies) add(stateCue(e, states.get(e.id)));
      for (const p of w.projectiles) if (p.kind === 'ember' && !embers.has(p)) add(EMBER_SOUND);
    }
    if (screen !== null && nextScreen !== screen) add(SCREEN_SOUNDS[nextScreen]);
    screen = nextScreen;

    states = new Map(w.enemies.map((e) => [e.id, e.state]));
    embers = new Set(w.projectiles.filter((p) => p.kind === 'ember'));
    return ids;
  };
}

function stateCue(e: Enemy, before: string | undefined): string | null {
  if (before === e.state) return null;
  for (const c of STATE_CUES) {
    if (c.kind === e.kind && c.to === e.state && (c.from === undefined || c.from === before)) return c.id;
  }
  return null;
}
