import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { RECIPES, MAM_URLS, isPlaceholder, renderSfx, resolveSound } from '../../src/audio/sfx';
import { ALL_SOUND_IDS, SCREEN_SOUNDS, SOUND_TABLE, createCueTracker } from '../../src/audio/table';
import { VoicePool, pitchRate } from '../../src/audio/player';
import { createBellbat, createSummonedBellbat } from '../../src/sim/enemies/bellbat';
import { createCenser } from '../../src/sim/enemies/censer';
import { createFiend } from '../../src/sim/enemies/fiend';
import type { SimEvent, SimEventType } from '../../src/sim/events';
import { parseLevel } from '../../src/sim/level';
import { A } from '../../src/sim/input';
import { WEAPON_KINDS, type Projectile, type WeaponKind } from '../../src/sim/projectiles';
import { createWorld, step, type World } from '../../src/sim/world';

/** Every simulation event type once. A missing or unknown key is a type error. */
const EVENT_TYPES: Record<SimEventType, true> = {
  jump: true,
  land: true,
  throw: true,
  spearStick: true,
  hit: true,
  armourBreak: true,
  death: true,
  enemySpawn: true,
  enemyHit: true,
  enemyDie: true,
  pickup: true,
  checkpoint: true,
  levelEnd: true,
  bossIntro: true,
  bossHit: true,
  bossBlock: true,
  bossWindup: true,
  bossSlam: true,
  bossDie: true,
  swap: true,
  found: true,
  chestOpen: true,
  doorOpen: true,
  floorBreak: true,
  crumble: true,
  ladderReveal: true,
  wallHit: true,
  wallBreak: true,
  burn: true,
  explode: true,
  lever: true,
  gateOpen: true,
  spikesOut: true,
  arrowFire: true,
  rockWobble: true,
  rockShatter: true,
  ropeCut: true,
  chandelierCrash: true,
  toll: true,
  swarm: true,
  lure: true,
};

/** The ids the plan asks for, at least. */
const REQUIRED_IDS = [
  'jump', 'land', 'throw-spear', 'throw-knife', 'throw-flask', 'throw-sickle', 'spear-stick', 'hit', 'armour-break', 'death',
  'enemy-spawn', 'enemy-hit', 'enemy-block', 'enemy-die', 'bellbat-swoop', 'censer-open', 'ember', 'fiend-dive',
  'pickup-weapon', 'pickup-armour', 'pickup-chicken', 'checkpoint',
  'boss-intro-thunder', 'boss-intro-bell', 'boss-intro-roar', 'boss-slam', 'boss-hit', 'boss-block', 'boss-die',
  'ui-select', 'ui-confirm',
];

const SR = 48000;

describe('sound table', () => {
  test('has an entry for every simulation event and nothing else', () => {
    expect(Object.keys(SOUND_TABLE).sort()).toEqual(Object.keys(EVENT_TYPES).sort());
    for (const id of Object.values(SOUND_TABLE)) expect(id === null || typeof id === 'string').toBe(true);
  });

  test('every id the game can play has a recipe or a MAM file', () => {
    const ids = [...Object.values(SOUND_TABLE), ...Object.values(SCREEN_SOUNDS), ...ALL_SOUND_IDS];
    for (const id of ids) {
      if (id === null) continue;
      expect(resolveSound(id), id).not.toBeNull();
    }
  });

  test('covers every sound id the plan asks for', () => {
    for (const id of REQUIRED_IDS) {
      expect(ALL_SOUND_IDS, id).toContain(id);
      expect(resolveSound(id), id).not.toBeNull();
    }
  });

  test('has no recipe that nothing plays', () => {
    for (const id of Object.keys(RECIPES)) expect(ALL_SOUND_IDS, id).toContain(id);
  });
});

describe('recipes', () => {
  test('land is the repository landing rack', () => {
    const landing = JSON.parse(readFileSync(new URL('../../../../audio/landing.json', import.meta.url), 'utf8'));
    expect(RECIPES.land).toEqual(landing);
  });

  for (const [id, recipe] of Object.entries(RECIPES)) {
    test(`${id} renders with a peak in [0.05, 0.95], no DC offset and a clean end`, () => {
      const { left, right } = renderSfx(recipe, SR);
      expect(left.length).toBeGreaterThan(0);
      expect(left.length).toBeLessThanOrEqual(1.5 * SR);
      let peak = 0;
      let sum = 0;
      let finite = true;
      for (let i = 0; i < left.length; i++) {
        finite &&= Number.isFinite(left[i]) && Number.isFinite(right[i]);
        peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
        sum += left[i] + right[i];
      }
      expect(finite).toBe(true);
      expect(peak).toBeGreaterThanOrEqual(0.05);
      expect(peak).toBeLessThanOrEqual(0.95);
      expect(Math.abs(sum / (2 * left.length))).toBeLessThan(0.01);
      expect(Math.abs(left[left.length - 1])).toBeLessThan(1e-3);
      expect(Math.abs(right[right.length - 1])).toBeLessThan(1e-3);
    });
  }
});

