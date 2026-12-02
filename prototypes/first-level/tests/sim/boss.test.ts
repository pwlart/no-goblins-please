import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { weakSpot, type Boss } from '../../src/sim/boss';
import { createBellbat } from '../../src/sim/enemies/bellbat';
import type { SimEvent, SimEventType } from '../../src/sim/events';
import { px } from '../../src/sim/fixed';
import { A } from '../../src/sim/input';
import { parseLevel, T, tileAt, type TileMap } from '../../src/sim/level';
import { overlaps, TILE, type Rect } from '../../src/sim/physics';
import type { Projectile, ProjectileKind, WeaponKind } from '../../src/sim/projectiles';
import {
  BOSS_HP,
  BOSS_INTRO,
  DEATH_TICKS,
  FLASK_BURN,
  GRAVITY,
  HIT_FLASH_TICKS,
  KNIFE_LIFE,
  START_LIVES,
  WALK,
} from '../../src/sim/tuning';
import { continueGame, createWorld, hashWorld, step, type World } from '../../src/sim/world';

const LEVEL = readFileSync(new URL('../../levels/boss-test.txt', import.meta.url), 'utf8');
const FIXED = { jumpMode: 'fixed' } as const;

// Geometry of levels/boss-test.txt: floor at row 11, gates in columns 8 and 23 (rows 6 to 10),
// the lock line L in column 10, the boss W at (20, 10), the checkpoint S at (5, 10).
const FLOOR = 11 * TILE;
const LOCK_X = 10 * TILE;
const GATE_COLUMNS = [8, 23];
const GATE_ROWS = [6, 7, 8, 9, 10];
const ARENA_LEFT = 9 * TILE;
const ARENA_RIGHT = 23 * TILE;

const fresh = (seed = 1): World => createWorld(parseLevel(LEVEL), seed, FIXED);
const centreX = (r: Rect): number => r.x + (r.w >> 1);
const types = (events: SimEvent[]): SimEventType[] => events.map((e) => e.type);
const ofKind = (w: World, kind: ProjectileKind): Projectile[] => w.projectiles.filter((p) => p.kind === kind);
const gateTiles = (map: TileMap): number[] => GATE_COLUMNS.flatMap((tx) => GATE_ROWS.map((ty) => tileAt(map, tx, ty)));

function bossOf(w: World): Boss {
  if (w.boss === null) throw new Error('The level has no boss');
  return w.boss;
}

/** One tick; with `safe`, the hero cannot be hurt. Returns the tick's events. */
function tick(w: World, input = 0, safe = true): SimEvent[] {
  step(w, input);
  // The fight's timings are counted in plain ticks; the hit stop has its own tests (hitstop.test.ts).
  w.hitStop = 0;
  if (safe) w.hero.invuln = 99;
  return w.events;
}

/** Ticks until `done` holds after a tick. Returns the ticks taken; throws after `max`. */
function runUntil(w: World, done: (events: SimEvent[]) => boolean, max: number, input = 0, safe = true): number {
  for (let i = 1; i <= max; i++) if (done(tick(w, input, safe))) return i;
  throw new Error(`Condition not met within ${max} ticks`);
}

/** Walks the hero right from the start until the boss wakes. */
function enterArena(w: World): void {
  runUntil(w, () => bossOf(w).state !== 'dormant', 300, A.Right);
}

/** Enters the arena and waits out the intro: the boss has just become idle. */
function startFight(w: World): void {
  enterArena(w);
  runUntil(w, () => bossOf(w).state === 'idle', BOSS_INTRO + 1);
}

/** Puts the standing hero left of the boss at exactly the distance it keeps, so it stays where it is. */
function faceBoss(w: World): void {
  const h = w.hero.body;
  h.x = bossOf(w).body.x - px(48) - h.w;
}

/** A hero projectile resting in flight at (x, y), size in world pixels. */
function heroShot(w: World, kind: ProjectileKind, x: number, y: number, wPx: number, hPx: number): Projectile {
  const p: Projectile = {
    id: w.nextId++,
    kind,
    body: { x, y, w: px(wPx), h: px(hPx), vx: 0, vy: 0, onGround: false, onLadder: false },
    dir: 1,
    state: 'fly',
    timer: 0,
    owner: 'hero',
    volley: 0,
    hits: [],
  };
  w.projectiles.push(p);
  return p;
}

