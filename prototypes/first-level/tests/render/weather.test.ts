import { describe, expect, it } from 'vitest';
import { createAtmosphere, updateAtmosphere } from '../../src/render/atmosphere';
import { createParticles, fxRng, liveParticles } from '../../src/render/particles';
import {
  AFTERGLOW_MAX,
  AFTERGLOW_MIN,
  createLightning,
  lightningFlash,
  lightningLevel,
  RAIN_DROPS,
  rainAmount,
  rainField,
  spawnSplashes,
  STRIKE_GAP_MAX,
  STRIKE_GAP_MIN,
  strikeGap,
  updateLightning,
} from '../../src/render/weather';
import { SUB } from '../../src/sim/fixed';
import { parseLevel } from '../../src/sim/level';
import { createWorld } from '../../src/sim/world';

/** 80 tiles: dry graveyard up to column 40, then cliff and bridge in the rain. */
const LEVEL = parseLevel(
  [
    'name: weather',
    'zones: cloister:0, cliff:40, bridge:60',
    'rain: 40',
    '---',
    ...Array.from({ length: 10 }, () => '#'.padEnd(79, '.') + '#'),
    '#P'.padEnd(79, '.') + '#',
    '#'.repeat(80),
  ].join('\n'),
);

/** Strike ticks over `ticks` ticks, with the camera in a storm zone or not. */
function strikes(ticks: number, inStorm: (t: number) => boolean): number[] {
  const l = createLightning();
  const out: number[] = [];
  for (let t = 1; t <= ticks; t++) {
    updateLightning(l, t, inStorm(t), false);
    if (l.strike === t) out.push(t);
  }
  return out;
}

describe('lightning', () => {
  it('the gap after a tick is 6 to 14 s and the same for the same tick', () => {
    expect(STRIKE_GAP_MIN).toBe(6 * 60);
    expect(STRIKE_GAP_MAX).toBe(14 * 60);
    const seen = new Set<number>();
    for (let t = 0; t < 20000; t++) {
      const g = strikeGap(t);
      expect(g).toBeGreaterThanOrEqual(STRIKE_GAP_MIN);
      expect(g).toBeLessThanOrEqual(STRIKE_GAP_MAX);
      expect(strikeGap(t)).toBe(g);
      seen.add(g);
    }
    // Spread over the range, not stuck on a few values.
    expect(seen.size).toBeGreaterThan(400);
  });

  it('strikes every 6 to 14 s while the camera is in a storm zone', () => {
    const at = strikes(60000, () => true);
    expect(at.length).toBeGreaterThan(60000 / STRIKE_GAP_MAX - 1);
    expect(at[0] - 1).toBeGreaterThanOrEqual(STRIKE_GAP_MIN);
    expect(at[0] - 1).toBeLessThanOrEqual(STRIKE_GAP_MAX);
    for (let i = 1; i < at.length; i++) {
      expect(at[i] - at[i - 1]).toBeGreaterThanOrEqual(STRIKE_GAP_MIN);
      expect(at[i] - at[i - 1]).toBeLessThanOrEqual(STRIKE_GAP_MAX);
    }
    // The schedule is the same every run.
    expect(strikes(60000, () => true)).toEqual(at);
  });

  it('never strikes outside storm zones, and leaving one cancels the next strike', () => {
    expect(strikes(60000, () => false)).toEqual([]);
    // In the storm for 300 ticks (shorter than any gap), out for 1000, in again: no strike before 6 s in.
    const at = strikes(3000, (t) => t <= 300 || t > 1300);
    expect(at.every((t) => t >= 1301 + STRIKE_GAP_MIN)).toBe(true);
  });

  it('the boss intro strikes at once, anywhere: a 2-tick flash and a 20 to 40 tick afterglow', () => {
    const l = createLightning();
    updateLightning(l, 100, false, true);
    expect(l.strike).toBe(100);
    expect(lightningFlash(l, 100)).toBe(1);
    expect(lightningFlash(l, 101)).toBeGreaterThan(0);
    expect(lightningFlash(l, 102)).toBe(0);
    expect(lightningLevel(l, 100)).toBe(1);
    expect(lightningLevel(l, 110)).toBeGreaterThan(0);
    expect(l.afterglow).toBeGreaterThanOrEqual(AFTERGLOW_MIN);
    expect(l.afterglow).toBeLessThanOrEqual(AFTERGLOW_MAX);
    expect(lightningLevel(l, 100 + l.afterglow)).toBe(0);
    expect(lightningLevel(l, 99)).toBe(0);
  });

  it('follows the zone at the centre of the view in the atmosphere', () => {
    const run = (camX: number): number => {
      const a = createAtmosphere({ quality: 'high', rain: false });
      const w = createWorld(LEVEL, 1, { jumpMode: 'fixed' });
      let n = 0;
      for (let t = 1; t <= 3000; t++) {
        w.tick = t;
        w.events = [];
        updateAtmosphere(a, w, camX, 0, 320, 180);
        if (a.lightning.strike === t) n++;
      }
      return n;
    };
    expect(run(0)).toBe(0); // cloister
    expect(run(50 * 16)).toBeGreaterThan(2); // cliff
  });
});

