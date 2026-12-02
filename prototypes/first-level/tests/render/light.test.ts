import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { levelDecor } from '../../src/render/decor';
import type { Renderer } from '../../src/render/gl';
import { drawDarkness } from '../../src/render/world-draw';
import {
  ambientLight,
  collectLights,
  darkRooms,
  flickerNoise,
  roomLit,
  LIGHT_SOURCES,
  SPARK_TICKS,
  WEAK_SPOT_HEIGHT,
  ZONE_AMBIENT,
  zoneAmbient,
  type Light,
  type LightDecor,
  type RecentEvent,
} from '../../src/render/light';
import { captureDrawState, entityShift, lerpDrawState, SNAP_DISTANCE, type DrawState } from '../../src/render/snapshot';
import { AUTO_MAX_INTERVAL_MS, AUTO_PAUSE_MS, AUTO_SETTLE_MS, AUTO_WINDOW_MS, AutoQuality, type Quality, percentile, qualityParam } from '../../src/render/quality';
import { SUB } from '../../src/sim/fixed';
import { parseLevel, T, type Level } from '../../src/sim/level';
import type { Projectile } from '../../src/sim/projectiles';
import { CENSER_CLOSING, CENSER_OPENING, FLASK_BURN } from '../../src/sim/tuning';
import { createWorld, type World } from '../../src/sim/world';

/** A shrine with a Censer, the hero and the Bell Warden (dormant). */
const LEVEL = parseLevel(
  [
    'name: lights',
    'zones: shrine:0',
    '---',
    ...Array.from({ length: 9 }, () => '#'.padEnd(39, '.') + '#'),
    '#.P......c..........L.......W..........#',
    '#'.repeat(40),
  ].join('\n'),
);

/** The camera, which the lights do not read. */
const CAM = { x: 0, y: 0 };

function world(): World {
  return createWorld(LEVEL, 1, { jumpMode: 'fixed' });
}

/** Projectile ids for the fixtures, unique as `World.nextId` makes them. */
let fixtureId = 1000;

/** A projectile with its body at (x, y), w x h world px. */
function projectile(kind: Projectile['kind'], state: Projectile['state'], x: number, y: number, w: number, h: number, timer = 0): Projectile {
  return {
    id: fixtureId++,
    kind,
    body: { x: x * SUB, y: y * SUB, w: w * SUB, h: h * SUB, vx: 0, vy: 0, onGround: false, onLadder: false },
    dir: 1,
    state,
    timer,
    owner: kind === 'ember' ? 'enemy' : 'hero',
    volley: 0,
    hits: [],
  };
}

function lightAt(lights: Light[], x: number, y: number): Light | undefined {
  return lights.find((l) => l.x === x && l.y === y);
}

/** The light matches a source: radius, colour, flicker, and an intensity the flicker can reach. */
function expectSource(l: Light | undefined, source: keyof typeof LIGHT_SOURCES, scale = 1): void {
  const s = LIGHT_SOURCES[source];
  expect(l, source).toBeDefined();
  expect(l!.radius, source).toBe(s.radius);
  expect(l!.color, source).toBe(s.color);
  expect(l!.flicker, source).toBe(s.flicker);
  expect(l!.intensity, source).toBeLessThanOrEqual(s.intensity * scale + 1e-9);
  expect(l!.intensity, source).toBeGreaterThanOrEqual(s.intensity * scale * (1 - s.flicker) - 1e-9);
}