/** Puts a resting spear on the weak spot and plays one tick. Returns the tick's events. */
function hitWeakSpot(w: World): SimEvent[] {
  const weak = weakSpot(bossOf(w));
  heroShot(w, 'spear', weak.x, weak.y + px(6), 16, 3);
  return tick(w);
}

/** Plays `n` ticks; lists each state change and slam strike as "<ticks since the start> <what>". */
function trace(w: World, n: number): string[] {
  const out: string[] = [];
  const t0 = w.tick;
  let last = bossOf(w).state;
  for (let i = 0; i < n; i++) {
    const events = tick(w);
    if (types(events).includes('bossSlam')) out.push(`${w.tick - t0} strike`);
    const state = bossOf(w).state;
    if (state !== last) out.push(`${w.tick - t0} ${state}`);
    last = state;
  }
  return out;
}

/** Hits the boss 11 times in a row: phase 2 at 9 HP, staggered by the 10th hit. Waits out the stagger. */
function enterPhase2(w: World): void {
  startFight(w);
  faceBoss(w);
  for (let i = 0; i < 10; i++) hitWeakSpot(w);
  expect(bossOf(w).hp).toBe(10);
  expect(bossOf(w).phase).toBe(1);
  hitWeakSpot(w);
  expect(bossOf(w).hp).toBe(9);
  expect(bossOf(w).phase).toBe(2);
  runUntil(w, () => bossOf(w).state === 'idle', 30);
}

function enemyShard(w: World, x: number, y: number): void {
  w.projectiles.push({
    id: w.nextId++,
    kind: 'shard',
    body: { x, y, w: px(6), h: px(6), vx: 0, vy: 0, onGround: false, onLadder: false },
    dir: 1,
    state: 'fly',
    timer: 0,
    owner: 'enemy',
    volley: 0,
    hits: [],
  });
}

