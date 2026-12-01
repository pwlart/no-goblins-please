import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import {
  BELL_GAP_MAX,
  BELL_GAP_MIN,
  THUNDER_DELAY_MAX,
  THUNDER_DELAY_MIN,
  bellGap,
  createAmbienceDirector,
  loopFold,
  renderBell,
  renderRain,
  renderThunder,
  renderWind,
  thunderDelay,
} from '../../src/audio/ambience';
import { createLightning, updateLightning } from '../../src/render/weather';
import { parseLevel } from '../../src/sim/level';
import { TILE } from '../../src/sim/physics';
import { createWorld, type World } from '../../src/sim/world';

const LEVEL = readFileSync(new URL('../../levels/level1.txt', import.meta.url), 'utf8');
const fresh = (): World => createWorld(parseLevel(LEVEL), 1, { jumpMode: 'fixed' });
const moveTo = (w: World, column: number): void => {
  w.hero.body.x = column * TILE;
};

describe('ambience scheduling', () => {
  test('the bell gap is 20 to 40 s for every tick, and varies', () => {
    const seen = new Set<number>();
    for (let t = 0; t < 5000; t++) {
      const g = bellGap(t);
      expect(g).toBeGreaterThanOrEqual(BELL_GAP_MIN);
      expect(g).toBeLessThanOrEqual(BELL_GAP_MAX);
      seen.add(g);
    }
    expect(seen.size).toBeGreaterThan(500);
    expect([BELL_GAP_MIN, BELL_GAP_MAX]).toEqual([1200, 2400]);
  });

  test('the thunder delay is 0.3 to 1.5 s for every strike tick', () => {
    for (let t = 0; t < 5000; t++) {
      const d = thunderDelay(t);
      expect(d).toBeGreaterThanOrEqual(THUNDER_DELAY_MIN);
      expect(d).toBeLessThanOrEqual(THUNDER_DELAY_MAX);
    }
    expect([THUNDER_DELAY_MIN, THUNDER_DELAY_MAX]).toEqual([18, 90]);
    expect(thunderDelay(777)).toBe(thunderDelay(777));
  });

  test('thunder sounds exactly the strike delay after each strike of the render-side schedule', () => {
    const w = fresh();
    moveTo(w, 230); // cliff: a storm zone
    const l = createLightning();
    const direct = createAmbienceDirector();
    const strikes: number[] = [];
    const thunders: { tick: number; delay: number }[] = [];
    for (w.tick = 0; w.tick < 4000; w.tick++) {
      const before = l.strike;
      updateLightning(l, w.tick, true, false);
      if (l.strike !== before) strikes.push(l.strike!);
      const cue = direct(w, l, 'play');
      if (cue.thunder !== null) thunders.push({ tick: w.tick, delay: cue.thunder });
    }
    expect(strikes.length).toBeGreaterThanOrEqual(4);
    // Every strike has its thunder, except one not yet answered at the end.
    const answered = strikes.filter((s) => s + thunderDelay(s) < 4000);
    expect(thunders.map((t) => t.tick)).toEqual(answered.map((s) => s + thunderDelay(s)));
    expect(thunders.map((t) => t.delay)).toEqual(answered.map(thunderDelay));
  });

  test('the bell rings 20 to 40 s apart in the monastery, and not on the cliff', () => {
    const w = fresh();
    const l = createLightning();
    const direct = createAmbienceDirector();
    const rings: number[] = [];
    for (w.tick = 0; w.tick < 20000; w.tick++) if (direct(w, l, 'play').bell) rings.push(w.tick);
    expect(rings.length).toBeGreaterThanOrEqual(8);
    expect(rings[0]).toBeGreaterThanOrEqual(BELL_GAP_MIN);
    for (let i = 1; i < rings.length; i++) {
      expect(rings[i] - rings[i - 1]).toBeGreaterThanOrEqual(BELL_GAP_MIN);
      expect(rings[i] - rings[i - 1]).toBeLessThanOrEqual(BELL_GAP_MAX);
    }
    moveTo(w, 230);
    let cliffRings = 0;
    for (w.tick = 20000; w.tick < 30000; w.tick++) if (direct(w, l, 'play').bell) cliffRings++;
    expect(cliffRings).toBe(0);
  });

  test('wind in every zone and stronger on the bridge; rain only after the rain column; the ending is silent', () => {
    const w = fresh();
    const l = createLightning();
    const direct = createAmbienceDirector();
    const at = (col: number) => {
      moveTo(w, col);
      w.tick++;
      return direct(w, l, 'play');
    };
    const gate = at(10);
    const cliff = at(230);
    const bridge = at(330);
    expect(gate.wind).toBeGreaterThan(0);
    expect(cliff.wind).toBeGreaterThan(gate.wind);
    expect(bridge.wind).toBeGreaterThan(cliff.wind);
    expect(gate.rain).toBe(0);
    expect(at(300).rain).toBe(1);
    w.tick++;
    expect(direct(w, l, 'ending')).toEqual({ wind: 0, rain: 0, thunder: null, bell: false });
  });

  test('a new game (the tick goes back) forgets the schedule', () => {
    const w = fresh();
    const l = createLightning();
    const direct = createAmbienceDirector();
    l.strike = 100;
    w.tick = 101;
    direct(w, l, 'play');
    w.tick = 0;
    l.strike = null;
    for (w.tick = 0; w.tick < 300; w.tick++) expect(direct(w, l, 'play').thunder).toBeNull();
  });
});

