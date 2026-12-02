import { describe, expect, it } from 'vitest';
import { parseLevel } from '../../src/sim/level';
import { createWorld, hashWorld } from '../../src/sim/world';

const level = ['---', '######', '#P*..#', '######'].join('\n');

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