describe('the Bell Warden', () => {
  it('waits dormant at W until the hero centre crosses the L column', () => {
    const w = fresh();
    const b = bossOf(w);
    expect(b.state).toBe('dormant');
    expect(b.hp).toBe(BOSS_HP);
    expect([b.body.w, b.body.h]).toEqual([px(40), px(96)]);
    expect(b.body.y + b.body.h).toBe(FLOOR);
    expect(centreX(b.body)).toBe(20 * TILE + (TILE >> 1));
    const x0 = b.body.x;
    for (let i = 0; i < 300 && b.state === 'dormant'; i++) {
      expect(centreX(w.hero.body)).toBeLessThan(LOCK_X);
      tick(w, A.Right);
    }
    expect(b.state).toBe('intro');
    expect(b.body.x).toBe(x0);
    // It woke in the very tick the centre reached the column.
    expect(centreX(w.hero.body)).toBeGreaterThanOrEqual(LOCK_X);
    expect(centreX(w.hero.body) - WALK).toBeLessThan(LOCK_X);
  });

  it('has a 16x16 px weak spot, centred 42 px below its top', () => {
    const b = bossOf(fresh());
    expect(weakSpot(b)).toEqual({ x: b.body.x + px(12), y: b.body.y + px(34), w: px(16), h: px(16) });
  });

  it('closes the gates in the world tiles on the lock, leaving the shared level open', () => {
    const level = parseLevel(LEVEL);
    const w = createWorld(level, 1, FIXED);
    expect(gateTiles(w.map).every((t) => t === T.Empty)).toBe(true);
    enterArena(w);
    expect(bossOf(w).locked).toBe(true);
    expect(gateTiles(w.map).every((t) => t === T.Solid)).toBe(true);
    expect(gateTiles(level).every((t) => t === T.Empty)).toBe(true);
    expect(gateTiles(createWorld(level, 1, FIXED).map).every((t) => t === T.Empty)).toBe(true);
    // The way back out is shut.
    let minX = w.hero.body.x;
    for (let i = 0; i < 400; i++) {
      tick(w, A.Left);
      minX = Math.min(minX, w.hero.body.x);
    }
    expect(minX).toBe(ARENA_LEFT);
  });

  it('ignores the hero input during the intro; held buttons are no new press afterwards', () => {
    const w = fresh();
    enterArena(w);
    const x0 = w.hero.body.x;
    const held = A.Right | A.Jump | A.Throw;
    for (let i = 0; i < BOSS_INTRO; i++) {
      tick(w, held);
      expect(w.hero.body.x).toBe(x0);
      expect(w.hero.state).toBe('stand');
      expect(w.projectiles).toEqual([]);
    }
    expect(bossOf(w).state).toBe('idle');
    tick(w, held);
    expect(w.hero.body.x).toBe(x0 + WALK);
    expect(w.hero.state).toBe('walk');
    expect(w.projectiles).toEqual([]);
    tick(w, A.Jump);
    expect(w.hero.state).toBe('stand');
    tick(w, 0);
    tick(w, A.Jump);
    expect(w.hero.state).toBe('jump');
  });

  it('fires the intro events at intro ticks 0, 40 and 120, and is idle after 150', () => {
    const w = fresh();
    const seen: [number, number][] = [];
    runUntil(
      w,
      (events) => {
        for (const e of events) if (e.type === 'bossIntro') seen.push([w.tick, e.data]);
        return bossOf(w).state === 'idle';
      },
      600,
      A.Right,
    );
    const t0 = seen[0][0];
    expect(seen).toEqual([
      [t0, 0],
      [t0 + 40, 1],
      [t0 + 120, 2],
    ]);
    expect(w.tick).toBe(t0 + BOSS_INTRO);
  });

  it('cycles idle 50, slam (windup 40, recovery 30), idle 50, shards (recovery 30) in phase 1', () => {
    const w = fresh();
    startFight(w);
    faceBoss(w);
    expect(trace(w, 260)).toEqual(['50 slam', '90 strike', '120 idle', '170 shards', '200 idle', '250 slam']);
  });

  it('emits bossWindup in the tick the slam windup starts', () => {
    const w = fresh();
    startFight(w);
    faceBoss(w);
    expect(runUntil(w, (events) => types(events).includes('bossWindup'), 100)).toBe(50);
    expect(bossOf(w).state).toBe('slam');
    expect(bossOf(w).timer).toBe(0);
  });

  it('walks towards the hero while idle, keeping 48 px away', () => {
    const w = fresh();
    startFight(w);
    const b = bossOf(w);
    const x0 = b.body.x;
    tick(w);
    expect(b.body.x).toBe(x0 - 128);
    const gap = (): number => b.body.x - (w.hero.body.x + w.hero.body.w);
    let minGap = gap();
    for (let i = 0; i < 600; i++) {
      tick(w);
      minGap = Math.min(minGap, gap());
    }
    expect(minGap).toBe(px(48));
    expect(gap()).toBe(px(48));
  });

  it('never walks out of the arena', () => {
    const w = fresh();
    startFight(w);
    const b = bossOf(w);
    // The hero outside, beyond the left gate.
    w.hero.body.x = 3 * TILE;
    let minX = b.body.x;
    for (let i = 0; i < 800; i++) {
      tick(w);
      minX = Math.min(minX, b.body.x);
    }
    expect(minX).toBe(ARENA_LEFT);
  });

  it('hurts the hero on contact', () => {
    const w = fresh();
    startFight(w);
    w.hero.body.x = bossOf(w).body.x + px(4);
    w.hero.invuln = 0;
    expect(types(tick(w, 0, false))).toContain('armourBreak');
  });

  describe('slam', () => {
    it('sends two shockwaves both ways along the floor; they are gone at the gates', () => {
      const w = fresh();
      startFight(w);
      const b = bossOf(w);
      runUntil(w, (events) => types(events).includes('bossSlam'), 200);
      const waves = ofKind(w, 'shockwave').sort((p, q) => p.body.vx - q.body.vx);
      expect(waves.map((p) => p.body.vx)).toEqual([-768, 768]);
      for (const p of waves) {
        expect(p.owner).toBe('enemy');
        expect([p.body.w, p.body.h]).toEqual([px(16), px(10)]);
        expect(p.body.y + p.body.h).toBe(FLOOR);
      }
      expect(waves[0].body.x + waves[0].body.w).toBe(b.body.x);
      expect(waves[1].body.x).toBe(b.body.x + b.body.w);
      const [lx, rx] = [waves[0].body.x, waves[1].body.x];
      tick(w);
      expect(waves[0].body.x).toBe(lx - 768);
      expect(waves[1].body.x).toBe(rx + 768);
      expect(waves.every((p) => p.body.y + p.body.h === FLOOR)).toBe(true);
      runUntil(
        w,
        () => {
          for (const p of ofKind(w, 'shockwave')) {
            expect(p.body.x).toBeGreaterThanOrEqual(ARENA_LEFT);
            expect(p.body.x + p.body.w).toBeLessThanOrEqual(ARENA_RIGHT);
          }
          return ofKind(w, 'shockwave').length === 0;
        },
        100,
      );
    });

    it('hurts a hero standing in the way of a shockwave', () => {
      const w = fresh();
      startFight(w);
      w.hero.invuln = 0;
      let slammed = false;
      runUntil(
        w,
        (events) => {
          slammed ||= types(events).includes('bossSlam');
          return types(events).includes('armourBreak');
        },
        300,
        0,
        false,
      );
      expect(slammed).toBe(true);
      expect(ofKind(w, 'shockwave').some((p) => overlaps(p.body, w.hero.body))).toBe(true);
    });

    it('passes under a hero who jumps over it', () => {
      const w = fresh();
      startFight(w);
      w.hero.invuln = 0;
      let slammed = false;
      let jumped = false;
      const hurt: SimEvent[] = [];
      for (let i = 0; i < 300 && !(slammed && ofKind(w, 'shockwave').length === 0); i++) {
        const wave = ofKind(w, 'shockwave').find((p) => p.body.vx < 0);
        const gap = wave ? wave.body.x - (w.hero.body.x + w.hero.body.w) : Infinity;
        const jump: boolean = !jumped && gap <= px(24);
        jumped ||= jump;
        const events = tick(w, jump ? A.Jump : 0, false);
        slammed ||= types(events).includes('bossSlam');
        hurt.push(...events.filter((e) => e.type === 'hit'));
      }
      expect(slammed).toBe(true);
      expect(jumped).toBe(true);
      expect(hurt).toEqual([]);
      expect(w.hero.armour).toBe(1);
    });
  });

  describe('shards', () => {
    it('throws three shards towards the hero on the left, falling with gravity until they land', () => {
      const w = fresh();
      startFight(w);
      faceBoss(w);
      const b = bossOf(w);
      expect(runUntil(w, () => ofKind(w, 'shard').length > 0, 300)).toBe(170);
      const shards = ofKind(w, 'shard');
      expect(shards.map((p) => p.body.vx).sort((p, q) => p - q)).toEqual([-896, -640, -384]);
      for (const p of shards) {
        expect(p.owner).toBe('enemy');
        expect(p.body.vy).toBe(-1024);
        expect([p.body.w, p.body.h]).toEqual([px(6), px(6)]);
        expect(centreX(p.body)).toBe(centreX(b.body));
      }
      tick(w);
      expect(shards.every((p) => p.body.vy === -1024 + GRAVITY)).toBe(true);
      runUntil(w, () => ofKind(w, 'shard').length === 0, 120);
    });

    it('hurts the hero it touches and is gone', () => {
      const w = fresh();
      startFight(w);
      faceBoss(w);
      w.hero.invuln = 0;
      const h = w.hero.body;
      enemyShard(w, h.x + px(3), h.y + px(4));
      const events = types(tick(w, 0, false));
      expect(events).toContain('hit');
      expect(events).toContain('armourBreak');
      expect(ofKind(w, 'shard')).toEqual([]);
    });

    it('throws them the other way when the hero is on the right', () => {
      const w = fresh();
      startFight(w);
      const b = bossOf(w);
      w.hero.body.x = b.body.x + b.body.w + px(4);
      runUntil(w, () => ofKind(w, 'shard').length > 0, 300);
      expect(ofKind(w, 'shard').map((p) => p.body.vx).sort((p, q) => p - q)).toEqual([384, 640, 896]);
    });
  });

  describe('hits', () => {
    it('takes 1 damage and flashes when a spear hits the weak spot', () => {
      const w = fresh();
      startFight(w);
      faceBoss(w);
      const b = bossOf(w);
      const events = hitWeakSpot(w);
      expect(events.filter((e) => e.type === 'bossHit').map((e) => e.data)).toEqual([BOSS_HP - 1]);
      expect(b.hp).toBe(BOSS_HP - 1);
      expect(b.flash).toBe(HIT_FLASH_TICKS);
      expect(ofKind(w, 'spear')).toEqual([]);
      tick(w);
      expect(b.flash).toBe(HIT_FLASH_TICKS - 1);
    });

    /**
     * A real throw: the hero stands `gap` px left of the boss, facing it, and throws `weapon` in jump
     * tick `throwAt` (standing when null). Returns the first boss hit or block.
     */
    function realThrow(weapon: WeaponKind, throwAt: number | null, gap = 48): SimEventType[] {
      const w = fresh();
      startFight(w);
      w.weapon = weapon;
      const h = w.hero.body;
      h.x = bossOf(w).body.x - px(gap) - h.w;
      const out: SimEventType[] = [];
      const judged = (events: SimEvent[]): void => {
        out.push(...types(events).filter((e) => e === 'bossHit' || e === 'bossBlock'));
      };
      judged(tick(w, throwAt === null ? A.Throw : A.Jump));
      for (let t = 1; t < 90 && out.length === 0; t++) judged(tick(w, t === throwAt ? A.Throw : 0));
      return out;
    }

    it('takes a hit from a spear thrown from a jump at the weak spot height, through the edge of the body', () => {
      // Thrown in jump tick 12 the spear flies about 33 px above the hero's standing height.
      expect(realThrow('spear', 12)).toEqual(['bossHit']);
    });

    it('takes a hit from knives thrown from a jump', () => {
      // One knife of the fan hits the weak spot; the other two skip the boss it has already hit.
      expect(realThrow('knives', 12)).toEqual(['bossHit']);
    });

    it('takes exactly one hit from a fan of knives at the weak spot, however many knives reach it', () => {
      const w = fresh();
      startFight(w);
      faceBoss(w);
      const b = bossOf(w);
      const weak = weakSpot(b);
      // Three knives of one fan resting on the weak spot, with their full range left.
      const fan = [0, 1, 2].map((i) => heroShot(w, 'knives', weak.x + px(2 * i), weak.y + px(4 + 3 * i), 10, 3));
      for (const p of fan) {
        p.volley = fan[0].id;
        p.timer = KNIFE_LIFE;
      }
      const events: SimEvent[] = [];
      for (let i = 0; i < 5; i++) events.push(...tick(w));
      expect(events.filter((e) => e.type === 'bossHit').map((e) => e.data)).toEqual([BOSS_HP - 1]);
      expect(events.filter((e) => e.type === 'bossBlock')).toEqual([]);
      expect(b.hp).toBe(BOSS_HP - 1);
      // The two that skipped the boss are still there.
      expect(ofKind(w, 'knives')).toHaveLength(2);
    });

    it('takes a hit from a sickle thrown from the ground at a middle distance, rising diagonally through the weak spot height', () => {
      expect(realThrow('sickle', null, 48)).toEqual(['bossHit']);
    });

    it('blocks a spear thrown from the ground or early in a jump, below the weak spot height', () => {
      expect(realThrow('spear', null)).toEqual(['bossBlock']);
      expect(realThrow('spear', 1)).toEqual(['bossBlock']);
    });

    it('blocks hits anywhere else on the body; the projectile is gone', () => {
      const w = fresh();
      startFight(w);
      faceBoss(w);
      const b = bossOf(w);
      heroShot(w, 'spear', b.body.x + px(12), b.body.y + px(70), 16, 3);
      let events = types(tick(w));
      expect(events).toContain('bossBlock');
      expect(events).not.toContain('bossHit');
      expect(ofKind(w, 'spear')).toEqual([]);
      heroShot(w, 'sickle', b.body.x + px(2), b.body.y + px(60), 10, 10);
      events = types(tick(w));
      expect(events).toContain('bossBlock');
      expect(ofKind(w, 'sickle')).toEqual([]);
      expect(b.hp).toBe(BOSS_HP);
    });

    it('ignores projectiles before the fight and during the intro', () => {
      const w = fresh();
      const b = bossOf(w);
      const weak = weakSpot(b);
      // The hero stands within the throw range of the weak spot, so the spear stays in play.
      w.hero.body.x = weak.x - px(180);
      w.hero.body.y = weak.y + px(6) - w.hero.body.h;
      const spear = heroShot(w, 'spear', weak.x, weak.y + px(6), 16, 3);
      expect(types(tick(w)).filter((t) => t.startsWith('boss'))).toEqual([]);
      expect(w.projectiles).toEqual([spear]);
      expect(bossOf(w).hp).toBe(BOSS_HP);
      w.projectiles = [];
      enterArena(w);
      heroShot(w, 'spear', weak.x, weak.y + px(6), 16, 3);
      expect(types(tick(w)).filter((t) => t.startsWith('boss'))).toEqual([]);
      expect(ofKind(w, 'spear')).toHaveLength(1);
      expect(b.hp).toBe(BOSS_HP);
    });

    it('takes one hit from a piercing sickle, which flies on', () => {
      const w = fresh();
      startFight(w);
      faceBoss(w);
      const b = bossOf(w);
      const weak = weakSpot(b);
      const sickle = heroShot(w, 'sickle', weak.x + px(3), weak.y + px(3), 10, 10);
      const hits: SimEvent[] = [];
      for (let i = 0; i < 4; i++) hits.push(...tick(w).filter((e) => e.type === 'bossHit'));
      expect(hits).toHaveLength(1);
      expect(b.hp).toBe(BOSS_HP - 1);
      expect(w.projectiles).toContain(sickle);
      expect(sickle.hits).toEqual([b.id]);
    });

    it('takes no damage from fire, which always burns on the floor, far below the weak spot', () => {
      const w = fresh();
      startFight(w);
      faceBoss(w);
      const b = bossOf(w);
      // Fire at the boss's feet, as a flask leaves it: 24x10 px on the floor.
      const fire = heroShot(w, 'flask', b.body.x + px(8), FLOOR - px(10), 24, 10);
      fire.state = 'burn';
      fire.timer = FLASK_BURN;
      expect(fire.body.y).toBeGreaterThan(weakSpot(b).y + weakSpot(b).h);
      const events: SimEventType[] = [];
      for (let i = 1; i <= FLASK_BURN; i++) events.push(...types(tick(w)));
      expect(events).not.toContain('bossHit');
      expect(events).not.toContain('bossBlock');
      expect(b.hp).toBe(BOSS_HP);
    });

    it('staggers for 30 ticks without attacking on every 5th hit', () => {
      const w = fresh();
      startFight(w);
      faceBoss(w);
      const b = bossOf(w);
      for (let i = 0; i < 4; i++) {
        hitWeakSpot(w);
        expect(b.state).toBe('idle');
      }
      hitWeakSpot(w);
      expect(b.hp).toBe(BOSS_HP - 5);
      expect(b.state).toBe('stagger');
      for (let i = 1; i < 30; i++) {
        tick(w);
        expect(b.state).toBe('stagger');
        expect(w.projectiles.filter((p) => p.owner === 'enemy')).toEqual([]);
      }
      tick(w);
      expect(b.state).toBe('idle');
    });
  });

  describe('phase 2', () => {
    it('starts below half HP and shortens every wait and windup to 3/4', () => {
      const w = fresh();
      enterPhase2(w);
      expect(trace(w, 150)).toEqual(['37 slam', '67 strike', '89 idle', '126 shards', '148 idle']);
    });

    it('adds a summon of two Bellbats at the arena upper corners every second cycle', () => {
      const w = fresh();
      enterPhase2(w);
      const actions: string[] = [];
      let last = bossOf(w).state;
      let firstSummon: [number, number, string][] | null = null;
      for (let i = 0; i < 800; i++) {
        tick(w);
        const state = bossOf(w).state;
        if (state !== last && state !== 'idle') actions.push(state);
        if (state === 'summon' && last !== 'summon' && firstSummon === null) {
          firstSummon = w.enemies.map((e) => [e.body.x, e.body.y, e.state]);
        }
        last = state;
      }
      expect(actions.slice(0, 10)).toEqual([
        'slam',
        'shards',
        'slam',
        'shards',
        'summon',
        'slam',
        'shards',
        'slam',
        'shards',
        'summon',
      ]);
      expect(firstSummon).toEqual([
        [9 * TILE + px(2), 6 * TILE, 'pass'],
        [22 * TILE + px(2), 6 * TILE, 'pass'],
      ]);
    });

    it('sends the summoned Bellbats on one pass towards the hero side at the summon, then removes them', () => {
      const w = fresh();
      enterPhase2(w);
      runUntil(w, () => bossOf(w).state === 'summon', 800);
      const bats = w.enemies.filter((e) => e.kind === 'bellbat');
      expect(bats.map((e) => [e.state, e.dir])).toEqual([
        ['pass', 1],
        ['pass', -1],
      ]);
      // The hero moves to the far right; the bats keep their direction and swing on.
      w.hero.body.x = 21 * TILE;
      const ys = new Set<number>();
      let ticks = 0;
      while (bats.some((e) => w.enemies.includes(e))) {
        const xs = bats.map((e) => e.body.x);
        tick(w);
        ticks++;
        bats.forEach((e, i) => {
          if (!w.enemies.includes(e)) return;
          expect(e.body.x - xs[i]).toBe(e.dir * 384);
          ys.add(e.body.y);
        });
        expect(ticks).toBeLessThan(200);
      }
      expect(ys.size).toBeGreaterThan(10);
      // Gone once the whole body has left the arena: each after crossing it.
      expect(bats[0].body.x).toBeGreaterThanOrEqual(ARENA_RIGHT);
      expect(bats[1].body.x + bats[1].body.w).toBeLessThanOrEqual(ARENA_LEFT);
    });

    it('skips the summon while summoned Bellbats are still alive', () => {
      const w = fresh();
      enterPhase2(w);
      // The second slam of phase 2 is in the cycle that ends with a summon.
      let slams = 0;
      runUntil(w, (events) => types(events).includes('bossWindup') && ++slams === 2, 600);
      const bat = createBellbat(w.nextId++, 9, 6, -1);
      bat.state = 'pass';
      w.enemies.push(bat);
      const actions: string[] = [];
      let last = bossOf(w).state;
      for (let i = 0; i < 200; i++) {
        tick(w);
        bat.body.x = 10 * TILE; // keeps it inside the arena
        const state = bossOf(w).state;
        if (state !== last && state !== 'idle') actions.push(state);
        last = state;
      }
      expect(actions).toEqual(['shards', 'slam']);
      expect(w.enemies.filter((e) => e.kind === 'bellbat')).toEqual([bat]);
    });
  });

  it('dies at 0 HP: clears enemies and their projectiles, harmless while dying, won after 180 ticks', () => {
    const w = fresh();
    startFight(w);
    faceBoss(w);
    const b = bossOf(w);
    b.hp = 1;
    w.enemies.push(createBellbat(w.nextId++, 12, 3, -1));
    enemyShard(w, 12 * TILE, 2 * TILE);
    const events = hitWeakSpot(w).filter((e) => e.type.startsWith('boss'));
    expect(events.map((e) => `${e.type}:${e.data}`)).toEqual(['bossHit:0', 'bossDie:0']);
    expect(b.state).toBe('dying');
    expect(w.enemies).toEqual([]);
    expect(w.projectiles.filter((p) => p.owner === 'enemy')).toEqual([]);
    w.hero.body.x = b.body.x;
    w.hero.invuln = 0;
    for (let i = 1; i < 180; i++) {
      tick(w, 0, false);
      expect(w.mode).toBe('play');
    }
    expect(w.hero.armour).toBe(1);
    const last = tick(w, 0, false);
    expect(w.mode).toBe('won');
    expect(b.state).toBe('dead');
    expect(types(last)).toContain('levelEnd');
  });

  it('cannot hurt the hero and pauses the Hollow spawners while dying', () => {
    // A spawner inside the arena, ready to spawn in the next tick.
    const level = parseLevel(LEVEL.replace('#.P..S..G.L.........W', '#.P..S..G.L.h.......W'));
    const w = createWorld(level, 1, FIXED);
    startFight(w);
    faceBoss(w);
    const b = bossOf(w);
    b.hp = 1;
    hitWeakSpot(w);
    expect(b.state).toBe('dying');
    Object.assign(w.spawners[0], { cooldown: 1, spawned: 0, alive: 0 });
    const bat = createBellbat(w.nextId++, 0, 0, -1);
    bat.state = 'swoop';
    w.enemies.push(bat);
    w.hero.invuln = 0;
    const seen: SimEventType[] = [];
    for (let i = 1; i < 180; i++) {
      Object.assign(bat.body, { x: w.hero.body.x, y: w.hero.body.y });
      bat.originY = w.hero.body.y;
      seen.push(...types(tick(w, 0, false)));
    }
    expect(seen).not.toContain('hit');
    expect(seen).not.toContain('enemySpawn');
    expect(w.hero.armour).toBe(1);
    tick(w, 0, false);
    expect(w.mode).toBe('won');
  });

  it('continues after a game over in the arena like a respawn: checkpoint, open gates, a fresh dormant boss', () => {
    const w = fresh();
    startFight(w);
    const b = bossOf(w);
    b.hp = 12;
    w.lives = 1;
    w.hero.armour = 0;
    w.hero.invuln = 0;
    w.hero.body.x = b.body.x + px(4);
    tick(w, 0, false);
    runUntil(w, () => w.mode === 'gameover', DEATH_TICKS);
    expect(gateTiles(w.map).every((t) => t === T.Solid)).toBe(true);
    continueGame(w);
    expect(w.mode).toBe('play');
    expect(w.lives).toBe(START_LIVES);
    expect(centreX(w.hero.body)).toBe(5 * TILE + (TILE >> 1));
    const again = bossOf(w);
    expect(again.state).toBe('dormant');
    expect(again.hp).toBe(BOSS_HP);
    expect(again.locked).toBe(false);
    expect(gateTiles(w.map).every((t) => t === T.Empty)).toBe(true);
    expect(w.projectiles).toEqual([]);
    expect(w.enemies).toEqual([]);
  });

  it('resets when the hero dies in the fight: checkpoint, open gates, a fresh dormant boss', () => {
    const w = fresh();
    startFight(w);
    const b = bossOf(w);
    b.hp = 12;
    w.enemies.push(createBellbat(w.nextId++, 12, 3, -1));
    enemyShard(w, 12 * TILE, 2 * TILE);
    w.hero.armour = 0;
    w.hero.invuln = 0;
    w.hero.body.x = b.body.x + px(4);
    tick(w, 0, false);
    expect(w.mode).toBe('dying');
    runUntil(w, () => w.mode === 'play', DEATH_TICKS);
    expect(w.lives).toBe(START_LIVES - 1);
    expect(centreX(w.hero.body)).toBe(5 * TILE + (TILE >> 1));
    const fresh2 = bossOf(w);
    expect(fresh2.state).toBe('dormant');
    expect(fresh2.hp).toBe(BOSS_HP);
    expect(fresh2.locked).toBe(false);
    expect(centreX(fresh2.body)).toBe(20 * TILE + (TILE >> 1));
    expect(gateTiles(w.map).every((t) => t === T.Empty)).toBe(true);
    expect(w.projectiles).toEqual([]);
    expect(w.enemies).toEqual([]);
    enterArena(w);
    expect(bossOf(w).state).toBe('intro');
  });

  it('gives the same hash sequence for the same seed and inputs', () => {
    const script = (t: number): number =>
      t < 120
        ? A.Right
        : (t % 90 < 45 ? A.Left : A.Right) | (t % 37 === 0 ? A.Jump : 0) | (t % 29 === 0 ? A.Throw : 0);
    const run = (seed: number): { hashes: number[]; slams: number } => {
      const w = fresh(seed);
      const hashes: number[] = [];
      let slams = 0;
      for (let t = 0; t < 1200; t++) {
        step(w, script(t));
        hashes.push(hashWorld(w));
        slams += types(w.events).filter((e) => e === 'bossSlam').length;
      }
      return { hashes, slams };
    };
    const a = run(3);
    expect(a.slams).toBeGreaterThan(0);
    expect(run(3)).toEqual(a);
  });

  it('includes the boss and the gate lock in the world hash', () => {
    const a = fresh();
    const b = fresh();
    expect(hashWorld(a)).toBe(hashWorld(b));
    bossOf(b).timer++;
    expect(hashWorld(b)).not.toBe(hashWorld(a));
    bossOf(b).timer--;
    bossOf(b).locked = true;
    expect(hashWorld(b)).not.toBe(hashWorld(a));
  });
});
