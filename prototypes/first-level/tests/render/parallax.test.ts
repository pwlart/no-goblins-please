import { describe, expect, it } from 'vitest';
import { CROSSFADE_TILES, layerBottom, stormStart, stormWeight, tileOffset, wrap, zoneBlend } from '../../src/render/parallax';
import { blendedSky, hash32, skyGradient, SKY_COLORS, starLevel } from '../../src/render/sky';
import { parseLevel } from '../../src/sim/level';

const LEVEL = parseLevel(['name: t', 'zones: gate:0, cloister:20, cliff:100, arena:140', '---', ...Array(12).fill('#'.padEnd(160, '.'))].join('\n'));

describe('tiling offsets', () => {
  it('wraps into [0, width) including negative cameras', () => {
    expect(wrap(-1, 100)).toBe(99);
    expect(tileOffset(0, 0.15, 1, 480)).toBe(0);
    expect(tileOffset(40, 0.15, 1, 480)).toBe(6);
    expect(tileOffset(-40, 0.15, 1, 480)).toBe(474);
    expect(tileOffset(4000, 0.6, 1, 480)).toBe(2400 % 480);
  });
  it('rounds in layer pixels at density 2', () => {
    expect(tileOffset(40, 0.15, 2, 960)).toBe(12);
    expect(tileOffset(1.1, 0.15, 2, 960)).toBe(Math.round(1.1 * 0.15 * 2));
  });
});

describe('crossfade', () => {
  it('is 0, 0.5, 1 at the boundaries and centre', () => {
    expect(stormStart(LEVEL)).toBe(100);
    expect(stormWeight(100, 100 - CROSSFADE_TILES / 2)).toBe(0);
    expect(stormWeight(100, 100)).toBe(0.5);
    expect(stormWeight(100, 100 + CROSSFADE_TILES / 2)).toBe(1);
    expect(stormWeight(100, 0)).toBe(0);
    expect(stormWeight(100, 500)).toBe(1);
    expect(stormWeight(null, 500)).toBe(0);
  });
  it('uses the view centre', () => {
    expect(zoneBlend(LEVEL, 100 * 16 - 160, 320)).toBe(0.5);
  });
  it('anchors the layer bottom to the floor line at the lowest camera', () => {
    const camMax = 12 * 16 - 180;
    expect(layerBottom(camMax, 12, 180)).toBe(11 * 16 - camMax);
    expect(layerBottom(camMax - 10, 12, 180)).toBeCloseTo(11 * 16 - camMax + 2);
  });
});

describe('sky', () => {
  it('has the set colours at the gradient ends', () => {
    expect(skyGradient('monastery', 0)).toBe(SKY_COLORS.monastery.top);
    expect(skyGradient('monastery', 1)).toBe(SKY_COLORS.monastery.horizon);
    expect(skyGradient('storm', 0)).toBe(SKY_COLORS.storm.top);
    expect(skyGradient('storm', 1)).toBe(SKY_COLORS.storm.horizon);
    expect(blendedSky(0, 0.5)).toBe(skyGradient('monastery', 0.5));
    expect(blendedSky(1, 0.5)).toBe(skyGradient('storm', 0.5));
  });
  it('is deterministic for stars', () => {
    expect(hash32(5)).toBe(hash32(5));
    expect(starLevel(3, 100)).toBe(starLevel(3, 100));
  });
});