describe('collectLights', () => {
  it('returns the expected lights for a known world state', () => {
    const w = world();
    const censer = w.enemies.find((e) => e.kind === 'censer')!;
    censer.state = 'open';
    w.projectiles = [
      projectile('flask', 'fly', 100, 60, 6, 6),
      projectile('flask', 'burn', 200, 150, 24, 10, FLASK_BURN),
      projectile('ember', 'fly', 300, 80, 6, 6),
      projectile('knives', 'fly', 120, 100, 8, 2),
    ];
    const decor: LightDecor[] = [
      { kind: 'torch', x: 40, y: 120 },
      { kind: 'candle', x: 56, y: 150 },
      { kind: 'grave', x: 72, y: 150 },
    ];
    const tick = 500;
    const events: RecentEvent[] = [
      { type: 'spearStick', x: 400 * SUB, y: 120 * SUB, data: 0, tick: tick - 2 },
      { type: 'land', x: 30 * SUB, y: 160 * SUB, data: 0, tick },
    ];
    w.tick = tick;
    const lights = collectLights(w, w.level, decor, events, tick);

    expectSource(lightAt(lights, 40, 120), 'torch');
    expectSource(lightAt(lights, 56, 150), 'candle');
    // The flying flask at its centre; the fire above the middle of its flames.
    expectSource(lightAt(lights, 103, 63), 'flask');
    expectSource(lightAt(lights, 212, 152), 'fire');
    expectSource(lightAt(lights, 303, 83), 'ember');
    // The Censer at its top centre, where the embers leave it.
    const cb = censer.body;
    expectSource(lightAt(lights, (cb.x + cb.w / 2) / SUB, cb.y / SUB + 4), 'censer');
    // The Warden's core, where the art has it.
    const bb = w.boss!.body;
    expectSource(lightAt(lights, (bb.x + bb.w / 2) / SUB, (bb.y + bb.h) / SUB - WEAK_SPOT_HEIGHT), 'weakSpot');
    // The spear's sparks, two ticks after it stuck: fading.
    const spark = lightAt(lights, 400, 121);
    expect(spark).toBeDefined();
    expect(spark!.radius).toBe(LIGHT_SOURCES.spark.radius);
    expect(spark!.intensity).toBeLessThan(LIGHT_SOURCES.spark.intensity);
    expect(spark!.intensity).toBeGreaterThan(0);
    // Nothing else: no light for the knives, the gravestone or the landing.
    expect(lights).toHaveLength(8);
  });

  it('lights the Censer only while it opens, is open or closes', () => {
    const w = world();
    const censer = w.enemies.find((e) => e.kind === 'censer')!;
    const count = (): number => collectLights(w, w.level, [], [], w.tick).filter((l) => l.color === LIGHT_SOURCES.censer.color).length;
    censer.state = 'closed';
    expect(count()).toBe(0);
    for (const state of ['opening', 'open', 'closing']) {
      censer.state = state;
      censer.timer = 10;
      expect(count(), state).toBe(1);
    }
  });

  it('ramps the Censer up from dark while it opens and down to dark while it closes', () => {
    const w = world();
    w.boss = null;
    const censer = w.enemies.find((e) => e.kind === 'censer')!;
    // The same tick and Censer each time, so the same flicker: the ramp alone changes the light.
    const at = (state: string, timer: number): number => {
      censer.state = state;
      censer.timer = timer;
      return collectLights(w, w.level, [], [], w.tick).find((l) => l.color === LIGHT_SOURCES.censer.color)?.intensity ?? 0;
    };
    const open = at('open', 30);
    expect(open).toBeGreaterThan(0);
    // `opening` runs its timer down from CENSER_OPENING to 1, `closing` from CENSER_CLOSING to 1.
    expect(at('opening', CENSER_OPENING)).toBe(0);
    expect(at('opening', 1)).toBeCloseTo(open * (1 - 1 / CENSER_OPENING));
    expect(at('closing', CENSER_CLOSING)).toBeCloseTo(open);
    expect(at('closing', 1)).toBeCloseTo(open / CENSER_CLOSING);
  });

  it('keeps the weak spot lit until the boss is dead, fading while it dies', () => {
    const w = world();
    const b = w.boss!;
    const core = (): Light | undefined => collectLights(w, w.level, [], [], w.tick).find((l) => l.color === LIGHT_SOURCES.weakSpot.color);
    expect(core()).toBeDefined();
    b.state = 'dying';
    b.timer = 0;
    const early = core()!.intensity;
    b.timer = 150;
    expect(core()!.intensity).toBeLessThan(early);
    b.state = 'dead';
    expect(core()).toBeUndefined();
  });

  it('gives a spear spark light for SPARK_TICKS ticks, fading', () => {
    const w = world();
    w.boss = null;
    w.enemies = [];
    const stick: RecentEvent = { type: 'spearStick', x: 160 * SUB, y: 100 * SUB, data: 0, tick: 50 };
    const levels: number[] = [];
    for (let t = 50; t < 50 + SPARK_TICKS + 3; t++) {
      const lights = collectLights(w, w.level, [], [stick], t);
      levels.push(lights.length === 0 ? 0 : lights[0].intensity);
    }
    for (let i = 1; i < SPARK_TICKS; i++) expect(levels[i]).toBeLessThan(levels[i - 1]);
    expect(levels[SPARK_TICKS - 1]).toBeGreaterThan(0);
    expect(levels.slice(SPARK_TICKS)).toEqual([0, 0, 0]);
  });

  it('fades the fire out in its last ticks', () => {
    const w = world();
    w.boss = null;
    w.enemies = [];
    const fire = (timer: number): number => {
      w.projectiles = [projectile('flask', 'burn', 200, 150, 24, 10, timer)];
      return collectLights(w, w.level, [], [], w.tick)[0].intensity;
    };
    expect(fire(2)).toBeLessThan(fire(30) * 0.5);
  });

  it('keeps the fire flickering in step while it spreads around its fixed centre', () => {
    const w = world();
    w.boss = null;
    w.enemies = [];
    const fire = (x: number, width: number): number => {
      // The same fire, the same tick and a burn timer above the fade: only the width changes.
      w.projectiles = [{ ...projectile('flask', 'burn', x, 150, width, 10, 30), id: 7 }];
      return collectLights(w, w.level, [], [], 500)[0].intensity;
    };
    const start = fire(200, 24);
    expect(fire(194, 36)).toBe(start);
    expect(fire(188, 48)).toBe(start);
  });
});

