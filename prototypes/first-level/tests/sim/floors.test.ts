import { describe, expect, it } from 'vitest';
import { restoreRespawn } from '../../src/sim/damage';
import { enemyHitBy, sweepDeadEnemies } from '../../src/sim/enemies';
import type { Projectile } from '../../src/sim/projectiles';
import { A } from '../../src/sim/input';
import { parseLevel, T } from '../../src/sim/level';
import { TILE } from '../../src/sim/physics';
import { BREAK_CROUCH_TICKS, CRUMBLE_TICKS, HOLLOW_MAX_TOTAL } from '../../src/sim/tuning';
import { createWorld, step, type World } from '../../src/sim/world';

const FIXED = { jumpMode: 'fixed' } as const;

function world(rows: string[], header: string[] = []): World {
  return createWorld(parseLevel([...header, '---', ...rows].join('\n')), 1, FIXED);
}

function run(w: World, input: number, n = 1): void {
  for (let i = 0; i < n; i++) step(w, input);
}

function count(w: World, type: string, n: number, input: number): number {
  let c = 0;
  for (let i = 0; i < n; i++) {
    step(w, input);
    c += w.events.filter((e) => e.type === type).length;
  }
  return c;
}

/** Floor in row 4 with the prop letter at column 4 (the hero stands in column 3 or 4 on it); a pit below. The hero starts at column 1. */
function floorWorld(letter: string, header: string[] = []): World {
  const air = '#' + '.'.repeat(8) + '#';
  return world([air, air, air, '#P' + '.'.repeat(7) + '#', '####' + letter + '#####', air, air, '#'.repeat(10)], header);
}

/** Puts the hero (standing) in the centre of tile column `tx`, feet on the top of file row `row`. */
function standOn(w: World, tx: number, row: number): void {
  const b = w.hero.body;
  b.x = tx * TILE + ((TILE - b.w) >> 1);
  b.y = row * TILE - b.h;
  b.vx = 0;
  b.vy = 0;
}

describe('breaking floor', () => {
  it('gives way after 30 continuous crouching ticks on it', () => {
    expect(BREAK_CROUCH_TICKS).toBe(30);
    const w = floorWorld('~');
    const p = w.props[0];
        standOn(w, 4, 4);
    run(w, 0, 3);
    expect(w.hero.body.onGround).toBe(true);
    expect(count(w, 'floorBreak', 29, A.Down)).toBe(0);
    expect(p.state).not.toBe('gone');
    expect(count(w, 'floorBreak', 1, A.Down)).toBe(1);
    expect(p.state).toBe('gone');
    expect(w.map.tiles[p.tiles[0]]).toBe(T.Empty);
  });

  it('is never broken by walking, standing or jumping over it', () => {
    const w = floorWorld('~');
    const p = w.props[0];
    // Standing still on it.
    standOn(w, 4, 4);
    run(w, 0, 200);
    expect(w.hero.body.onGround).toBe(true);
    expect(p.state).not.toBe('gone');
    // Jumping from it, again and again.
    for (let i = 0; i < 6; i++) {
      standOn(w, 4, 4);
      run(w, 0, 2);
      run(w, A.Jump, 1);
      run(w, 0, 60);
    }
    expect(p.state).not.toBe('gone');
    // Walking across it, both ways.
    standOn(w, 2, 4);
    run(w, A.Right, 90);
    run(w, A.Left, 90);
    run(w, A.Right | A.Jump, 40);
    expect(p.state).not.toBe('gone');
    expect(w.map.tiles[p.tiles[0]]).toBe(T.Solid);
  });

  it('29 crouching ticks, one standing tick, 29 again: intact', () => {
    const w = floorWorld('~');
    const p = w.props[0];
    standOn(w, 4, 4);
    run(w, 0, 3);
    run(w, A.Down, 29);
    run(w, 0, 1);
    run(w, A.Down, 29);
    expect(p.state).not.toBe('gone');
    run(w, 0, 1);
    run(w, A.Down, 29);
    expect(p.state).not.toBe('gone');
  });

  it('is not broken by crouching next to it', () => {
    const w = floorWorld('~');
    run(w, A.Down, 100);
    expect(w.props[0].state).not.toBe('gone');
  });

  it('closes again at a respawn', () => {
    const w = floorWorld('~');
    const p = w.props[0];
    standOn(w, 4, 4);
    run(w, 0, 3);
    run(w, A.Down, 40);
    expect(p.state).toBe('gone');
    restoreRespawn(w);
    expect(p.state).toBe('idle');
    expect(p.timer).toBe(0);
    expect(w.map.tiles[p.tiles[0]]).toBe(T.Solid);
  });
});

