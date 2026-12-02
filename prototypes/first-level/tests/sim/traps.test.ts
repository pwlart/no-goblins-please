import { describe, expect, it } from 'vitest';
import { A } from '../../src/sim/input';
import { parseLevel } from '../../src/sim/level';
import { TRAP_LINES } from '../../src/sim/lines';
import { TILE } from '../../src/sim/physics';
import { createWorld, step, type World } from '../../src/sim/world';

const FIXED = { jumpMode: 'fixed' } as const;
const COLS = 24;

/** Air in rows 0-5, floor in rows 6-7; the hero stands in column 1 on row 5. `put` places letters (col, row). */
function arena(put: [number, number, string][] = [], header: string[] = []): World {
  const rows: string[][] = [];
  for (let r = 0; r < 8; r++) {
    const wall = r >= 6 ? '#' : '.';
    rows.push(Array.from({ length: COLS }, (_, c) => (c === 0 || c === COLS - 1 ? '#' : wall)));
  }
  rows[5][1] = 'P';
  for (const [c, r, ch] of put) rows[r][c] = ch;
  return createWorld(parseLevel([...header, '---', ...rows.map((r) => r.join(''))].join('\n')), 1, FIXED);
}

function run(w: World, n: number, input = 0): void {
  for (let i = 0; i < n; i++) step(w, input);
}

function count(w: World, type: string, n: number, input = 0): number {
  let c = 0;
  for (let i = 0; i < n; i++) {
    step(w, input);
    c += w.events.filter((e) => e.type === type).length;
  }
  return c;
}

/** The hero stands in column `tx` on the floor (top of row 6). */
function standAt(w: World, tx: number): void {
  const b = w.hero.body;
  b.x = tx * TILE + ((TILE - b.w) >> 1);
  b.y = 6 * TILE - b.h;
  b.vx = 0;
  b.vy = 0;
  b.onGround = true;
}

describe('spikes', () => {
  // Spikes in column 8 of row 5: the tile the hero stands in.
  const spikes = (): World => arena([[8, 5, '^']]);

  it('are out for 42 of every 120 ticks and hurt only while out', () => {
    const w = spikes();
    let out = 0;
    let hurtIn = 0;
    let outTicks = 0;
    for (let i = 0; i < 240; i++) {
      standAt(w, 8);
      w.hero.invuln = 0;
      w.hero.armour = 3;
      step(w, 0);
      const isOut = w.props[0].state === 'armed';
      if (isOut) outTicks++;
      if (w.hero.armour < 3) {
        hurtIn++;
        expect(isOut).toBe(true);
      }
      out += w.events.filter((e) => e.type === 'spikesOut').length;
    }
    expect(outTicks).toBe(84);
    // The knockback moves him off the spikes within a few ticks, so only the first ticks of each phase hurt.
    expect(hurtIn).toBeGreaterThanOrEqual(2);
    expect(out).toBe(2);
  });

  it('do not hurt a hero beside them, out or not', () => {
    const w = spikes();
    w.hero.armour = 0;
    for (let i = 0; i < 130; i++) {
      standAt(w, 4);
      step(w, 0);
    }
    expect(w.mode).toBe('play');
  });

  it('a death by spikes shows a trap line', () => {
    const w = spikes();
    w.hero.armour = 0;
    for (let i = 0; i < 130 && w.mode === 'play'; i++) {
      standAt(w, 8);
      step(w, 0);
    }
    expect(w.mode).toBe('dying');
    expect(w.deathByTrap).toBe(true);
    expect(w.deathLine).toBeLessThan(TRAP_LINES.length);
  });
});