describe('moving lights', () => {
  /**
   * A world with nothing but `projectiles`: the drawn state after tick 10, `move`, the drawn state after
   * tick 11, as the game loop takes them.
   */
  function stepped(projectiles: Projectile[], move: (w: World) => void): { w: World; prev: DrawState; cur: DrawState } {
    const w = world();
    w.boss = null;
    w.enemies = [];
    w.projectiles = projectiles;
    w.tick = 10;
    const prev = captureDrawState(w, CAM);
    move(w);
    w.tick = 11;
    return { w, prev, cur: captureDrawState(w, CAM) };
  }

  it('follow a flying flask and an ember between the previous and the current tick', () => {
    const flask = projectile('flask', 'fly', 100, 60, 6, 6);
    const ember = projectile('ember', 'fly', 300, 80, 6, 6);
    const { w, prev, cur } = stepped([flask, ember], () => {
      flask.body.x += 4 * SUB;
      flask.body.y -= 2 * SUB;
      ember.body.y += 6 * SUB;
    });
    const lights = (alpha: number): Light[] => collectLights(w, w.level, [], [], 11, lerpDrawState(prev, cur, alpha));
    // Centres: the flask from (103, 63) to (107, 61), the ember from (303, 83) to (303, 89).
    expect(lightAt(lights(0), 103, 63)).toBeDefined();
    expect(lightAt(lights(0), 303, 83)).toBeDefined();
    expect(lightAt(lights(0.5), 105, 62)).toBeDefined();
    expect(lightAt(lights(0.5), 303, 86)).toBeDefined();
    expect(lightAt(lights(1), 107, 61)).toBeDefined();
    // Without a drawn state: the current tick.
    expect(lightAt(collectLights(w, w.level, [], [], 11), 107, 61)).toBeDefined();
  });

  it('sit where their sprites are drawn: the same position the sprites shift to', () => {
    const flask = projectile('flask', 'fly', 100, 60, 6, 6);
    const { w, prev, cur } = stepped([flask], () => {
      flask.body.x += 5 * SUB;
    });
    const draw = lerpDrawState(prev, cur, 0.5);
    const light = collectLights(w, w.level, [], [], 11, draw)[0];
    const shift = entityShift(draw, flask.id, flask.body.x, flask.body.y);
    // The sprite snaps to whole pixels; the light stays smooth, less than a pixel from it.
    expect(Math.abs(light.x - (flask.body.x / SUB + shift.dx + 3))).toBeLessThan(1);
    expect(light.y).toBe(flask.body.y / SUB + shift.dy + 3);
  });

  it('start where they are: a new projectile, one the drawn state lacks, a jump', () => {
    const flask = projectile('flask', 'fly', 100, 60, 6, 6);
    const fire = projectile('flask', 'burn', 200, 150, 24, 10, FLASK_BURN);
    const { w, prev, cur } = stepped([flask], (now) => {
      flask.body.x += (SNAP_DISTANCE + 8) * SUB;
      // A projectile thrown in this tick: the previous state has no such id.
      now.projectiles.push(fire);
    });
    const draw = lerpDrawState(prev, cur, 0.5);
    const lights = collectLights(w, w.level, [], [], 11, draw);
    // The flask jumped further than SNAP_DISTANCE: at its current centre.
    expect(lightAt(lights, 100 + SNAP_DISTANCE + 8 + 3, 63)).toBeDefined();
    // The new fire where it is, above the middle of its flames.
    expect(lightAt(lights, 212, 152)).toBeDefined();
    // A projectile the drawn state does not know (taken before it existed): its current position.
    const ember = projectile('ember', 'fly', 300, 80, 6, 6);
    w.projectiles.push(ember);
    expect(lightAt(collectLights(w, w.level, [], [], 11, draw), 303, 83)).toBeDefined();
  });

  it('let the sparks start at the spear as it is drawn sliding into the wall', () => {
    // The spear flies 8 px and sticks with its tip at (400, 120) in the tick of the event.
    const spear = projectile('spear', 'fly', 376, 120, 16, 3);
    const { w, prev, cur } = stepped([spear], () => {
      spear.body.x += 8 * SUB;
      spear.state = 'stuck';
    });
    const stick: RecentEvent = { type: 'spearStick', x: 400 * SUB, y: 120 * SUB, data: 0, tick: 11 };
    const spark = (draw: DrawState, tick: number): Light | undefined =>
      collectLights(w, w.level, [], [stick], tick, draw).find((l) => l.color === LIGHT_SOURCES.spark.color);
    expect(spark(lerpDrawState(prev, cur, 0.5), 11)).toMatchObject({ x: 396, y: 121 });
    expect(spark(lerpDrawState(prev, cur, 1), 11)).toMatchObject({ x: 400, y: 121 });
    // A tick later the spear rests: the sparks stay at its tip.
    w.tick = 12;
    expect(spark(lerpDrawState(cur, captureDrawState(w, CAM), 0.5), 12)).toMatchObject({ x: 400, y: 121 });
  });
});