describe('MAM files', () => {
  test('a MAM file overrides its recipe and is no placeholder', () => {
    const mam = { jump: '/assets/audio/mam/jump.wav' };
    expect(resolveSound('jump', RECIPES, mam)).toEqual({ kind: 'mam', url: '/assets/audio/mam/jump.wav' });
    expect(isPlaceholder('jump', mam)).toBe(false);
    expect(resolveSound('land', RECIPES, mam)).toEqual({ kind: 'recipe', recipe: RECIPES.land });
    expect(isPlaceholder('land', mam)).toBe(true);
  });

  test('a MAM file alone is enough for an id', () => {
    expect(resolveSound('new-sound', {}, { 'new-sound': 'x.wav' })).toEqual({ kind: 'mam', url: 'x.wav' });
    expect(resolveSound('new-sound', {}, {})).toBeNull();
  });

  test('without MAM files every sound is a placeholder', () => {
    for (const id of Object.keys(RECIPES)) expect(isPlaceholder(id)).toBe(!(id in MAM_URLS));
  });
});

describe('cue tracker', () => {
  const LEVEL = readFileSync(new URL('../../levels/test-room.txt', import.meta.url), 'utf8');
  const fresh = (): World => createWorld(parseLevel(LEVEL), 1, { jumpMode: 'fixed' });
  const ev = (type: SimEventType, data = 0, x = 0, y = 0): SimEvent => ({ type, x, y, data });

  /** A world the tracker has seen once, and a function that fakes the next tick. */
  function setup(): { w: World; cues: ReturnType<typeof createCueTracker>; next: (events: SimEvent[]) => string[] } {
    const w = fresh();
    w.enemies = [];
    w.projectiles = [];
    const cues = createCueTracker();
    cues(w, 'play');
    const next = (events: SimEvent[]): string[] => {
      w.tick++;
      w.events = events;
      return cues(w, 'play');
    };
    return { w, cues, next };
  }

  test('maps plain events through the table', () => {
    const { next } = setup();
    expect(next([ev('jump')])).toEqual(['jump']);
    expect(next([ev('land'), ev('spearStick')])).toEqual(['land', 'spear-stick']);
    expect(next([ev('levelEnd')])).toEqual([]);
  });

  test('a swap plays the swap sound', () => {
    const { next } = setup();
    expect(next([ev('swap')])).toEqual(['swap']);
  });

  test('plays nothing again while no tick runs', () => {
    const { w, cues, next } = setup();
    expect(next([ev('jump')])).toEqual(['jump']);
    expect(cues(w, 'play')).toEqual([]);
    expect(cues(w, 'pause')).toEqual(['ui-select']);
  });

  test('throws sound like the weapon the event names, whatever the hero holds afterwards', () => {
    const { w, next } = setup();
    const thrown = (kind: WeaponKind): SimEvent => ev('throw', WEAPON_KINDS.indexOf(kind));
    expect(next([thrown('spear')])).toEqual(['throw-spear']);
    // A flask picked up in the same tick, after the throw: the knife flew.
    w.weapon = 'flask';
    expect(next([thrown('knives'), ev('pickup', 0)])).toEqual(['throw-knife', 'pickup-weapon']);
    expect(next([thrown('flask')])).toEqual(['throw-flask']);
    w.weapon = 'spear';
    expect(next([thrown('sickle')])).toEqual(['throw-sickle']);
  });

  test('a swap and a throw in the same tick sound like the weapon swapped in', () => {
    const w = fresh();
    w.enemies = [];
    const cues = createCueTracker();
    cues(w, 'play');
    expect(w.weapon).toBe('spear');
    w.spare = 'knives';
    step(w, A.Swap | A.Throw);
    expect(w.weapon).toBe('knives');
    expect(w.events.filter((e) => e.type === 'throw').map((e) => e.data)).toEqual([WEAPON_KINDS.indexOf('knives')]);
    expect(cues(w, 'play')).toEqual(['swap', 'throw-knife']);
  });

  test('pickups sound by kind', () => {
    const { w, next } = setup();
    w.pickups = [
      { id: 1, kind: 'armour', x: 0, y: 0, homeX: 0, homeY: 0, taken: true, hidden: false },
      { id: 2, kind: 'knives', x: 0, y: 0, homeX: 0, homeY: 0, taken: true, hidden: false },
    ];
    expect(next([ev('pickup', 0)])).toEqual(['pickup-armour']);
    expect(next([ev('pickup', 1)])).toEqual(['pickup-weapon']);
    expect(next([ev('pickup', -1)])).toEqual(['pickup-chicken']);
  });

  test('tells a blocked hit from damage and from a kill', () => {
    const { next } = setup();
    expect(next([ev('enemyHit', 2, 10, 20)])).toEqual(['enemy-hit']);
    expect(next([ev('enemyHit', 0, 10, 20)])).toEqual(['enemy-block']);
    expect(next([ev('enemyHit', 0, 10, 20), ev('enemyDie', 0, 10, 20)])).toEqual(['enemy-die']);
    // A kill elsewhere in the same tick does not hide a block.
    expect(next([ev('enemyHit', 0, 10, 20), ev('enemyHit', 0, 99, 20), ev('enemyDie', 0, 99, 20)])).toEqual([
      'enemy-block',
      'enemy-die',
    ]);
  });

  test('plays each sound at most once per tick', () => {
    const { next } = setup();
    expect(next([ev('enemyHit', 1), ev('enemyHit', 2), ev('jump')])).toEqual(['enemy-hit', 'jump']);
  });

  test('the boss intro has thunder, a bell and a roar', () => {
    const { next } = setup();
    expect(next([ev('bossIntro', 0)])).toEqual(['boss-intro-thunder']);
    expect(next([ev('bossIntro', 1)])).toEqual(['boss-intro-bell']);
    expect(next([ev('bossIntro', 2)])).toEqual(['boss-intro-roar']);
    expect(next([ev('bossWindup'), ev('bossSlam')])).toEqual(['boss-windup', 'boss-slam']);
  });

  test('enemy moments without an event are found by their state changes', () => {
    const { w, next } = setup();
    const bat = createBellbat(1, 5, 1, 0);
    const censer = createCenser(2, 8, 5, 1);
    const fiend = createFiend(3, 12, 3, 2);
    w.enemies = [bat, censer, fiend];
    expect(next([])).toEqual([]);

    bat.state = 'drop';
    censer.state = 'opening';
    fiend.state = 'hover';
    expect(next([])).toEqual(['bellbat-swoop', 'censer-open']);
    expect(next([])).toEqual([]);

    fiend.state = 'windup';
    censer.state = 'open';
    expect(next([])).toEqual(['fiend-dive']);
    fiend.state = 'dive';
    expect(next([])).toEqual([]);
  });

  test('a summoned Bellbat swoops at once, and each new ember sounds', () => {
    const { w, next } = setup();
    w.enemies = [createSummonedBellbat(w, 7, 3, 1), createSummonedBellbat(w, 8, 9, 1)];
    expect(next([])).toEqual(['bellbat-swoop']);
    const ember = (): Projectile => ({
      id: 3,
      kind: 'ember',
      body: { x: 0, y: 0, w: 1, h: 1, vx: 0, vy: 0, onGround: false, onLadder: false },
      dir: 1,
      state: 'fly',
      timer: 0,
      owner: 'enemy',
      volley: 0,
      hits: [],
    });
    const first = ember();
    w.projectiles = [first];
    expect(next([])).toEqual(['ember']);
    expect(next([])).toEqual([]);
    w.projectiles = [first, ember()];
    expect(next([])).toEqual(['ember']);
  });

  test('a world seen for the first time gives no state cues', () => {
    const w = fresh();
    w.enemies = [createSummonedBellbat(w, 7, 3, 1)];
    expect(createCueTracker()(w, 'play')).toEqual([]);
  });

  test('screens sound when they are entered', () => {
    const w = fresh();
    const cues = createCueTracker();
    expect(cues(w, 'title')).toEqual([]);
    expect(cues(w, 'play')).toEqual(['ui-confirm']);
    expect(cues(w, 'pause')).toEqual(['ui-select']);
    expect(cues(w, 'pause')).toEqual([]);
    expect(cues(w, 'play')).toEqual(['ui-confirm']);
    expect(cues(w, 'gameover')).toEqual([]);
  });
});