describe('crumbling ledge', () => {
  it('falls 30 ticks after the hero first stands on it, even if he leaves', () => {
    expect(CRUMBLE_TICKS).toBe(30);
    const w = floorWorld('_');
    const p = w.props[0];
    standOn(w, 4, 4);
    let first = 0;
    while (p.state === 'idle' && first < 10) {
      step(w, 0);
      first++;
    }
    expect(p.state).toBe('triggered');
    // He leaves it at once. It falls on the 30th tick after the tick he first stood on it.
    standOn(w, 7, 4);
    expect(count(w, 'crumble', CRUMBLE_TICKS - 1, 0)).toBe(0);
    expect(p.state).toBe('triggered');
    expect(count(w, 'crumble', 1, 0)).toBe(1);
    expect(p.state).toBe('gone');
    expect(w.map.tiles[p.tiles[0]]).toBe(T.Empty);
  });

  it('closes again at a respawn', () => {
    const w = floorWorld('_');
    const p = w.props[0];
    standOn(w, 4, 4);
    run(w, 0, 50);
    expect(p.state).toBe('gone');
    restoreRespawn(w);
    expect(p.state).toBe('idle');
    expect(w.map.tiles[p.tiles[0]]).toBe(T.Solid);
  });
});

describe('hidden ladder', () => {
  /** A ladder in column 3 (rows 2-3), a spawner in column 6 and a floor; the zone of the ladder is `gate`. */
  function ladderWorld(extra: string[] = []): World {
    const air = '#' + '.'.repeat(10) + '#';
    return world(
      ['############', air, '#..+.......#', '#..+..h..h.#', '#P.........#', '######.#####'],
      ['zones: gate:0, cloister:8', ...extra],
    );
  }

  function spend(w: World): void {
    const s = w.spawners[0];
    s.spawned = HOLLOW_MAX_TOTAL;
    s.alive = 0;
  }

  it('does not wait for a spawner of another zone', () => {
    const w = ladderWorld();
    expect(w.spawners.map((s) => s.tx)).toEqual([6, 9]);
    spend(w);
    run(w, 0, 3);
    expect(w.props[0].state).toBe('open');
  });

  it('appears once every Hollow spawner of the zone is spent and its Hollows are dead', () => {
    const w = ladderWorld();
    const p = w.props[0];
    run(w, 0, 3);
    expect(p.state).toBe('idle');
    w.spawners[0].spawned = HOLLOW_MAX_TOTAL;
    w.spawners[0].alive = 1;
    expect(count(w, 'ladderReveal', 3, 0)).toBe(0);
    expect(p.state).toBe('idle');
    w.spawners[0].alive = 0;
    expect(count(w, 'ladderReveal', 3, 0)).toBe(1);
    expect(p.state).toBe('open');
    expect(w.map.tiles[p.tiles[0]]).toBe(T.Ladder);
  });

  it('with a real spawner: reveals exactly when all Hollows are spawned and dead', () => {
    const w = ladderWorld();
    const p = w.props[0];
    const s = w.spawners[0];
    w.hero.body.x = s.tx * TILE - 8 * TILE;
    let kills = 0;
    for (let i = 0; i < 3000 && p.state === 'idle'; i++) {
      step(w, 0);
      // Kill every Hollow as soon as it can be hit; the ladder must not appear before the last one is dead.
      for (const e of w.enemies) {
        if (e.kind === 'hollow' && e.hp > 0 && e.state !== 'rise') {
          enemyHitBy(w, e, null as unknown as Projectile);
          kills++;
        }
      }
      sweepDeadEnemies(w);
      // Never open while a Hollow is still to come or alive.
      if ((p.state as string) === 'open') expect([s.spawned, s.alive]).toEqual([HOLLOW_MAX_TOTAL, 0]);
      else expect(kills < HOLLOW_MAX_TOTAL || s.spawned === HOLLOW_MAX_TOTAL).toBe(true);
    }
    expect(kills).toBe(HOLLOW_MAX_TOTAL);
    expect(s.spawned).toBe(HOLLOW_MAX_TOTAL);
    expect(s.alive).toBe(0);
    expect(p.state).toBe('open');
  });

  it('counts a Hollow that left play by falling into a pit', () => {
    // No floor under the spawner: every Hollow falls out of the map.
    const air = '#' + '.'.repeat(10) + '#';
    const w = world(
      ['############', air, '#..+.......#', '#..+..h....#', '#P.........#', '######.#####'],
      ['zones: gate:0'],
    );
    const p = w.props[0];
    const s = w.spawners[0];
    w.hero.body.x = s.tx * TILE - 4 * TILE;
    let revealedAt = -1;
    for (let i = 0; i < 4000 && revealedAt < 0; i++) {
      step(w, 0);
      expect(s.alive).toBeGreaterThanOrEqual(0);
      if (p.state === 'open') revealedAt = i;
    }
    expect(revealedAt).toBeGreaterThan(0);
    expect(s.spawned).toBe(HOLLOW_MAX_TOTAL);
    expect(s.alive).toBe(0);
  });

  it('stays after a respawn', () => {
    const w = ladderWorld();
    const p = w.props[0];
    spend(w);
    run(w, 0, 3);
    expect(p.state).toBe('open');
    restoreRespawn(w);
    expect(w.spawners[0].spawned).toBe(0);
    expect(p.state).toBe('open');
    expect(w.map.tiles[p.tiles[0]]).toBe(T.Ladder);
    run(w, 0, 3);
    expect(p.state).toBe('open');
  });

  it('does not appear in a level without Hollow spawners', () => {
    const w = world(['#####', '#.+.#', '#.+.#', '#P..#', '#####']);
    run(w, 0, 5);
    expect(w.props[0].state).toBe('idle');
  });
});
