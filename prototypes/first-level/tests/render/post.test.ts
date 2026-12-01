import { describe, expect, it } from 'vitest';
import {
  BLOOM_LEVELS,
  grainSeed,
  NEUTRAL_POST,
  SHAKES,
  shakeOffset,
  shakeStrength,
  startShake,
  zoneGrade,
  ZONE_GRADES,
} from '../../src/render/post';
import { parseLevel } from '../../src/sim/level';

const ZONES = ['gate', 'cloister', 'shrine', 'cliff', 'bridge', 'arena'];
const LEVEL = parseLevel(
  ['name: zones', 'zones: gate:0, cloister:40, shrine:80, cliff:100, bridge:140, arena:180', '---', '#P'.padEnd(220, '.'), '#'.repeat(220)].join(
    '\n',
  ),
);
const at = (tx: number): number => tx * 16 + 8 - 160;

describe('bloom', () => {
  it('has 4 levels on High, 2 on Standard and none on Low', () => {
    expect(BLOOM_LEVELS).toEqual({ high: 4, standard: 2, low: 0 });
  });

  it('is off, like everything else, in the neutral post', () => {
    expect(NEUTRAL_POST.bloomLevels).toBe(0);
    expect(NEUTRAL_POST.tonemap).toBe(false);
    expect(NEUTRAL_POST.grain).toBe(0);
    expect(NEUTRAL_POST.grade.vignette).toBe(0);
    expect(NEUTRAL_POST.shake).toEqual({ x: 0, y: 0 });
  });
});

describe('grading', () => {
  it('has its own grade in every zone, and the arena is the darkest', () => {
    expect(new Set(ZONES.map((z) => JSON.stringify(ZONE_GRADES[z]))).size).toBe(ZONES.length);
    expect(ZONE_GRADES.arena.vignette).toBeGreaterThan(ZONE_GRADES.gate.vignette);
    // The cliff is a little desaturated, the monastery is not; the bridge is a deep blue, rich in colour (concept 05).
    expect(ZONE_GRADES.cliff.saturation).toBeLessThan(1);
    expect(ZONE_GRADES.bridge.saturation).toBeGreaterThan(1);
    expect(ZONE_GRADES.bridge.gain[2]).toBeGreaterThan(ZONE_GRADES.bridge.gain[0]);
    expect(ZONE_GRADES.gate.saturation).toBeGreaterThan(1);
    // The monastery is cold: blue lifted in the shadows; the arena is red-tinged.
    expect(ZONE_GRADES.gate.lift[2]).toBeGreaterThan(ZONE_GRADES.gate.lift[0]);
    expect(ZONE_GRADES.arena.gain[0]).toBeGreaterThan(ZONE_GRADES.arena.gain[2]);
  });

  it('is exactly the zone grade deep inside a zone', () => {
    const inside: Record<string, number> = { gate: 20, cloister: 60, shrine: 90, cliff: 120, bridge: 160, arena: 200 };
    for (const z of ZONES) {
      const g = zoneGrade(LEVEL, at(inside[z]), 320);
      expect(g.saturation, z).toBeCloseTo(ZONE_GRADES[z].saturation, 10);
      expect(g.vignette, z).toBeCloseTo(ZONE_GRADES[z].vignette, 10);
      expect(g.lift[2], z).toBeCloseTo(ZONE_GRADES[z].lift[2], 10);
    }
  });

  it('crossfades across a zone border, halfway on the border itself', () => {
    const a = ZONE_GRADES.cliff.saturation;
    const b = ZONE_GRADES.bridge.saturation;
    const across = [130, 134, 138, 140, 142, 146, 150].map((tx) => zoneGrade(LEVEL, at(tx), 320).saturation);
    // Monotone from the cliff's value to the bridge's, whichever is higher.
    const dir = Math.sign(b - a);
    for (let i = 1; i < across.length; i++) expect(dir * (across[i] - across[i - 1])).toBeGreaterThanOrEqual(-1e-9);
    expect(across[0]).toBeCloseTo(a, 10);
    expect(across[6]).toBeCloseTo(b, 10);
    // The centre column 140 is the first bridge column: 8 of the 17 columns around it are cliff.
    expect(zoneGrade(LEVEL, at(140), 320).saturation).toBeCloseTo((9 * b + 8 * a) / 17, 10);
  });
});

describe('screen shake', () => {
  it('decays over 12 to 20 ticks for every event', () => {
    for (const [type, s] of Object.entries(SHAKES)) {
      expect(s.dur, type).toBeGreaterThanOrEqual(12);
      expect(s.dur, type).toBeLessThanOrEqual(20);
    }
    expect(Object.keys(SHAKES).sort()).toEqual(['armourBreak', 'bossDie', 'bossSlam']);
  });

  it('starts at the full amplitude, falls linearly and is over after its duration', () => {
    const s = { tick: 100, amp: 4, dur: 16 };
    expect(shakeStrength(s, 99)).toBe(0);
    expect(shakeStrength(s, 100)).toBe(4);
    expect(shakeStrength(s, 108)).toBe(2);
    expect(shakeStrength(s, 116)).toBe(0);
    expect(shakeOffset(s, 116, 1)).toEqual({ x: 0, y: 0 });
    expect(shakeOffset(null, 100, 1)).toEqual({ x: 0, y: 0 });
  });

  it('moves the scene by whole layer pixels, at most the amplitude, and never when over', () => {
    const s = { tick: 50, amp: 3, dur: 18 };
    for (const density of [1, 2] as const) {
      let moved = 0;
      for (let t = 50; t < 70; t += 0.25) {
        const o = shakeOffset(s, t, density);
        expect(Number.isInteger(o.x) && Number.isInteger(o.y)).toBe(true);
        expect(Math.abs(o.x)).toBeLessThanOrEqual(3 * density);
        if (o.x !== 0) moved++;
        if (t >= 68) expect(o).toEqual({ x: 0, y: 0 });
      }
      expect(moved).toBeGreaterThan(20);
    }
  });

  it('is the same every time for the same tick (seeded, no clock)', () => {
    const s = { tick: 777, amp: 4, dur: 20 };
    const run = (): string => JSON.stringify([0, 1, 2, 3, 4, 5].map((d) => shakeOffset(s, 777 + d, 2)));
    expect(run()).toBe(run());
    // The direction alternates from one tick to the next.
    expect(Math.sign(shakeOffset(s, 777, 1).x)).toBe(-Math.sign(shakeOffset(s, 778, 1).x));
  });

  it('keeps a stronger shake still running when a weaker one starts', () => {
    const big = { tick: 10, amp: 4, dur: 20 };
    expect(startShake(big, 12, 2, 14)).toBe(big);
    expect(startShake(big, 12, 3, 18)).toBe(big);
    expect(startShake(big, 12, 4, 18)).toEqual({ tick: 12, amp: 4, dur: 18 });
    expect(startShake(null, 5, 2, 14)).toEqual({ tick: 5, amp: 2, dur: 14 });
  });
});

describe('grain', () => {
  it('changes every second tick and is a pure function of the tick', () => {
    expect(grainSeed(10)).toBe(grainSeed(11));
    expect(grainSeed(10)).not.toBe(grainSeed(12));
    expect(grainSeed(12345)).toBe(grainSeed(12345));
  });
});