describe('ambience sounds', () => {
  const maxStep = (x: Float32Array): number => {
    let m = 0;
    for (let i = 1; i < x.length; i++) m = Math.max(m, Math.abs(x[i] - x[i - 1]));
    return m;
  };

  test('loopFold meets its end with its start without a step', () => {
    const n = 4000;
    const x = new Float32Array(n + 500);
    let s = 1;
    for (let i = 0; i < x.length; i++) {
      s = (Math.imul(s, 1103515245) + 12345) | 0;
      x[i] = (s >> 8) / 2 ** 23 / 4 + (i > n ? 0.3 : 0); // a level jump past the loop end
    }
    const loop = loopFold(x, n);
    expect(loop.length).toBe(n);
    // The step across the join is the step between the source's samples n - 1 and n.
    expect(Math.abs(loop[0] - loop[n - 1])).toBeLessThanOrEqual(Math.abs(x[n] - x[n - 1]) + 1e-6);
  });

  for (const [name, render] of [
    ['wind', renderWind],
    ['rain', renderRain],
  ] as const) {
    test(`${name} is a finite stereo loop whose end continues into its start`, () => {
      const { left, right } = render();
      expect(left.length).toBe(right.length);
      for (const c of [left, right]) {
        let peak = 0;
        let bad = 0;
        for (let i = 0; i < c.length; i++) {
          if (!Number.isFinite(c[i])) bad++;
          peak = Math.max(peak, Math.abs(c[i]));
        }
        expect(bad).toBe(0);
        expect(peak).toBeGreaterThan(0.3);
        expect(peak).toBeLessThanOrEqual(0.5);
        // The join is no bigger a step than the loop has inside.
        expect(Math.abs(c[0] - c[c.length - 1])).toBeLessThanOrEqual(maxStep(c) * 1.5);
      }
      expect(left).not.toEqual(right);
    });
  }

  test('thunder and the bell are finite, audible and end in silence', () => {
    for (const render of [renderThunder, renderBell]) {
      const { left, right } = render();
      let peak = 0;
      let bad = 0;
      for (const c of [left, right]) {
        for (let i = 0; i < c.length; i++) {
          if (!Number.isFinite(c[i])) bad++;
          peak = Math.max(peak, Math.abs(c[i]));
        }
        expect(Math.abs(c[c.length - 1])).toBe(0);
      }
      expect(bad).toBe(0);
      expect(peak).toBeGreaterThan(0.4);
      expect(peak).toBeLessThanOrEqual(0.9);
    }
  });
});