describe("the level's decoration", () => {
  it("lights every torch and candle of level1 at its flame with the one table's values", () => {
    const level = parseLevel(readFileSync(new URL('../../levels/level1.txt', import.meta.url), 'utf8'));
    const w = createWorld(level, 1, { jumpMode: 'fixed' });
    const decor = levelDecor(level);
    const lights = collectLights(w, level, decor, [], 0);
    const torches = decor.filter((d) => d.kind === 'torch');
    const candles = decor.filter((d) => d.kind === 'candle');
    expect(torches.length).toBeGreaterThan(10);
    expect(candles.length).toBeGreaterThan(3);
    for (const d of torches) expectSource(lightAt(lights, d.x, d.y), 'torch');
    for (const d of candles) expectSource(lightAt(lights, d.x, d.y), 'candle');
    // The level's other lights at tick 0 are its enemies' and the boss's, none from the other props.
    const fromDecor = lights.filter((l) => decor.some((d) => d.x === l.x && d.y === l.y));
    expect(fromDecor).toHaveLength(torches.length + candles.length);
  });
});

describe('flicker', () => {
  it('is a deterministic value in [0, 1] that moves with the tick and differs per light', () => {
    const a = Array.from({ length: 120 }, (_, t) => flickerNoise(t, 7));
    expect(Array.from({ length: 120 }, (_, t) => flickerNoise(t, 7))).toEqual(a);
    for (const v of a) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
    expect(new Set(a.map((v) => v.toFixed(3))).size).toBeGreaterThan(30);
    const b = Array.from({ length: 120 }, (_, t) => flickerNoise(t, 8));
    expect(b).not.toEqual(a);
    // Smooth: no jump of more than half the range from one tick to the next.
    for (let i = 1; i < a.length; i++) expect(Math.abs(a[i] - a[i - 1])).toBeLessThan(0.5);
  });

  it('makes torches flicker over time', () => {
    const w = world();
    const decor: LightDecor[] = [{ kind: 'torch', x: 40, y: 120 }];
    const seen = new Set<number>();
    for (let t = 0; t < 60; t++) seen.add(lightAt(collectLights(w, w.level, decor, [], t), 40, 120)!.intensity);
    expect(seen.size).toBeGreaterThan(20);
  });
});

/** Camera x that centres the view on tile column `tx`. */
const centreOn = (tx: number): number => tx * 16 + 8 - 160;
const ZONES = parseLevel(
  ['name: zones', 'zones: gate:0, cloister:40, shrine:80, cliff:100, bridge:140, arena:180', '---', '#P'.padEnd(220, '.'), '#'.repeat(220)].join('\n'),
);
const channels = (c: number): [number, number, number] => [(c >> 16) & 0xff, (c >> 8) & 0xff, c & 0xff];
const luminance = (c: number): number => {
  const [r, g, b] = channels(c);
  return 0.3 * r + 0.59 * g + 0.11 * b;
};