/** The sound of each event that was silent before the hidden places. */
const PLACE_SOUNDS: Partial<Record<SimEventType, string>> = {
  found: 'relic',
  chestOpen: 'chest',
  doorOpen: 'door',
  gateOpen: 'door',
  floorBreak: 'break',
  crumble: 'crumble',
  ladderReveal: 'crumble',
  wallHit: 'enemy-block',
  wallBreak: 'break',
  burn: 'ember',
  explode: 'explode',
  lever: 'lever',
  spikesOut: 'spikes',
  arrowFire: 'arrow',
  rockWobble: 'crumble',
  rockShatter: 'break',
  ropeCut: 'ropeCut',
  chandelierCrash: 'break',
  toll: 'toll',
  swarm: 'swarm',
};
const NEW_RECIPES = ['relic', 'coin', 'chest', 'door', 'lever', 'crumble', 'break', 'spikes', 'arrow', 'explode', 'toll', 'swarm', 'ropeCut', 'pickup-chicken2'];

describe('sounds of the hidden places', () => {
  const setupWorld = (): World => {
    const w = createWorld(parseLevel(readFileSync(new URL('../../levels/test-room.txt', import.meta.url), 'utf8')), 1, { jumpMode: 'fixed' });
    w.enemies = [];
    w.projectiles = [];
    return w;
  };

  test('every event that was silent plays its sound', () => {
    const w = setupWorld();
    const cues = createCueTracker();
    cues(w, 'play');
    for (const [type, id] of Object.entries(PLACE_SOUNDS)) {
      expect(SOUND_TABLE[type as SimEventType], type).toBe(id);
      w.tick++;
      w.events = [{ type: type as SimEventType, x: 0, y: 0, data: 0 }];
      expect(cues(w, 'play'), type).toEqual([id]);
    }
    // Nothing is left silent but the level end.
    expect(Object.entries(SOUND_TABLE).filter(([, id]) => id === null).map(([t]) => t)).toEqual(['levelEnd']);
  });

  test('a squeak plays on a lure bounce and when it comes to rest, nothing on pick-up or the boss staring', () => {
    const w = setupWorld();
    const cues = createCueTracker();
    cues(w, 'play');
    expect(SOUND_TABLE.lure).toBe('pickup-chicken');
    const heard: Record<number, string[]> = {};
    for (const data of [1, 2, 3, 4]) {
      w.tick++;
      w.events = [{ type: 'lure', x: 0, y: 0, data }];
      heard[data] = cues(w, 'play');
    }
    expect(heard).toEqual({ 1: ['pickup-chicken'], 2: ['pickup-chicken'], 3: [], 4: [] });
  });

  test('the coin, the relic and the second chicken have their own sounds', () => {
    const w = setupWorld();
    const base = { x: 0, y: 0, homeX: 0, homeY: 0, taken: true, hidden: false };
    w.pickups = [
      { id: 1, kind: 'coin', ...base },
      { id: 2, kind: 'relic', ...base },
    ];
    const cues = createCueTracker();
    cues(w, 'play');
    const next = (data: number): string[] => {
      w.tick++;
      w.events = [{ type: 'pickup', x: 0, y: 0, data }];
      return cues(w, 'play');
    };
    expect(next(0)).toEqual(['coin']);
    expect(next(1)).toEqual(['relic']);
    expect(next(-1)).toEqual(['pickup-chicken']);
    expect(next(-2)).toEqual(['pickup-chicken2']);
  });

  test('the new recipes are short and render', () => {
    for (const id of NEW_RECIPES) {
      expect(resolveSound(id), id).not.toBeNull();
      const { durationMs } = RECIPES[id];
      expect(durationMs ?? 600, id).toBeLessThan(600);
      expect(renderSfx(RECIPES[id], SR).left.length, id).toBeLessThan(0.6 * SR);
    }
  });

  test('the second chicken squeaks an octave higher than the first', () => {
    const low = RECIPES['pickup-chicken'].nodes.filter((n) => n.type === 'ngp-osc');
    const high = RECIPES['pickup-chicken2'].nodes.filter((n) => n.type === 'ngp-osc');
    expect(high.length).toBe(low.length);
    low.forEach((n, i) => {
      expect(high[i].params?.freq).toBe((n.params?.freq as number) * 2);
      expect(high[i].params?.freqEnd).toBe((n.params?.freqEnd as number) * 2);
    });
  });
});

describe('player helpers', () => {
  test('pitch varies by at most 3 % and is the same for the same tick and index', () => {
    const rates = new Set<number>();
    for (let tick = 0; tick < 200; tick++) {
      for (let i = 0; i < 4; i++) {
        const r = pitchRate(tick, i);
        expect(r).toBeGreaterThanOrEqual(0.97);
        expect(r).toBeLessThanOrEqual(1.03);
        expect(pitchRate(tick, i)).toBe(r);
        rates.add(r);
      }
    }
    expect(rates.size).toBeGreaterThan(100);
  });

  test('keeps at most 3 voices per id and gives back the oldest', () => {
    const pool = new VoicePool<string>(3);
    expect(pool.add('hit', 'a')).toBeUndefined();
    expect(pool.add('hit', 'b')).toBeUndefined();
    expect(pool.add('jump', 'x')).toBeUndefined();
    expect(pool.add('hit', 'c')).toBeUndefined();
    expect(pool.add('hit', 'd')).toBe('a');
    pool.remove('hit', 'c');
    expect(pool.add('hit', 'e')).toBeUndefined();
    expect(pool.add('hit', 'f')).toBe('b');
    expect(pool.count('hit')).toBe(3);
    expect(pool.count('jump')).toBe(1);
  });
});