describe('rain', () => {
  it('starts at the rain column and fades in over 6 tiles', () => {
    expect(rainAmount(LEVEL, 39 * 16)).toBe(0);
    expect(rainAmount(LEVEL, 40 * 16)).toBe(0);
    expect(rainAmount(LEVEL, 43 * 16)).toBeCloseTo(0.5);
    expect(rainAmount(LEVEL, 46 * 16)).toBe(1);
    expect(rainAmount(LEVEL, 70 * 16)).toBe(1);
    expect(rainAmount(parseLevel('name: dry\n---\n#P#\n###'), 500)).toBe(0);
  });

  it('puts the quality\'s number of drops on screen', () => {
    expect(RAIN_DROPS).toEqual({ high: 600, standard: 300, low: 120 });
    for (const [quality, count] of Object.entries(RAIN_DROPS)) {
      let onScreen = 0;
      const frames = 20;
      for (let t = 0; t < frames; t++) {
        for (const d of rainField(count, t * 7, 300, 40, 320, 180)) if (d.x >= 0 && d.x < 320 && d.y >= 0 && d.y < 180) onScreen++;
      }
      expect(onScreen / frames, quality).toBeGreaterThan(count * 0.85);
      expect(onScreen / frames, quality).toBeLessThan(count * 1.15);
    }
  });

  it('is the same for the same tick and camera, and near drops stay with the world', () => {
    const a = rainField(300, 77, 100, 20, 320, 180).map((d) => ({ ...d }));
    expect(rainField(300, 77, 100, 20, 320, 180)).toEqual(a);
    const moved = rainField(300, 77, 110, 20, 320, 180);
    const BOX = 320 + 32;
    for (let i = 0; i < a.length; i++) {
      if (a[i].far) continue;
      // 10 px further right, a near drop is 10 px further left in the view (modulo the wrap box).
      expect((((a[i].x - moved[i].x - 10) % BOX) + BOX) % BOX).toBeCloseTo(0, 6);
    }
  });

  it('splashes only where it rains, on tile tops in view', () => {
    const w = createWorld(LEVEL, 1, { jumpMode: 'fixed' });
    const dry = createParticles();
    const wet = createParticles();
    for (let t = 0; t < 60; t++) {
      spawnSplashes(dry, fxRng(t), LEVEL, w.map, 'high', 0, 32, 320, 180);
      spawnSplashes(wet, fxRng(t), LEVEL, w.map, 'high', 50 * 16, 32, 320, 180);
    }
    expect(liveParticles(dry)).toBe(0);
    expect(liveParticles(wet)).toBeGreaterThan(50);
    // Every droplet starts on the floor top (y 176), the first tile a drop meets.
    for (const p of wet.pool) if (p.alive) expect(p.y).toBeCloseTo(11 * 16 - 0.5);
  });

  it('?norain: the atmosphere splashes nothing', () => {
    const a = createAtmosphere({ quality: 'high', rain: false });
    const w = createWorld(LEVEL, 1, { jumpMode: 'fixed' });
    for (let t = 1; t < 30; t++) {
      w.tick = t;
      w.events = [];
      w.hero.body.x = 55 * 16 * SUB;
      updateAtmosphere(a, w, 50 * 16, 32, 320, 180);
    }
    expect(liveParticles(a.particles)).toBe(0);
  });
});