describe('zone ambience', () => {
  it('is cold blue in the monastery, slate in the storm and darker in the arena', () => {
    for (const z of ['gate', 'cloister', 'shrine']) {
      const [r, g, b] = channels(ZONE_AMBIENT[z]);
      expect(b, z).toBeGreaterThan(g);
      expect(g, z).toBeGreaterThanOrEqual(r);
      expect(b - r, z).toBeGreaterThan(40);
    }
    for (const z of ['cliff', 'bridge']) {
      const [r, g, b] = channels(ZONE_AMBIENT[z]);
      // Slate: blue-grey, far less saturated than the monastery's blue.
      expect(b, z).toBeGreaterThan(r);
      expect(b - r, z).toBeLessThan(40);
    }
    for (const z of ['gate', 'cloister', 'shrine', 'cliff', 'bridge']) {
      expect(luminance(ZONE_AMBIENT.arena), z).toBeLessThan(luminance(ZONE_AMBIENT[z]) - 20);
    }
  });

  it('crossfades between zones like the fog colour', () => {
    expect(zoneAmbient(ZONES, centreOn(20), 320)).toBe(ZONE_AMBIENT.gate);
    expect(zoneAmbient(ZONES, centreOn(160), 320)).toBe(ZONE_AMBIENT.bridge);
    expect(zoneAmbient(ZONES, centreOn(200), 320)).toBe(ZONE_AMBIENT.arena);
    // Halfway across the bridge-arena border the ambience lies between the two.
    const mid = luminance(zoneAmbient(ZONES, centreOn(180), 320));
    expect(mid).toBeLessThan(luminance(ZONE_AMBIENT.bridge));
    expect(mid).toBeGreaterThan(luminance(ZONE_AMBIENT.arena));
  });

  it('lights the playfield more than the background, and lightning raises both', () => {
    const calm = ambientLight(ZONES, centreOn(160), 320, 0);
    const strike = ambientLight(ZONES, centreOn(160), 320, 1);
    for (let i = 0; i < 3; i++) {
      // The background keeps more of its own colour: its ambient is nearer 1.
      expect(calm.background[i]).toBeGreaterThan(calm.playfield[i]);
      expect(calm.background[i]).toBeLessThanOrEqual(1);
      expect(strike.playfield[i]).toBeGreaterThan(calm.playfield[i] + 0.3);
      expect(strike.background[i]).toBeGreaterThan(calm.background[i]);
    }
  });
});

