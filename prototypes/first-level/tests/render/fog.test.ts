import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { floorLine, FOG_QUALITY, FOG_TINTS, fogTint, mistAmount } from '../../src/render/fog';
import { parseQuality } from '../../src/render/quality';
import { parseLevel } from '../../src/sim/level';

const ZONES = ['gate', 'cloister', 'shrine', 'cliff', 'bridge', 'arena'];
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

  it('has its own colour in every zone', () => {
    expect(new Set(ZONES.map((z) => FOG_TINTS[z])).size).toBe(ZONES.length);
    // Deep inside each zone the fog has exactly that zone's colour.
    const inside: Record<string, number> = { gate: 20, cloister: 60, shrine: 90, cliff: 120, bridge: 160, arena: 200 };
    for (const z of ZONES) expect(fogTint(LEVEL, at(inside[z]), 320), z).toBe(FOG_TINTS[z]);
  });

  it('crossfades its colour across a zone border, channel by channel', () => {
    const tints = [130, 136, 140, 144, 150].map((tx) => fogTint(LEVEL, at(tx), 320));
    expect(tints[0]).toBe(FOG_TINTS.cliff);
    expect(tints[4]).toBe(FOG_TINTS.bridge);
    for (const shift of [16, 8, 0]) {
      const ch = tints.map((t) => (t >> shift) & 0xff);
      const rising = ch[4] >= ch[0];
      for (let i = 1; i < ch.length; i++) {
        if (rising) expect(ch[i]).toBeGreaterThanOrEqual(ch[i - 1]);
        else expect(ch[i]).toBeLessThanOrEqual(ch[i - 1]);
      }
    }
    expect(tints[2]).not.toBe(FOG_TINTS.cliff);
    expect(tints[2]).not.toBe(FOG_TINTS.bridge);
  });

  it('uses the gate colour, the default zone, without zones or for an unknown zone', () => {
    const plain = parseLevel(['name: plain', '---', '#P......', '########'].join('\n'));
    expect(fogTint(plain, 0, 320)).toBe(FOG_TINTS.gate);
    const odd = parseLevel(['name: odd', 'zones: crypt:0', '---', '#P......', '########'].join('\n'));
    expect(fogTint(odd, 0, 320)).toBe(FOG_TINTS.gate);
  });

  it('hangs on the most common top of the ground, not the bottom of the map or the view', () => {
    // Three rows of ground, a pit, a wall and a raised block: the floor line is the top of the ground.
    const level = parseLevel(
      [
        'name: floor',
        '---',
        '#............#',
        '#............#',
        '#.......##...#',
        '#P......##...#',
        '#####..#######',
        '#####..#######',
        '#####..#######',
      ].join('\n'),
    );
    expect(floorLine(level, at(7), 320)).toBe(4 * 16);
    expect(floorLine(LEVEL, at(100), 320)).toBe(1 * 16);
  });

  it('lies on a bridge deck over the void, and on the ground beside it', () => {
    // `levels/bridge-test.txt`: cliff ground at row 9 (a one-way ledge above it at row 5), a bridge
    // deck of one row at row 6 over nothing from column 20, the arena's ground at row 9 from 44.
    const bridge = parseLevel(readFileSync(new URL('../../levels/bridge-test.txt', import.meta.url), 'utf8'));
    expect(floorLine(bridge, at(8), 320)).toBe(9 * 16);
    expect(floorLine(bridge, at(32), 320)).toBe(6 * 16);
    expect(floorLine(bridge, at(54), 320)).toBe(9 * 16);
    // Crossfaded between the zones, without a jump.
    const across = [12, 16, 20, 24, 28].map((tx) => floorLine(bridge, at(tx), 320));
    for (let i = 1; i < across.length; i++) expect(across[i]).toBeLessThan(across[i - 1]);
    for (let i = 1; i < across.length; i++) expect(across[i - 1] - across[i]).toBeLessThanOrEqual(48 / 17 * 4 + 1e-9);
  });

  it('keeps two layers on Low with cheaper noise, three on High', () => {
    expect(FOG_QUALITY.high).toEqual({ layers: 3, octaves: 3 });
    expect(FOG_QUALITY.standard).toEqual({ layers: 2, octaves: 2 });
    expect(FOG_QUALITY.low).toEqual({ layers: 2, octaves: 1 });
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