describe('arrow trap', () => {
  // The shooter faces right from column 4 (row 4, one row above the hero's row); the slab is in the floor at column 14.
  const trap = (): World => arena([[4, 4, '>'], [14, 6, 't']], ['links: 14,6>4,4']);
  const arrows = (w: World) => w.projectiles.filter((p) => p.kind === 'arrow');
  const slabOf = (w: World) => w.props.find((p) => p.kind === 'slab')!;

  function stepOnSlab(w: World): void {
    standAt(w, 14);
    // The slab is solid in row 6, so the hero stands on top of it.
    step(w, 0);
  }

  it('stepping on the slab fires the linked shooter along the row', () => {
    const w = trap();
    standAt(w, 10);
    run(w, 3);
    expect(arrows(w)).toHaveLength(0);
    standAt(w, 14);
    expect(count(w, 'arrowFire', 1)).toBe(1);
    const a = arrows(w)[0];
    expect(a.owner).toBe('trap');
    expect(a.dir).toBe(1);
    expect(a.body.vx).toBe(1024);
    const x0 = a.body.x;
    step(w, 0);
    expect(arrows(w)[0].body.x - x0).toBe(1024);
    // The arrow's bottom is 22 px above the floor of the row below the shooter's row.
    expect(6 * TILE - (a.body.y + a.body.h)).toBe(22 * 256);
  });

  it('a shooter facing left fires to the left', () => {
    const w = arena([[10, 4, '<'], [14, 6, 't']], ['links: 14,6>10,4']);
    stepOnSlab(w);
    expect(arrows(w)[0].dir).toBe(-1);
    expect(arrows(w)[0].body.vx).toBe(-1024);
  });

  it('a standing hero is hit', () => {
    const w = trap();
    stepOnSlab(w);
    w.hero.armour = 1;
    for (let i = 0; i < 40; i++) {
      standAt(w, 9);
      step(w, 0);
    }
    expect(w.hero.armour).toBe(0);
    expect(arrows(w)).toHaveLength(0);
  });

  it('a hero without armour dies by the arrow with a trap line', () => {
    const w = trap();
    stepOnSlab(w);
    w.hero.armour = 0;
    for (let i = 0; i < 40 && w.mode === 'play'; i++) {
      standAt(w, 9);
      step(w, 0);
    }
    expect(w.mode).toBe('dying');
    expect(w.deathByTrap).toBe(true);
  });

  it('a crouching hero is not hit', () => {
    const w = trap();
    stepOnSlab(w);
    w.hero.armour = 1;
    for (let i = 0; i < 40; i++) {
      standAt(w, 9);
      step(w, A.Down);
    }
    expect(w.hero.state).toBe('crouch');
    expect(w.hero.armour).toBe(1);
    expect(w.mode).toBe('play');
  });

  it('the arrow is gone at a wall', () => {
    const w = trap();
    stepOnSlab(w);
    standAt(w, 20);
    for (let i = 0; i < 100; i++) {
      standAt(w, 20);
      w.hero.armour = 3;
      step(w, A.Down);
    }
    expect(arrows(w)).toHaveLength(0);
  });

  it('the slab re-arms after 120 ticks', () => {
    const w = trap();
    stepOnSlab(w);
    expect(slabOf(w).state).toBe('triggered');
    standAt(w, 10);
    run(w, 100);
    standAt(w, 14);
    expect(count(w, 'arrowFire', 1)).toBe(0);
    standAt(w, 10);
    run(w, 25);
    expect(slabOf(w).state).toBe('idle');
    standAt(w, 14);
    expect(count(w, 'arrowFire', 1)).toBe(1);
  });

  it('after the first shot it is seen, also after a respawn', () => {
    const w = trap();
    const slab = slabOf(w);
    expect(slab.seen).toBe(false);
    stepOnSlab(w);
    expect(slab.seen).toBe(true);
    w.hero.armour = 0;
    w.mode = 'dying';
    w.modeTimer = 1;
    run(w, 3);
    expect(w.mode).toBe('play');
    expect(slab.seen).toBe(true);
    expect(slab.state).toBe('idle');
    expect(arrows(w)).toHaveLength(0);
  });
});

describe('falling rock', () => {
  // The rock hangs in column 8, row 1; nothing solid between it and the floor.
  const rockWorld = (): World => arena([[8, 1, 'o']]);
  const rocks = (w: World) => w.projectiles.filter((p) => p.kind === 'rock');

  it('stays still while the hero is not beneath', () => {
    const w = rockWorld();
    for (let i = 0; i < 60; i++) {
      standAt(w, 3);
      step(w, 0);
    }
    expect(w.props[0].state).toBe('idle');
    expect(rocks(w)).toHaveLength(0);
  });

  it('wobbles for 20 ticks when the hero passes beneath, then falls, hurts and shatters on the ground', () => {
    const w = rockWorld();
    standAt(w, 8);
    expect(count(w, 'rockWobble', 1)).toBe(1);
    expect(w.props[0].state).toBe('triggered');
    expect(rocks(w)).toHaveLength(0);
    // The hero leaves; the rock still falls after the wobble.
    for (let i = 0; i < 18; i++) {
      standAt(w, 3);
      step(w, 0);
    }
    expect(rocks(w)).toHaveLength(0);
    run(w, 2);
    expect(rocks(w)).toHaveLength(1);
    expect(rocks(w)[0].owner).toBe('trap');
    let shattered = 0;
    for (let i = 0; i < 60; i++) {
      standAt(w, 3);
      step(w, 0);
      shattered += w.events.filter((e) => e.type === 'rockShatter').length;
    }
    expect(shattered).toBe(1);
    expect(rocks(w)).toHaveLength(0);
  });

  it('hurts the hero it lands on', () => {
    const w = rockWorld();
    w.hero.armour = 1;
    for (let i = 0; i < 80; i++) {
      standAt(w, 8);
      step(w, 0);
    }
    expect(w.hero.armour).toBe(0);
    expect(rocks(w)).toHaveLength(0);
  });

  it('a death by a rock shows a trap line', () => {
    const w = rockWorld();
    w.hero.armour = 0;
    for (let i = 0; i < 80 && w.mode === 'play'; i++) {
      standAt(w, 8);
      step(w, 0);
    }
    expect(w.mode).toBe('dying');
    expect(w.deathByTrap).toBe(true);
  });

  it('is back at a respawn', () => {
    const w = rockWorld();
    w.hero.armour = 0;
    for (let i = 0; i < 80 && w.mode === 'play'; i++) {
      standAt(w, 8);
      step(w, 0);
    }
    expect(w.props[0].state).toBe('gone');
    w.modeTimer = 1;
    run(w, 3);
    expect(w.mode).toBe('play');
    expect(w.props[0].state).toBe('idle');
    expect(rocks(w)).toHaveLength(0);
  });
});