describe('automatic quality', () => {
  it('reads the quality from the address, or none for the automatic choice', () => {
    expect(qualityParam('low')).toBe('low');
    expect(qualityParam('standard')).toBe('standard');
    expect(qualityParam(null)).toBeNull();
    expect(qualityParam('ultra')).toBeNull();
  });

  it('takes a percentile by nearest rank', () => {
    const times = [...Array(114).fill(10), ...Array(6).fill(40)];
    expect(percentile(times, 0.95)).toBe(10);
    expect(percentile([...Array(113).fill(10), ...Array(7).fill(40)], 0.95)).toBe(40);
    expect(percentile([5, 1, 3, 2, 4], 0.9)).toBe(5);
  });

  /** Feeds `ms` intervals for `seconds`; returns every step down it decided. */
  const feed = (auto: AutoQuality, ms: number, seconds: number, hitchEvery = 0, hitch = 0): Quality[] => {
    const steps: Quality[] = [];
    const n = Math.ceil((seconds * 1000) / ms);
    for (let i = 1; i <= n; i++) {
      const q = auto.record(hitchEvery > 0 && i % hitchEvery === 0 ? hitch : ms);
      if (q) steps.push(q);
    }
    return steps;
  };

  it('stays at High on a steady 60 Hz and a steady 144 Hz display', () => {
    for (const ms of [16.7, 6.94]) {
      const auto = new AutoQuality();
      expect(feed(auto, ms, 10)).toEqual([]);
      expect(auto.quality).toBe('high');
      expect(auto.measuring).toBe(false);
    }
  });

  it('steps down once per window on a steady 30 Hz display, and stops at Low', () => {
    const auto = new AutoQuality();
    expect(feed(auto, 33.3, AUTO_WINDOW_MS / 1000 + 0.1)).toEqual(['standard']);
    expect(auto.measuring).toBe(true);
    // The next window, still too slow: Low, where it stops.
    expect(feed(auto, 33.3, (AUTO_WINDOW_MS + AUTO_SETTLE_MS) / 1000 + 0.1)).toEqual(['low']);
    expect(auto.measuring).toBe(false);
    expect(feed(auto, 40, 10)).toEqual([]);
    expect(auto.quality).toBe('low');
  });

  it('does not decide before the window is full', () => {
    const auto = new AutoQuality();
    expect(feed(auto, 33.3, AUTO_WINDOW_MS / 1000 - 0.5)).toEqual([]);
    expect(auto.quality).toBe('high');
  });

  it('ignores isolated hitches and intervals over the cap', () => {
    const auto = new AutoQuality();
    // One interval in 20 is 120 ms (5 %): the 90th percentile stays at 16.7.
    expect(feed(auto, 16.7, 6, 20, 120)).toEqual([]);
    // Pauses over the cap are no measurement at all.
    const paused = new AutoQuality();
    for (let i = 0; i < 100; i++) expect(paused.record(AUTO_PAUSE_MS + 1)).toBeNull();
    expect(feed(paused, 16.7, 6, 5, 2000)).toEqual([]);
    expect(paused.quality).toBe('high');
    expect(auto.quality).toBe('high');
  });

  it('keeps the budget of 18 ms intervals on every display: 144 Hz steps down at 20.8 ms, not at 13.9 ms', () => {
    const fast = new AutoQuality();
    expect(feed(fast, 13.9, 10)).toEqual([]);
    expect(fast.quality).toBe('high');
    const slow = new AutoQuality();
    expect(feed(slow, 20.8, AUTO_WINDOW_MS / 1000 + 0.1)).toEqual(['standard']);
  });

  it('decides on sustained slowness: steady 300 ms intervals step down', () => {
    const auto = new AutoQuality();
    expect(feed(auto, 300, 10).length).toBeGreaterThan(0);
    expect(auto.quality).not.toBe('high');
  });

  it('does not measure the first AUTO_SETTLE_MS after a scene change or a step down', () => {
    // 0.5 s of 20 ms intervals, then 16 ms ones. Counted, the slow ones would be over a tenth of the
    // window (25 of about 180) and step down; skipped, the window is all 16 ms and stays.
    const auto = new AutoQuality();
    auto.enter('gate');
    expect(feed(auto, 20, AUTO_SETTLE_MS / 1000)).toEqual([]);
    expect(feed(auto, 16, AUTO_WINDOW_MS / 1000 + 0.2)).toEqual([]);
    expect(auto.quality).toBe('high');
    // The control: without a scene change the same series is measured from the first frame on
    // (the constructor starts with no settle), and steps down.
    const counted = new AutoQuality();
    expect([...feed(counted, 20, AUTO_SETTLE_MS / 1000), ...feed(counted, 16, AUTO_WINDOW_MS / 1000)]).toEqual(['standard']);
    // After a step down the same settle applies.
    const stepped = new AutoQuality();
    expect(feed(stepped, 33.3, AUTO_WINDOW_MS / 1000 + 0.1)).toEqual(['standard']);
    expect(feed(stepped, 20, AUTO_SETTLE_MS / 1000)).toEqual([]);
    expect(feed(stepped, 16, AUTO_WINDOW_MS / 1000 + 0.2)).toEqual([]);
    expect(stepped.quality).toBe('standard');
  });

  it('steps down when more than a tenth of the intervals are over budget', () => {
    const auto = new AutoQuality();
    expect(feed(auto, 16.7, 4, 5, 33)).toEqual(['standard']);
  });

  it('measures again in each new scene: a cheap title, then a heavy zone steps down there', () => {
    const auto = new AutoQuality();
    auto.enter('gate');
    feed(auto, 6.94, 4);
    expect(auto.measuring).toBe(false);
    auto.enter('gate');
    expect(auto.measuring).toBe(false);
    auto.enter('cloister');
    expect(auto.measuring).toBe(true);
    expect(feed(auto, 33.3, (AUTO_WINDOW_MS + AUTO_SETTLE_MS) / 1000 + 0.1)).toEqual(['standard']);
    // Fast at Standard: it stays there, never stepping back up.
    expect(feed(auto, 8, 4)).toEqual([]);
    expect(auto.quality).toBe('standard');
    expect(auto.measuring).toBe(false);
    auto.enter('cloister');
    expect(auto.measuring).toBe(false);
    auto.enter('arena lock');
    expect(auto.measuring).toBe(true);
  });

  it('starts a measurement over when a new scene comes during one, and never measures again at Low', () => {
    const auto = new AutoQuality();
    auto.enter('gate');
    feed(auto, 33.3, 2);
    auto.enter('cloister');
    // Only the cloister's own window decides: fast, so no step down.
    expect(feed(auto, 8, 4)).toEqual([]);
    expect(auto.quality).toBe('high');
    expect(auto.measuring).toBe(false);
    const low = new AutoQuality('low');
    low.enter('gate');
    low.enter('arena lock');
    expect(low.measuring).toBe(false);
  });
});

