import { describe, expect, it } from 'vitest';
import { parseLevel } from '../../src/sim/level';
import { PICKUP_LETTERS } from '../../src/sim/damage';
import { createWorld, hashWorld } from '../../src/sim/world';

const level = ['---', '######', '#P*..#', '######'].join('\n');

describe('pickup letters', () => {
  it('each one makes exactly one pickup, and a thief drop letter is not among them', () => {
    expect([...PICKUP_LETTERS].sort().join('')).toBe([...'AkfsR$*KY'].sort().join(''));
    expect(PICKUP_LETTERS).not.toContain('j');
    for (const ch of PICKUP_LETTERS) {
      const w = createWorld(parseLevel(['---', '####', '#P' + ch + '#', '####'].join('\n')), 1, { jumpMode: 'fixed' });
      expect(w.pickups).toHaveLength(1);
    }
  });
});

describe('pickup positions are hashed', () => {
  it('a moved pickup changes the hash, and so does a moved checkpoint copy', () => {
    const w = createWorld(parseLevel(level), 1, { jumpMode: 'fixed' });
    const h0 = hashWorld(w);
    w.pickups[0].x += 256;
    const h1 = hashWorld(w);
    expect(h1).not.toBe(h0);
    w.pickups[0].x -= 256;
    expect(hashWorld(w)).toBe(h0);
    w.respawn.pickups[0].y += 256;
    expect(hashWorld(w)).not.toBe(h0);
  });
});
