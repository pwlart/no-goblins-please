import { describe, expect, it } from 'vitest';
import { restoreRespawn } from '../../src/sim/damage';
import { A } from '../../src/sim/input';
import { parseLevel, T } from '../../src/sim/level';
import { TILE } from '../../src/sim/physics';
import type { WeaponKind } from '../../src/sim/projectiles';
import { throwWeapon } from '../../src/sim/projectiles';
import { createWorld, step, type World } from '../../src/sim/world';

const FIXED = { jumpMode: 'fixed' } as const;
const COLS = 20;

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

function eventsOf(w: World, type: string, n: number, input = 0): number {
  let c = 0;
  for (let i = 0; i < n; i++) {
    step(w, input);
    c += w.events.filter((e) => e.type === type).length;
  }
  return c;
}

/** The hero stands in column `tx` on the floor. */
function standAt(w: World, tx: number): void {
  const b = w.hero.body;
  b.x = tx * TILE + ((TILE - b.w) >> 1);
  b.y = 6 * TILE - b.h;
  b.onGround = true;
}

function throwFrom(w: World, kind: WeaponKind, tx: number): void {
  standAt(w, tx);
  w.hero.facing = 1;
  w.weapon = kind;
  w.hero.throwCooldown = 0;
  expect(throwWeapon(w)).toBe(true);
}

const gateOf = (w: World) => w.props.find((p) => p.kind === 'gate')!;

describe('levers and gates', () => {
  const header = ['links: 5,5>10,5'];
  const lever = (): World => arena([[5, 5, 'l'], [10, 5, 'p']], header);

  it('Up at the lever opens the linked gate for good', () => {
    const w = lever();
    const gate = gateOf(w);
    expect(w.map.tiles[gate.tiles[0]]).toBe(T.Solid);
    standAt(w, 5);
    expect(eventsOf(w, 'lever', 2, A.Up)).toBe(1);
    expect(gate.state).toBe('open');
    expect(w.map.tiles[gate.tiles[0]]).toBe(T.Empty);
    run(w, 30);
    expect(w.map.tiles[gate.tiles[0]]).toBe(T.Empty);
  });

  it('emits gateOpen once with the gate id', () => {
    const w = lever();
    standAt(w, 5);
    const seen: number[] = [];
    for (let i = 0; i < 10; i++) {
      step(w, A.Up);
      for (const e of w.events) if (e.type === 'gateOpen') seen.push(e.data);
    }
    expect(seen).toEqual([gateOf(w).id]);
  });

  it('does nothing without Up or away from the lever', () => {
    const w = lever();
    standAt(w, 5);
    run(w, 5);
    expect(gateOf(w).state).toBe('idle');
    standAt(w, 8);
    run(w, 5, A.Up);
    expect(gateOf(w).state).toBe('idle');
  });

  it('Up at a lever that is not linked does nothing', () => {
    const w = arena([[5, 5, 'l'], [10, 5, 'p']]);
    standAt(w, 5);
    expect(eventsOf(w, 'lever', 5, A.Up)).toBe(0);
    expect(eventsOf(w, 'gateOpen', 5, A.Up)).toBe(0);
    expect(gateOf(w).state).toBe('idle');
  });

  it('Up at a lever that stands next to a ladder pulls the lever, not the ladder', () => {
    const w = arena([[5, 5, 'l'], [6, 5, 'H'], [6, 4, 'H'], [10, 5, 'p']], header);
    standAt(w, 5);
    run(w, 3, A.Up);
    expect(gateOf(w).state).toBe('open');
    expect(w.hero.state).not.toBe('climb');
  });

  it('Up on a ladder tile still climbs', () => {
    const w = arena([[5, 4, 'H'], [5, 5, 'H']]);
    standAt(w, 5);
    run(w, 3, A.Up);
    expect(w.hero.state).toBe('climb');
  });

  it('stays open after a respawn', () => {
    const w = lever();
    standAt(w, 5);
    run(w, 3, A.Up);
    restoreRespawn(w);
    expect(gateOf(w).state).toBe('open');
    expect(w.map.tiles[gateOf(w).tiles[0]]).toBe(T.Empty);
    expect(w.props.find((p) => p.kind === 'lever')!.state).toBe('open');
  });
});

describe('wall switches and niches', () => {
  for (const [letter, name] of [['x', 'switch'], ['N', 'niche']] as const) {
    describe(name, () => {
      // The sickle flies diagonally up, so for it the target sits higher.
      const make = (row = 4): World => arena([[8, row, letter], [12, 5, 'p']], [`links: 8,${row}>12,5`]);

      it('any hero projectile that hits it opens its gate and is spent', () => {
        for (const kind of ['spear', 'knives', 'sickle', 'flask'] as WeaponKind[]) {
          const w = make(kind === 'sickle' ? 2 : 4);
          throwFrom(w, kind, 5);
          let opened = 0;
          for (let i = 0; i < 60; i++) {
            step(w, 0);
            opened += w.events.filter((e) => e.type === 'gateOpen').length;
          }
          const gate = gateOf(w);
          expect(gate.state, kind).toBe('open');
          expect(opened, kind).toBe(1);
          expect(w.map.tiles[gate.tiles[0]], kind).toBe(T.Empty);
          expect(w.projectiles.some((q) => q.state === 'stuck'), kind).toBe(false);
          expect(w.weapon, kind).toBe(kind);
        }
      });

      it('a spear that hits it is gone, not stuck', () => {
        const w = make();
        throwFrom(w, 'spear', 5);
        run(w, 60);
        expect(w.projectiles).toEqual([]);
      });

      it('a second hit is spent and changes nothing', () => {
        const w = make();
        throwFrom(w, 'spear', 5);
        run(w, 40);
        throwFrom(w, 'spear', 5);
        expect(eventsOf(w, 'gateOpen', 40)).toBe(0);
        expect(w.projectiles.some((q) => q.state === 'stuck')).toBe(false);
      });

      it('stays open after a respawn', () => {
        const w = make();
        throwFrom(w, 'spear', 5);
        run(w, 40);
        restoreRespawn(w);
        expect(gateOf(w).state).toBe('open');
        expect(w.map.tiles[gateOf(w).tiles[0]]).toBe(T.Empty);
      });
    });
  }

  it('a weapon thrown into a niche opens its gate; the projectile is spent, the weapon stays active', () => {
    const w = arena([[8, 2, 'N'], [12, 5, 'p']], ['links: 8,2>12,5']);
    throwFrom(w, 'sickle', 5);
    run(w, 60);
    expect(gateOf(w).state).toBe('open');
    expect(w.projectiles).toEqual([]);
    expect(w.weapon).toBe('sickle');
  });
});
