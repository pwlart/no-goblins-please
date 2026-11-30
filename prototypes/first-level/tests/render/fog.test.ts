import { describe, expect, it } from 'vitest';
import { FOG_QUALITY, FOG_TINTS, fogTint, mistAmount } from '../../src/render/fog';
import { parseQuality } from '../../src/render/quality';
import { parseLevel } from '../../src/sim/level';

const LEVEL = parseLevel(
  ['name: zones', 'zones: gate:0, cloister:40, shrine:80, cliff:100, bridge:140, arena:180', '---', '#P'.padEnd(220, '.'), '#'.repeat(220)].join(
    '\n',
  ),
);

/** Camera x that centres the view on tile column `tx`. */
const at = (tx: number): number => tx * 16 + 8 - 160;

describe('fog', () => {
  it('lies as ground mist in the graveyard and on the bridge only', () => {
    expect(mistAmount(LEVEL, at(20), 320)).toBe(1);
    expect(mistAmount(LEVEL, at(60), 320)).toBe(1);
    expect(mistAmount(LEVEL, at(90), 320)).toBe(0);
    expect(mistAmount(LEVEL, at(120), 320)).toBe(0);
    expect(mistAmount(LEVEL, at(160), 320)).toBe(1);
    expect(mistAmount(LEVEL, at(200), 320)).toBe(0);
  });

  it('fades the mist in and out across a zone border', () => {
    const across = [74, 77, 80, 83, 86].map((tx) => mistAmount(LEVEL, at(tx), 320));
    for (let i = 1; i < across.length; i++) expect(across[i]).toBeLessThan(across[i - 1]);
    expect(across[2]).toBeCloseTo(6 / 13);
  });

  it('is cold blue-grey in the monastery and slate-teal in the storm', () => {
    expect(fogTint(0)).toBe(FOG_TINTS.monastery);
    expect(fogTint(1)).toBe(FOG_TINTS.storm);
    const mid = fogTint(0.5);
    expect(mid).not.toBe(FOG_TINTS.monastery);
    expect(mid).not.toBe(FOG_TINTS.storm);
  });

  it('scales its layers with the quality', () => {
    expect(FOG_QUALITY.high.layers).toBe(3);
    expect(FOG_QUALITY.standard.layers).toBe(2);
    expect(FOG_QUALITY.low.layers).toBe(1);
  });
});

describe('quality', () => {
  it('comes from ?quality= and is High by default', () => {
    expect(parseQuality(null)).toBe('high');
    expect(parseQuality('standard')).toBe('standard');
    expect(parseQuality('low')).toBe('low');
    expect(parseQuality('ultra')).toBe('high');
  });
});