describe('dark rooms', () => {
  // A dark room of 6 x 4 tiles at (10, 2); a torch stands inside it and one outside.
  const DARK = parseLevel(
    [
      'name: dark',
      'zones: cloister:0',
      'dark: 10,2,6,4',
      '---',
      '#'.repeat(40),
      '#'.repeat(40),
      '#.P'.padEnd(39, '.') + '#',
      '#'.padEnd(10, '.') + 'i' + '.....' + 'i'.padStart(2, '.') + ''.padEnd(21, '.') + '#',
      '#'.padEnd(39, '.') + '#',
      '#'.padEnd(39, '.') + '#',
      '#'.repeat(40),
    ].join('\n'),
  );
  const darkWorld = (): World => createWorld(DARK, 1, { jumpMode: 'fixed' });
  const view = (r: { rects: number[][] }): number[][] => r.rects;

  function recorder(): { r: Renderer; rects: number[][] } {
    const rects: number[][] = [];
    const r = {
      density: 1,
      grid: { w: 320, h: 180 },
      view: { w: 320, h: 180 },
      rect: (x: number, y: number, w: number, h: number, c: number) => rects.push([x, y, w, h, c]),
    } as unknown as Renderer;
    return { r, rects };
  }

  it('reads the dark header as world pixels', () => {
    expect(darkRooms(DARK)).toEqual([{ x: 160, y: 32, w: 96, h: 64 }]);
    expect(darkRooms(parseLevel('name: x\n---\n#.\n'))).toEqual([]);
  });

  it('is lit only by a burning flask inside it', () => {
    const w = darkWorld();
    const [room] = darkRooms(DARK);
    expect(roomLit(room, w)).toBe(false);
    w.projectiles = [projectile('flask', 'fly', 170, 40, 8, 8)];
    expect(roomLit(room, w)).toBe(false);
    w.projectiles = [projectile('flask', 'burn', 20, 40, 8, 8)];
    expect(roomLit(room, w)).toBe(false);
    w.projectiles = [projectile('flask', 'burn', 170, 40, 8, 8)];
    expect(roomLit(room, w)).toBe(true);
    // The fire's body may poke out of the room as long as its centre is inside.
    w.projectiles = [projectile('flask', 'burn', 240, 40, 24, 6)];
    expect(roomLit(room, w)).toBe(true);
  });

  it('is black unless a burning flask lies inside it', () => {
    const w = darkWorld();
    const black = (camX: number): number[][] => {
      const rec = recorder();
      drawDarkness(rec.r, w, camX, 0);
      return view(rec);
    };
    const covered = black(0);
    expect(covered).toHaveLength(1);
    expect(covered[0]).toEqual([160, 32, 96, 64, 0x000000ff]);
    // Moved with the camera, and clipped away when it is out of view.
    expect(black(48)[0].slice(0, 2)).toEqual([112, 32]);
    expect(black(2000)).toEqual([]);
    w.projectiles = [projectile('flask', 'burn', 170, 40, 8, 8)];
    expect(black(0)).toEqual([]);
    w.projectiles = [projectile('flask', 'burn', 20, 40, 8, 8)];
    expect(black(0)).toHaveLength(1);
  });

  it('keeps the light of a torch inside a dark room off while it is black', () => {
    const w = darkWorld();
    w.enemies = [];
    const decor = levelDecor(DARK);
    const inside = (l: Light): boolean => l.x >= 160 && l.x < 256 && l.y >= 32 && l.y < 96;
    const lights = collectLights(w, DARK, decor, [], 0);
    expect(lights.some(inside)).toBe(false);
    expect(lights.length).toBeGreaterThan(0);
    w.projectiles = [projectile('flask', 'burn', 170, 40, 8, 8)];
    expect(collectLights(w, DARK, decor, [], 0).some(inside)).toBe(true);
  });
});

