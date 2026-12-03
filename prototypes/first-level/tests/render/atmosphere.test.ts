import { describe, expect, it } from 'vitest';
import { createAtmosphere, HERO_FLASH_TICKS, heroFlash, stagePlan, updateAtmosphere } from '../../src/render/atmosphere';
import { levelDecor, nodStateOf, statueCrumble } from '../../src/render/decor';
import { SPLASHES_PER_TICK } from '../../src/render/weather';
import { SUB } from '../../src/sim/fixed';
import { parseLevel } from '../../src/sim/level';
import { createWorld } from '../../src/sim/world';

/** A wide rainy bridge: the camera stands in the storm. */
const LEVEL = parseLevel(
  ['name: bridge', 'zones: bridge:0', 'rain: 0', '---', ...Array.from({ length: 10 }, () => '#'.padEnd(59, '.') + '#'), '#P'.padEnd(59, '.') + '#', '#'.repeat(60)].join(
    '\n',
  ),
);

const LIVE = { alpha: 1, still: false };
const STILL = { alpha: 1, still: true };

describe('atmosphere frames', () => {
  it('a still frame shows no lightning flash or afterglow, a live one does', () => {
    const a = createAtmosphere({ quality: 'high', rain: true });
    const w = createWorld(LEVEL, 1, { jumpMode: 'fixed' });
    w.tick = 1;
    // The boss intro strikes at once.
    w.events = [{ type: 'bossIntro', x: 0, y: 0, data: 0 }];
    updateAtmosphere(a, w, 320, 0, 320, 180);
    const live = stagePlan(a, w.tick, LIVE);
    expect(live.flash).toBe(1);
    expect(live.lightning).toBe(1);
    const still = stagePlan(a, w.tick, STILL);
    expect(still.flash).toBe(0);
    expect(still.lightning).toBe(0);
  });

  it("the hero's body flashes for a few ticks after the armour breaks, never on a still frame", () => {
    const a = createAtmosphere({ quality: 'high', rain: false });
    const w = createWorld(LEVEL, 1, { jumpMode: 'fixed' });
    const flashes: boolean[] = [];
    for (let t = 1; t <= 12; t++) {
      w.tick = t;
      w.events = t === 5 ? [{ type: 'armourBreak', x: 80 * SUB, y: 96 * SUB, data: 0 }] : [];
      updateAtmosphere(a, w, 0, 0, 320, 180);
      flashes.push(heroFlash(a, t, LIVE));
      if (t === 5) expect(heroFlash(a, t, STILL)).toBe(false);
    }
    expect(flashes.filter(Boolean)).toHaveLength(HERO_FLASH_TICKS);
    expect(flashes.indexOf(true)).toBe(4);
  });

  it('draws the moment between the previous and the current tick', () => {
    const a = createAtmosphere({ quality: 'high', rain: true });
    expect(stagePlan(a, 100, { alpha: 0, still: false }).time).toBe(99);
    expect(stagePlan(a, 100, { alpha: 0.25, still: false }).time).toBe(99.25);
    expect(stagePlan(a, 100, LIVE).time).toBe(100);
  });

  it('follows a quality change at run time: moonbeams and splashes', () => {
    const a = createAtmosphere({ quality: 'high', rain: true });
    const w = createWorld(LEVEL, 1, { jumpMode: 'fixed' });
    expect(stagePlan(a, 1).moonbeams).toBe(true);
    a.quality = 'low';
    expect(stagePlan(a, 1).moonbeams).toBe(false);
    // Splashes per tick follow too: never more than Low allows (two droplets each).
    for (let t = 1; t <= 200; t++) {
      w.tick = t;
      w.events = [];
      updateAtmosphere(a, w, 320, 0, 320, 180);
      // Particles born in this update have not been stepped yet.
      const born = a.particles.pool.filter((p) => p.alive && p.age === 0).length;
      expect(born).toBeLessThanOrEqual(SPLASHES_PER_TICK.low * 2);
    }
  });
});

describe('statues that crumble', () => {
  it('a spawner raising a Hollow crumbles the statue beside it', () => {
    const level = parseLevel(['name: cloister', 'zones: cloister:0', '---', ...Array.from({ length: 8 }, () => '#'.padEnd(39, '.') + '#'), '#P..hI.........I'.padEnd(39, '.') + '#', '#'.repeat(40)].join('\n'));
    const w = createWorld(level, 1, { jumpMode: 'fixed' });
    const a = createAtmosphere({ quality: 'high', rain: false });
    const nods = nodStateOf(w);
    const [near, far] = levelDecor(level).filter((d) => d.kind === 'crumblingStatue');
    expect(near.x).toBeLessThan(far.x);
    // The spawner is at tile 4; its Hollow rises at the tile's centre on the floor.
    w.tick = 50;
    w.events = [{ type: 'enemySpawn', x: (4 * 16 + 8) * SUB, y: 10 * 16 * SUB, data: 0 }];
    updateAtmosphere(a, w, 0, 0, 320, 180);
    expect(statueCrumble(nods, near, 50)).toEqual({ stage: 'crumbling', age: 0 });
    expect(statueCrumble(nods, near, 90).stage).toBe('rubble');
    expect(statueCrumble(nods, far, 90).stage).toBe('whole');
    // Without a spawn event nothing crumbles.
    w.events = [];
    w.tick = 60;
    updateAtmosphere(a, w, 0, 0, 320, 180);
    expect(statueCrumble(nods, far, 60).stage).toBe('whole');
  });
});