describe('dark room markers', () => {
  // A dark room of 6 x 4 tiles at (10, 2) with a wall switch at (10, 3) and a chain at (12, 2) to (12, 5).
  const room = (secret: boolean): Level =>
    parseLevel(
      [
        'name: markers',
        'zones: cloister:0',
        'dark: 10,2,6,4',
        ...(secret ? ['secrets: 1=10,2,6,4'] : []),
        '---',
        ...Array.from({ length: 9 }, (_, y) => {
          const row = secret || y === 0 || y === 8 ? '#'.repeat(30) : '#' + '.'.repeat(28) + '#';
          if (y === 1) return row.slice(0, 2) + 'P' + row.slice(3);
          if (y === 3) return '#'.repeat(10) + 'x' + '.....' + row.slice(16);
          return row;
        }),
      ].join('\n'),
    );
  function recorder(): { r: Renderer; rects: number[][] } {
    const rects: number[][] = [];
    const r = {
      density: 1,
      grid: { w: 480, h: 180 },
      view: { w: 480, h: 180 },
      rect: (x: number, y: number, w: number, h: number, c: number) => rects.push([x, y, w, h, c]),
    } as unknown as Renderer;
    return { r, rects };
  }
  const lit = (rects: number[][], x: number, y: number): boolean => rects.some(([rx, ry, rw, rh, c]) => c !== 0x000000ff && x >= rx && x < rx + rw && y >= ry && y < ry + rh);
  const world = (secret = false): World => {
    const w = createWorld(room(secret), 1, { jumpMode: 'fixed' });
    w.map.tiles[3 * w.map.w + 12] = T.Chain;
    w.map.tiles[4 * w.map.w + 12] = T.Chain;
    return w;
  };

  it('lets a switch and a chain glow faintly while the room is black', () => {
    const w = world();
    const rec = recorder();
    drawDarkness(rec.r, w, 0, 0);
    expect(rec.rects[0]).toEqual([160, 32, 96, 64, 0x000000ff]);
    expect(lit(rec.rects, 10 * 16 + 8, 3 * 16 + 8)).toBe(true);
    expect(lit(rec.rects, 12 * 16 + 8, 3 * 16 + 8)).toBe(true);
    expect(lit(rec.rects, 12 * 16 + 8, 4 * 16 + 8)).toBe(true);
    // Faint: no channel reaches half brightness. Nothing else in the room glows.
    for (const [, , , , c] of rec.rects.slice(1)) for (const sh of [24, 16, 8]) expect((c >>> sh) & 0xff).toBeLessThan(0x80);
    expect(lit(rec.rects, 14 * 16 + 8, 3 * 16 + 8)).toBe(false);
  });

  it('draws no marker while a flask lights the room', () => {
    const w = world();
    w.projectiles = [projectile('flask', 'burn', 170, 40, 8, 8)];
    const rec = recorder();
    drawDarkness(rec.r, w, 0, 0);
    expect(rec.rects).toEqual([]);
  });

  it('leaves tiles outside dark rooms alone', () => {
    const w = world();
    w.map.tiles[3 * w.map.w + 20] = T.Chain;
    const rec = recorder();
    drawDarkness(rec.r, w, 0, 0);
    expect(lit(rec.rects, 20 * 16 + 8, 3 * 16 + 8)).toBe(false);
  });

  it('does not give away a hidden room before it is found', () => {
    const w = world(true);
    const rec = recorder();
    drawDarkness(rec.r, w, 0, 0);
    expect(rec.rects).toHaveLength(1);
    w.found |= 1;
    const found = recorder();
    drawDarkness(found.r, w, 0, 0);
    expect(lit(found.rects, 12 * 16 + 8, 3 * 16 + 8)).toBe(true);
  });

  it('marks the switch and the chain of the real cellar once its place is found, and shows nothing before', () => {
    const level = parseLevel(readFileSync(new URL('../../levels/level1.txt', import.meta.url), 'utf8'));
    const w = createWorld(level, 1, { jumpMode: 'fixed' });
    const glow = (): number[][] => {
      const rec = recorder();
      drawDarkness(rec.r, w, 140 * 16, 18 * 16);
      return rec.rects;
    };
    const at = (rects: number[][], tx: number, ty: number): boolean => lit(rects, tx * 16 + 8 - 140 * 16, ty * 16 + 8 - 18 * 16);
    expect(glow().filter((r) => r[4] !== 0x000000ff)).toEqual([]);
    w.found |= 1 << 6;
    const rects = glow();
    expect(at(rects, 147, 22)).toBe(true);
    expect(at(rects, 147, 23)).toBe(true);
    expect(at(rects, 149, 21)).toBe(true);
  });
});
